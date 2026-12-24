# Backup Package and Restore Contract | قالب پشتیبان‌گیری و بازیابی

**Status:** Logical manifest 0.1.0, strict ZIP Store profile 0.1.0, consistent workspace snapshot export and atomic IndexedDB restore are implemented in Draft PR #24. Core Contracts CI #207 and Chromium Browser Validation #38 passed.

## Complete workspace backup

A complete workspace backup includes workspace metadata, all published template versions (and persisted editable drafts once their lifecycle exists), all records, immutable record revisions and every workspace-owned asset. Draft PR #24 implements a single-transaction IndexedDB snapshot for this scope. It preserves stable IDs, exact template-version references, revision order, asset filename metadata and original asset bytes.

## Manifest 0.1.0

The JSON Schema is `schemas/backup-manifest/0.1.0.schema.json` (Draft 2020-12). The manifest records backup/workspace identity, source app and storage schema versions, creation time, entry counts and total uncompressed payload size. Each entry declares stable ID, kind, normalized relative path, media type, byte size, SHA-256 digest and optional schema version.

## ZIP Store profile 0.1.0

The codec is `ZipStoreBackupPackageCodec` in `src/core/backup/zip-store-codec.ts`. It intentionally supports a strict subset of ZIP. Manifest object keys and entry ordering are canonicalized for stable output:

- `manifest.json` is the first entry; payload entries follow in deterministic path order.
- Store method only (compression method 0); no DEFLATE, compression, encryption or data descriptors.
- ASCII relative paths only; no absolute paths, backslashes, empty segments, `.`, `..`, duplicate names or reserved `manifest.json` payload path.
- No ZIP64, multi-disk archives, archive comments, per-entry comments, extra fields, symlink/directory/device attributes or trailing bytes.
- Fixed DOS timestamp 1980-01-01; no filesystem metadata is restored.
- Central and local headers must agree; records must be contiguous and end exactly at the central directory.
- CRC-32 is verified for every archive entry, including the manifest. Payload SHA-256 is independently checked against the manifest before the package is accepted.

Store-only ZIP avoids decompression bombs by eliminating decompression entirely. The reader checks archive, manifest, entry, total-size and entry-count limits before copying payload bytes. The current configurable default ceilings are 64 MiB per payload, 256 MiB total payload, 10,000 payload entries, 4 MiB manifest and 300 MiB archive. Hosts should lower these limits when their memory/storage environment requires it.

## Validation before restore

The codec validates ZIP structure and CRC-32. The package validator then checks manifest schema and supported version, count/size consistency, configured limits, unique IDs/paths, normalized paths, exact manifest-to-payload correspondence, payload metadata, byte lengths and SHA-256 digests.

The codec returns bytes only; it never extracts paths to the filesystem. Core Contracts CI run #89 passed TypeScript build and all 49 tests: Document Model 7/7, Workspace 7/7, Template 9/9, Record 6/6, Storage 6/6, Backup 5/5 and ZIP codec 9/9, plus the core dependency-boundary check. The IndexedDB snapshot source validates workspace ownership, template definitions, record data, referenced assets, contiguous revision history and current-revision pointers before returning. The restore target revalidates the manifest, SHA-256 digests, template schema, record data and asset references before mutation, then commits the entire workspace in one read-write transaction.

## Restore semantics

- `new-workspace`: restore as a separate local workspace (preferred/default product behavior).
- `replace-existing`: explicitly replace a selected workspace; the adapter must stage and commit atomically or leave the original unchanged.

No partial restore is acceptable. Failed validation, unsupported features, integrity errors, quota errors or transaction failure must leave the target unchanged. `replace-existing` requires the target workspace to exist and is all-or-nothing. `new-workspace` creates a new WorkspaceId while preserving template, record, revision and asset IDs; collisions with existing global entity IDs abort without mutation. Full entity-ID remapping for duplicate imports in the same database remains open.

## Encrypted envelope 1.0.0

Optional encrypted export wraps the entire ZIP Store archive in a versioned `FSBENC01` envelope. It uses AES-256-GCM with 1 MiB authenticated chunks, a random per-backup DEK and unique per-chunk nonces. The password slot derives a 256-bit wrapping key using Argon2id v1.3 (19 MiB, 2 passes, 1 lane). An optional random 256-bit recovery key provides a second independent DEK-wrapping slot. The recovery key is shown once and must be stored separately. See ADR-0011.

If both passphrase and recovery key are lost, the backup cannot be recovered. The application does not provide server escrow or a hidden master key. Key-slot rotation authenticates the existing chunks and re-wraps the DEK without re-encrypting the ZIP payload.

The core export/restore workflow is implemented in Draft PR #27: snapshot, package validation, strict ZIP, optional encrypted envelope and atomic restore. Real Chromium + IndexedDB Browser run #67 passed 1/1, including wrong-passphrase rejection without writes and recovery-key restore with full ID/reference remapping. Lower-memory/mobile benchmarking, Tauri/Desktop file dialogs and cross-browser validation remain release gates; the PWA export/restore UI is implemented in Draft PR #29 and passed Core Contracts #360 and Browser Validation #100. Plaintext export remains explicit and must never be used as a silent fallback.

## Security and integrity limits

CRC-32 detects accidental ZIP-entry corruption but is not cryptographic. SHA-256 detects payload mismatch against the manifest but does not prove authenticity: an attacker able to rewrite a backup can rewrite its manifest and hashes too. The profile does not encrypt data or authenticate the creator. AES-GCM authenticated encryption and key recovery are specified in ADR-0011. SHA-256 and encryption do not prove publisher identity; signatures/trust still require a separate ADR.

## Still pending

User-facing export/restore UI, full entity-ID remapping, interrupted export recovery, recovery-key save/verify UX, signatures/trust, lower-memory/mobile KDF benchmarking, cross-browser/quota testing, and SQLite/Tauri snapshot/restore implementation.
