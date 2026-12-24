# Backup Management UI | رابط پشتیبان‌گیری و بازیابی

**Status:** Implemented in Draft PR #29. Core Contracts run #360 passed, including prepared-restore lifecycle tests (7/7). Real Chromium IndexedDB Browser Validation run #100 passed the backup management UI test 1/1.

## Encrypted export

1. User enters and confirms a passphrase (minimum 12 Unicode characters).
2. FormStudio creates a consistent workspace snapshot, validates it, encodes the strict Store-only ZIP package and encrypts the archive.
3. The recovery key is shown once. The UI offers copy and a separate recovery-key text-file download.
4. The encrypted backup download remains disabled until the user acknowledges saving the recovery key separately.
5. The passphrase input fields are cleared after successful envelope creation; temporary backup bytes are cleared after download or dialog cancellation on a best-effort basis.

The application cannot verify that the user has safely stored the recovery key. Losing both passphrase and recovery key makes the encrypted backup unrecoverable.

## Explicit plaintext export

Plaintext export is a separate action. The user must acknowledge that the file is unencrypted before the export button is enabled. No error or missing credential can silently downgrade an encrypted export to plaintext.

## Restore and preview

1. User selects a `.fsb` encrypted envelope or plaintext `.zip`.
2. Encrypted files require a passphrase or recovery key. Plaintext files require a separate unencrypted-risk acknowledgement.
3. `prepareWorkspaceBackupRestore` decrypts (if needed), decodes and validates the complete package without mutating storage.
4. The preview displays source workspace name/date, source app version, entry count, payload size, counts of templates/records/revisions/assets and whether the file is encrypted.
5. Only after explicit confirmation does `commitPreparedWorkspaceBackupRestore` invoke the atomic restore target.
6. Restore creates a new local workspace. The UI exposes no destructive replace-existing action.

Prepared restore handles are opaque, stored in a WeakMap, and one-use. Commit consumes the handle; cancel/dialog close discards the package buffers. A second commit or a discarded handle is rejected.

## Failure behavior

- Wrong passphrase, wrong recovery key, tampered chunks, malformed ZIP, invalid manifest, unsafe paths or hash mismatch fail before storage mutation.
- There is no plaintext fallback for an encrypted envelope.
- A storage transaction failure must roll back the full restore.
- The current UI does not delete or overwrite existing workspaces.

## Tests

- Core Contracts run #360 passed TypeScript build and all core/storage/backup suites, including prepared restore preview/commit-once/discard tests (7/7).
- IndexedDB Browser Validation run #100 passed 1/1 in real Chromium: encrypted export, recovery-key save/download acknowledgement, wrong-passphrase rejection, recovery-key restore into a new workspace and explicit plaintext export.

## Deliberate limitations

PWA browser file download and file picker only; no Tauri/Desktop file dialogs, cloud sync, live database encryption, quota-aware streaming, mobile KDF benchmark, cryptographic review, restore into an existing workspace, or cross-platform adapter UI.
