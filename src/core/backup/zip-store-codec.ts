import type { BackupFingerprint, BackupPackage, BackupPackageCodec, BackupPackageLimits, BackupPayloadEntry, BackupManifest } from "./types.ts";
import { BackupArchiveFormatError, BackupLimitExceededError, BackupValidationError } from "./errors.ts";
import { validateBackupPackage } from "./validate-package.ts";

export interface BackupZipLimits extends BackupPackageLimits {
  readonly maxArchiveBytes: number;
  readonly maxManifestBytes: number;
}

export const DEFAULT_BACKUP_ZIP_LIMITS: BackupZipLimits = Object.freeze({
  maxEntryBytes: 64 * 1024 * 1024,
  maxTotalBytes: 256 * 1024 * 1024,
  maxEntries: 10_000,
  maxArchiveBytes: 300 * 1024 * 1024,
  maxManifestBytes: 4 * 1024 * 1024,
});

interface ZipEntry {
  readonly name: string;
  readonly nameBytes: Uint8Array;
  readonly content: Uint8Array;
  readonly crc: number;
  readonly localOffset: number;
}

interface CentralEntry {
  readonly name: string;
  readonly nameBytes: Uint8Array;
  readonly crc: number;
  readonly size: number;
  readonly localOffset: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const MANIFEST_PATH = "manifest.json";
const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const DOS_DATE_1980_01_01 = 0x0021;
const CRC_TABLE = new Uint32Array(256);

for (let i = 0; i < 256; i += 1) {
  let value = i;
  for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  CRC_TABLE[i] = value >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let value = 0xffffffff;
  for (const byte of bytes) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function fail(message: string): never {
  throw new BackupArchiveFormatError(message);
}

function safePayloadPath(path: string): boolean {
  if (path === MANIFEST_PATH || path.length === 0 || path.length > 512) return false;
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/u.test(path)) return false;
  return !path.split("/").some((part) => part.length === 0 || part === "." || part === "..");
}

function validateZipLimits(limits: BackupZipLimits): void {
  const values = [limits.maxEntryBytes, limits.maxTotalBytes, limits.maxEntries, limits.maxArchiveBytes, limits.maxManifestBytes];
  if (!values.every((value) => Number.isSafeInteger(value) && value > 0)) {
    throw new BackupLimitExceededError("Backup ZIP limits must be positive safe integers.");
  }
  if (limits.maxEntries > 65_534 || limits.maxArchiveBytes > 0xffff_ffff) {
    throw new BackupLimitExceededError("Backup ZIP limits exceed the non-ZIP64 format profile.");
  }
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function requireRange(bytes: Uint8Array, offset: number, length: number, label: string): void {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > bytes.byteLength) {
    fail(`Truncated or out-of-range ZIP ${label}.`);
  }
}

function readU16(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function readU32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function writeU16(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value, true);
}

function writeU32(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value >>> 0, true);
}

function assertSafeArchiveName(name: string): void {
  if (name === MANIFEST_PATH) return;
  if (!safePayloadPath(name)) fail(`Unsafe or unsupported ZIP entry path: ${name}`);
}

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function canonicalJson(value: unknown): string {
  const normalize = (input: unknown): unknown => {
    if (input === null || typeof input === "string" || typeof input === "boolean") return input;
    if (typeof input === "number") {
      if (!Number.isFinite(input)) fail("Manifest contains a non-finite number.");
      return input;
    }
    if (Array.isArray(input)) return input.map(normalize);
    if (typeof input === "object") {
      const prototype = Object.getPrototypeOf(input);
      if (prototype !== Object.prototype && prototype !== null) fail("Manifest must contain only plain JSON objects.");
      const record = input as Record<string, unknown>;
      return Object.fromEntries(Object.keys(record).sort(compareAscii).map((key) => [key, normalize(record[key])]));
    }
    fail("Manifest contains a value that is not representable in JSON.");
  };
  const result = JSON.stringify(normalize(value));
  if (typeof result !== "string") fail("Manifest could not be serialized as JSON.");
  return result;
}

function createLocalHeader(entry: ZipEntry): Uint8Array {
  const header = new Uint8Array(30 + entry.nameBytes.length);
  const view = viewOf(header);
  writeU32(view, 0, LOCAL_SIGNATURE);
  writeU16(view, 4, 20);
  writeU16(view, 6, 0);
  writeU16(view, 8, 0);
  writeU16(view, 10, 0);
  writeU16(view, 12, DOS_DATE_1980_01_01);
  writeU32(view, 14, entry.crc);
  writeU32(view, 18, entry.content.byteLength);
  writeU32(view, 22, entry.content.byteLength);
  writeU16(view, 26, entry.nameBytes.length);
  writeU16(view, 28, 0);
  header.set(entry.nameBytes, 30);
  return header;
}

