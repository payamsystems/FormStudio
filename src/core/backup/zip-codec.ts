import {
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
  ZipWriter,
} from "@zip.js/zip.js";
import type { BackupPackage, BackupPackageCodec, BackupPackageLimits } from "./types.ts";
import { BackupLimitExceededError, BackupValidationError } from "./errors.ts";
import { validateBackupManifest } from "./validate-package.ts";

const MANIFEST_PATH = "manifest.json";
const MANIFEST_MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_COMPRESSION_METHODS = new Set([0, 8]);

export interface BackupArchiveLimits extends BackupPackageLimits {
  readonly maxArchiveBytes: number;
  readonly maxManifestBytes: number;
  readonly maxCompressionRatio: number;
}

export const DEFAULT_BACKUP_ARCHIVE_LIMITS: BackupArchiveLimits = Object.freeze({
  maxArchiveBytes: 256 * 1024 * 1024,
  maxManifestBytes: MANIFEST_MAX_BYTES,
  maxEntryBytes: 64 * 1024 * 1024,
  maxTotalBytes: 256 * 1024 * 1024,
  maxEntries: 10_000,
  maxCompressionRatio: 1_000,
});

function fail(path: string, message: string): never {
  throw new BackupValidationError([{ path, message }]);
}

function canonicalArchivePath(path: string): string {
  if (
    path.length === 0 ||
    path !== path.normalize("NFC") ||
    path.startsWith("/") ||
    path.includes("\\") ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/u.test(path)
  ) {
    return fail("/archive/path", "Archive entry path is not a normalized relative ASCII path.");
  }

  const segments = path.split("/");
  if (segments.some((segment) => segment.length === 0 || segment === "." || segment === ".." || segment.endsWith("."))) {
    return fail("/archive/path", "Archive entry path contains an unsafe path segment.");
  }

  if (segments.some((segment) => /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/iu.test(segment))) {
    return fail("/archive/path", "Archive entry path contains a reserved Windows device name.");
  }

  return path.toLowerCase();
}

function checkDeclaredEntrySize(
  path: string,
  compressedSize: number | undefined,
  uncompressedSize: number | undefined,
  maxBytes: number,
  maxCompressionRatio: number,
): void {
  if (
    !Number.isSafeInteger(compressedSize) ||
    !Number.isSafeInteger(uncompressedSize) ||
    compressedSize! < 0 ||
    uncompressedSize! < 0
  ) {
    fail(path, "ZIP entry must declare safe, non-negative compressed and uncompressed sizes.");
  }
  if (uncompressedSize! > maxBytes) {
    throw new BackupLimitExceededError(`ZIP entry ${path} exceeds the configured uncompressed size limit.`);
  }
  if (uncompressedSize! > 0 && compressedSize === 0) {
    fail(path, "Non-empty ZIP entry cannot have zero compressed bytes.");
  }
  if (compressedSize! > 0 && uncompressedSize! / compressedSize! > maxCompressionRatio) {
    throw new BackupLimitExceededError(`ZIP entry ${path} exceeds the configured compression-ratio limit.`);
  }
}

export class ZipBackupPackageCodec implements BackupPackageCodec {
  private readonly limits: BackupArchiveLimits;

  constructor(limits: BackupArchiveLimits = DEFAULT_BACKUP_ARCHIVE_LIMITS) {
    this.limits = limits;
  }

