# Shared Storage Contracts | قراردادهای مشترک ذخیره‌سازی

**Status:** Shared ports and reusable contracts are implemented. The PWA IndexedDB adapter candidate is implemented in Draft PR #22 and used by the first invoice and backup workflows. SQLite/Tauri remains unimplemented; no cross-platform production acceptance is claimed.

## Adapter boundary

The application core depends on a platform-neutral `StorageAdapter` composed of:
- Workspace repository: create, get by stable ID, list.
- TemplateVersion repository: exact-version lookup, latest-version lookup, immutable publish.
- Record repository: get record, list records by workspace, get revision, list ordered revisions, atomic initial create, atomic compare-and-swap append.
- Asset repository: put/get/delete binary asset payloads with metadata, size, media type and content fingerprint.
- Health and lifecycle: adapter descriptor, schema version, capability declaration, health check and close.

The core imports no SQLite, IndexedDB, filesystem, browser, desktop-shell or UI package. Platform adapters are supplied by the composition root.

## Required storage guarantees

- Workspace IDs are unique.
- Published template versions are immutable, unique by (templateId, version), and strictly monotonic.
- Exact historical template versions remain retrievable after newer versions are published.
- Creating a record and its first revision is one atomic operation.
- Appending a revision atomically compares the expected current revision, appends the immutable snapshot and advances the record pointer.
- Revision history remains ordered and readable.
- Asset bytes round-trip exactly; asset metadata includes a digest that adapters must verify.
- Adapter health reports its actual schema version and availability.

The record repository contract exposes workspace-scoped listing as well as writes and history reads so invoice lists, archives and revision views can be built without reaching into an adapter implementation. PR #28 adds `listByWorkspace(workspaceId)`; the IndexedDB adapter uses its workspace index and the shared contract suite verifies isolation across workspaces.

## Reusable contract suite

`scripts/storage-contract-suite.mjs` registers the same tests against any adapter factory. The current CI runs it against an in-memory reference adapter and the PWA IndexedDB adapter. Real Chromium tests also verify reload persistence, transaction rollback, workspace-scoped backup/restore and the first invoice workflow. The in-memory adapter alone is not evidence of durability.

Future SQLite/Desktop adapters must run the same suite, plus adapter-specific migration, crash/reopen, quota, backup consistency and restore tests. IndexedDB still needs broader quota/eviction and Firefox/WebKit coverage. The capability flags must describe real behavior; a reference adapter must not claim durable restart storage or consistent backup export.

## Explicit non-goals

No production SQLite/Desktop adapter, migration engine, live database encryption, cross-device sync, or asset garbage collection is implemented. The PWA IndexedDB adapter is an implemented candidate, not yet accepted as production-ready.
