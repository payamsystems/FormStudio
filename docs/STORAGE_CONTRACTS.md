# Shared Storage Contracts | قراردادهای مشترک ذخیره‌سازی

**Status:** Storage ports and a reusable adapter contract suite are implemented in Draft PR #19. The in-memory adapter is a test reference only; SQLite and IndexedDB are not implemented.

## Adapter boundary

The application core depends on a platform-neutral `StorageAdapter` composed of:
- Workspace repository: create, get by stable ID, list.
- TemplateVersion repository: exact-version lookup, latest-version lookup, immutable publish.
- Record repository: get record, get revision, list ordered revisions, atomic initial create, atomic compare-and-swap append.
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

The record repository contract exposes read operations as well as writes so archive/history views can be built without reaching into an adapter implementation.

## Reusable contract suite

`scripts/storage-contract-suite.mjs` registers the same tests against any adapter factory. The current CI runs it against an in-memory reference adapter to verify the suite and basic semantics. This is not evidence of durability or cross-restart persistence.

Future SQLite and IndexedDB implementations must each run the same suite, plus adapter-specific migration, crash/reopen, quota, backup consistency and restore tests. The capability flags must describe real behavior; a reference adapter must not claim durable restart storage or consistent backup export.

## Explicit non-goals

No production storage adapter, migration engine, backup package, encryption, key recovery, cross-device sync, or asset garbage collection is implemented. SQLite and IndexedDB remain candidates, not selected production implementations.
