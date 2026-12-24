export type BackupEntryKind = "workspace" | "template-version" | "template-draft" | "record" | "record-revision" | "asset";

export interface BackupEntryDescriptor {
  readonly id: string;
  readonly kind: BackupEntryKind;
  readonly path: string;
  readonly mediaType: string;
  readonly entityId: string;
  readonly fileName?: string;
  readonly contentSha256?: string;
  readonly createdAt?: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly schemaVersion?: string;
}

export interface BackupManifest {
  readonly formatVersion: "0.1.0";
  readonly backupId: string;
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly createdAt: string;
  readonly sourceAppVersion: string;
  readonly sourceStorageSchemaVersion: number;
  readonly entryCount: number;
  readonly totalSizeBytes: number;
  readonly requiredFeatures?: readonly string[];
  readonly entries: readonly BackupEntryDescriptor[];
}

export interface BackupPayloadEntry {
  readonly id: string;
  readonly kind: BackupEntryKind;
  readonly path: string;
  readonly mediaType: string;
  readonly entityId: string;
  readonly fileName?: string;
  readonly contentSha256?: string;
  readonly createdAt?: string;
  readonly schemaVersion?: string;
  readonly content: Uint8Array;
}

export interface BackupPackage {
  readonly manifest: BackupManifest;
  readonly entries: readonly BackupPayloadEntry[];
}

export interface BackupFingerprint {
  sha256(content: Uint8Array): Promise<string>;
}

export interface BackupPackageLimits {
  readonly maxEntryBytes: number;
  readonly maxTotalBytes: number;
  readonly maxEntries: number;
}

export type RestoreMode = "new-workspace" | "replace-existing";

export interface BackupSnapshot {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly sourceStorageSchemaVersion: number;
  readonly entries: readonly BackupPayloadEntry[];
}

export interface BackupSnapshotSource {
  /** Must return one internally consistent point-in-time snapshot. */
  createSnapshot(workspaceId: string): Promise<BackupSnapshot>;
}

export interface CreateBackupPackageMetadata {
  readonly backupId: string;
  readonly createdAt: string;
  readonly sourceAppVersion: string;
  readonly requiredFeatures?: readonly string[];
}

export interface BackupPackageCodec {
  encode(pkg: BackupPackage): Promise<Uint8Array>;
  decode(bytes: Uint8Array): Promise<BackupPackage>;
}

export interface BackupRestoreTarget {
  /** Must validate/stage before mutation and commit the complete restore atomically. */
  restoreAtomically(pkg: BackupPackage, mode: RestoreMode): Promise<{ readonly workspaceId: string }>;
}
