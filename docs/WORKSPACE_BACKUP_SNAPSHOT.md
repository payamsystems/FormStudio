# Workspace-Scoped Backup Snapshot

**Status:** Consistent snapshot export and atomic restore are implemented for the PWA IndexedDB adapter in Draft PR #24. Core Contracts CI run #207 passed 70 tests; IndexedDB Browser Validation run #38 passed 3/3 real Chromium tests. User-facing export/restore UI and full entity-ID remapping remain pending.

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

The IndexedDB adapter now reports `consistentBackupExport: true` and `atomicBackupRestore: true`. These are core storage capabilities; the PWA still has no user-facing export/restore UI.

Still pending:
- Browser download/save and restore UX, plus interruption-safe export.
- Full entity-ID remapping for duplicate imports within the same database. New-workspace restore currently generates a new workspace ID and preserves entity IDs; any global ID collision aborts safely.
- Encryption, key recovery and optional signatures/trust.
- Full browser-process restart, quota/eviction and Firefox/WebKit tests.
- SQLite/Tauri snapshot and restore implementation.


## Real-browser validation

IndexedDB Browser Validation run #38 passed 3/3 Chromium tests. The third test creates a workspace with a published template, record, immutable revision and binary asset; snapshots only that workspace; builds and round-trips the ZIP Store package; then restores it into a new workspace and verifies workspace ID remapping, asset filename and exact bytes while excluding another workspace's template and asset. Core Contracts run #207 passed the full build and 70 tests. Fake-indexeddb tests additionally cover replace-existing restore and rollback after a uniqueness conflict. Browser process restart, quota/eviction and Firefox/WebKit remain open.

- [Core Contracts run #207](https://github.com/payamsystems/FormStudio/actions/runs/51592032366)
- [IndexedDB Browser Validation run #38](https://github.com/payamsystems/FormStudio/actions/runs/51592032329)
