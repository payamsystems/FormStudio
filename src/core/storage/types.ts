import type { WorkspaceRepository } from "../workspace/types.ts";
import type { TemplateDraftRepository, TemplateVersionRepository } from "../template/types.ts";
import type { RecordRepository } from "../record/types.ts";
import type { BackupRestoreTarget, BackupSnapshotSource } from "../backup/types.ts";

export interface StoredAsset {
  readonly id: string;
  readonly workspaceId: string;
  readonly mediaType: string;
  readonly fileName?: string;
  readonly sizeBytes: number;
  readonly contentSha256: string;
  readonly createdAt: string;
  readonly content: Uint8Array;
}

export interface AssetRepository {
  put(asset: StoredAsset): Promise<void>;
  getById(assetId: string): Promise<StoredAsset | null>;
  delete(assetId: string): Promise<void>;
}

export interface StorageAdapterDescriptor {
  readonly id: string;
  readonly engine: string;
  readonly schemaVersion: number;
}

export interface StorageAdapterCapabilities {
  readonly atomicTransactions: boolean;
  readonly durableAcrossRestart: boolean;
  readonly binaryAssets: boolean;
  readonly consistentBackupExport: boolean;
  readonly atomicBackupRestore: boolean;
}

export interface StorageHealth {
  readonly status: "available" | "degraded" | "unavailable";
  readonly schemaVersion: number;
  readonly checkedAt: string;
  readonly detail?: string;
}

export interface StorageAdapter {
  readonly descriptor: StorageAdapterDescriptor;
  readonly capabilities: StorageAdapterCapabilities;
  readonly workspaces: WorkspaceRepository;
  readonly templateVersions: TemplateVersionRepository;
  readonly templateDrafts: TemplateDraftRepository;
  readonly records: RecordRepository;
  readonly assets: AssetRepository;
  readonly backupSnapshots?: BackupSnapshotSource;
  readonly backupRestoreTarget?: BackupRestoreTarget;
  health(): Promise<StorageHealth>;
  close(): Promise<void>;
}

export interface StorageAdapterFactory {
  open(): Promise<StorageAdapter>;
}