function createCentralHeader(entry: ZipEntry): Uint8Array {
  const header = new Uint8Array(46 + entry.nameBytes.length);
  const view = viewOf(header);
  writeU32(view, 0, CENTRAL_SIGNATURE);
  writeU16(view, 4, 20);
  writeU16(view, 6, 20);
  writeU16(view, 8, 0);
  writeU16(view, 10, 0);
  writeU16(view, 12, 0);
  writeU16(view, 14, DOS_DATE_1980_01_01);
  writeU32(view, 16, entry.crc);
  writeU32(view, 20, entry.content.byteLength);
  writeU32(view, 24, entry.content.byteLength);
  writeU16(view, 28, entry.nameBytes.length);
  writeU16(view, 30, 0);
  writeU16(view, 32, 0);
  writeU16(view, 34, 0);
  writeU16(view, 36, 0);
  writeU32(view, 38, 0);
  writeU32(view, 42, entry.localOffset);
  header.set(entry.nameBytes, 46);
  return header;
}

function parseCentralDirectory(bytes: Uint8Array, limits: BackupZipLimits): CentralEntry[] {
  if (bytes.byteLength > limits.maxArchiveBytes) throw new BackupLimitExceededError("Backup archive exceeds the configured archive-size limit.");
  if (bytes.byteLength < 22) fail("ZIP archive is shorter than the end-of-central-directory record.");

  const view = viewOf(bytes);
  const endOffset = bytes.byteLength - 22;
  requireRange(bytes, endOffset, 22, "end-of-central-directory record");
  if (readU32(view, endOffset) !== END_SIGNATURE) fail("ZIP comments, trailing data and non-canonical end records are not supported.");
  if (readU16(view, endOffset + 4) !== 0 || readU16(view, endOffset + 6) !== 0) fail("Multi-disk ZIP archives are not supported.");
  const diskCount = readU16(view, endOffset + 8);
  const totalCount = readU16(view, endOffset + 10);
  if (diskCount !== totalCount) fail("Inconsistent ZIP entry counts.");
  if (totalCount < 1 || totalCount > limits.maxEntries + 1) {
    throw new BackupLimitExceededError("Backup archive contains too many entries.");
  }
  const centralSize = readU32(view, endOffset + 12);
  const centralOffset = readU32(view, endOffset + 16);
  if (readU16(view, endOffset + 20) !== 0) fail("ZIP archive comments are not supported.");
  if (centralOffset + centralSize !== endOffset) fail("ZIP central directory has an invalid boundary.");

  const entries: CentralEntry[] = [];
  const names = new Set<string>();
  let totalPayloadSize = 0;
  let cursor = centralOffset;
  for (let index = 0; index < totalCount; index += 1) {
    requireRange(bytes, cursor, 46, "central directory header");
    if (readU32(view, cursor) !== CENTRAL_SIGNATURE) fail("Invalid ZIP central directory signature.");
    const madeBy = readU16(view, cursor + 4);
    const needed = readU16(view, cursor + 6);
    const flags = readU16(view, cursor + 8);
    const method = readU16(view, cursor + 10);
    const time = readU16(view, cursor + 12);
    const date = readU16(view, cursor + 14);
    const crc = readU32(view, cursor + 16);
    const compressedSize = readU32(view, cursor + 20);
    const size = readU32(view, cursor + 24);
    const nameLength = readU16(view, cursor + 28);
    const extraLength = readU16(view, cursor + 30);
    const commentLength = readU16(view, cursor + 32);
    const diskStart = readU16(view, cursor + 34);
    const internalAttributes = readU16(view, cursor + 36);
    const externalAttributes = readU32(view, cursor + 38);
    const localOffset = readU32(view, cursor + 42);

    if (madeBy !== 20 || needed !== 20 || flags !== 0 || method !== 0) fail("Only version-20, unencrypted, uncompressed Store entries are supported.");
    if (time !== 0 || date !== DOS_DATE_1980_01_01) fail("ZIP timestamps must use the canonical 1980-01-01 value.");
    if (extraLength !== 0 || commentLength !== 0 || diskStart !== 0 || internalAttributes !== 0 || externalAttributes !== 0) {
      fail("ZIP extra fields, comments, multi-disk entries and filesystem attributes are not supported.");
    }
    if (compressedSize === 0xffff_ffff || size === 0xffff_ffff || localOffset === 0xffff_ffff) fail("ZIP64 entries are not supported.");
    if (compressedSize !== size) fail("Stored ZIP entries must have equal compressed and uncompressed sizes.");
    if (nameLength < 1 || nameLength > 512) fail("ZIP entry name length is invalid.");
    requireRange(bytes, cursor + 46, nameLength, "entry name");
    const nameBytes = bytes.slice(cursor + 46, cursor + 46 + nameLength);
    if (nameBytes.some((byte) => byte > 0x7f || byte === 0)) fail("ZIP entry names must be non-empty ASCII.");
    const name = String.fromCharCode(...nameBytes);
    assertSafeArchiveName(name);
    if (names.has(name)) fail(`Duplicate ZIP entry path: ${name}`);
    names.add(name);
    const maximum = name === MANIFEST_PATH ? limits.maxManifestBytes : limits.maxEntryBytes;
    if (size > maximum) throw new BackupLimitExceededError(`ZIP entry ${name} exceeds its configured size limit.`);
    if (name !== MANIFEST_PATH) {
      totalPayloadSize += size;
      if (totalPayloadSize > limits.maxTotalBytes) throw new BackupLimitExceededError("Backup payload exceeds the configured total-size limit.");
    }
    entries.push({ name, nameBytes, crc, size, localOffset });
    cursor += 46 + nameLength;
  }
  if (cursor !== centralOffset + centralSize) fail("ZIP central directory size does not match its entries.");
  if (entries[0]?.name !== MANIFEST_PATH || entries[0]?.localOffset !== 0) fail("manifest.json must be the first ZIP entry.");
  return entries;
}

