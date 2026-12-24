# Backup Package and Restore Contract | قالب پشتیبان‌گیری و بازیابی

**Status:** Logical manifest and constrained ZIP container codec are implemented in Draft PR #21. Production storage restore is not yet implemented.

## Scope of a workspace backup

A complete workspace backup must include the workspace metadata, all published template versions (and any persisted editable drafts once their lifecycle is implemented), all records, all immutable record revisions, and every referenced asset. It must preserve stable IDs, exact template-version references, revision order, metadata, and original asset bytes.

A backup is a portable recovery artifact, not merely an export of the currently visible records.

## Manifest 0.1.0

The JSON Schema is `schemas/backup-manifest/0.1.0.schema.json` (Draft 2020-12). The manifest records:
- Backup format version and stable backup ID.
- Source workspace ID/name, creation timestamp, app version and storage schema version.
- Entry count and total uncompressed payload size.
- Optional required feature identifiers.
- For each entry: stable ID, kind, normalized relative path, media type, byte size, SHA-256 digest and optional schema version.

Entry kinds are workspace, template-version, record, record-revision and asset. Binary payloads are referenced as byte entries and are not embedded into JSON record values.

## Validation before restore

The validator checks manifest schema and supported format version, entry count and total-size consistency, configured entry/count/total limits, unique IDs and paths, normalized relative paths, exact manifest-to-payload correspondence, payload metadata, byte lengths and SHA-256 digests.

Path checks reject absolute paths, backslashes, empty path segments, `.` and `..` segments. The ZIP codec in PR #21 applies a strict single-disk ZIP64 profile: STORE (method 0) only, UTF-8 names, ASCII normalized package paths, strict central-directory/local-header agreement, ambiguity rejection, CRC-32 verification, and no directories, symlinks, executable entries or encrypted entries. It rejects duplicate and case/Unicode-normalization-colliding paths. STORE-only avoids DEFLATE expansion bombs; archive, per-entry, count and total uncompressed limits are still enforced before content is accepted.

## Restore semantics

The restore target port requires a complete atomic restore. The package must be fully decoded and validated before any workspace mutation. The initial modes are:
- `new-workspace`: restore as a separate local workspace (preferred/default product behavior).
- `replace-existing`: explicitly replace a selected workspace; the adapter must stage and commit atomically or leave the original workspace unchanged.

No partial restore is acceptable. Failed validation, unsupported features, integrity errors, quota errors or transaction failure must leave the target unchanged. Existing historical template versions and record revisions must remain available after restore.

## Deliberately unresolved

- Encryption, key management and recovery UX.
- Optional encryption, KDF, key management and recovery UX.
- Signing/trust and authenticity verification.
- Incremental/deduplicated backups and compression policy.
- Cross-version migration policy and compatibility matrix.
- Atomic filesystem export and crash-safe temporary-file handling.
- End-to-end restore tests against SQLite and IndexedDB.

The logical manifest remains independent of the container codec. ZIP codec tests cover round-trip and hostile-path rejection, but no production storage adapter, atomic restore implementation or end-to-end recovery is claimed. SHA-256 provides integrity against the manifest, not authenticity or confidentiality.
