# Security Model | مدل امنیت

**Status:** Initial threat model. Controls must be refined and verified during implementation.

## 1. Security objectives

Protect user records and attachments, prevent malicious template packages from executing code, preserve integrity of generated documents, and make local data handling transparent.

## 2. Assets and trust boundaries

Sensitive assets include records, personal information, attachments, template packages, signing/verification metadata, backups, and generated documents.

Trust boundaries exist between:
- user-created content and imported packages;
- application code and template data;
- UI and privileged desktop APIs;
- local storage and exported/backup files;
- future sync peers and remote services.

Imported templates, files, and sync payloads are untrusted input.

## 3. Template safety

- Never execute arbitrary JavaScript, Python, shell commands, or native code from a template.
- Use a declarative, bounded rules engine.
- Validate archive paths and reject traversal.
- Apply file count, file size, total expanded size, and nesting limits.
- Validate MIME/type by content where possible, not extension alone.
- Validate JSON against versioned schemas.
- Treat embedded fonts and images as untrusted files.
- Record asset provenance and licensing.

## 4. Desktop privilege boundary

If Tauri is selected, expose only narrowly scoped commands and capabilities. Apply least privilege, restrict filesystem access to explicitly authorized locations, validate all command inputs, and avoid broad shell/process permissions. UI content must not gain unrestricted operating-system access.

## 5. Local data protection

The exported backup has a separate encrypted-envelope design (ADR-0011): AES-256-GCM chunk authentication, Argon2id password wrapping, and an optional independent recovery-key slot. This does not encrypt the live IndexedDB/SQLite workspace or attachments at rest. The encrypted-backup core implementation is Draft PR #26, and the integrated snapshot/ZIP/encryption/atomic-restore workflow is Draft PR #27. Core Contracts run #298 and real Chromium + IndexedDB Browser run #67 passed the complete encrypted export/recovery restore path. The PWA now requires explicit recovery-key save acknowledgement before downloading encrypted backups; the integrated UI passed Core Contracts #360 and Chromium Browser Validation #100. Device performance review, cryptographic review and user education remain release gates; the UI cannot independently verify that a key was safely stored. Do not claim the whole application or local database is encrypted. If both passphrase and recovery key are lost, the backup is unrecoverable; there is no server escrow.

## 6. Document integrity and certificates

Store provenance for generated artifacts. If cryptographic signatures are introduced, define key ownership, storage, rotation, revocation, and verification. QR codes alone are not security controls and do not prove authenticity.

## 7. Future synchronization

Authenticate peers, authorize operations, validate payloads, use idempotency keys, protect transport, and define conflict behavior. Do not trust client timestamps as sole authority for sensitive lifecycle decisions.

## 8. Privacy

Collect only data needed for the user's workflow. Make export, backup, retention, and deletion behavior understandable. Avoid hidden telemetry by default; any telemetry proposal must document purpose, data categories, consent, and opt-out.

## 9. Minimum security test plan

- Malformed and oversized package imports.
- Archive path traversal and decompression-bomb cases.
- Invalid schemas and rule-evaluation resource exhaustion.
- File type spoofing and unsafe attachment handling.
- Privilege-boundary tests for desktop commands.
- Backup/restore integrity and access control.
- Encrypted backup: independent Argon2id vector, wrong-passphrase/recovery-key handling, AES-GCM chunk tampering/reordering/truncation, KDF parameter allowlist, recovery-key rotation, Worker behavior, and lower-memory device performance.
- Dependency and build artifact scanning.
- Verification and revocation behavior if certificate validation is implemented.

## 10. Claims policy

Do not describe FormStudio or its live workspace database as encrypted. An encrypted backup export may be described as such only within the documented envelope scope; production availability still requires security review and recovery UX release gates. Browser Worker/WebCrypto validation has passed, but the live workspace database remains unencrypted. Do not describe the product as tamper-proof, legally compliant, or certificate-authoritative without the corresponding controls and evidence.
