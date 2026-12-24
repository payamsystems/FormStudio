import {
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
  ZipWriter,
} from "@zip.js/zip.js";
import type { BackupPackage, BackupPackageCodec, BackupPackageLimits } from "./types.ts";
import { validateBackupPackage } from "./validate-package.ts";
import { BackupLimitExceededError, BackupValidationError } from "./errors.ts";

const MANIFEST_PATH = "manifest.json";
const MAX_MANIFEST_BYTES = 1024 * 1024;

export interface BackupZipCodecOptions {
  readonly limits: BackupPackageLimits;
  readonly maxArchiveBytes: number;
  readonly fingerprint: { sha256(content: Uint8Array): Promise<string> };
}

function assertSafeArchivePath(path: string): void {
  if (
    path.length === 0 ||
    path.startsWith("/") ||
    path.includes("\\") ||
    path.includes("\0") ||
    path.split("/").some((part) => part.length === 0 || part === "." || part === "..") ||
    path.split("/").some((part) => /[. ]$/.test(part) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(part)) ||
    path.includes(":")
  ) {
    throw new BackupValidationError([{ path: "/archive/path", message: "Archive entry path is not safe for the supported cross-platform profile." }]);
  }
}

function normalizedCollisionKey(path: string): string {
  return path.normalize("NFC").toLowerCase();
}

/**
 * FormStudio ZIP profile 0.1.0:
 * - ZIP64-capable single-disk archive.
 * - UTF-8 filenames; ASCII-only normalized package paths.
 * - STORE (method 0) only; no compression, encryption, symlinks or directory entries.
 * - One manifest.json at archive root; no undeclared entries.
 * - Strict central-directory/local-header agreement and CRC-32 verification.
 */
export class ZipBackupPackageCodec implements BackupPackageCodec {
  constructor(private readonly options: BackupZipCodecOptions) {}

  async encode(pkg: BackupPackage): Promise<Uint8Array> {
    await validateBackupPackage(pkg, this.options.fingerprint, this.options.limits);
    if (pkg.entries.length > this.options.limits.maxEntries) {
      throw new BackupLimitExceededError("Backup contains more entries than the configured limit.");
    }

    const names = new Set<string>([normalizedCollisionKey(MANIFEST_PATH)]);
    for (const entry of pkg.entries) {
      assertSafeArchivePath(entry.path);
      const key = normalizedCollisionKey(entry.path);
      if (names.has(key)) {
        throw new BackupValidationError([{ path: entry.path, message: "Archive entry path collides with another path." }]);
      }
      names.add(key);
    }

    const manifestBytes = new TextEncoder().encode(JSON.stringify(pkg.manifest));
    if (manifestBytes.byteLength > MAX_MANIFEST_BYTES) {
      throw new BackupLimitExceededError("Backup manifest exceeds the configured manifest-size limit.");
    }

    const writer = new ZipWriter(new Uint8ArrayWriter(), {
      level: 0,
      zip64: true,
      useWebWorkers: false,
      useCompressionStream: false,
    });
    await writer.add(MANIFEST_PATH, new Uint8ArrayReader(manifestBytes), {
      level: 0,
      zip64: true,
    });
    for (const entry of pkg.entries) {
      await writer.add(entry.path, new Uint8ArrayReader(entry.content), {
        level: 0,
        zip64: true,
      });
    }
    const archive = await writer.close();
    if (archive.byteLength > this.options.maxArchiveBytes) {
      throw new BackupLimitExceededError("Encoded archive exceeds the configured archive-size limit.");
    }
    return archive;
  }

