# Record and Revision Core | هسته سوابق و نسخه‌ها

**Status:** Initial domain/application contract implemented in PR #18 (draft). No persistence adapter or UI is included.

## Identity and historical stability

A Record belongs to a local Workspace and is permanently bound to the exact published TemplateVersion used to create it. The reference includes template ID, immutable version ID, semantic version, and content fingerprint. Updating a template never changes the meaning or contents of an existing record.

A RecordRevision is an immutable snapshot. The first saved state is revision 1; each accepted edit appends a new revision and advances the record's current-revision pointer. Historical revisions are never updated in place.

## Data contract

Record data is a JSON object keyed by stable template field IDs. Unknown field IDs are rejected. Validation uses the exact published template snapshot and checks required fields, primitive types, option membership, nested/repeatable groups, table rows and cells, and attachment references. Asset values are references (`assetId`, `mediaType`), not embedded binary data.

The first contract supports text, textarea, integer, decimal, boolean, date, time, date-time, select, multi-select, signature/image/file references, groups and repeatable tables. Date/time values currently receive basic lexical/parse validation; locale-specific date entry and decimal precision remain future adapter/UI concerns.

## Atomicity and concurrency

The repository port exposes two transaction boundaries:
- `createWithInitialRevision(record, revision)`: persist the record and revision 1 atomically.
- `appendRevision(record, revision, expectedCurrentRevisionId)`: append the immutable revision and update the current pointer atomically only if the expected revision is still current.

The second operation is an optimistic concurrency contract. Storage adapters must enforce the compare-and-swap condition and unique revision identity inside a transaction. The core preflight check is not a substitute for the storage-level atomic condition.

## Explicit non-goals

No SQLite/IndexedDB adapter, asset store, archive lifecycle, contact model, search index, audit event stream, encryption, sync, template migration, PDF generation, or UI is implemented here. Template-version migration is deliberately not implicit; a future explicit migration operation must preserve the original revision and record provenance.

## Validation

Focused tests cover initial atomic persistence, immutable historical snapshots, required and unknown fields, nested groups/tables/assets, stale revision conflicts, template-version pinning, and repository failure propagation. CI runs the record suite alongside model, workspace, template and dependency-boundary checks.
