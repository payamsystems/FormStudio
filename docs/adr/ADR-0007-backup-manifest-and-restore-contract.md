# ADR-0007: Versioned Backup Manifest and Atomic Restore Contract

- **Status:** Accepted for the logical 0.1.0 contract; archive/container and encryption decisions deferred.
- **Date:** 2026-12-24

## Context

FormStudio is local-first and accountless. User workspaces must be portable and recoverable across desktop and PWA storage implementations. A backup must preserve more than current form values: it must include exact template versions, immutable record revisions, and referenced assets. Restore must not leave a partially modified workspace.

## Decision

1. Define a versioned, data-only Backup Manifest 0.1.0 using JSON Schema Draft 2020-12.
2. Describe each payload entry by stable ID, kind, normalized relative path, media type, byte size, SHA-256 digest and optional schema version.
3. Include workspace metadata, template versions, records, revisions and assets in a complete workspace snapshot.
4. Require a consistent point-in-time snapshot from the source adapter.
5. Validate the entire manifest and every payload (limits, paths, duplicates, metadata, sizes and digests) before restore.
6. Require the restore target to commit atomically. New-workspace restore is the preferred/default product mode; replacing an existing workspace must be explicit and all-or-nothing.
7. Keep the logical package independent from its archive/container codec. ZIP remains a candidate, not an accepted decision.
8. Defer encryption, key recovery, signatures and publisher trust to a separate security ADR.

## Consequences

- The PWA IndexedDB adapter now implements consistent snapshot export in one read-only transaction and atomic restore in one read-write transaction. Core Contracts run #207 and Chromium Browser run #38 passed. SQLite/Tauri must implement the same snapshot and restore contract. User-facing UI, full entity-ID remapping, encryption/key recovery and cross-browser/quota validation remain pending.
- The archive codec becomes a security boundary and must defend against path traversal, duplicate normalized paths, symlinks, decompression bombs and resource exhaustion.
- SHA-256 proves payload consistency against the manifest, not authenticity or publisher identity.
- No migration is implicit. Unsupported manifest/schema versions must fail safely until a migration path is specified.
- Core PWA restore tests now recover templates, records, revisions and assets into a new workspace in real Chromium; fake-indexeddb tests cover replace-existing and transaction rollback. Product-level backup/restore is not complete until user-facing UX, full entity-ID remapping, encryption/key recovery and cross-adapter/browser recovery tests are delivered.

## Alternatives considered

- **Export only visible records:** rejected because it loses template history, revision history, workspace settings and assets.
- **Choose ZIP immediately:** deferred because the exact archive profile and path/duplicate-entry security policy need dedicated validation.
- **Restore entries one by one:** rejected because failure could leave a partially restored workspace.
- **Require encryption in 0.1.0:** deferred pending threat model, key lifecycle and recovery UX; the manifest does not claim confidentiality.