  async decode(bytes: Uint8Array): Promise<BackupPackage> {
    if (bytes.byteLength > this.options.maxArchiveBytes) {
      throw new BackupLimitExceededError("Archive exceeds the configured archive-size limit.");
    }
    const reader = new ZipReader(new Uint8ArrayReader(bytes), {
      useWebWorkers: false,
      strictness: "strict",
    });
    try {
      const entries = await reader.getEntries({
        strictness: "strict",
        filenameValidation: "strict",
        checkAmbiguity: true,
      });
      if (entries.length < 2 || entries.length > this.options.limits.maxEntries + 1) {
        throw new BackupLimitExceededError("Archive entry count is outside the configured limits.");
      }

      const byName = new Map<string, (typeof entries)[number]>();
      const collisionKeys = new Set<string>();
      let declaredTotal = 0;
      for (const entry of entries) {
        assertSafeArchivePath(entry.filename);
        const key = normalizedCollisionKey(entry.filename);
        if (collisionKeys.has(key)) {
          throw new BackupValidationError([{ path: entry.filename, message: "Duplicate or cross-platform-colliding archive path." }]);
        }
        collisionKeys.add(key);
        if (entry.directory || entry.symlink || entry.executable || entry.encrypted) {
          throw new BackupValidationError([{ path: entry.filename, message: "Directories, symlinks, executable entries and encrypted entries are not supported." }]);
        }
        if (entry.compressionMethod !== 0) {
          throw new BackupValidationError([{ path: entry.filename, message: "Only uncompressed ZIP STORE entries are accepted in profile 0.1.0." }]);
        }
        if (!Number.isSafeInteger(entry.uncompressedSize) || entry.uncompressedSize < 0) {
          throw new BackupValidationError([{ path: entry.filename, message: "Archive entry has an invalid uncompressed size." }]);
        }
        const limit = entry.filename === MANIFEST_PATH ? MAX_MANIFEST_BYTES : this.options.limits.maxEntryBytes;
        if (entry.uncompressedSize > limit) {
          throw new BackupLimitExceededError(`Archive entry ${entry.filename} exceeds its configured size limit.`);
        }
        declaredTotal += entry.uncompressedSize;
        if (declaredTotal > this.options.limits.maxTotalBytes + MAX_MANIFEST_BYTES) {
          throw new BackupLimitExceededError("Archive exceeds the configured total uncompressed-size limit.");
        }
        byName.set(entry.filename, entry);
      }

      const manifestEntry = byName.get(MANIFEST_PATH);
      if (!manifestEntry || !("getData" in manifestEntry)) {
        throw new BackupValidationError([{ path: "/manifest.json", message: "Archive manifest is missing." }]);
      }
      const manifestBytes = await manifestEntry.getData(new Uint8ArrayWriter(), {
        checkCrc32: true,
        checkOverlappingEntry: true,
      });
      let manifest: BackupPackage["manifest"];
      try {
        manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(manifestBytes)) as BackupPackage["manifest"];
      } catch {
        throw new BackupValidationError([{ path: "/manifest.json", message: "Archive manifest is not valid UTF-8 JSON." }]);
      }

      if (!manifest || !Array.isArray(manifest.entries) || manifest.entries.length > this.options.limits.maxEntries) {
        throw new BackupValidationError([{ path: "/manifest.json/entries", message: "Manifest entries are missing or exceed the configured limit." }]);
      }

      const payloadEntries: BackupPackage["entries"][number][] = [];
      for (const descriptor of manifest.entries) {
        const archiveEntry = byName.get(descriptor.path);
        if (!archiveEntry || !("getData" in archiveEntry)) continue;
        const content = await archiveEntry.getData(new Uint8ArrayWriter(), {
          checkCrc32: true,
          checkOverlappingEntry: true,
        });
        payloadEntries.push({
          id: descriptor.id,
          kind: descriptor.kind,
          path: descriptor.path,
          mediaType: descriptor.mediaType,
          ...(descriptor.schemaVersion ? { schemaVersion: descriptor.schemaVersion } : {}),
          content,
        });
      }

      const expectedNames = new Set([MANIFEST_PATH, ...manifest.entries.map((entry) => entry.path)]);
      for (const name of byName.keys()) {
        if (!expectedNames.has(name)) {
          throw new BackupValidationError([{ path: name, message: "Archive contains an undeclared entry." }]);
        }
      }

      const pkg: BackupPackage = { manifest, entries: payloadEntries };
      await validateBackupPackage(pkg, this.options.fingerprint, this.options.limits);
      return pkg;
    } finally {
      await reader.close();
    }
  }
}
