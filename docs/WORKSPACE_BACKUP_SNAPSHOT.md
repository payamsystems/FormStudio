# Workspace-Scoped Backup Snapshot

**Status:** Implemented for the PWA IndexedDB adapter in Draft PR #24. Core Contracts CI run #145 passed 66 tests and IndexedDB Browser Validation run #5 passed 3/3 real Chromium tests. User-facing export UI and restore remain pending.

## Workspace ownership

A backup is strictly scoped to one workspace. To make that boundary explicit:
- `TemplateVersion` now carries `workspaceId`; template version identity is unique within `(workspaceId, templateId, version)`.
- `RecordRevision` carries `workspaceId` as immutable scope metadata, matching its parent record.
- `StoredAsset` carries `workspaceId` and optional `fileName`.
- Template repository lookups now require workspace ID, preventing one workspace from resolving another workspace's template version.

The portable Template Definition remains workspace-neutral; the published TemplateVersion is owned by a workspace.

## Consistent IndexedDB snapshot

`StorageAdapter.backupSnapshots.createSnapshot(workspaceId)` reads all relevant object stores in one IndexedDB read-only transaction:
- Workspace metadata.
- Every published template version in the workspace.
- Every record and every immutable revision in the workspace.
- Every binary asset in the workspace, including media type, original filename, byte length and content bytes.

The same read-only transaction provides one consistent point-in-time view. The snapshot rejects missing workspaces, orphan/cross-workspace revisions, records that do not reference an exact template version in the same workspace, non-contiguous revision history, and a current-revision pointer that does not match the latest revision.

Entries use normalized ASCII paths derived from UTF-8 hex identifiers. JSON entries are serialized with canonical key ordering; asset bytes are preserved without text conversion. The snapshot includes only the selected workspace and excludes other workspaces' templates and assets.

## Manifest and package creation

`createBackupPackage(snapshot, metadata, fingerprint)`:
1. Sorts snapshot entries by path.
2. Computes SHA-256 for each entry.
3. Preserves asset filename metadata in the manifest.
4. Calculates entry count and total uncompressed size.
5. Produces Backup Manifest 0.1.0 and the matching payload entries.

The existing strict ZIP Store codec then encodes and validates the package. SHA-256 verifies consistency against the manifest; it does not authenticate the creator or encrypt the backup.

## Capability and boundaries

The IndexedDB adapter now reports `consistentBackupExport: true` because it provides a single-transaction snapshot source. This does not mean the PWA has a completed export UI or production recovery flow.

Still pending:
- Browser download/save UX and interruption-safe export.
- Atomic restore target and clean-workspace recovery tests.
- Encryption, key recovery and optional signatures.
- Real-browser snapshot validation in Chromium and broader browser/quota testing.
- SQLite/Tauri snapshot implementation.


## Real-browser validation

IndexedDB Browser Validation run #5 passed 3/3 Chromium tests. The third test creates a workspace with a published template, record, immutable revision and binary asset; snapshots only that workspace; builds a Backup Manifest; encodes/decodes the ZIP Store package; and verifies asset filename and bytes while excluding another workspace's template and asset. Core Contracts run #145 passed the full build and 66 tests. Browser process restart, quota/eviction and Firefox/WebKit remain open.

- [Core Contracts run #145](https://github.com/payamsystems/FormStudio/actions/runs/51589425579)
- [IndexedDB Browser Validation run #5](https://github.com/payamsystems/FormStudio/actions/runs/51589425862)
