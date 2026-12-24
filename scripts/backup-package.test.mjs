import assert from "node:assert/strict";
import test from "node:test";
import { validateBackupPackage } from "../src/core/backup/validate-package.ts";
import { BackupLimitExceededError, BackupValidationError } from "../src/core/backup/errors.ts";

const bytes = new Uint8Array([1, 2, 3, 4]);
const fingerprint = { sha256: async (content) => [...content].map((n) => n.toString(16).padStart(2, "0")).join("").padEnd(64, "0").slice(0, 64) };
const limits = { maxEntryBytes: 1024, maxTotalBytes: 4096, maxEntries: 10 };

function pkg(overrides = {}) {
  const entry = { id: "workspace-1", entityId: "workspace-1", kind: "workspace", path: "workspace/workspace.json",
    mediaType: "application/json", content: bytes };
  const sha256 = "0102030400000000000000000000000000000000000000000000000000000000";
  return {
    manifest: {
      formatVersion: "0.1.0", backupId: "backup-1", workspaceId: "workspace-1",
      workspaceName: "Local", createdAt: "2026-12-24T00:00:00.000Z",
      sourceAppVersion: "0.1.0", sourceStorageSchemaVersion: 1,
      entryCount: 1, totalSizeBytes: 4,
      entries: [{ id: entry.id, entityId: entry.entityId, kind: entry.kind, path: entry.path, mediaType: entry.mediaType, sizeBytes: 4, sha256 }],
    },
    entries: [entry],
    ...overrides,
  };
}

test("accepts a complete package with matching manifest, bytes and digest", async () => {
  await assert.doesNotReject(validateBackupPackage(pkg(), fingerprint, limits));
});

test("rejects path traversal and duplicate entry paths", async () => {
  const value = pkg();
  value.manifest.entries[0].path = "workspace/../secrets";
  value.entries[0].path = "workspace/../secrets";
  await assert.rejects(validateBackupPackage(value, fingerprint, limits), BackupValidationError);
  const duplicate = pkg();
  duplicate.manifest.entries.push({ ...duplicate.manifest.entries[0], id: "duplicate" });
  duplicate.entries.push({ ...duplicate.entries[0], id: "duplicate" });
  duplicate.manifest.entryCount = 2;
  duplicate.manifest.totalSizeBytes = 8;
  await assert.rejects(validateBackupPackage(duplicate, fingerprint, limits), BackupValidationError);
});

test("rejects mismatched sizes, digests and undeclared payloads", async () => {
  const badSize = pkg();
  badSize.manifest.entries[0].sizeBytes = 5;
  await assert.rejects(validateBackupPackage(badSize, fingerprint, limits), BackupValidationError);
  const badDigest = pkg();
  badDigest.manifest.entries[0].sha256 = "f".repeat(64);
  await assert.rejects(validateBackupPackage(badDigest, fingerprint, limits), BackupValidationError);
  const extra = pkg();
  extra.entries.push({ ...extra.entries[0], id: "extra", path: "extra.json" });
  await assert.rejects(validateBackupPackage(extra, fingerprint, limits), BackupValidationError);
});

test("enforces entry, total-size and count limits", async () => {
  await assert.rejects(validateBackupPackage(pkg(), fingerprint, { ...limits, maxEntryBytes: 3 }), BackupLimitExceededError);
  await assert.rejects(validateBackupPackage(pkg(), fingerprint, { ...limits, maxTotalBytes: 3 }), BackupLimitExceededError);
  await assert.rejects(validateBackupPackage(pkg(), fingerprint, { ...limits, maxEntries: 0 }), BackupLimitExceededError);
});

test("rejects unsupported manifest versions and inconsistent counts", async () => {
  const unsupported = pkg();
  unsupported.manifest.formatVersion = "2.0.0";
  await assert.rejects(validateBackupPackage(unsupported, fingerprint, limits), BackupValidationError);
  const badCount = pkg();
  badCount.manifest.entryCount = 2;
  await assert.rejects(validateBackupPackage(badCount, fingerprint, limits), BackupValidationError);
});
