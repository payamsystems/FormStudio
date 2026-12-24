import assert from "node:assert/strict";
import test from "node:test";
import { EncryptedBackupEnvelopeCodec, isEncryptedBackupEnvelope } from "../src/core/backup/encrypted-envelope.ts";
import {
  BackupCredentialsRequiredError,
  BackupDecryptionError,
  BackupValidationError,
  BackupPreparedRestoreUnavailableError,
} from "../src/core/backup/errors.ts";
import {
  DEFAULT_BACKUP_ZIP_LIMITS,
  ZipStoreBackupPackageCodec,
} from "../src/core/backup/zip-store-codec.ts";
import {
  exportWorkspaceBackup,
  restoreWorkspaceBackup,
  prepareWorkspaceBackupRestore,
  commitPreparedWorkspaceBackupRestore,
  discardPreparedWorkspaceBackupRestore,
} from "../src/core/backup/workspace-backup-workflow.ts";

const webcrypto = globalThis.crypto;
const passphrase = "workspace backup passphrase 2026";

const fingerprint = {
  async sha256(content) {
    const digest = await webcrypto.subtle.digest("SHA-256", new Uint8Array(content));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  },
};

class FastTestCryptoProvider {
  randomBytes(length) {
    return webcrypto.getRandomValues(new Uint8Array(length));
  }
  async deriveArgon2id(password, salt, parameters) {
    const meta = new TextEncoder().encode(JSON.stringify(parameters));
    const input = new Uint8Array(password.length + salt.length + meta.length);
    input.set(password, 0);
    input.set(salt, password.length);
    input.set(meta, password.length + salt.length);
    return new Uint8Array(await webcrypto.subtle.digest("SHA-256", input));
  }
  async encryptAesGcm(keyBytes, nonce, plaintext, additionalData) {
    const key = await webcrypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"]);
    return new Uint8Array(await webcrypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce, additionalData, tagLength: 128 }, key, plaintext,
    ));
  }
  async decryptAesGcm(keyBytes, nonce, ciphertext, additionalData) {
    const key = await webcrypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"]);
    return new Uint8Array(await webcrypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce, additionalData, tagLength: 128 }, key, ciphertext,
    ));
  }
}

function createSnapshotSource() {
  return {
    async createSnapshot(workspaceId) {
      const assetBytes = new Uint8Array([0, 17, 34, 51, 68, 255]);
      const assetDigest = await fingerprint.sha256(assetBytes);
      return {
        workspaceId,
        workspaceName: "Sample Workspace",
        sourceStorageSchemaVersion: 1,
        entries: [
          {
            id: "workspace-1",
            kind: "workspace",
            path: "workspace/workspace.json",
            mediaType: "application/json",
            entityId: workspaceId,
            content: new TextEncoder().encode(JSON.stringify({
              id: workspaceId, name: "Sample Workspace", status: "active",
            })),
          },
          {
            id: "asset-1",
            kind: "asset",
            path: "assets/asset-1/sample.bin",
            mediaType: "application/octet-stream",
            entityId: "asset-1",
            fileName: "sample.bin",
            contentSha256: assetDigest,
            createdAt: "2026-12-24T12:00:00.000Z",
            content: assetBytes,
          },
        ],
      };
    },
  };
}

function createRestoreTarget() {
  const state = { calls: 0, mode: undefined, entries: undefined };
  return {
    state,
    async restoreAtomically(pkg, mode) {
      state.calls += 1;
      state.mode = mode;
      state.entries = pkg.entries.map((entry) => ({ ...entry, content: entry.content.slice() }));
      return { workspaceId: mode === "new-workspace" ? "restored-workspace-1" : pkg.manifest.workspaceId };
    },
  };
}

function dependencies(snapshotSource = createSnapshotSource(), restoreTarget = createRestoreTarget()) {
  const packageCodec = new ZipStoreBackupPackageCodec(fingerprint, DEFAULT_BACKUP_ZIP_LIMITS);
  const encryptedEnvelope = new EncryptedBackupEnvelopeCodec(new FastTestCryptoProvider());
  return {
    value: { snapshotSource, restoreTarget, fingerprint, packageCodec, encryptedEnvelope, packageLimits: DEFAULT_BACKUP_ZIP_LIMITS },
    restoreTarget,
  };
}

const metadata = {
  backupId: "backup-workflow-1",
  createdAt: "2026-12-24T12:30:00.000Z",
  sourceAppVersion: "0.1.0",
};

test("exports an explicitly requested plaintext ZIP and restores it atomically", async () => {
  const deps = dependencies();
  const exported = await exportWorkspaceBackup({
    workspaceId: "workspace-source",
    metadata,
    protection: { type: "plaintext" },
  }, deps.value);

  assert.equal(exported.protection, "plaintext");
  assert.equal(isEncryptedBackupEnvelope(exported.bytes), false);
  assert.equal(exported.summary.workspaceName, "Sample Workspace");

  const restored = await restoreWorkspaceBackup({
    bytes: exported.bytes,
    mode: "new-workspace",
  }, deps.value);
  assert.equal(restored.workspaceId, "restored-workspace-1");
  assert.equal(restored.sourceWorkspaceId, "workspace-source");
  assert.equal(restored.protection, "plaintext");
  assert.equal(deps.restoreTarget.state.calls, 1);
  const asset = deps.restoreTarget.state.entries.find((entry) => entry.kind === "asset");
  assert.deepEqual(asset.content, new Uint8Array([0, 17, 34, 51, 68, 255]));
});

