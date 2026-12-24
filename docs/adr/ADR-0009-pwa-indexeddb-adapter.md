# ADR-0009: First PWA IndexedDB Storage Adapter

- **Status:** Accepted for the first PWA adapter implementation slice; CI run #98 passed. IndexedDB remains a platform candidate, not a final cross-platform storage decision.
- **Date:** 2026-12-24
- **Related:** ADR-0004, ADR-0005, ADR-0007, ADR-0008

## Context

The shared core now defines Workspace, TemplateVersion, Record/Revision and Asset repository ports plus a reusable contract suite. A real platform adapter is needed to validate transaction and persistence assumptions before building the full invoice workflow. The PWA is a target platform and browser IndexedDB is its native structured storage API.

## Decision

1. Implement a PWA-only adapter using the native IndexedDB API; keep all IndexedDB types and calls outside `src/core`.
2. Start with database schema version 1 and object stores for workspaces, published template versions, records, immutable revisions and binary assets.
3. Enforce unique template identity `[templateId, version]` and revision identity `[recordId, revisionNumber]` with unique indexes.
4. Perform record+initial-revision creation and compare-and-swap revision append in single multi-store read/write transactions.
5. Keep exact historical template versions and record revisions readable.
6. Close old database connections on `versionchange`; future schema changes must use explicit versioned migrations.
7. Run the same reusable storage contract suite against this adapter using fake-indexeddb in Node tests, then add real-browser persistence/quota tests before claiming PWA production readiness.
8. Do not claim consistent backup export until a point-in-time snapshot implementation exists; do not claim atomic restore until a real restore target is implemented.

Core Contracts CI run #98 passed on code commit `dd2b6ec72ccaed5272666ac05203e6ad11942432`: TypeScript build, Document Model 7/7, Workspace 7/7, Template 9/9, Record 6/6, Storage 6/6, Backup 5/5, ZIP 9/9, IndexedDB 13/13 and dependency-boundary check.

## Consequences

- The PWA now has an executable adapter candidate for the existing repository contracts.
- The adapter reports atomic transactions and binary asset support; normal browser restarts should preserve data.
- Browser profile deletion, user-cleared site data, storage quota and eviction remain platform risks. Persistent storage permission and user-visible backup are still needed.
- fake-indexeddb is only an in-memory API test double. Its passing tests are not proof of disk persistence or real-browser durability.
- SQLite/Tauri desktop storage remains a separate adapter and must pass the same contract suite.
- The adapter does not implement backup snapshots, restore, encryption, key recovery or sync.

## Alternatives considered

- **Dexie:** not selected for this first slice; native IndexedDB keeps the adapter small and avoids another runtime dependency while the storage contract is still being proven.
- **One shared database library in the core:** rejected because it would leak platform/storage concerns into domain contracts.
- **Claim IndexedDB is durable without browser tests:** rejected; capability claims remain qualified by browser eviction and quota behavior.
