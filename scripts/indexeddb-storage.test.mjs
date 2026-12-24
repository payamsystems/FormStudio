import assert from "node:assert/strict";
import test from "node:test";
import { IDBFactory } from "fake-indexeddb";
import { registerStorageAdapterContractSuite } from "./storage-contract-suite.mjs";
import { IndexedDbStorageAdapterFactory } from "../src/platform/pwa/indexeddb-storage.ts";
import { StorageConflictError, StorageCorruptionError, StorageUnavailableError } from "../src/core/storage/errors.ts";

const factory = new IDBFactory();
let databaseNumber = 0;
const databaseName = () => `formstudio-indexeddb-contract-${++databaseNumber}`;

async function createAdapter() {
  return new IndexedDbStorageAdapterFactory({ factory, databaseName: databaseName() }).open();
}

registerStorageAdapterContractSuite(createAdapter, "IndexedDB adapter");

test("persists workspace data across adapter close and reopen", async () => {
  const name = databaseName();
  const first = await new IndexedDbStorageAdapterFactory({ factory, databaseName: name }).open();
  const workspace = {
    id: "workspace-persisted",
    name: "Persisted workspace",
    status: "active",
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  await first.workspaces.create(workspace);
  await first.close();

  const reopened = await new IndexedDbStorageAdapterFactory({ factory, databaseName: name }).open();
  assert.deepEqual(await reopened.workspaces.getById(workspace.id), workspace);
  await reopened.close();
});

test("rolls back both stores when initial record/revision pair is invalid", async () => {
  const adapter = await createAdapter();
  const record = {
    id: "record-invalid",
    workspaceId: "workspace-1",
    templateId: "contract.template",
    templateVersionId: "template-version-1.0.0",
    templateVersion: "1.0.0",
    currentRevisionId: "revision-invalid",
    status: "active",
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  const revision = {
    id: "revision-invalid",
    recordId: "some-other-record",
    revisionNumber: 1,
    templateId: "contract.template",
    templateVersionId: "template-version-1.0.0",
    templateVersion: "1.0.0",
    templateContentSha256: "a".repeat(64),
    data: { name: "Bad" },
    createdAt: "2026-12-24T00:00:00.000Z",
  };
  await assert.rejects(adapter.records.createWithInitialRevision(record, revision), StorageConflictError);
  assert.equal(await adapter.records.getById(record.id), null);
  assert.equal(await adapter.records.getRevisionById(revision.id), null);
  await adapter.close();
});

test("rejects malformed asset byte-length metadata", async () => {
  const adapter = await createAdapter();
  await assert.rejects(adapter.assets.put({
    id: "asset-invalid",
    mediaType: "application/octet-stream",
    sizeBytes: 99,
    contentSha256: "c".repeat(64),
    createdAt: "2026-12-24T00:00:00.000Z",
    content: new Uint8Array([1, 2, 3]),
  }), StorageCorruptionError);
  await adapter.close();
});

test("closed adapters reject subsequent operations", async () => {
  const adapter = await createAdapter();
  await adapter.close();
  await assert.rejects(adapter.workspaces.list(), StorageUnavailableError);
});

test("reports IndexedDB capabilities and schema version", async () => {
  const adapter = await createAdapter();
  assert.equal(adapter.descriptor.engine, "indexeddb");
  assert.equal(adapter.descriptor.schemaVersion, 1);
  assert.equal(adapter.capabilities.atomicTransactions, true);
  assert.equal(adapter.capabilities.binaryAssets, true);
  assert.equal(adapter.capabilities.consistentBackupExport, false);
  await adapter.close();
});
