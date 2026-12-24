import assert from "node:assert/strict";
import test from "node:test";
import {
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipWriter,
} from "@zip.js/zip.js";
import { ZipBackupPackageCodec } from "../src/core/backup/zip-codec.ts";
import { BackupLimitExceededError, BackupValidationError } from "../src/core/backup/errors.ts";

const payload = new TextEncoder().encode('{"workspace":"sample","note":"سلام"}');
const digest = "a".repeat(64);
const descriptor = {
  id: "workspace-1",
  kind: "workspace",
  path: "workspace/workspace.json",
  mediaType: "application/json",
  sizeBytes: payload.byteLength,
  sha256: digest,
};
const manifest = {
  formatVersion: "0.1.0",
  backupId: "backup-1",
  workspaceId: "workspace-1",
  workspaceName: "Local",
  createdAt: "2026-12-24T00:00:00.000Z",
  sourceAppVersion: "0.1.0",
  sourceStorageSchemaVersion: 1,
  entryCount: 1,
  totalSizeBytes: payload.byteLength,
  entries: [descriptor],
};
const backup = { manifest, entries: [{ ...descriptor, content: payload }] };
const limits = {
  maxArchiveBytes: 1024 * 1024,
  maxManifestBytes: 16 * 1024,
  maxEntryBytes: 64 * 1024,
  maxTotalBytes: 128 * 1024,
  maxEntries: 10,
  maxCompressionRatio: 1000,
};

async function buildZip(entries) {
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  for (const entry of entries) {
    await writer.add(entry.name, new Uint8ArrayReader(entry.content), entry.options ?? {});
  }
  return writer.close();
}

function findSignature(bytes, signature, from = 0) {
  for (let i = from; i <= bytes.length - 4; i += 1) {
    if (bytes[i] === (signature & 0xff)
      && bytes[i + 1] === ((signature >>> 8) & 0xff)
      && bytes[i + 2] === ((signature >>> 16) & 0xff)
      && bytes[i + 3] === ((signature >>> 24) & 0xff)) return i;
  }
  return -1;
}

test("round-trips manifest and binary payloads through ZIP", async () => {
  const codec = new ZipBackupPackageCodec(limits);
  const archive = await codec.encode(backup);
  const restored = await codec.decode(archive);
  assert.deepEqual(restored.manifest, manifest);
  assert.deepEqual(restored.entries[0].content, payload);
});

test("rejects archives with unsafe or colliding paths", async () => {
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
  const traversal = await buildZip([
    { name: "manifest.json", content: manifestBytes },
    { name: "../escape.json", content: payload },
  ]);
  await assert.rejects(new ZipBackupPackageCodec(limits).decode(traversal), BackupValidationError);

  const collisionManifest = {
    ...manifest,
    entryCount: 2,
    totalSizeBytes: payload.byteLength * 2,
    entries: [
      { ...descriptor, path: "assets/Logo.png" },
      { ...descriptor, id: "asset-2", path: "assets/logo.png" },
    ],
  };
  const collisionArchive = await buildZip([
    { name: "manifest.json", content: new TextEncoder().encode(JSON.stringify(collisionManifest)) },
    { name: "assets/Logo.png", content: payload },
    { name: "assets/logo.png", content: payload },
  ]);
  await assert.rejects(new ZipBackupPackageCodec(limits).decode(collisionArchive), BackupValidationError);
});

test("rejects symlink entries", async () => {
  const archive = await buildZip([
    { name: "manifest.json", content: new TextEncoder().encode(JSON.stringify(manifest)) },
    { name: "workspace/workspace.json", content: payload, options: { unixMode: 0o120777 } },
  ]);
  await assert.rejects(new ZipBackupPackageCodec(limits).decode(archive), BackupValidationError);
});

test("rejects declared decompression sizes above configured limits before extraction", async () => {
  const archive = await buildZip([
    { name: "manifest.json", content: new TextEncoder().encode(JSON.stringify(manifest)) },
    { name: "workspace/workspace.json", content: payload },
  ]);
  const local = findSignature(archive, 0x04034b50);
  const central = findSignature(archive, 0x02014b50);
  assert.notEqual(local, -1);
  assert.notEqual(central, -1);
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  view.setUint32(local + 22, 256 * 1024, true);
  view.setUint32(central + 24, 256 * 1024, true);
  await assert.rejects(new ZipBackupPackageCodec(limits).decode(archive), BackupLimitExceededError);
});

test("rejects CRC32 corruption even when local and central headers agree", async () => {
  const archive = await buildZip([
    { name: "manifest.json", content: new TextEncoder().encode(JSON.stringify(manifest)) },
    { name: "workspace/workspace.json", content: payload },
  ]);
  const local = findSignature(archive, 0x04034b50);
  const central = findSignature(archive, 0x02014b50);
  assert.notEqual(local, -1);
  assert.notEqual(central, -1);
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  view.setUint32(local + 14, 0x12345678, true);
  view.setUint32(central + 16, 0x12345678, true);
  await assert.rejects(new ZipBackupPackageCodec(limits).decode(archive));
});

test("rejects an archive that exceeds the compressed input limit", async () => {
  const codec = new ZipBackupPackageCodec({ ...limits, maxArchiveBytes: 8 });
  await assert.rejects(codec.decode(new Uint8Array(9)), BackupLimitExceededError);
});
