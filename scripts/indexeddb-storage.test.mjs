import assert from "node:assert/strict";
import test from "node:test";
import { IDBFactory } from "fake-indexeddb";
import { registerStorageAdapterContractSuite } from "./storage-contract-suite.mjs";
import { IndexedDbStorageAdapterFactory } from "../src/platform/pwa/indexeddb-storage.ts";
import { StorageConflictError, StorageCorruptionError, StorageUnavailableError } from "../src/core/storage/errors.ts";
import { createBackupPackage } from "../src/core/backup/create-backup-package.ts";
import { BackupValidationError } from "../src/core/backup/errors.ts";
import { DEFAULT_BACKUP_ZIP_LIMITS, ZipStoreBackupPackageCodec } from "../src/core/backup/index.ts";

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
    workspaceId: "workspace-1",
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
    workspaceId: "workspace-1",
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
  assert.equal(adapter.capabilities.consistentBackupExport, true);
  assert.equal(adapter.capabilities.atomicBackupRestore, true);
  await adapter.close();
});

test("rolls back the record insert if the initial revision insert conflicts", async () => {
  const adapter = await createAdapter();
  const firstRecord = {
    id: "record-existing",
    workspaceId: "workspace-1",
    templateId: "contract.template",
    templateVersionId: "template-version-1.0.0",
    templateVersion: "1.0.0",
    currentRevisionId: "revision-shared",
    status: "active",
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  const firstRevision = {
    id: "revision-shared",
    workspaceId: "workspace-1",
    recordId: firstRecord.id,
    revisionNumber: 1,
    templateId: firstRecord.templateId,
    templateVersionId: firstRecord.templateVersionId,
    templateVersion: firstRecord.templateVersion,
    templateContentSha256: "a".repeat(64),
    data: { name: "Existing" },
    createdAt: firstRecord.createdAt,
  };
  await adapter.records.createWithInitialRevision(firstRecord, firstRevision);

  const conflictingRecord = { ...firstRecord, id: "record-should-rollback" };
  const conflictingRevision = { ...firstRevision, recordId: conflictingRecord.id };
  await assert.rejects(
    adapter.records.createWithInitialRevision(conflictingRecord, conflictingRevision),
    StorageConflictError,
  );
  assert.equal(await adapter.records.getById(conflictingRecord.id), null);
  assert.deepEqual(await adapter.records.getRevisionById(firstRevision.id), firstRevision);
  await adapter.close();
});

test("serializes concurrent revision appends so only one compare-and-swap wins", async () => {
  const adapter = await createAdapter();
  const record = {
    id: "record-race",
    workspaceId: "workspace-1",
    templateId: "contract.template",
    templateVersionId: "template-version-1.0.0",
    templateVersion: "1.0.0",
    currentRevisionId: "revision-race-1",
    status: "active",
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  const first = {
    id: "revision-race-1",
    workspaceId: "workspace-1",
    recordId: record.id,
    revisionNumber: 1,
    templateId: record.templateId,
    templateVersionId: record.templateVersionId,
    templateVersion: record.templateVersion,
    templateContentSha256: "a".repeat(64),
    data: { name: "First" },
    createdAt: record.createdAt,
  };
  await adapter.records.createWithInitialRevision(record, first);

  const timestamp = "2026-12-24T00:01:00.000Z";
  const revisionA = { ...first, id: "revision-race-a", revisionNumber: 2, data: { name: "A" }, createdAt: timestamp };
  const revisionB = { ...first, id: "revision-race-b", revisionNumber: 2, data: { name: "B" }, createdAt: timestamp };
  const recordA = { ...record, currentRevisionId: revisionA.id, updatedAt: timestamp };
  const recordB = { ...record, currentRevisionId: revisionB.id, updatedAt: timestamp };

  const results = await Promise.allSettled([
    adapter.records.appendRevision(recordA, revisionA, first.id),
    adapter.records.appendRevision(recordB, revisionB, first.id),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal((await adapter.records.listRevisions(record.id)).length, 2);
  const latest = await adapter.records.getById(record.id);
  assert.ok([revisionA.id, revisionB.id].includes(latest.currentRevisionId));
  await adapter.close();
});

test("creates a consistent workspace-only backup snapshot and ZIP with asset filenames", async () => {
  const adapter = await createAdapter();
  const workspace = {
    id: "workspace-snapshot",
    name: "Snapshot workspace",
    status: "active",
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  };
  await adapter.workspaces.create(workspace);
  await adapter.workspaces.create({
    id: "workspace-other",
    name: "Other workspace",
    status: "active",
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
  });
  const template = {
    id: "template-version-snapshot",
    workspaceId: workspace.id,
    templateId: "invoice.standard",
    version: "1.0.0",
    status: "published",
    contentSha256: "a".repeat(64),
    publishedAt: workspace.createdAt,
    definition: {
      schemaVersion: "0.1.0",
      templateId: "invoice.standard",
      version: "1.0.0",
      defaultLocale: "en-US",
      supportedLocales: ["en-US"],
      fields: [{ id: "name", type: "text", label: { "en-US": "Name" } }],
    },
  };
  await adapter.templateVersions.publish(template);
  await adapter.templateVersions.publish({ ...template, id: "template-version-other", workspaceId: "workspace-other" });
  const record = {
    id: "record-snapshot",
    workspaceId: workspace.id,
    templateId: template.templateId,
    templateVersionId: template.id,
    templateVersion: template.version,
    currentRevisionId: "revision-snapshot-1",
    status: "active",
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
  };
  const revision = {
    id: "revision-snapshot-1",
    workspaceId: workspace.id,
    recordId: record.id,
    revisionNumber: 1,
    templateId: template.templateId,
    templateVersionId: template.id,
    templateVersion: template.version,
    templateContentSha256: template.contentSha256,
    data: { name: "Snapshot" },
    createdAt: workspace.createdAt,
  };
  await adapter.records.createWithInitialRevision(record, revision);
  const asset = {
    id: "asset-snapshot",
    workspaceId: workspace.id,
    mediaType: "application/pdf",
    fileName: "invoice-1405.pdf",
    sizeBytes: 4,
    contentSha256: `00017fff${"0".repeat(56)}`,
    createdAt: workspace.createdAt,
    content: new Uint8Array([0, 1, 127, 255]),
  };
  await adapter.assets.put(asset);
  await adapter.assets.put({
    ...asset,
    id: "asset-other-workspace",
    workspaceId: "workspace-other",
    fileName: "private.pdf",
  });

  assert.equal(adapter.capabilities.consistentBackupExport, true);
  const snapshot = await adapter.backupSnapshots.createSnapshot(workspace.id);
  assert.equal(snapshot.workspaceId, workspace.id);
  assert.equal(snapshot.workspaceName, workspace.name);
  assert.equal(snapshot.entries.length, 5);
  assert.equal(snapshot.entries.some((entry) => entry.fileName === "private.pdf"), false);

  const fingerprint = {
    sha256: async (content) => [...content].map((n) => n.toString(16).padStart(2, "0")).join("").padEnd(64, "0").slice(0, 64),
  };
  const pkg = await createBackupPackage(snapshot, {
    backupId: "backup-snapshot-1",
    createdAt: "2026-12-24T00:00:00.000Z",
    sourceAppVersion: "0.1.0",
  }, fingerprint);
  assert.equal(pkg.manifest.entryCount, 5);
  assert.equal(pkg.manifest.entries.find((entry) => entry.kind === "asset").fileName, "invoice-1405.pdf");
  const codec = new ZipStoreBackupPackageCodec(fingerprint, DEFAULT_BACKUP_ZIP_LIMITS);
  const decoded = await codec.decode(await codec.encode(pkg));
  const decodedAsset = decoded.entries.find((entry) => entry.kind === "asset");
  assert.equal(decodedAsset.fileName, "invoice-1405.pdf");
  assert.deepEqual([...decodedAsset.content], [0, 1, 127, 255]);
  await adapter.close();
});

test("rejects a snapshot request for a workspace that does not exist", async () => {
  const adapter = await createAdapter();
  await assert.rejects(adapter.backupSnapshots.createSnapshot("workspace-missing"), (error) => error instanceof BackupValidationError && error.issues[0].message === "Workspace does not exist.");
  await adapter.close();
});