function readAndVerifyLocalEntries(bytes: Uint8Array, entries: readonly CentralEntry[], centralOffset: number): Map<string, Uint8Array> {
  const view = viewOf(bytes);
  const ordered = [...entries].sort((a, b) => a.localOffset - b.localOffset);
  const contents = new Map<string, Uint8Array>();
  let expectedOffset = 0;

  for (const entry of ordered) {
    if (entry.localOffset !== expectedOffset) fail("ZIP local records overlap or contain unrecognized gaps.");
    requireRange(bytes, entry.localOffset, 30, "local file header");
    const offset = entry.localOffset;
    if (readU32(view, offset) !== LOCAL_SIGNATURE) fail("Invalid ZIP local file header signature.");
    const needed = readU16(view, offset + 4);
    const flags = readU16(view, offset + 6);
    const method = readU16(view, offset + 8);
    const time = readU16(view, offset + 10);
    const date = readU16(view, offset + 12);
    const crc = readU32(view, offset + 14);
    const compressedSize = readU32(view, offset + 18);
    const size = readU32(view, offset + 22);
    const nameLength = readU16(view, offset + 26);
    const extraLength = readU16(view, offset + 28);
    if (needed !== 20 || flags !== 0 || method !== 0 || time !== 0 || date !== DOS_DATE_1980_01_01) fail("Unsupported ZIP local header flags, method or timestamp.");
    if (extraLength !== 0 || nameLength !== entry.nameBytes.length) fail("ZIP local header metadata does not match the central directory.");
    if (crc !== entry.crc || compressedSize !== entry.size || size !== entry.size) fail("ZIP local and central directory sizes or CRC values differ.");
    requireRange(bytes, offset + 30, nameLength + entry.size, "local entry data");
    const localName = bytes.subarray(offset + 30, offset + 30 + nameLength);
    if (localName.some((byte, index) => byte !== entry.nameBytes[index])) fail("ZIP local and central entry names differ.");
    const dataStart = offset + 30 + nameLength;
    const dataEnd = dataStart + entry.size;
    if (dataEnd > centralOffset) fail("ZIP entry data overlaps the central directory.");
    const content = bytes.slice(dataStart, dataEnd);
    if (crc32(content) !== entry.crc) fail(`CRC-32 mismatch for ZIP entry ${entry.name}.`);
    contents.set(entry.name, content);
    expectedOffset = dataEnd;
  }

  if (expectedOffset !== centralOffset) fail("ZIP local records do not end at the central directory.");
  return contents;
}

export class ZipStoreBackupPackageCodec implements BackupPackageCodec {
  private readonly fingerprint: BackupFingerprint;
  private readonly limits: BackupZipLimits;

  constructor(fingerprint: BackupFingerprint, limits: BackupZipLimits) {
    this.fingerprint = fingerprint;
    this.limits = limits;
    validateZipLimits(limits);
  }