test("encrypted export requires credentials and restores through the recovery key", async () => {
  const deps = dependencies();
  const exported = await exportWorkspaceBackup({
    workspaceId: "workspace-source",
    metadata,
    protection: { type: "encrypted", passphrase },
  }, deps.value);

  assert.equal(exported.protection, "encrypted");
  assert.equal(isEncryptedBackupEnvelope(exported.bytes), true);
  assert.ok(exported.recoveryKey?.startsWith("FSR1-"));

  await assert.rejects(
    restoreWorkspaceBackup({ bytes: exported.bytes, mode: "new-workspace" }, deps.value),
    BackupCredentialsRequiredError,
  );
  await assert.rejects(
    restoreWorkspaceBackup({
      bytes: exported.bytes,
      mode: "new-workspace",
      credential: { type: "passphrase", value: "incorrect passphrase 2026" },
    }, deps.value),
    BackupDecryptionError,
  );
  assert.equal(deps.restoreTarget.state.calls, 0);

  const restored = await restoreWorkspaceBackup({
    bytes: exported.bytes,
    mode: "new-workspace",
    credential: { type: "recovery-key", value: exported.recoveryKey },
  }, deps.value);
  assert.equal(restored.protection, "encrypted");
  assert.equal(restored.workspaceId, "restored-workspace-1");
  assert.equal(deps.restoreTarget.state.calls, 1);
});

test("never falls back to plaintext ZIP when an encrypted envelope fails authentication", async () => {
  const deps = dependencies();
  const exported = await exportWorkspaceBackup({
    workspaceId: "workspace-source",
    metadata,
    protection: { type: "encrypted", passphrase },
  }, deps.value);
  const damaged = exported.bytes.slice();
  damaged[damaged.length - 1] ^= 0x80;

  await assert.rejects(
    restoreWorkspaceBackup({
      bytes: damaged,
      mode: "new-workspace",
      credential: { type: "recovery-key", value: exported.recoveryKey },
    }, deps.value),
    BackupDecryptionError,
  );
  assert.equal(deps.restoreTarget.state.calls, 0);
});

test("rejects snapshot identity mismatch before producing an archive", async () => {
  const badSource = { async createSnapshot() {
    return { workspaceId: "different-workspace", workspaceName: "Wrong", sourceStorageSchemaVersion: 1, entries: [] };
  } };
  const deps = dependencies(badSource);
  await assert.rejects(
    exportWorkspaceBackup({
      workspaceId: "workspace-source",
      metadata,
      protection: { type: "plaintext" },
    }, deps.value),
    BackupValidationError,
  );
  assert.equal(deps.restoreTarget.state.calls, 0);
});

test("explicitly omits recovery slot only when requested", async () => {
  const deps = dependencies();
  const exported = await exportWorkspaceBackup({
    workspaceId: "workspace-source",
    metadata,
    protection: { type: "encrypted", passphrase, includeRecoveryKey: false },
  }, deps.value);
  assert.equal(exported.recoveryKey, undefined);
  const restored = await restoreWorkspaceBackup({
    bytes: exported.bytes,
    mode: "replace-existing",
    credential: { type: "passphrase", value: passphrase },
  }, deps.value);
  assert.equal(restored.workspaceId, "workspace-source");
  assert.equal(deps.restoreTarget.state.mode, "replace-existing");
});

test("prepared restore exposes a safe preview and can be committed only once", async () => {
  const deps = dependencies();
  const exported = await exportWorkspaceBackup({
    workspaceId: "workspace-source",
    metadata,
    protection: { type: "encrypted", passphrase },
  }, deps.value);

  const prepared = await prepareWorkspaceBackupRestore({
    bytes: exported.bytes,
    credential: { type: "passphrase", value: passphrase },
  }, deps.value);

  assert.equal(prepared.protection, "encrypted");
  assert.equal(prepared.summary.workspaceName, "Sample Workspace");
  assert.equal(prepared.summary.entryCount, 2);
  assert.equal(prepared.summary.entriesByKind.workspace, 1);
  assert.equal(prepared.summary.entriesByKind.asset, 1);
  assert.equal(deps.restoreTarget.state.calls, 0);

  const restored = await commitPreparedWorkspaceBackupRestore(prepared, "new-workspace", deps.value);
  assert.equal(restored.workspaceId, "restored-workspace-1");
  assert.equal(deps.restoreTarget.state.calls, 1);
  await assert.rejects(
    commitPreparedWorkspaceBackupRestore(prepared, "new-workspace", deps.value),
    BackupPreparedRestoreUnavailableError,
  );
  assert.equal(deps.restoreTarget.state.calls, 1);
});

test("discarding a prepared restore prevents any storage mutation", async () => {
  const deps = dependencies();
  const exported = await exportWorkspaceBackup({
    workspaceId: "workspace-source",
    metadata,
    protection: { type: "plaintext" },
  }, deps.value);
  const prepared = await prepareWorkspaceBackupRestore({ bytes: exported.bytes }, deps.value);

  discardPreparedWorkspaceBackupRestore(prepared);
  await assert.rejects(
    commitPreparedWorkspaceBackupRestore(prepared, "new-workspace", deps.value),
    BackupPreparedRestoreUnavailableError,
  );
  assert.equal(deps.restoreTarget.state.calls, 0);
});
