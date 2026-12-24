import type {
  BackupFingerprint,
  BackupManifest,
  BackupPackage,
  BackupPayloadEntry,
  BackupSnapshot,
  CreateBackupPackageMetadata,
} from "./types.ts";
import { BackupValidationError } from "./errors.ts";

function comparePath(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export async function createBackupPackage(
  snapshot: BackupSnapshot,
  metadata: CreateBackupPackageMetadata,
  fingerprint: BackupFingerprint,
): Promise<BackupPackage> {
  const issues: { path: string; message: string }[] = [];
  if (!snapshot.workspaceId) issues.push({ path: "/workspaceId", message: "Workspace ID is required." });
  if (!snapshot.workspaceName.trim()) issues.push({ path: "/workspaceName", message: "Workspace name is required." });
  if (!Number.isSafeInteger(snapshot.sourceStorageSchemaVersion) || snapshot.sourceStorageSchemaVersion < 1) {
    issues.push({ path: "/sourceStorageSchemaVersion", message: "Storage schema version must be a positive safe integer." });
  }
  if (!metadata.backupId.trim()) issues.push({ path: "/backupId", message: "Backup ID is required." });
  if (!metadata.sourceAppVersion.trim()) issues.push({ path: "/sourceAppVersion", message: "Source app version is required." });
  if (!Number.isFinite(Date.parse(metadata.createdAt))) issues.push({ path: "/createdAt", message: "Backup creation timestamp must be valid." });
  if (snapshot.entries.length === 0) issues.push({ path: "/entries", message: "A workspace backup must contain at least one entry." });
  if (issues.length > 0) throw new BackupValidationError(issues);

  for (const entry of snapshot.entries) {
    if (!(entry.content instanceof Uint8Array)) {
      throw new BackupValidationError([{ path: `/entries/${entry.id}/content`, message: "Backup entry content must be bytes." }]);
    }
  }
  const entries: BackupPayloadEntry[] = [...snapshot.entries]
    .sort((left, right) => comparePath(left.path, right.path))
    .map((entry) => ({ ...entry, content: entry.content.slice() }));
  const descriptors = await Promise.all(entries.map(async (entry) => {
    if (!(entry.content instanceof Uint8Array)) {
      throw new BackupValidationError([{ path: `/entries/${entry.id}/content`, message: "Backup entry content must be bytes." }]);
    }
    const sha256 = await fingerprint.sha256(entry.content);
    if (!/^[a-f0-9]{64}$/u.test(sha256)) {
      throw new BackupValidationError([{ path: `/entries/${entry.id}/sha256`, message: "Fingerprint provider must return lowercase SHA-256 hex." }]);
    }
    if (!entry.entityId) {
      throw new BackupValidationError([{ path: `/entries/${entry.id}/entityId`, message: "Every backup entry must include its source entity ID." }]);
    }
    if (entry.kind === "asset" && (!entry.createdAt || !entry.contentSha256)) {
      throw new BackupValidationError([{ path: `/entries/${entry.id}`, message: "Asset backup entries must include entity ID, creation time and original content digest metadata." }]);
    }
    if (entry.contentSha256 !== undefined && entry.contentSha256 !== sha256) {
      throw new BackupValidationError([{ path: `/entries/${entry.id}/contentSha256`, message: "Stored asset digest does not match the payload bytes." }]);
    }
    return {
      id: entry.id,
      kind: entry.kind,
      path: entry.path,
      mediaType: entry.mediaType,
      entityId: entry.entityId,
      ...(entry.fileName === undefined ? {} : { fileName: entry.fileName }),
      ...(entry.contentSha256 === undefined ? {} : { contentSha256: entry.contentSha256 }),
      ...(entry.createdAt === undefined ? {} : { createdAt: entry.createdAt }),
      sizeBytes: entry.content.byteLength,
      sha256,
      ...(entry.schemaVersion === undefined ? {} : { schemaVersion: entry.schemaVersion }),
    };
  }));
  const totalSizeBytes = descriptors.reduce((total, entry) => total + entry.sizeBytes, 0);
  if (!Number.isSafeInteger(totalSizeBytes)) {
    throw new BackupValidationError([{ path: "/totalSizeBytes", message: "Total backup payload size exceeds safe integer bounds." }]);
  }

  const manifest: BackupManifest = {
    formatVersion: "0.1.0",
    backupId: metadata.backupId,
    workspaceId: snapshot.workspaceId,
    workspaceName: snapshot.workspaceName,
    createdAt: metadata.createdAt,
    sourceAppVersion: metadata.sourceAppVersion,
    sourceStorageSchemaVersion: snapshot.sourceStorageSchemaVersion,
    entryCount: descriptors.length,
    totalSizeBytes,
    ...(metadata.requiredFeatures === undefined ? {} : { requiredFeatures: [...metadata.requiredFeatures].sort() }),
    entries: descriptors,
  };
  return { manifest, entries };
}
