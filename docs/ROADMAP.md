# Roadmap | نقشه راه

**Status:** Updated to Architecture Baseline 1.0. The product architecture is stable enough to guide MVP core development; individual platform and renderer choices remain evidence-gated.

## Guiding rules

- Build one complete, useful vertical workflow before broadening feature scope.
- Keep local workflows independent of network availability and mandatory accounts.
- Preserve Persian/RTL, English/LTR, data portability, reproducibility, and backup/restore as foundational requirements.
- Use evidence, not intention, to report completion.
- Prefer grouped, meaningful changes and change-aware CI over repeated full rebuilds.
- GitHub documentation, Jira execution tracking, and Confluence decisions/status must remain synchronized.
- Do not start a Sprint or merge a pull request without explicit authorization.

## Phase 0 — Product and architecture foundation

- [x] Define product vision and primary product areas.
- [x] Define accountless, offline-first local-use principle.
- [x] Establish modular-monolith architecture and module boundaries (Architecture Baseline 1.0).
- [x] Establish renderer-neutral document core direction and schema 0.1.0.
- [x] Define template safety boundary: declarative data-only templates; no arbitrary code.
- [x] Define localization boundaries and Persian/English first-class requirements.
- [x] Define platform storage candidates and portable backup direction.
- [ ] Complete threat model and encryption/backup confidentiality ADR.
- [ ] Complete representative workflow requirements and first vertical-slice acceptance set.
- [ ] Complete ownership, licensing, dependency and bundled-font review.

## Phase 1 — Core contracts and local foundation

- [ ] Finalize workspace lifecycle and domain/application ports.
- [ ] Finalize Template Schema and immutable Template Version contract.
- [ ] Implement records and revision contract.
- [ ] Implement Form Runtime and restricted rules contract.
- [ ] Implement renderer-neutral Document Core 0.1.0 integration.
- [ ] Define storage repository/transaction contracts and shared adapter test suite.
- [ ] Define versioned portable workspace backup package and restore validation.
- [ ] Establish localization package and direction contract.
- [ ] Add architecture dependency checks and focused CI workflows.

## Phase 2 — First end-to-end local workflow

- [ ] Select one representative invoice/receipt workflow and freeze its acceptance fixtures.
- [ ] Create/import a template and validate its schema.
- [ ] Capture and revise a record offline.
- [ ] Generate a multi-page document through the renderer port.
- [ ] Save and reopen the original artifact; distinguish this from regeneration.
- [ ] Export/print and verify Persian, English, mixed direction, pagination and text semantics.
- [ ] Back up the workspace, restore into a clean workspace, and verify records/assets/artifacts.
- [ ] Validate the same use case on desktop and PWA adapters.

## Phase 3 — High-value product capabilities

- [ ] Advanced tables, repeating regions, calculations and conditional rules.
- [ ] Multiple layouts and reusable template packages.
- [ ] Search, filtering, contacts, attachments and archive history.
- [ ] CSV/spreadsheet mapping and batch generation.
- [ ] Certificate issuance, serials, verification and revocation lifecycle.

## Phase 4 — Ecosystem and optional expansion

- [ ] Template library and trusted package distribution.
- [ ] Documented safe extension points.
- [ ] Optional sync only after separate identity/security/conflict ADRs.
- [ ] Evaluate native mobile delivery.
- [ ] Accessibility, performance, localization and interoperability expansion.

## Technology decision gates

| Decision | Current position | Exit evidence |
|---|---|---|
| Shared core | TypeScript baseline | Domain/application contract tests and dependency boundary checks |
| Desktop | Tauri 2 + Rust leading candidate | Install/update, scoped filesystem/SQL permissions, backup/restore, offline E2E |
| PWA storage | IndexedDB leading candidate | Quota/persistence behavior, browser restart/offline tests, export/restore and eviction messaging |
| Desktop storage | SQLite leading candidate | Migrations, transaction behavior, backup consistency, recovery and contract tests |
| PDF renderer | Unselected | Golden corpus visual + semantic extraction + selection/copy + independent viewers |
| Encryption | Open | Threat model, key lifecycle, recovery and user-experience review |
| Sync | Deferred | Separate architecture/security ADR and explicit user need |

## Current evidence and limitations

- The renderer-neutral Document Model 0.1.0 is implemented in PR #14 as a reviewable proposal; do not treat it as merged production baseline until reviewed and merged.
- Earlier browser/Qt rendering POCs are evaluation artifacts, not production renderer selection.
- Persian PDF extraction and ZWNJ behavior remain unresolved; the latest bounded ActualText experiment is not accepted as production-ready.
- The first usable workflow has not yet been delivered end-to-end.
- Jira Sprint has not been started.

## Release principles

Public repository releases and user-controlled downloads are compatible with this roadmap. App-store publication is not a prerequisite. Release readiness requires platform-specific installation tests, data persistence checks, verified backup/restore, and transparent known limitations.
