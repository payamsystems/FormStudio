import assert from "node:assert/strict";
import test from "node:test";
import {
  BackupArchiveFormatError,
  BackupLimitExceededError,
  ZipStoreBackupPackageCodec,
  crc32,
} from "../src/core/backup/index.ts";

const bytes = new Uint8Array([1, 2, 3, 4]);
const fingerprint = {
  sha256: async (content) => [...content].map((n) => n.toString(16).padStart(2, "0")).join("").padEnd(64, "0").slice(0, 64),
};
const limits = {
  maxEntryBytes: 1024,
  maxTotalBytes: 4096,
  maxEntries: 10,
  maxArchiveBytes: 8192,
  maxManifestBytes: 2048,
};

function packageValue() {
  const entry = {
    id: "workspace-1",
    entityId: "workspace-1",
    kind: "workspace",
    path: "workspace/workspace.json",
    mediaType: "application/json",
    content: bytes,
  };
  return {
    manifest: {
      formatVersion: "0.1.0",
      backupId: "backup-1",
      workspaceId: "workspace-1",
      workspaceName: "Local",
      createdAt: "2026-12-24T00:00:00.000Z",
      sourceAppVersion: "0.1.0",
      sourceStorageSchemaVersion: 1,
      entryCount: 1,
      totalSizeBytes: 4,
      entries: [{
        id: entry.id,
        entityId: entry.entityId,
        kind: entry.kind,
        path: entry.path,
        mediaType: entry.mediaType,
        sizeBytes: 4,
        sha256: "0102030400000000000000000000000000000000000000000000000000000000",
      }],
    },
    entries: [entry],
  };
}

function codec(overrides = {}) {
  return new ZipStoreBackupPackageCodec(fingerprint, { ...limits, ...overrides });
}

function u16(bytesValue, offset) {
  return new DataView(bytesValue.buffer, bytesValue.byteOffset, bytesValue.byteLength).getUint16(offset, true);
}

function u32(bytesValue, offset) {
  return new DataView(bytesValue.buffer, bytesValue.byteOffset, bytesValue.byteLength).getUint32(offset, true);
}

function setU16(bytesValue, offset, value) {
  new DataView(bytesValue.buffer, bytesValue.byteOffset, bytesValue.byteLength).setUint16(offset, value, true);
}

function patchEntryName(input, from, to) {
  assert.equal(from.length, to.length);
  const result = input.slice();
  const view = new DataView(result.buffer, result.byteOffset, result.byteLength);
  const endOffset = result.length - 22;
  const count = u16(result, endOffset + 10);
  let central = u32(result, endOffset + 16);
  let changed = false;
  for (let index = 0; index < count; index += 1) {
    const nameLength = u16(result, central + 28);
    const localOffset = u32(result, central + 42);
    const centralNameOffset = central + 46;
    const centralName = new TextDecoder().decode(result.subarray(centralNameOffset, centralNameOffset + nameLength));
    if (centralName === from) {
      result.set(new TextEncoder().encode(to), centralNameOffset);
      const localNameLength = u16(result, localOffset + 26);
      assert.equal(localNameLength, to.length);
      result.set(new TextEncoder().encode(to), localOffset + 30);
      changed = true;
    }
    central += 46 + nameLength;
  }
  assert.ok(changed);
  return result;
}

function payloadDataOffset(zip) {
  const manifestNameLength = u16(zip, 26);
  const manifestSize = u32(zip, 18);
  const localOffset = 30 + manifestNameLength + manifestSize;
  const nameLength = u16(zip, localOffset + 26);
  return localOffset + 30 + nameLength;
}

