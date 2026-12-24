import type {
  BackupEntryKind,
  BackupFingerprint,
  BackupPackage,
  BackupPackageCodec,
  BackupPackageLimits,
  BackupSnapshot,
  BackupSnapshotSource,
  CreateBackupPackageMetadata,
  BackupRestoreTarget,
  RestoreMode,
} from "./types.ts";
import type { BackupUnlockCredential, BackupEncryptionOptions } from "./encryption-types.ts";
import type { EncryptedBackupEnvelopeCodec } from "./encrypted-envelope.ts";
import {
  BackupCredentialsRequiredError,
  BackupPreparedRestoreUnavailableError,
  BackupValidationError,
} from "./errors.ts";
import { createBackupPackage } from "./create-backup-package.ts";
import { validateBackupPackage } from "./validate-package.ts";
import { isEncryptedBackupEnvelope } from "./encrypted-envelope.ts";

export type BackupExportProtection =
  | { readonly type: "plaintext" }
  | {
      readonly type: "encrypted";
      readonly passphrase: string;
      readonly includeRecoveryKey?: boolean;
    };

export interface BackupExportSummary {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly createdAt: string;
  readonly entryCount: number;
  readonly totalSizeBytes: number;
}

export interface BackupExportResult {
  readonly bytes: Uint8Array;
  readonly protection: "plaintext" | "encrypted";
  readonly recoveryKey?: string;
  readonly summary: BackupExportSummary;
}

export interface BackupInspectionSummary {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly createdAt: string;
  readonly sourceAppVersion: string;
  readonly sourceStorageSchemaVersion: number;
  readonly entryCount: number;
  readonly totalSizeBytes: number;
  readonly entriesByKind: Readonly<Record<BackupEntryKind, number>>;
}

export interface PreparedWorkspaceBackupRestore {
  readonly protection: "plaintext" | "encrypted";
  readonly summary: BackupInspectionSummary;
}

export interface WorkspaceBackupWorkflowDependencies {
  readonly snapshotSource: BackupSnapshotSource;
  readonly restoreTarget: BackupRestoreTarget;
  readonly fingerprint: BackupFingerprint;
  readonly packageCodec: BackupPackageCodec;
  readonly encryptedEnvelope: Pick<EncryptedBackupEnvelopeCodec, "encrypt" | "decrypt">;
  readonly packageLimits: BackupPackageLimits;
}

export interface ExportWorkspaceBackupInput {
  readonly workspaceId: string;
  readonly metadata: CreateBackupPackageMetadata;
  /** Protection is required so plaintext export can never be an implicit fallback. */
  readonly protection: BackupExportProtection;
}

export interface RestoreWorkspaceBackupInput {
  readonly bytes: Uint8Array;
  readonly mode: RestoreMode;
  readonly credential?: BackupUnlockCredential;
}

export interface PrepareWorkspaceBackupRestoreInput {
  readonly bytes: Uint8Array;
  readonly credential?: BackupUnlockCredential;
}

export interface RestoreWorkspaceBackupResult {
  readonly workspaceId: string;
  readonly sourceWorkspaceId: string;
  readonly workspaceName: string;
  readonly entryCount: number;
  readonly protection: "plaintext" | "encrypted";
}

const preparedPackages = new WeakMap<PreparedWorkspaceBackupRestore, BackupPackage>();

function clearSnapshot(snapshot: BackupSnapshot | undefined): void {
  for (const entry of snapshot?.entries ?? []) entry.content.fill(0);
}

function clearPackage(pkg: BackupPackage | undefined): void {
  for (const entry of pkg?.entries ?? []) entry.content.fill(0);
}

export async function exportWorkspaceBackup(
  input: ExportWorkspaceBackupInput,
  dependencies: WorkspaceBackupWorkflowDependencies,
): Promise<BackupExportResult> {
  let snapshot: BackupSnapshot | undefined;
  let pkg: BackupPackage | undefined;
  let archiveBytes: Uint8Array | undefined;
  try {
    snapshot = await dependencies.snapshotSource.createSnapshot(input.workspaceId);
    if (snapshot.workspaceId !== input.workspaceId) {
      throw new BackupValidationError([{ path: "/workspaceId", message: "Snapshot source returned a different workspace than requested." }]);
    }
    pkg = await createBackupPackage(snapshot, input.metadata, dependencies.fingerprint);
    await validateBackupPackage(pkg, dependencies.fingerprint, dependencies.packageLimits);
    archiveBytes = await dependencies.packageCodec.encode(pkg);

    const summary: BackupExportSummary = {
      workspaceId: pkg.manifest.workspaceId,
      workspaceName: pkg.manifest.workspaceName,
      createdAt: pkg.manifest.createdAt,
      entryCount: pkg.manifest.entryCount,
      totalSizeBytes: pkg.manifest.totalSizeBytes,
    };

    if (input.protection.type === "plaintext") {
      const bytes = archiveBytes;
      archiveBytes = undefined;
      return { bytes, protection: "plaintext", summary };
    }

    const encryptionOptions: BackupEncryptionOptions = {
      includeRecoveryKey: input.protection.includeRecoveryKey,
    };
    const encrypted = await dependencies.encryptedEnvelope.encrypt(
      archiveBytes,
      input.protection.passphrase,
      encryptionOptions,
    );
    archiveBytes.fill(0);
    archiveBytes = undefined;
    return {
      bytes: encrypted.bytes,
      protection: "encrypted",
      ...(encrypted.recoveryKey === undefined ? {} : { recoveryKey: encrypted.recoveryKey }),
      summary,
    };
  } finally {
    archiveBytes?.fill(0);
    clearPackage(pkg);
    clearSnapshot(snapshot);
  }
}

