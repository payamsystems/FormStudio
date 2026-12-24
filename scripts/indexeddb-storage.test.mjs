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
  assert.equal(adapter.descriptor.schemaVersion, 2);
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
      fields: [
        { id: "name", type: "text", label: { "en-US": "Name" } },
        { id: "attachment", type: "file", label: { "en-US": "Attachment" } },
      { id: "attachments", type: "group", repeatable: true, label: { "en-US": "Attachments" }, fields: [{ id: "document", type: "file", label: { "en-US": "Document" } }] },
      ],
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

const cryptoFingerprint = {
  sha256: async (content) => {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new Uint8Array(content));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  },
};

async function deleteDatabase(name) {
  await new Promise((resolve, reject) => {
    const request = factory.deleteDatabase(name);
    request.addEventListener("success", resolve, { once: true });
    request.addEventListener("error", () => reject(request.error), { once: true });
  });
}

async function createWorkspaceBackup() {
  const name = databaseName();
  const adapter = await new IndexedDbStorageAdapterFactory({
    factory,
    databaseName: name,
    fingerprint: cryptoFingerprint,
  }).open();
  const createdAt = "2026-12-24T00:00:00.000Z";
  const workspace = {
    id: "workspace-restore-source",
    name: "Restore source",
    status: "active",
    createdAt,
    updatedAt: createdAt,
  };
  await adapter.workspaces.create(workspace);
  const template = {
    id: "template-version-restore",
    workspaceId: workspace.id,
    templateId: "invoice.standard",
    version: "1.0.0",
    status: "published",
    contentSha256: "a".repeat(64),
    publishedAt: createdAt,
    definition: {
      schemaVersion: "0.1.0",
      templateId: "invoice.standard",
      version: "1.0.0",
      defaultLocale: "en-US",
      supportedLocales: ["en-US"],
      fields: [
      { id: "name", type: "text", label: { "en-US": "Name" } },
      { id: "attachment", type: "file", label: { "en-US": "Attachment" } },
      { id: "attachments", type: "group", repeatable: true, label: { "en-US": "Attachments" }, fields: [{ id: "document", type: "file", label: { "en-US": "Document" } }] },
    ],
    },
  };
  await adapter.templateVersions.publish(template);
  const record = {
    id: "record-restore",
    workspaceId: workspace.id,
    templateId: template.templateId,
    templateVersionId: template.id,
    templateVersion: template.version,
    currentRevisionId: "revision-restore-1",
    status: "active",
    createdAt,
    updatedAt: createdAt,
  };
  const revision = {
    id: "revision-restore-1",
    workspaceId: workspace.id,
    recordId: record.id,
    revisionNumber: 1,
    templateId: template.templateId,
    templateVersionId: template.id,
    templateVersion: template.version,
    templateContentSha256: template.contentSha256,
    data: { name: "Restore me", attachment: { assetId: "asset-restore", mediaType: "application/pdf" }, attachments: [{ document: { assetId: "asset-restore", mediaType: "application/pdf" } }] },
    createdAt,
  };
  await adapter.records.createWithInitialRevision(record, revision);
  const assetBytes = new Uint8Array([5, 6, 7, 255]);
  const assetDigest = await cryptoFingerprint.sha256(assetBytes);
  await adapter.assets.put({
    id: "asset-restore",
    workspaceId: workspace.id,
    mediaType: "application/pdf",
    fileName: "restore.pdf",
    sizeBytes: assetBytes.byteLength,
    contentSha256: assetDigest,
    createdAt,
    content: assetBytes,
  });
  const snapshot = await adapter.backupSnapshots.createSnapshot(workspace.id);
  const pkg = await createBackupPackage(snapshot, {
    backupId: "backup-restore-1",
    createdAt,
    sourceAppVersion: "0.1.0",
  }, cryptoFingerprint);
  const codec = new ZipStoreBackupPackageCodec(cryptoFingerprint, DEFAULT_BACKUP_ZIP_LIMITS);
  const decoded = await codec.decode(await codec.encode(pkg));
  await adapter.close();
  return { name, pkg: decoded, workspace, template, record, revision, assetBytes };
}