test("CRC-32 matches the standard check vector", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("encodes and decodes a byte-exact Store-only ZIP package", async () => {
  const original = packageValue();
  const encoded = await codec().encode(original);
  const decoded = await codec().decode(encoded);
  assert.deepEqual(decoded.manifest, original.manifest);
  assert.deepEqual([...decoded.entries[0].content], [...bytes]);
  assert.equal(u16(encoded, 8), 0);
  assert.equal(u16(encoded, 10), 0);
});

test("produces stable bytes when manifest object keys are supplied in a different order", async () => {
  const original = packageValue();
  const shuffled = {
    manifest: {
      entries: original.manifest.entries,
      totalSizeBytes: 4,
      entryCount: 1,
      sourceStorageSchemaVersion: 1,
      sourceAppVersion: "0.1.0",
      createdAt: "2026-12-24T00:00:00.000Z",
      workspaceName: "Local",
      workspaceId: "workspace-1",
      backupId: "backup-1",
      formatVersion: "0.1.0",
    },
    entries: [...original.entries],
  };
  assert.deepEqual([...(await codec().encode(original))], [...(await codec().encode(shuffled))]);
});

test("rejects payload corruption through ZIP CRC-32 verification", async () => {
  const encoded = await codec().encode(packageValue());
  const corrupted = encoded.slice();
  corrupted[payloadDataOffset(corrupted)] ^= 0x01;
  await assert.rejects(codec().decode(corrupted), BackupArchiveFormatError);
});

test("rejects deflate, encrypted, metadata-bearing and filesystem-attribute entries", async () => {
  const encoded = await codec().encode(packageValue());
  const deflated = encoded.slice();
  const localNameLength = u16(deflated, 26);
  const payloadLocalOffset = 30 + localNameLength + u32(deflated, 18);
  setU16(deflated, payloadLocalOffset + 8, 8);
  await assert.rejects(codec().decode(deflated), BackupArchiveFormatError);

  const encrypted = encoded.slice();
  setU16(encrypted, 6, 1);
  await assert.rejects(codec().decode(encrypted), BackupArchiveFormatError);

  const extra = encoded.slice();
  const centralOffset = u32(extra, extra.length - 6);
  setU16(extra, centralOffset + 30, 1);
  await assert.rejects(codec().decode(extra), BackupArchiveFormatError);

  const symlink = encoded.slice();
  const centralStart = u32(symlink, symlink.length - 6);
  const secondCentral = centralStart + 46 + u16(symlink, centralStart + 28);
  new DataView(symlink.buffer).setUint32(secondCentral + 38, 0xa1ff0000, true);
  await assert.rejects(codec().decode(symlink), BackupArchiveFormatError);
});

test("rejects traversal paths and duplicate archive entry names", async () => {
  const encoded = await codec().encode(packageValue());
  const traversal = patchEntryName(encoded, "workspace/workspace.json", "workspace/../secret.json");
  await assert.rejects(codec().decode(traversal), BackupArchiveFormatError);

  const twoEntries = packageValue();
  const second = {
    id: "record-1",
    entityId: "record-1",
    kind: "record",
    path: "records/record-data.json",
    mediaType: "application/json",
    content: bytes,
  };
  twoEntries.entries.push(second);
  twoEntries.manifest.entryCount = 2;
  twoEntries.manifest.totalSizeBytes = 8;
  twoEntries.manifest.entries.push({
    id: second.id,
    entityId: second.entityId,
    kind: second.kind,
    path: second.path,
    mediaType: second.mediaType,
    sizeBytes: 4,
    sha256: "0102030400000000000000000000000000000000000000000000000000000000",
  });
  const validTwo = await codec().encode(twoEntries);
  const duplicate = patchEntryName(validTwo, "records/record-data.json", "workspace/workspace.json");
  await assert.rejects(codec().decode(duplicate), BackupArchiveFormatError);
});

test("rejects truncated archives, trailing data and invalid central-directory boundaries", async () => {
  const encoded = await codec().encode(packageValue());
  await assert.rejects(codec().decode(encoded.slice(0, -1)), BackupArchiveFormatError);
  const trailing = new Uint8Array(encoded.length + 1);
  trailing.set(encoded);
  await assert.rejects(codec().decode(trailing), BackupArchiveFormatError);
  const badBoundary = encoded.slice();
  new DataView(badBoundary.buffer).setUint32(badBoundary.length - 6, 0xfffffff0, true);
  await assert.rejects(codec().decode(badBoundary), BackupArchiveFormatError);
});

test("enforces archive, manifest and entry limits before decoding payloads", async () => {
  const encoded = await codec().encode(packageValue());
  await assert.rejects(codec({ maxArchiveBytes: encoded.length - 1 }).decode(encoded), BackupLimitExceededError);
  await assert.rejects(codec({ maxManifestBytes: 1 }).decode(encoded), BackupLimitExceededError);
  await assert.rejects(codec({ maxEntryBytes: 3 }).decode(encoded), BackupLimitExceededError);
  await assert.rejects(codec({ maxTotalBytes: 3 }).decode(encoded), BackupLimitExceededError);
  assert.throws(() => codec({ maxEntries: 0 }), BackupLimitExceededError);
});

test("rejects malformed manifests and payloads not declared by the manifest", async () => {
  const encoded = await codec().encode(packageValue());
  const brokenManifest = encoded.slice();
  const nameLength = u16(brokenManifest, 26);
  const dataOffset = 30 + nameLength;
  brokenManifest[dataOffset] = 0xff;
  await assert.rejects(codec().decode(brokenManifest), BackupArchiveFormatError);

  const undeclared = packageValue();
  undeclared.entries[0].path = "assets/extra.bin";
  await assert.rejects(codec().encode(undeclared), Error);
});
