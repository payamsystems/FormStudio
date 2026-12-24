# Roadmap | نقشه راه

**Status:** Architecture Baseline 1.0 is documented. Core implementation is underway in a reviewable PR stack; no production-ready release or end-to-end user workflow is claimed.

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
- [ ] Complete threat model, encryption and backup key-recovery ADR.
- [ ] Complete licensing, ownership and bundled-font review.

## Phase 1 — Core contracts and local foundation
- [x] Establish Workspace entity and ID contract.
- [x] Establish injected Clock and ID Generator ports.
- [x] Implement the first accountless createWorkspace use case.
- [x] Add focused workspace behavior tests and a core-boundary check.
- [x] Define Template Schema 0.1.0 and package manifest schema 0.1.0 (PR #17 draft).
- [x] Implement initial template validation and immutable publication use case (PR #17 draft; focused CI run #36 passed after strict-compatible schema correction).
- [ ] Define draft editing/revision persistence and transaction guarantees.
- [ ] Finalize migration compatibility policy and declarative rules contract.
- [x] Define Record and immutable RecordRevision contracts with exact published-template references (PR #18 draft).
- [x] Define atomic record/revision repository operations and optimistic concurrency contract (PR #18 draft).\n- [x] Define shared Workspace, TemplateVersion, Record/Revision and Asset repository ports plus reusable adapter contract suite (PR #19 draft; reference in-memory adapter only).\n- [ ] Implement production SQLite and IndexedDB adapters and run the same contract suite against both.
- [x] Define portable backup manifest 0.1.0, payload integrity validation, path-safety checks and atomic restore target contract (PR #20 draft).\n- [x] Define a strict ZIP64 single-disk container profile (STORE only, UTF-8 ASCII package paths, strict central-directory checks, CRC32 and path collision rejection) and implement a bounded codec (PR #21 draft).\n- [ ] Define encryption/key recovery separately and complete end-to-end restore verification against durable adapters.
- [ ] Validate localization package and direction contracts.
- [ ] Prototype SQLite and IndexedDB adapters only after contracts and backup semantics are ready.

## Phase 2 — First end-to-end local workflow
- [ ] Select and freeze an invoice/receipt acceptance fixture.
- [ ] Create/import and validate a template version.
- [ ] Capture, save, reopen and revise a record offline.
- [ ] Generate a multi-page document through the renderer port.
- [ ] Preserve the original artifact and provenance separately from regeneration.
- [ ] Export/print and validate Persian, English, mixed direction and pagination.
- [ ] Back up and restore into a clean workspace, verifying records and assets.
- [ ] Run the same repository contract suite against desktop and PWA adapters.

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
| Encryption | Open | Threat model, key lifecycle, recovery and UX decision |
| Sync | Deferred | Explicit product need and separate security/conflict ADR |

## Evidence and known limitations
- PR #14 contains the renderer-neutral Document Model 0.1.0 proposal; it is open and unmerged.
- PR #15 records Architecture Baseline 1.0 on a separate documentation branch; it is open and unmerged.
- PR #16 contains the Workspace Core Foundation and passed focused Core Contracts CI at code commit c9c5c6f3cd9bfb05bb127c1efcd24c7617f6f7b1.
- PR #17 introduces Template Schema 0.1.0 and immutable publication. CI run #36 passed TypeScript build, Document Model tests (7/7), Workspace tests (7/7), Template tests (8/8), and core dependency-boundary checks. The strict-mode union-type issue was fixed by expressing the choice default as `anyOf`.
- Tauri 2, SQLite and IndexedDB remain candidates, not implemented production adapters.
- Canonical template fingerprint bytes, package archive security and migration execution remain open; no production importer is claimed.
- PDF semantic extraction and ZWNJ behavior remain unresolved; no production renderer is selected.
- PR #18 introduces the first Record/RecordRevision core slice. Focused Core Contracts CI run #48 passed on code commit `7895e0b33612f4f52b28fb1ea9b5d96dfa1790b7`: TypeScript build, Document Model 7/7, Workspace 7/7, Template 9/9, Record 5/5, and dependency-boundary check. Persistence adapters and a full invoice UI workflow are not yet implemented.\n- PR #19 defines the shared storage adapter boundary and a reusable contract suite. Core Contracts CI run #49 passed on code commit `4d6462b5f6e80f0221d314011822a00add809716`: TypeScript build, Document Model 7/7, Workspace 7/7, Template 9/9, Record 5/5, Storage contract suite 6/6, and dependency-boundary check. Its in-memory implementation is a test reference only; it does not demonstrate durability, restart persistence, SQLite or IndexedDB behavior.\n- PR #20 adds a versioned backup manifest, per-entry SHA-256 validation, path-safety checks, package limits and an atomic restore target port. Core Contracts CI run #73 passed on code commit `01542dbe25a4fc41ae87f80944af3e70d31384f7`: TypeScript build; Document Model 7/7; Workspace 7/7; Template 9/9; Record 5/5; Storage 6/6; Backup 4/4; dependency-boundary check. No production restore is claimed.\n- PR #21 defines and implements a constrained ZIP64 container codec using zip.js 2.28.0: STORE-only entries, strict archive parsing, no encryption/symlinks/directories/executable entries, CRC-32 verification, duplicate/collision/path checks, and configured archive/entry/total limits. CI pending. Encryption/key recovery and real durable restore remain open.\n- No first end-to-end invoice workflow has been completed.
- No Jira Sprint has been started.

## Release principles
Public repository releases and user-controlled downloads are compatible with this roadmap. App-store publication is not a prerequisite. Release readiness requires platform-specific installation tests, data persistence checks, verified backup/restore, and transparent known limitations.
