# PWA IndexedDB Storage Adapter

**Status:** First PWA adapter implementation is under review in Draft PR #22. Core Contracts CI run #98 passed on code commit `dd2b6ec72ccaed5272666ac05203e6ad11942432`; this is an executable prototype, not evidence that all browser persistence risks have been resolved.

## Adapter boundary

The adapter is implemented in `src/platform/pwa/indexeddb-storage.ts`. It uses the browser's native IndexedDB API and depends only on the platform-neutral repository interfaces in `src/core/storage`. No IndexedDB API is imported into the core.

## Database schema 1

| Object store | Key | Indexes / constraints |
|---|---|---|
| `workspaces` | `id` | Workspace records |
| `templateVersions` | `id` | Unique `[templateId, version]`; non-unique `templateId` |
| `records` | `id` | `workspaceId` |
| `revisions` | `id` | `recordId`; unique `[recordId, revisionNumber]` |
| `assets` | `id` | Binary `Uint8Array` payloads |

Published template versions are append-only and exact historical versions remain retrievable. Template version comparison uses numeric major.minor.patch components.

## Transaction guarantees

- Creating a record and its first revision uses one read/write transaction over both stores.
- Appending a revision reads the current record and history, checks the expected current revision, adds the immutable revision and updates the record pointer in one transaction.
- IndexedDB unique keys/indexes enforce workspace, template-version, revision and asset identity constraints.
- Asset byte length is checked against metadata on write and read.
- The adapter closes on a database `versionchange` event and reports its schema version through health metadata.

## Capability declaration

The adapter reports atomic transactions, binary assets and normal persistence across browser restarts. It now provides a consistent point-in-time workspace backup snapshot through one read-only transaction across all relevant stores. IndexedDB data remains subject to browser profile deletion, user-cleared site data, quota pressure and browser eviction. A successful fake-indexeddb test does not prove real-browser durability or quota behavior.

The adapter reports `consistentBackupExport: true` and `atomicBackupRestore: true` because it implements one-transaction workspace snapshot and restore ports. Core Contracts run #207 passed 70 tests, and Chromium Browser run #38 passed 3/3 tests including new-workspace restore. Core Contracts run #145 passed the workspace-scoped snapshot/ZIP tests, and Chromium Browser run #5 passed the real browser snapshot-to-ZIP test (3/3 total). The PWA must still expose backup/export before users rely on the browser database for irreplaceable records. A future host-level integration may request persistent storage through the browser Storage API, but that is not implemented here.

## Test evidence and limitations

The shared storage contract suite is run against the IndexedDB adapter using `fake-indexeddb` 6.2.9 (Apache-2.0, dev dependency only). CI run #98 passed 13/13 IndexedDB tests, including the shared contract suite, rollback after a later store conflict, concurrent compare-and-swap revision append, close/reopen within the in-memory test factory and binary round-trips. The full Core Contracts workflow passed build, all 62 tests and dependency-boundary checks. The fake implementation is not disk-backed and does not validate real browser quota, eviction, power-loss durability or browser-specific transaction timing.

A real Chromium/Firefox/WebKit browser persistence and quota test remains a release gate. SQLite/Tauri adapter, migrations beyond schema version 1, consistent backup snapshot export, atomic restore, encryption and sync are not implemented.