test("restores a backup into a second workspace in the same database with full entity ID remapping", async () => {
  const source = await createWorkspaceBackup();
  const targetName = source.name;
  let generatedId = 0;
  const target = await new IndexedDbStorageAdapterFactory({
    factory,
    databaseName: targetName,
    fingerprint: cryptoFingerprint,
    idGenerator: { next: () => `restored-${++generatedId}` },
  }).open();
  try {
    const result = await target.backupRestoreTarget.restoreAtomically(source.pkg, "new-workspace");
    assert.equal(result.workspaceId, "restored-1");
    const workspace = await target.workspaces.getById(result.workspaceId);
    const template = await target.templateVersions.getVersion(result.workspaceId, "invoice.standard", "1.0.0");
    const record = await target.records.getById("restored-3");
    const revision = await target.records.getRevisionById("restored-4");
    const asset = await target.assets.getById("restored-5");
    assert.equal(workspace.name, source.workspace.name);
    assert.equal(template.id, "restored-2");
    assert.equal(template.workspaceId, result.workspaceId);
    assert.equal(record.id, "restored-3");
    assert.equal(record.workspaceId, result.workspaceId);
    assert.equal(revision.id, "restored-4");
    assert.equal(revision.workspaceId, result.workspaceId);
    assert.equal(revision.recordId, record.id);
    assert.equal(revision.templateVersionId, template.id);
    assert.equal(revision.data.attachment.assetId, asset.id);
    assert.equal(revision.data.attachments[0].document.assetId, asset.id);
    assert.equal(asset.id, "restored-5");
    assert.equal(asset.workspaceId, result.workspaceId);
    assert.equal(asset.fileName, "restore.pdf");
    assert.deepEqual([...asset.content], [...source.assetBytes]);
    assert.equal(record.currentRevisionId, revision.id);
    assert.equal((await target.workspaces.getById(source.workspace.id)).name, source.workspace.name);
    assert.ok(await target.records.getById("record-restore"));
    assert.ok(await target.assets.getById("asset-restore"));
  } finally {
    await target.close();
    await deleteDatabase(targetName);
  }
});

test("replace-existing restore atomically replaces workspace data and preserves other workspaces", async () => {
  const source = await createWorkspaceBackup();
  const targetName = databaseName();
  const target = await new IndexedDbStorageAdapterFactory({
    factory,
    databaseName: targetName,
    fingerprint: cryptoFingerprint,
  }).open();
  try {
    const workspaceId = source.workspace.id;
    const createdAt = "2026-12-23T00:00:00.000Z";
    await target.workspaces.create({
      id: workspaceId,
      name: "Old workspace",
      status: "active",
      createdAt,
      updatedAt: createdAt,
    });
    await target.workspaces.create({
      id: "workspace-keep",
      name: "Keep me",
      status: "active",
      createdAt,
      updatedAt: createdAt,
    });
    const oldTemplate = {
      id: "template-version-old",
      workspaceId,
      templateId: "old.template",
      version: "1.0.0",
      status: "published",
      contentSha256: "d".repeat(64),
      publishedAt: createdAt,
      definition: {
        schemaVersion: "0.1.0",
        templateId: "old.template",
        version: "1.0.0",
        defaultLocale: "en-US",
        supportedLocales: ["en-US"],
        fields: [{ id: "old", type: "text", label: { "en-US": "Old" } }],
      },
    };
    await target.templateVersions.publish(oldTemplate);
    await target.assets.put({
      id: "asset-old",
      workspaceId,
      mediaType: "application/octet-stream",
      fileName: "old.bin",
      sizeBytes: 1,
      contentSha256: "e".repeat(64),
      createdAt,
      content: new Uint8Array([1]),
    });
    const otherAsset = {
      id: "asset-keep",
      workspaceId: "workspace-keep",
      mediaType: "application/octet-stream",
      fileName: "keep.bin",
      sizeBytes: 1,
      contentSha256: "f".repeat(64),
      createdAt,
      content: new Uint8Array([2]),
    };
    await target.assets.put(otherAsset);

    const restored = await target.backupRestoreTarget.restoreAtomically(source.pkg, "replace-existing");
    assert.equal(restored.workspaceId, workspaceId);
    assert.equal((await target.workspaces.getById(workspaceId)).name, source.workspace.name);
    assert.equal(await target.templateVersions.getVersion(workspaceId, "old.template", "1.0.0"), null);
    assert.ok(await target.templateVersions.getVersion(workspaceId, "invoice.standard", "1.0.0"));
    assert.equal(await target.assets.getById("asset-old"), null);
    assert.deepEqual(await target.assets.getById("asset-keep"), otherAsset);
    assert.ok(await target.assets.getById("asset-restore"));
    assert.ok(await target.records.getById("record-restore"));
  } finally {
    await target.close();
    await deleteDatabase(targetName);
    await deleteDatabase(source.name);
  }
});

