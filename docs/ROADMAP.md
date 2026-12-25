# Roadmap | نقشه راه

**Status:** Architecture Baseline 1.0, local invoice workflow, encrypted PWA backup/restore, and the bilingual no-code designer/runtime (scalar/choice fields, nested groups, repeatable tables, root-level declarative rules and calculations) are implemented and validated in an open stacked Draft PR chain #28/#29/#31/#32/#35/#36. Latest PR #36 Core Contracts #484 and Chromium Browser Validation #145 passed on code/test commit bff54e9. All PRs remain unmerged; ordered integration review is pending.

## Delivery rules
- Local work must remain offline-first and accountless.
- Build one coherent local workflow before expanding feature breadth.
- Keep domain/application contracts independent of UI, storage engines, platform APIs and PDF renderers.
- Preserve Persian/RTL and English/LTR, Unicode fidelity, reproducibility and portable backup as foundational requirements.
- Prefer focused, change-aware CI over repeatedly running the full PDF/Qt toolchain.
- Synchronize GitHub, Jira and Confluence with actual evidence and status.
- Do not merge PRs or start a Sprint without explicit authorization.

## Phase 0 — Product and architecture baseline
- [x] Define product scope and real-world document workflows.
- [x] Establish accountless, offline-first local-use principle.
- [x] Establish Modular Monolith and module boundaries (ADR-0004).
- [x] Define renderer-neutral Document Model 0.1.0 proposal (PR #14).
- [x] Define Flow and Positioned document layout modes.
- [x] Define data-only templates and prohibit arbitrary template code.
- [x] Define localization boundaries and Persian/English first-class requirements.
- [x] Record desktop/PWA storage candidates and backup direction.
- [ ] Complete product-wide threat model and security review; backup encryption/key-recovery design is recorded in ADR-0011.
- [ ] Complete licensing, ownership and bundled-font review.

## Phase 1 — Core contracts and local foundation
- [x] Establish Workspace entity and ID contract.
- [x] Establish injected Clock and ID Generator ports.
- [x] Implement the first accountless createWorkspace use case.
- [x] Add focused workspace behavior tests and a core-boundary check.
- [x] Define Template Schema 0.1.0 and package manifest schema 0.1.0 (PR #17 draft).
- [x] Implement initial template validation and immutable publication use case (PR #17 draft; focused CI run #36 passed after strict-compatible schema correction).
- [x] Persist one workspace-scoped editable template draft per template with immutable identity and monotonic update time (PR #31; IndexedDB schema v2).
- [ ] Add draft revision history/branching and cross-tab conflict UX.
- [x] Define the first versioned declarative rules contract in ADR-0013 and Template Schema 0.2.0; preserve Schema 0.1.0 unchanged. Compatibility for future versions remains an explicit migration gate.
- [x] Define Record and immutable RecordRevision contracts with exact published-template references (PR #18 draft).
- [x] Add workspace-scoped record listing to the shared repository port, IndexedDB adapter and reusable contract suite (PR #28; Core Contracts #333).
- [x] Define atomic record/revision repository operations and optimistic concurrency contract (PR #18 draft).
- [x] Define shared Workspace, TemplateVersion, Record/Revision and Asset repository ports plus reusable adapter contract suite (PR #19 draft; reference in-memory adapter only).
- [x] Implement first PWA IndexedDB adapter candidate behind the shared ports and run the reusable contract suite against fake-indexeddb (PR #22; Core Contracts CI #98 passed).
- [ ] Prove full browser-process restart, quota/eviction and Firefox/WebKit behavior; implement the production SQLite/Tauri adapter and run the same contract suite against both real platform adapters.
- [x] Define portable backup manifest 0.1.0, payload integrity validation, path-safety checks and atomic restore target contract (PR #20 draft).
- [x] Define and implement strict ZIP Store profile 0.1.0 with CRC-32, path/metadata checks and pre-read resource limits (PR #21 draft).
- [x] Define encrypted backup envelope 1.0.0, Argon2id password slot, optional recovery-key slot and re-wrapping semantics (ADR-0011; PR #26 draft).
- [x] Implement core encryption/decryption, 1 MiB AES-GCM chunks, Worker KDF, independent Argon2id vector and recovery re-wrap tests (Core Contracts run #281 passed; Chromium Worker/WebCrypto run #61 passed 1/1).
- [x] Validate browser Worker/WebCrypto encryption and recovery round-trip in real Chromium (IndexedDB Browser Validation #63 passed 1/1).
- [x] Implement PWA encrypted export/restore UI with one-time recovery-key display, separate-key acknowledgement and restore preview (PR #29; Core #360; Browser #100).
- [ ] Benchmark KDF on lower-memory/mobile devices; define signature/trust policy and verify cross-adapter recovery.
- [x] Deliver first bilingual no-code template editor and data-entry runtime for scalar and choice fields; publish immutable versions and save records/revisions (PRs #31–#32; PR #32 CI #113 passed).
- [x] Implement nested-group and typed repeatable-table authoring/runtime in Draft PR #35 (Core Contracts #435 and Chromium #125 passed; review/integration pending).
- [x] Implement the first safe declarative rules/calculation engine and PWA authoring/runtime slice in Draft PR #36 (Core Contracts #484 and Chromium #145 passed on bff54e9); Template Schema 0.2.0 adds root-level conditions and numeric calculations while 0.1.0 remains unchanged.
- [ ] Extend rules into nested-group contexts and row-local table formulas; add a visual rule builder and page layouts.
- [ ] Validate localization package and direction contracts.
- [x] Start the PWA IndexedDB adapter prototype after storage and backup contracts (PR #22; Core Contracts CI #98 and Chromium browser run #2 passed); SQLite/Tauri remains pending.
- [x] Implement consistent workspace-scoped snapshot export, Backup Manifest/package assembly and atomic IndexedDB restore (PR #24; Core Contracts CI #207 passed 70 tests; Chromium browser run #38 passed 3/3).
- [x] Implement core atomic restore with new-workspace and replace-existing modes; test rollback on transaction conflict (PR #24; Core #207 and Chromium #38). New-workspace mode remaps workspace, template-version, record, revision and asset IDs, and updates nested asset references; this is covered by real Chromium restore tests.
- [x] Integrate consistent snapshots, strict ZIP, optional encryption and atomic restore in one core workflow (PR #27; five unit tests passed in Core Contracts run #298).
- [x] Pass real Chromium + IndexedDB end-to-end backup workflow and user-facing PWA management UI (PR #27/#29; Browser #67/#94).
- [ ] Add quota-aware streaming, signature/trust policy and cross-adapter recovery verification.

## Phase 2 — First end-to-end local workflow
- [x] Select and freeze the first invoice acceptance fixture and field catalogue (FORM-11 / FORM-42; PR #28).
- [x] Publish and validate the built-in invoice.standard template version 1.0.0 with Persian and English labels.
- [x] Create, save, reopen and revise invoice records offline; revisions remain immutable and records are workspace-scoped.
- [ ] Generate a multi-page document through the renderer port.
- [ ] Preserve the original artifact and provenance separately from regeneration.
- [x] Generate an A4 browser print/PDF from Persian invoice data and verify it in real Chromium (Browser Validation #85); comprehensive text extraction, pagination and golden-corpus testing remain open.
- [x] Verify a workspace backup can restore templates, records, revisions and assets into a new workspace in real Chromium (PR #24; Browser run #38).
- [ ] Run the same repository contract suite against desktop and PWA adapters; only the PWA IndexedDB candidate exists today.

## Phase 3 — High-value product capabilities
- [ ] Advanced tables, repeating regions, calculations and conditional rules.
- [ ] Multiple layouts and reusable template packages.
- [ ] Search, filtering, contacts, attachments and archive history.
- [ ] CSV/spreadsheet mapping and batch generation.
- [ ] Certificate issuance, serials, verification and revocation lifecycle.

## Phase 4 — Ecosystem and optional expansion
- [ ] Template library and trusted package distribution.
- [ ] Documented safe extension points.
- [ ] Optional sync only after separate identity, security and conflict-resolution ADRs.
- [ ] Evaluate native mobile delivery.
- [ ] Expand accessibility, performance, localization and interoperability.

## Technology decision gates
| Area | Current status | Evidence required before selection |
|---|---|---|
| Shared core | TypeScript baseline | Contract tests, strict build and dependency-boundary checks |
| Desktop shell | Tauri 2 candidate | Scoped permissions, packaging, native integration and recovery tests |
| Desktop persistence | SQLite candidate | Migrations, transactions, backup consistency and restore tests |
| PWA persistence | IndexedDB candidate | Quota/eviction behavior, offline restart, export and restore tests |
| PDF renderer | Unselected | Golden corpus visual fidelity, logical text extraction, ZWNJ, search, selection/copy and independent viewers |
| Encryption | Encrypted backup envelope 1.0.0, PWA export/restore UI and recovery-key acknowledgement implemented in Draft PRs #26/#29; live DB encryption remains open | Mobile KDF performance, independent cryptographic review, signature/trust policy and cross-adapter key lifecycle tests |
| Sync | Deferred | Explicit product need and separate security/conflict ADR |

## Evidence and known limitations
- PR #14 contains the renderer-neutral Document Model 0.1.0 proposal; it is open and unmerged.
- PR #15 records Architecture Baseline 1.0 on a separate documentation branch; it is open and unmerged.
- PR #16 contains the Workspace Core Foundation and passed focused Core Contracts CI at code commit c9c5c6f3cd9bfb05bb127c1efcd24c7617f6f7b1.
- PR #17 introduces Template Schema 0.1.0 and immutable publication. CI run #36 passed TypeScript build, Document Model tests (7/7), Workspace tests (7/7), Template tests (8/8), and core dependency-boundary checks. The strict-mode union-type issue was fixed by expressing the choice default as `anyOf`.
- IndexedDB now has a first PWA adapter candidate in Draft PR #22; it is not production-accepted until real-browser persistence, quota, eviction and backup tests pass. Tauri 2 and SQLite remain candidates without an adapter.
- Canonical template fingerprint bytes, package archive security and migration execution remain open; no production importer is claimed.
- PDF semantic extraction and ZWNJ behavior remain unresolved; no production renderer is selected.
- PR #18 introduces the first Record/RecordRevision core slice. Focused Core Contracts CI run #48 passed on code commit `7895e0b33612f4f52b28fb1ea9b5d96dfa1790b7`: TypeScript build, Document Model 7/7, Workspace 7/7, Template 9/9, Record 5/5, and dependency-boundary check. Persistence adapters and a full invoice UI workflow are not yet implemented.
- PR #19 defines the shared storage adapter boundary and a reusable contract suite. Core Contracts CI run #49 passed on code commit `4d6462b5f6e80f0221d314011822a00add809716`: TypeScript build, Document Model 7/7, Workspace 7/7, Template 9/9, Record 5/5, Storage contract suite 6/6, and dependency-boundary check. Its in-memory implementation is a test reference only; it does not demonstrate durability, restart persistence, SQLite or IndexedDB behavior.
- PR #20 adds a versioned backup manifest, per-entry SHA-256 validation, path-safety checks, package limits and an atomic restore target port. Core Contracts CI run #73 passed on code commit `01542dbe25a4fc41ae87f80944af3e70d31384f7`: TypeScript build; Document Model 7/7; Workspace 7/7; Template 9/9; Record 5/5; Storage 6/6; Backup 4/4; dependency-boundary check. No production restore is claimed.
- PR #21 adds a strict ZIP Store-only container codec: bounded preflight, ASCII path allowlist, duplicate/metadata rejection, no compression/ZIP64/extra fields/symlink attributes, contiguous local records, CRC-32 for all entries, canonical manifest serialization, deterministic payload ordering and SHA-256 payload validation. Core Contracts CI run #89 passed on code commit `64fca79af8bb2fb3128ad1766e44ba81cf52a804`: TypeScript build; Document Model 7/7; Workspace 7/7; Template 9/9; Record 6/6; Storage 6/6; Backup 5/5; ZIP codec 9/9; dependency-boundary check. No encryption, production adapter or end-to-end restore is included.
- PR #26 adds encrypted backup envelope 1.0.0 with AES-256-GCM chunking, Argon2id password slot, optional 256-bit recovery key and key-slot re-wrap. Core Contracts CI run #284 passed on code commit `daef64d76c8f0d65abeb455615edc4f6ff633faf`: TypeScript build, all core/storage/backup suites, encrypted envelope 8/8 and dependency-boundary check. IndexedDB Browser Validation run #63 passed 1/1: Chromium Worker/WebCrypto password and recovery-key round-trip in 941 ms on the CI runner. This does not prove performance on low-memory/mobile devices or encrypt the live workspace database.
- [x] Validate encrypted export, wrong-passphrase no-write behavior, recovery-key restore, full entity-ID remapping, nested asset references and workspace isolation in real Chromium + IndexedDB (Browser Validation run #67 passed 1/1; 586 ms on CI runner).
- PR #27 integrates snapshot, package creation/validation, strict ZIP, optional encryption and atomic restore in one platform-neutral workflow. Core Contracts run #298 passed five workflow tests; Browser Validation #67 passed the full encrypted IndexedDB export/restore path 1/1.
- PR #29 adds PWA backup management UI and one-use prepared restore handles. Core Contracts run #360 passed all suites, including backup workflow 7/7; IndexedDB Browser Validation #100 passed the backup UI test 1/1, covering recovery-key acknowledgement/download, encrypted export, wrong-passphrase rejection, recovery-key restore into a new workspace and explicit plaintext export. This does not encrypt the live database.
- PR #31 adds a separate workspace-scoped TemplateDraft repository, additive IndexedDB schema v2 migration, backup/restore inclusion for drafts, and the first bilingual no-code editor/runtime. Core Contracts run #401 passed 88 tests and the dependency-boundary check, including explicit workspace-existence enforcement on draft save. Real Chromium Browser Validation run #107 passed all six workflows, including the new template designer journey (1/1: create, save, reload, reopen, publish and fill). The general document layout designer remains out of scope.
- PR #28 implements the first accountless local invoice workflow: built-in localized invoice template, IndexedDB workspace/record persistence, immutable revisions, workspace switching, USD/EUR/GBP selection, line items, tax calculation, A4 print/PDF and UI-level duplicate invoice-number check. Core Contracts run #333 and IndexedDB Browser Validation run #85 passed on code commit `9821d2ad05d21913198fb259fe26d7b601dc1ceb`. The browser test verifies create/reload/revise, Persian invoice data with English UI, PDF generation, duplicate-number rejection and isolation across two workspaces. This is one built-in template, not the general no-code designer.
- No Jira Sprint has been started. No PR has been merged.

## Release principles
Public repository releases and user-controlled downloads are compatible with this roadmap. App-store publication is not a prerequisite. Release readiness requires platform-specific installation tests, data persistence checks, verified backup/restore, and transparent known limitations.

- PR #22 adds the first native IndexedDB PWA adapter with version-1 object stores, unique template/revision indexes, atomic record/revision transactions, optimistic concurrency, binary assets, health and close/versionchange handling. Core Contracts CI run #98 passed on code commit `dd2b6ec72ccaed5272666ac05203e6ad11942432`: TypeScript build; Document Model 7/7; Workspace 7/7; Template 9/9; Record 6/6; Storage 6/6; Backup 5/5; ZIP 9/9; IndexedDB 13/13; dependency-boundary check. fake-indexeddb is in-memory and does not prove real browser durability, quota/eviction behavior or production backup/restore.
- PR #23 adds real Chromium persistence/transaction tests. IndexedDB Browser Validation run #2 passed 2/2; Core Contracts run #104 passed the build, 62 tests and dependency-boundary checks. The browser test verifies page-reload persistence, atomic rollback after a second-store conflict and concurrent revision compare-and-swap. Full browser-process restart, quota/eviction and Firefox/WebKit remain untested.

- PR #24 adds workspace-scoped TemplateVersion, RecordRevision and StoredAsset data; consistent single-readonly-transaction snapshots; canonical JSON and SHA-256 package assembly; and atomic restore with new-workspace/replace-existing modes and rollback guarantees. New-workspace mode remaps Workspace, TemplateVersion, Record, Revision and Asset IDs and updates nested asset references; verified by real Chromium Browser run #67. Core Contracts CI run #207 passed on code commit `126081f65cd6fb01b2ebf6ea97e2915dfb367e19` (70 tests plus build and dependency-boundary check); IndexedDB Browser Validation run #38 passed 3/3 real Chromium tests. The browser suite verifies workspace-only snapshot/ZIP export and new-workspace restore with asset filename/byte preservation. Replace-existing rollback is covered by the fake-indexeddb suite. Lower-memory/mobile KDF benchmark, independent cryptographic review, quota handling and SQLite/Desktop adapter integration remain open.