  async encode(pkg: BackupPackage): Promise<Uint8Array> {
    await validateBackupPackage(pkg, this.fingerprint, this.limits);
    const canonicalManifest = {
      ...pkg.manifest,
      ...(pkg.manifest.requiredFeatures === undefined ? {} : { requiredFeatures: [...pkg.manifest.requiredFeatures].sort(compareAscii) }),
      entries: [...pkg.manifest.entries].sort((left, right) => compareAscii(left.path, right.path)),
    };
    const manifestBytes = encoder.encode(canonicalJson(canonicalManifest));
    if (manifestBytes.byteLength > this.limits.maxManifestBytes) throw new BackupLimitExceededError("Backup manifest exceeds its configured size limit.");

    const payloads = [...pkg.entries].sort((a, b) => compareAscii(a.path, b.path));
    for (const entry of payloads) {
      if (!safePayloadPath(entry.path)) fail(`Unsafe or reserved backup payload path: ${entry.path}`);
      if (entry.content.byteLength > this.limits.maxEntryBytes) throw new BackupLimitExceededError(`Backup entry ${entry.path} exceeds its configured size limit.`);
    }

    const rawEntries = [{ name: MANIFEST_PATH, content: manifestBytes }, ...payloads.map((entry) => ({ name: entry.path, content: entry.content }))];
    if (rawEntries.length > this.limits.maxEntries + 1) throw new BackupLimitExceededError("Backup contains too many entries.");

    let offset = 0;
    const entries: ZipEntry[] = rawEntries.map(({ name, content }) => {
      const nameBytes = encoder.encode(name);
      if (nameBytes.byteLength > 512 || nameBytes.some((byte) => byte > 0x7f)) fail("Backup ZIP paths must be ASCII and no longer than 512 bytes.");
      const entry: ZipEntry = { name, nameBytes, content, crc: crc32(content), localOffset: offset };
      offset += 30 + nameBytes.byteLength + content.byteLength;
      return entry;
    });

    const centralOffset = offset;
    const centralHeaders = entries.map(createCentralHeader);
    const centralSize = centralHeaders.reduce((sum, header) => sum + header.byteLength, 0);
    const totalSize = centralOffset + centralSize + 22;
    if (totalSize > this.limits.maxArchiveBytes || totalSize > 0xffff_ffff) {
      throw new BackupLimitExceededError("Encoded backup archive exceeds the configured or non-ZIP64 size limit.");
    }

    const output = new Uint8Array(totalSize);
    let cursor = 0;
    for (const entry of entries) {
      const header = createLocalHeader(entry);
      output.set(header, cursor);
      cursor += header.byteLength;
      output.set(entry.content, cursor);
      cursor += entry.content.byteLength;
    }
    for (const header of centralHeaders) {
      output.set(header, cursor);
      cursor += header.byteLength;
    }

    const end = new Uint8Array(22);
    const endView = viewOf(end);
    writeU32(endView, 0, END_SIGNATURE);
    writeU16(endView, 4, 0);
    writeU16(endView, 6, 0);
    writeU16(endView, 8, entries.length);
    writeU16(endView, 10, entries.length);
    writeU32(endView, 12, centralSize);
    writeU32(endView, 16, centralOffset);
    writeU16(endView, 20, 0);
    output.set(end, cursor);
    return output;
  }

  async decode(bytes: Uint8Array): Promise<BackupPackage> {
    validateZipLimits(this.limits);
    const entries = parseCentralDirectory(bytes, this.limits);
    const endOffset = bytes.byteLength - 22;
    const centralOffset = readU32(viewOf(bytes), endOffset + 16);
    const contents = readAndVerifyLocalEntries(bytes, entries, centralOffset);
    const manifestBytes = contents.get(MANIFEST_PATH);
    if (!manifestBytes) fail("Backup manifest is missing.");

    let manifest: BackupManifest;
    try {
      manifest = JSON.parse(decoder.decode(manifestBytes)) as BackupManifest;
    } catch {
      throw new BackupValidationError([{ path: "/manifest.json", message: "Backup manifest is not valid UTF-8 JSON." }]);
    }
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest) || !Array.isArray(manifest.entries)
      || manifest.entries.some((entry) => !entry || typeof entry !== "object" || typeof entry.path !== "string")) {
      throw new BackupValidationError([{ path: "/manifest.json", message: "Backup manifest entries are missing or malformed." }]);
    }

    const descriptors = new Map(manifest.entries.map((entry) => [entry.path, entry] as const));
    const payloads: BackupPayloadEntry[] = [];
    for (const archiveEntry of entries.slice(1)) {
      const descriptor = descriptors.get(archiveEntry.name);
      const content = contents.get(archiveEntry.name);
      if (!descriptor || !content) {
        throw new BackupValidationError([{ path: "/entries", message: `ZIP payload is not declared in the manifest: ${archiveEntry.name}` }]);
      }
      payloads.push({
        id: descriptor.id,
        kind: descriptor.kind,
        path: descriptor.path,
        mediaType: descriptor.mediaType,
        ...(descriptor.fileName === undefined ? {} : { fileName: descriptor.fileName }),
        ...(descriptor.schemaVersion === undefined ? {} : { schemaVersion: descriptor.schemaVersion }),
        content,
      });
    }

    const result: BackupPackage = { manifest, entries: payloads };
    await validateBackupPackage(result, this.fingerprint, this.limits);
    return result;
  }
}
