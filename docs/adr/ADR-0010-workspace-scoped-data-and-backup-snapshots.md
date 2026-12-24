# ADR-0010: Workspace-Scoped Entities and Consistent Backup Snapshots

- **Status:** Accepted for the current core model and PWA adapter implementation. Core Contracts CI #145 and Chromium Browser Validation #5 passed.
- **Date:** 2026-12-24
- **Related:** ADR-0004, ADR-0005, ADR-0007, ADR-0009

## Context

A workspace backup must include the complete data boundary of exactly one workspace without leaking templates or assets from other workspaces. The original template and asset records did not carry an explicit workspace owner, and record revisions relied only on their parent record for workspace scope. That made efficient, verifiable workspace snapshots ambiguous.

## Decision

1. A published `TemplateVersion` belongs to exactly one workspace and carries `workspaceId`. Template IDs may be reused in different workspaces; version uniqueness is scoped to `(workspaceId, templateId, version)`.
2. `RecordRevision` carries the same immutable `workspaceId` as its parent `FormRecord`; storage rejects cross-workspace revision appends.
3. `StoredAsset` belongs to one workspace and carries `workspaceId`; optional `fileName` is preserved as backup metadata.
4. Template version repository lookups require `workspaceId`.
5. The PWA adapter provides `BackupSnapshotSource` as a single IndexedDB read-only transaction spanning workspace, template, record, revision and asset stores.
6. Snapshot creation validates workspace ownership, exact template-version references, revision continuity and current-revision pointers before returning bytes.
7. JSON snapshot entries use canonical key ordering and stable path ordering; binary assets remain byte-exact.
8. The backup manifest includes the original asset filename. The ZIP codec carries it in the manifest rather than relying on filesystem metadata.
9. Atomic restore is implemented in the PWA adapter. `new-workspace` generates a new WorkspaceId and preserves entity IDs and internal references; if any entity ID is already in use, the transaction aborts safely. `replace-existing` requires the source workspace ID to exist and replaces it atomically. Full entity-ID remapping for duplicate imports within one database is deferred.

## Consequences

- A backup can represent one workspace without including other workspaces' templates or assets.
- IndexedDB now reports consistent backup snapshot export support.
- The current schema version 1 is still pre-release and unmerged. These workspace fields/indexes are part of the initial schema baseline, not a migration from a released database.
- SQLite/Tauri must implement the same workspace ownership and snapshot contract.
- No user-facing export/restore UI, full entity-ID remapping, encryption, key recovery or authenticity signatures are implemented.


Implementation evidence: Core Contracts run #145 and IndexedDB Browser Validation run #5 (3/3). The browser test validates workspace-only snapshot and ZIP round-trip, including asset filename and raw bytes. Full browser-process restart, quota/eviction, Firefox/WebKit and restore remain open.


Implementation evidence: Core Contracts run #207 passed 70 tests; IndexedDB Browser Validation run #38 passed 3/3 real Chromium tests, including snapshot-to-ZIP and new-workspace restore. Fake-indexeddb tests cover replace-existing and rollback on a uniqueness conflict. Full entity-ID remapping and user-facing recovery UX remain open.
