# Workspace Backup Workflow | جریان یکپارچه پشتیبان‌گیری و بازیابی

**Status:** Core workflow implemented in Draft PR #27; PWA management UI implemented in Draft PR #29. Core Contracts run #360 and real Chromium + IndexedDB Browser Validation run #100 passed the integrated UI path.

## Export pipeline

`exportWorkspaceBackup` composes the existing ports and codecs:

1. Request one consistent point-in-time workspace snapshot from `BackupSnapshotSource`.
2. Verify the snapshot workspace ID matches the requested workspace.
3. Build the versioned Backup Package 0.1.0, calculate SHA-256 metadata and validate the package.
4. Encode the package using the strict Store-only ZIP profile.
5. Apply the caller's explicit protection choice:
   - `plaintext`: return the ZIP bytes as an explicitly unencrypted backup.
   - `encrypted`: wrap the complete ZIP bytes in Encrypted Backup Envelope 1.0.0 and return the optional one-time recovery key separately.

The protection choice is required by the API. Encryption errors are returned to the caller; there is no silent plaintext fallback.

## Restore pipeline

`restoreWorkspaceBackup`:

1. Detects the encrypted envelope magic before attempting ZIP parsing.
2. Requires a passphrase or recovery key for encrypted files. Wrong credentials or tampered chunks fail before the ZIP parser or storage target is called.
3. Decrypts and authenticates all envelope chunks (when encrypted).
4. Decodes the strict ZIP archive and validates manifest, payloads, byte sizes and SHA-256 fingerprints.
5. Calls `BackupRestoreTarget.restoreAtomically` only after all preceding validation succeeds.
6. Returns the restored workspace ID and source summary.

The caller must explicitly select `new-workspace` or `replace-existing`; the core API has no implicit overwrite default. The PWA UI exposes only `new-workspace`, which is the safe default; it does not expose a destructive replace-existing action.

For preview-first restore, `prepareWorkspaceBackupRestore` decrypts (if needed), decodes and validates without mutating storage, then returns an opaque one-use handle. `commitPreparedWorkspaceBackupRestore` consumes that handle exactly once and invokes the atomic restore target. `discardPreparedWorkspaceBackupRestore` clears the prepared package when the user cancels or closes the dialog. The convenience `restoreWorkspaceBackup` API composes prepare and commit.

## Atomicity and identity remapping

The IndexedDB adapter performs restore in one transaction. In new-workspace mode it remaps workspace, template-version, record, revision and asset IDs, and updates references inside record data to the remapped asset IDs. A failure before the restore target leaves storage unchanged; a transaction failure must roll back all writes.

The Chromium integration test creates a workspace with a published template, record, revision and binary asset, plus a separate private workspace. It exports only the selected workspace, encrypts it, rejects an incorrect passphrase without writes, restores via recovery key into a new workspace, and verifies remapped IDs, record-to-template links, nested asset references, exact asset bytes and workspace isolation. This passed in Browser Validation run #67 (1/1).

## Memory and secret handling

The workflow clears snapshot copies, package entry buffers and temporary plaintext ZIP bytes on a best-effort basis after use. This is not guaranteed secure erasure in JavaScript/WASM. Returned plaintext export bytes remain owned by the caller and must be handled as sensitive data.

## Tests

- `scripts/backup-workflow.test.mjs`: seven tests covering explicit plaintext export, encrypted export, missing/wrong credentials, recovery-key restore, tamper/no-fallback, workspace identity mismatch, recovery-slot omission, prepared preview, one-time commit and discard.
- `tests/backup-workflow.spec.ts`: real Chromium + IndexedDB end-to-end encrypted export/restore test passed in Browser Validation run #67 (1/1).\n- `tests/backup-management-ui.spec.ts`: real Chromium PWA UI test passed in Browser Validation run #100 (1/1), including recovery-key acknowledgement, wrong-passphrase rejection, recovery-key restore and explicit plaintext export.
- Existing IndexedDB tests cover snapshot consistency, asset isolation, atomic rollback, close/reopen persistence and ID remapping.

## Not implemented

The PWA UI now provides encrypted/plaintext export, one-time recovery-key display and download, acknowledgement before encrypted backup download, file selection, credential-based inspection, restore preview and new-workspace restore. No Tauri/Desktop file dialogs, quota-aware streaming, SQLite adapter, cross-device sync or live database encryption are implemented. The current workflow uses in-memory byte arrays bounded by the ZIP/envelope limits.