  async encode(pkg: BackupPackage): Promise<Uint8Array> {
    validateBackupManifest(pkg.manifest);
    if (pkg.entries.length !== pkg.manifest.entries.length || pkg.entries.length > this.limits.maxEntries) {
      fail("/entries", "Payload entry count does not match the manifest or exceeds the configured limit.");
    }

    const manifestBytes = new TextEncoder().encode(JSON.stringify(pkg.manifest));
    if (manifestBytes.byteLength > this.limits.maxManifestBytes) {
      throw new BackupLimitExceededError("Backup manifest exceeds the configured size limit.");
    }

    const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
    const archivePaths = new Set<string>([canonicalArchivePath(MANIFEST_PATH)]);
    const descriptorIds = new Set<string>();
    let totalSize = 0;

    await writer.add(MANIFEST_PATH, new Uint8ArrayReader(manifestBytes), { level: 6 });
    const descriptors = new Map(pkg.manifest.entries.map((entry) => [entry.path, entry]));

    for (const descriptor of pkg.manifest.entries) {
      if (descriptorIds.has(descriptor.id)) fail(`/entries/${descriptor.id}/id`, "Duplicate manifest entry ID.");
      descriptorIds.add(descriptor.id);
      canonicalArchivePath(descriptor.path);
    }

    for (const payload of [...pkg.entries].sort((a, b) => a.path.localeCompare(b.path))) {
      const canonical = canonicalArchivePath(payload.path);
      if (archivePaths.has(canonical)) fail(`/entries/${payload.id}/path`, "Duplicate or colliding archive path.");
      archivePaths.add(canonical);
      const descriptor = descriptors.get(payload.path);
      if (!descriptor || descriptor.id !== payload.id || descriptor.kind !== payload.kind || descriptor.mediaType !== payload.mediaType) {
        fail(`/entries/${payload.id}`, "Payload metadata does not match the manifest.");
      }
      if (!(payload.content instanceof Uint8Array) || payload.content.byteLength !== descriptor.sizeBytes) {
        fail(`/entries/${payload.id}/sizeBytes`, "Payload bytes do not match the manifest size.");
      }
      if (payload.content.byteLength > this.limits.maxEntryBytes) {
        throw new BackupLimitExceededError(`Entry ${payload.id} exceeds the configured size limit.`);
      }
      totalSize += payload.content.byteLength;
      if (totalSize > this.limits.maxTotalBytes) {
        throw new BackupLimitExceededError("Backup exceeds the configured total size limit.");
      }
      await writer.add(payload.path, new Uint8ArrayReader(payload.content), { level: 6 });
    }

    if (totalSize !== pkg.manifest.totalSizeBytes) {
      fail("/totalSizeBytes", "Manifest total size does not match payload bytes.");
    }
    const archive = await writer.close();
    if (archive.byteLength > this.limits.maxArchiveBytes) {
      throw new BackupLimitExceededError("Encoded ZIP archive exceeds the configured size limit.");
    }
    return archive;
  }

  async decode(bytes: Uint8Array): Promise<BackupPackage> {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
      fail("/archive", "Backup archive must be a non-empty byte array.");
    }
    if (bytes.byteLength > this.limits.maxArchiveBytes) {
      throw new BackupLimitExceededError("ZIP archive exceeds the configured compressed size limit.");
    }

    const reader = new ZipReader(new Uint8ArrayReader(bytes), {
      useWebWorkers: false,
      checkCrc32: true,
      checkOverlappingEntry: true,
      strictness: "strict",
    });

    try {
      const archiveEntries = await reader.getEntries({ strictness: "strict" });
      if (archiveEntries.length < 2 || archiveEntries.length > this.limits.maxEntries + 1) {
        throw new BackupLimitExceededError("ZIP archive entry count is outside the configured limits.");
      }

      const byCanonicalPath = new Map<string, (typeof archiveEntries)[number]>();
      let declaredTotal = 0;
      for (const entry of archiveEntries) {
        if (entry.diskNumberStart !== 0) fail(`/archive/${entry.filename}`, "Multi-volume ZIP archives are not accepted.");
        if (entry.directory || entry.symlink || entry.executable || entry.encrypted) {
          fail(`/archive/${entry.filename}`, "Directories, symlinks, executable and encrypted ZIP entries are not accepted.");
        }
        if (!ALLOWED_COMPRESSION_METHODS.has(entry.compressionMethod)) {
          fail(`/archive/${entry.filename}`, "ZIP compression method is not supported by this backup profile.");
        }
        const canonical = canonicalArchivePath(entry.filename);
        if (byCanonicalPath.has(canonical)) {
          fail(`/archive/${entry.filename}`, "Duplicate or case-colliding ZIP entry path.");
        }
        byCanonicalPath.set(canonical, entry);
      }

      const manifestEntry = byCanonicalPath.get(MANIFEST_PATH);
      if (!manifestEntry) fail("/archive/manifest.json", "Required manifest.json entry is missing.");
      if (!("getData" in manifestEntry)) fail("/archive/manifest.json", "Manifest archive entry must be a regular file.");
      checkDeclaredEntrySize(
        "/archive/manifest.json",
        manifestEntry.compressedSize,
        manifestEntry.uncompressedSize,
        this.limits.maxManifestBytes,
        this.limits.maxCompressionRatio,
      );
      const manifestBytes = await manifestEntry.getData(new Uint8ArrayWriter(), {
        checkCrc32: true,
        checkOverlappingEntry: true,
        strictness: "strict",
      });
      let manifest: unknown;
      try {
        manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(manifestBytes));
      } catch {
        fail("/archive/manifest.json", "Backup manifest is not valid UTF-8 JSON.");
      }
      validateBackupManifest(manifest);