test("failed replace-existing restore rolls back all workspace deletions and inserts", async () => {
  const source = await createWorkspaceBackup();
  const targetName = databaseName();
  const target = await new IndexedDbStorageAdapterFactory({
    factory,
    databaseName: targetName,
    fingerprint: cryptoFingerprint,
  }).open();
  try {
    const workspaceId = source.workspace.id;
    const createdAt = "2026-12-23T00:00:00.000Z";
    await target.workspaces.create({
      id: workspaceId,
      name: "Must survive failed restore",
      status: "active",
      createdAt,
      updatedAt: createdAt,
    });
    const oldTemplate = {
      id: "template-version-old",
      workspaceId,
      templateId: "old.template",
      version: "1.0.0",
      status: "published",
      contentSha256: "d".repeat(64),
      publishedAt: createdAt,
      definition: {
        schemaVersion: "0.1.0",
        templateId: "old.template",
        version: "1.0.0",
        defaultLocale: "en-US",
        supportedLocales: ["en-US"],
        fields: [{ id: "old", type: "text", label: { "en-US": "Old" } }],
      },
    };
    await target.templateVersions.publish(oldTemplate);
    await target.assets.put({
      id: "asset-old-rollback",
      workspaceId,
      mediaType: "application/octet-stream",
      fileName: "old-rollback.bin",
      sizeBytes: 1,
      contentSha256: "e".repeat(64),
      createdAt,
      content: new Uint8Array([8]),
    });

    const duplicateTemplate = {
      ...source.template,
      id: "template-version-duplicate",
    };
    const duplicateContent = new TextEncoder().encode(JSON.stringify(duplicateTemplate));
    const duplicateDigest = await cryptoFingerprint.sha256(duplicateContent);
    const duplicateEntry = {
      id: "template-version-duplicate-entry",
      entityId: duplicateTemplate.id,
      kind: "template-version",
      path: "templates/duplicate-template.json",
      mediaType: "application/json",
      schemaVersion: "template-version/0.1.0",
      content: duplicateContent,
    };
    const duplicateDescriptor = {
      id: duplicateEntry.id,
      entityId: duplicateEntry.entityId,
      kind: duplicateEntry.kind,
      path: duplicateEntry.path,
      mediaType: duplicateEntry.mediaType,
      schemaVersion: duplicateEntry.schemaVersion,
      sizeBytes: duplicateContent.byteLength,
      sha256: duplicateDigest,
    };
    const brokenPackage = {
      manifest: {
        ...source.pkg.manifest,
        entryCount: source.pkg.manifest.entryCount + 1,
        totalSizeBytes: source.pkg.manifest.totalSizeBytes + duplicateContent.byteLength,
        entries: [...source.pkg.manifest.entries, duplicateDescriptor].sort((a, b) => a.path.localeCompare(b.path)),
      },
      entries: [...source.pkg.entries, duplicateEntry].sort((a, b) => a.path.localeCompare(b.path)),
    };

    await assert.rejects(target.backupRestoreTarget.restoreAtomically(brokenPackage, "replace-existing"), StorageConflictError);
    assert.equal((await target.workspaces.getById(workspaceId)).name, "Must survive failed restore");
    assert.ok(await target.templateVersions.getVersion(workspaceId, "old.template", "1.0.0"));
    assert.equal(await target.templateVersions.getVersion(workspaceId, "invoice.standard", "1.0.0"), null);
    assert.deepEqual([...(await target.assets.getById("asset-old-rollback")).content], [8]);
    assert.equal(await target.assets.getById("asset-restore"), null);
  } finally {
    await target.close();
    await deleteDatabase(targetName);
    await deleteDatabase(source.name);
  }
});

