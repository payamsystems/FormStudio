import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { ZipBackupPackageCodec } from "../src/core/backup/zip-codec.ts";
import { BackupLimitExceededError, BackupValidationError } from "../src/core/backup/errors.ts";

const fingerprint = { sha256: async (bytes) => createHash("sha256").update(bytes).digest("hex") };
const limits = { maxEntryBytes: 1024, maxTotalBytes: 4096, maxEntries: 10 };
const codec = new ZipBackupPackageCodec({ limits, maxArchiveBytes: 1024 * 1024, fingerprint });

function packageFixture() {
  const content = new TextEncoder().encode("FormStudio workspace fixture");
  const asset = new Uint8Array([0, 1, 2, 255, 0, 128]);
  const entries = [
    { id: "workspace-1", kind: "workspace", path: "workspace/workspace.json", mediaType: "application/json", content },
    { id: "asset-1", kind: "asset", path: "assets/logo.bin", mediaType: "application/octet-stream", content: asset },
  ];
  const descriptors = entries.map((entry) => ({
    id: entry.id, kind: entry.kind, path: entry.path, mediaType: entry.mediaType,
    sizeBytes: entry.content.byteLength,
    sha256: createHash("sha256").update(entry.content).digest("hex"),
  }));
  return {
    manifest: {
      formatVersion: "0.1.0", backupId: "backup-1", workspaceId: "workspace-1",
      workspaceName: "Local", createdAt: "2026-12-25T00:00:00.000Z",
      sourceAppVersion: "0.1.0", sourceStorageSchemaVersion: 1,
      entryCount: descriptors.length,
      totalSizeBytes: entries.reduce((sum, entry) => sum + entry.content.byteLength, 0),
      entries: descriptors,
    },
    entries,
  };
}

test("round-trips the manifest and exact binary payload bytes through ZIP STORE", async () => {
  const original = packageFixture();
  const archive = await codec.encode(original);
  const restored = await codec.decode(archive);
  assert.deepEqual(restored.manifest, original.manifest);
  assert.equal(restored.entries.length, 2);
  assert.deepEqual([...restored.entries[1].content], [...original.entries[1].content]);
});

test("rejects archives above the configured compressed file size", async () => {
  const small = new ZipBackupPackageCodec({ limits, maxArchiveBytes: 10, fingerprint });
  await assert.rejects(small.encode(packageFixture()), BackupLimitExceededError);
  await assert.rejects(small.decode(new Uint8Array(11)), BackupLimitExceededError);
});

test("rejects non-ZIP and truncated input safely", async () => {
  await assert.rejects(codec.decode(new Uint8Array([1, 2, 3, 4])));
});

test("rejects manifest path collisions and traversal before writing", async () => {
  const value = packageFixture();
  value.entries[0].path = "manifest.json";
  value.manifest.entries[0].path = "manifest.json";
  await assert.rejects(codec.encode(value), BackupValidationError);
  const traversal = packageFixture();
  traversal.entries[0].path = "workspace/../escape";
  traversal.manifest.entries[0].path = "workspace/../escape";
  await assert.rejects(codec.encode(traversal), BackupValidationError);
});