      if (archiveEntries.length !== manifest.entries.length + 1) {
        fail("/archive", "ZIP entry count does not match the manifest.");
      }

      const payloads: BackupPackage["entries"][number][] = [];
      const declaredPaths = new Set<string>([canonicalArchivePath(MANIFEST_PATH)]);
      const descriptorIds = new Set<string>();
      for (const descriptor of manifest.entries) {
        if (descriptorIds.has(descriptor.id)) fail(`/entries/${descriptor.id}/id`, "Duplicate manifest entry ID.");
        descriptorIds.add(descriptor.id);
        const canonical = canonicalArchivePath(descriptor.path);
        if (declaredPaths.has(canonical)) fail(`/entries/${descriptor.id}/path`, "Duplicate or reserved archive path.");
        declaredPaths.add(canonical);
        const entry = byCanonicalPath.get(canonical);
        if (!entry || entry.filename !== descriptor.path) {
          fail(`/entries/${descriptor.id}/path`, "Manifest entry does not have one exact matching ZIP entry.");
        }
        if (!("getData" in entry)) fail(`/entries/${descriptor.id}`, "Payload archive entry must be a regular file.");
        checkDeclaredEntrySize(
          `/entries/${descriptor.id}`,
          entry.compressedSize,
          entry.uncompressedSize,
          this.limits.maxEntryBytes,
          this.limits.maxCompressionRatio,
        );
        declaredTotal += entry.uncompressedSize!;
        if (declaredTotal > this.limits.maxTotalBytes) {
          throw new BackupLimitExceededError("ZIP archive exceeds the configured total uncompressed size limit.");
        }
        if (entry.uncompressedSize !== descriptor.sizeBytes) {
          fail(`/entries/${descriptor.id}/sizeBytes`, "ZIP entry size does not match the manifest.");
        }

        const content = await entry.getData(new Uint8ArrayWriter(), {
          checkCrc32: true,
          checkOverlappingEntry: true,
          strictness: "strict",
        });
        if (content.byteLength !== descriptor.sizeBytes) {
          fail(`/entries/${descriptor.id}/sizeBytes`, "Extracted payload size does not match the manifest.");
        }
        payloads.push({
          id: descriptor.id,
          kind: descriptor.kind,
          path: descriptor.path,
          mediaType: descriptor.mediaType,
          ...(descriptor.schemaVersion === undefined ? {} : { schemaVersion: descriptor.schemaVersion }),
          content,
        });
      }

      if (declaredTotal !== manifest.totalSizeBytes) {
        fail("/totalSizeBytes", "Manifest total size does not match ZIP payload sizes.");
      }
      return { manifest, entries: payloads };
    } catch (error) {
      if (error instanceof BackupValidationError || error instanceof BackupLimitExceededError) throw error;
      throw new BackupValidationError([{ path: "/archive", message: "ZIP archive is malformed, ambiguous or failed an integrity check." }]);
    } finally {
      await reader.close();
    }
  }
}