test("migrates an existing version-1 workspace database to version 2 without losing data", async () => {
  const name = databaseName();
  const old = await new Promise((resolve, reject) => {
    const request = factory.open(name, 1);
    request.addEventListener("upgradeneeded", () => {
      for (const store of ["workspaces", "templateVersions", "records", "revisions", "assets"]) {
        request.result.createObjectStore(store, { keyPath: "id" });
      }
    });
    request.addEventListener("success", () => resolve(request.result), { once: true });
    request.addEventListener("error", () => reject(request.error), { once: true });
  });
  const workspace = { id: "workspace-v1", name: "Old workspace", status: "active",
    createdAt: "2026-12-24T00:00:00.000Z", updatedAt: "2026-12-24T00:00:00.000Z" };
  const transaction = old.transaction("workspaces", "readwrite");
  transaction.objectStore("workspaces").add(workspace);
  await new Promise((resolve, reject) => {
    transaction.addEventListener("complete", resolve, { once: true });
    transaction.addEventListener("error", () => reject(transaction.error), { once: true });
  });
  old.close();

  const upgraded = await new IndexedDbStorageAdapterFactory({ factory, databaseName: name }).open();
  assert.equal(upgraded.descriptor.schemaVersion, 2);
  assert.deepEqual(await upgraded.workspaces.getById(workspace.id), workspace);
  const draft = {
    id: "draft-after-migration", workspaceId: workspace.id, templateId: "custom.form",
    definition: { schemaVersion: "0.1.0", templateId: "custom.form", version: "1.0.0",
      defaultLocale: "en-US", supportedLocales: ["en-US"],
      fields: [{ id: "name", type: "text", label: { "en-US": "Name" } }] },
    createdAt: workspace.createdAt, updatedAt: workspace.updatedAt,
  };
  await upgraded.templateDrafts.save(draft);
  assert.deepEqual(await upgraded.templateDrafts.getById(draft.id), draft);
  await upgraded.close();
});

test("includes editable template drafts in workspace backup and restores them into a new workspace", async () => {
  const adapter = await createAdapter();
  const workspace = { id: "workspace-with-draft", name: "Draft workspace", status: "active",
    createdAt: "2026-12-24T00:00:00.000Z", updatedAt: "2026-12-24T00:00:00.000Z" };
  await adapter.workspaces.create(workspace);
  const draft = {
    id: "draft-backed-up", workspaceId: workspace.id, templateId: "custom.form",
    definition: { schemaVersion: "0.1.0", templateId: "custom.form", version: "1.0.0",
      defaultLocale: "en-US", supportedLocales: ["en-US"],
      fields: [{ id: "name", type: "text", label: { "en-US": "Name" } }] },
    createdAt: workspace.createdAt, updatedAt: workspace.updatedAt,
  };
  await adapter.templateDrafts.save(draft);
  const fingerprint = {
    sha256: async (bytes) => {
      const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
      return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    },
  };
  const snapshot = await adapter.backupSnapshots.createSnapshot(workspace.id);
  const pkg = await createBackupPackage(snapshot, {
    backupId: "draft-backup", createdAt: "2026-12-25T00:00:00.000Z", sourceAppVersion: "0.1.0",
  }, fingerprint);
  assert.equal(pkg.manifest.entries.some((entry) => entry.kind === "template-draft"), true);
  const codec = new ZipStoreBackupPackageCodec(fingerprint, DEFAULT_BACKUP_ZIP_LIMITS);
  const restoredPackage = await codec.decode(await codec.encode(pkg));
  const result = await adapter.backupRestoreTarget.restoreAtomically(restoredPackage, "new-workspace");
  const restoredDrafts = await adapter.templateDrafts.listByWorkspace(result.workspaceId);
  assert.equal(restoredDrafts.length, 1);
  assert.equal(restoredDrafts[0].templateId, draft.templateId);
  assert.notEqual(restoredDrafts[0].id, draft.id);
  assert.equal(restoredDrafts[0].workspaceId, result.workspaceId);
  await adapter.close();
});