/** Decode and fully validate a backup without mutating storage. The returned handle is one-use. */
export async function prepareWorkspaceBackupRestore(
  input: PrepareWorkspaceBackupRestoreInput,
  dependencies: WorkspaceBackupWorkflowDependencies,
): Promise<PreparedWorkspaceBackupRestore> {
  const encrypted = isEncryptedBackupEnvelope(input.bytes);
  if (encrypted && input.credential === undefined) throw new BackupCredentialsRequiredError();

  let archiveBytes: Uint8Array | undefined;
  let pkg: BackupPackage | undefined;
  try {
    archiveBytes = encrypted
      ? await dependencies.encryptedEnvelope.decrypt(input.bytes, input.credential!)
      : input.bytes.slice();
    pkg = await dependencies.packageCodec.decode(archiveBytes);
    archiveBytes.fill(0);
    archiveBytes = undefined;
    await validateBackupPackage(pkg, dependencies.fingerprint, dependencies.packageLimits);

    const entriesByKind: Record<BackupEntryKind, number> = {
      workspace: 0,
      "template-version": 0,
      "template-draft": 0,
      record: 0,
      "record-revision": 0,
      asset: 0,
    };
    for (const entry of pkg.manifest.entries) entriesByKind[entry.kind] += 1;

    const prepared: PreparedWorkspaceBackupRestore = Object.freeze({
      protection: encrypted ? "encrypted" : "plaintext",
      summary: Object.freeze({
        workspaceId: pkg.manifest.workspaceId,
        workspaceName: pkg.manifest.workspaceName,
        createdAt: pkg.manifest.createdAt,
        sourceAppVersion: pkg.manifest.sourceAppVersion,
        sourceStorageSchemaVersion: pkg.manifest.sourceStorageSchemaVersion,
        entryCount: pkg.manifest.entryCount,
        totalSizeBytes: pkg.manifest.totalSizeBytes,
        entriesByKind: Object.freeze(entriesByKind),
      }),
    });
    preparedPackages.set(prepared, pkg);
    pkg = undefined;
    return prepared;
  } finally {
    archiveBytes?.fill(0);
    clearPackage(pkg);
  }
}

/** Commit a previously inspected package exactly once, through the adapter's atomic restore port. */
export async function commitPreparedWorkspaceBackupRestore(
  prepared: PreparedWorkspaceBackupRestore,
  mode: RestoreMode,
  dependencies: WorkspaceBackupWorkflowDependencies,
): Promise<RestoreWorkspaceBackupResult> {
  const pkg = preparedPackages.get(prepared);
  if (!pkg) throw new BackupPreparedRestoreUnavailableError();
  preparedPackages.delete(prepared);
  try {
    const restored = await dependencies.restoreTarget.restoreAtomically(pkg, mode);
    return {
      workspaceId: restored.workspaceId,
      sourceWorkspaceId: pkg.manifest.workspaceId,
      workspaceName: pkg.manifest.workspaceName,
      entryCount: pkg.manifest.entryCount,
      protection: prepared.protection,
    };
  } finally {
    clearPackage(pkg);
  }
}

/** Discard an inspected package when the user cancels or closes the restore preview. */
export function discardPreparedWorkspaceBackupRestore(
  prepared: PreparedWorkspaceBackupRestore,
): void {
  const pkg = preparedPackages.get(prepared);
  if (!pkg) return;
  preparedPackages.delete(prepared);
  clearPackage(pkg);
}

export async function restoreWorkspaceBackup(
  input: RestoreWorkspaceBackupInput,
  dependencies: WorkspaceBackupWorkflowDependencies,
): Promise<RestoreWorkspaceBackupResult> {
  const prepared = await prepareWorkspaceBackupRestore({
    bytes: input.bytes,
    credential: input.credential,
  }, dependencies);
  return commitPreparedWorkspaceBackupRestore(prepared, input.mode, dependencies);
}
