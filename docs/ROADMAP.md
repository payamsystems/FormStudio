# FormStudio — Product Roadmap

**Reconciled:** 2026-12-25  
**Status source:** GitHub implementation branches and CI, Jira FORM, and Confluence Software Development space.  
**Current delivery stage:** First usable PWA workflow is implemented in reviewable, unmerged PRs. The project is not yet a production release.

## Product direction

FormStudio is an offline-first, accountless, cross-platform application for creating reusable forms and printable documents, managing the records created from them, and preserving those records locally. Persian/RTL and English/LTR are first-class. Local use must not require registration, username, password, or an online account.

The MVP should prove one coherent journey before expanding breadth:

**Create workspace → design/publish template → fill form → save immutable record revision → render/print document → back up → restore.**

Templates are declarative data, never arbitrary executable code. Shared domain/application contracts remain independent of UI and platform storage. Sync, collaboration and mobile clients are later optional capabilities, not MVP prerequisites.

## Planning and completion rules

- This roadmap is the strategic source of truth; `PROJECT_STATUS.md` records evidence and current limitations.
- A feature is complete only when its user-facing behavior, relevant automated tests, platform-specific evidence and documentation are present.
- CI success is evidence for the tested commit and scope only; it is not blanket production certification.
- Every meaningful increment updates GitHub docs, related Jira issues and Confluence.
- Context7 is used for current library/API documentation before relevant implementation.
- PRs remain reviewable and unmerged until explicitly authorized. Do not start a Sprint without explicit authorization.
- Prefer grouped vertical slices and focused CI over repeated broad rebuilds.
- Never mark an entire phase complete while a release-critical gate inside it remains open.

## Current baseline — reconciled 2026-12-25

The following capabilities exist in the active Draft PR stack, not yet on `main`:

- Modular-monolith and renderer-neutral architecture baseline; TypeScript core contracts; accountless workspace model.
- Versioned declarative template schema and immutable publication; records bound to exact template versions with immutable revisions.
- Shared storage ports and a PWA IndexedDB adapter with real Chromium tests.
- Workspace-scoped consistent backup snapshot, strict Store-only ZIP package, encrypted backup envelope/recovery-key flow, and PWA backup/restore management UI.
- First persistent invoice workflow with local workspace isolation, revision history and browser print/Save-as-PDF path.
- Bilingual no-code template designer/runtime; PR #32 adds choice fields, PR #35 adds nested/repeatable structures, and PR #36 adds root-level declarative rules/calculations using Template Schema 0.2.0. All current-head Core and Chromium validation pairs passed.

**Important boundary:** the feature stack PRs #28/#29/#31/#32/#35/#36 are open Drafts. Their exact branch bases form a coherent ordered chain, but the implementation is not integrated into `main`. The PWA is the only implemented client path. SQLite/Tauri desktop storage is not implemented. Persian PDF semantic text extraction, search, selection/copy and ZWNJ fidelity remain unresolved release gates; no production PDF renderer is selected.

## Phase 0 — Product definition and architecture baseline

**Status: substantially complete; maintenance items remain.**

Completed:
- Product vision, accountless/offline-first principles and primary workflows.
- Modular-monolith direction and module/dependency boundaries.
- Renderer-neutral document model 0.1.0 and Flow/Positioned layout concepts.
- Template schema/versioning, record/revision, storage, backup and security contracts.
- Competitor/source-level research and documented architecture decisions.

Remaining:
- Validate the requirements against a representative template corpus: invoice/receipt, contract/agreement, certificate, administrative/attendance form and checklist.
- Finish ownership, license/provenance and third-party asset policy.
- Keep ADRs synchronized when evidence changes a provisional decision.

**Exit gate:** representative workflows and acceptance fixtures are agreed; all accepted/provisional/open technology decisions are clearly recorded.

## Phase 1 — Technical proof and architecture decisions

**Status: partially complete; the core architecture decision is accepted, but renderer and desktop decisions remain open.**

Completed:
- Source-level research of pdfme, edof, Paged.js, Vivliostyle, Qt/HarfBuzz and Chromium/Blink/Skia.
- Persian/English rendering corpus and renderer-neutral model prototype.
- PWA IndexedDB persistence, backup and restore validated in real Chromium.
- Evidence-driven decision to keep the document model renderer-neutral and defer production renderer selection.

Remaining:
- Close or explicitly defer the bounded PDF ActualText/ZWNJ experiment with a recorded decision.
- Build and validate the desktop SQLite/Tauri adapter against the shared storage contract suite.
- Run broader browser/platform durability, quota/eviction and recovery tests.

**Exit gate:** no unsupported claim of cross-platform readiness; desktop and PDF technology choices are made only after reproducible acceptance evidence.

## Phase 2 — Core domain and local persistence

**Status: core contracts and first PWA adapter are implemented in the Draft stack; production hardening and desktop adapter remain.**

Completed in current PR stack:
- Workspace, template schema/versioning, record/revision and document-model contracts.
- Shared storage ports and reusable contract tests.
- IndexedDB schema/adapter and migrations used by the current PWA workflow.
- Workspace-scoped assets and snapshot export.
- Strict ZIP Store-only backup package validation and SHA-256 integrity checks.
- Encrypted backup envelope, recovery-key path and safe PWA restore flow.
- Dependency-boundary checks and focused Core/Chromium CI.

Remaining:
- Implement SQLite/Tauri adapter and run the same storage contract suite.
- Complete workspace lifecycle (rename/archive/restore/switching edge cases) and robust multi-tab/cross-tab behavior.
- Address browser quota, persistent-storage request, eviction, process-restart and user-cleared-data guidance.
- Evaluate full entity-ID remapping on import; current collision behavior fails safely rather than remapping every entity.
- Independent cryptographic/security review and key recovery usability tests.
- Define and test schema migration/backup compatibility across app versions.

**Exit gate:** same domain contract suite passes on PWA and desktop adapters; backup/restore is tested across upgrades and failure scenarios; known browser data-loss risks are visible to users.

## Phase 3 — First usable template and record workflow

**Status: first vertical slice implemented and browser-validated in Draft PRs; designer coverage is incomplete.**

Completed:
- Workspace dashboard and local workspace creation.
- Built-in invoice template and persistent invoice workflow.
- Immutable record revisions and exact template-version binding.
- Persian/English template labels and initial field palette.
- Draft/save/reopen/publish/fill lifecycle.
- Single-select and multi-select authoring/runtime added in PR #32; Core and real Chromium workflow passed.
- Print/Save-as-PDF path for the first invoice workflow.
- PWA backup management UI with encrypted export, recovery key and restore preview/commit.

Remaining:
1. Extend declarative rules into nested-group contexts and row-local table formulas; design a visual rule builder.
2. Add signature, image and file fields with asset lifecycle and validation.
3. Improve draft history, autosave, conflict handling and cross-tab editing.
4. Add reusable template import/export and compatibility/migration UX.
5. Add richer record list, archive, search, filtering, deletion/voiding and attachments.
6. Add contacts/person records and links to business documents.

**Exit gate:** users can design, publish, fill, edit, search, print and safely back up a representative invoice/receipt and agreement workflow without developer intervention.

## Phase 4 — Document designer and production rendering

**Status: foundational model and first print path exist; general page-layout designer and production PDF acceptance are not complete.**

Work:
- Build visual page-layout designer with Flow and Positioned modes.
- Add page size/margins, headers/footers, page numbering, sections, tables, images and reusable layout presets.
- Implement predictable pagination, repeated table headers, keep-together rules, page breaks and overflow diagnostics.
- Define renderer adapter contract and maintain a shared golden corpus for Persian, Arabic-script, English and mixed-direction content.
- Validate embedded fonts, shaping, bidi, ZWNJ, logical text extraction, search, selection/copy and independent PDF viewers.
- Record provenance: source record/revision, template/layout version, renderer version and artifact digest.
- Add print/PDF regression artifacts and visual diffs.

**Release gate:** visual fidelity and semantic text fidelity both pass. A visually correct PDF that loses logical text or ZWNJ is not accepted as production-ready. Keep renderer choice open until the evidence passes.

## Phase 5 — Records, archive and business workflows

**Work:**
- Contacts/person directory and reusable contact fields.
- Search, filtering, sorting and saved views across records.
- Archive, attachments, audit history and record lifecycle.
- Invoice/receipt improvements: numbering policy, payments, void/cancel history, configurable tax/currency rules and locale-aware formatting.
- Agreement/contract workflow with clauses, parties, dates and signatures.
- Administrative forms, attendance and checklists.

**Exit gate:** at least two high-value real-world workflows are complete end-to-end, including history, archive, print and backup.

## Phase 6 — Batch operations and data exchange

**Work:**
- CSV/XLSX import with column mapping, preview, row-level validation and error report.
- Batch document generation with progress, cancellation and partial-failure reporting.
- Export records and templates in documented, versioned formats.
- Large-data performance and memory limits for PWA and desktop.

**Exit gate:** repeatable bulk generation is reliable, auditable and does not corrupt or partially overwrite records on failure.

## Phase 7 — Certificates and issuance

**Work:**
- Issuer/recipient model, serial allocation and issuance lifecycle.
- QR verification and public verification payload design.
- Revocation, expiry and verification history.
- Tamper-evident artifact metadata and privacy-aware verification.
- Clear separation between locally generated certificates and any future hosted verification service.

**Exit gate:** issuance and verification are secure, explainable and independently testable; hosted service is optional.

## Phase 8 — Security, quality and release readiness

**Work:**
- Threat model covering malicious templates, imports, ZIPs, assets, local data, recovery keys and desktop permissions.
- Dependency/license inventory, provenance and supply-chain checks.
- Fuzz/property tests for schemas, ZIP parsing, import and restore.
- Accessibility, keyboard navigation, localization completeness and performance budgets.
- Cross-platform install/update/uninstall and data migration tests.
- Documented privacy model, backup recovery guidance and known limitations.
- Release packaging for PWA and desktop with reproducible builds and user-controlled downloads.

**Exit gate:** security review, data recovery, PDF/RTL acceptance, platform tests, licensing and release documentation are complete.

## Phase 9 — Ecosystem and optional expansion

**Deferred until the local product is dependable:**
- Curated template library and package distribution.
- Signed/trusted template publisher ecosystem.
- Optional synchronization with explicit identity, encryption, conflict resolution and recovery design.
- Collaboration and shared workspaces.
- Native mobile clients, evaluated only after desktop/PWA workflows and UX are stable.
- Extension points and integrations with documented permission boundaries.

**Exit gate:** each optional capability has a separate threat model, ADR, privacy review and clear opt-in UX.

## Recommended next execution sequence

1. **Complete ordered integration review of the feature stack** PR #28 → #29 → #31 → #32 → #35 → #36. Current-head Core and Chromium checks pass; non-approving COMMENT reviews are posted, but no APPROVE review or merge authorization exists.
2. **After explicit merge authorization**, integrate the stack in dependency order, then run a fresh full Core Contracts and Chromium acceptance pair on the resulting main/integration head.
3. **Strengthen the real workflow**: archive/search and agreement template, with backup/restore round-trip.
4. **Build the visual document layout designer** against the renderer-neutral model.
5. **Resolve PDF semantic RTL/ZWNJ acceptance** and only then select/ship a production renderer.
6. **Implement SQLite/Tauri desktop adapter** using the shared storage contract suite.
7. **Complete security/release gates**, then broaden to batch import, certificates and ecosystem features.

This sequence prioritizes the product's core promise over speculative integrations and avoids treating every planned feature as an MVP blocker.

## Current template-authoring implementation chain

The complete authoring increment is stacked as [PR #28](https://github.com/payamsystems/FormStudio/pull/28) → [PR #29](https://github.com/payamsystems/FormStudio/pull/29) → [PR #31](https://github.com/payamsystems/FormStudio/pull/31) → [PR #32](https://github.com/payamsystems/FormStudio/pull/32) → [PR #35](https://github.com/payamsystems/FormStudio/pull/35) → [PR #36](https://github.com/payamsystems/FormStudio/pull/36). PR #35 implements nested/repeatable groups and typed tables (Core #438, Chromium #126 passed). PR #36 implements Schema 0.2.0 root-level conditions/calculations (Core #484, Chromium #145 passed on bff54e9). All feature PRs remain Draft/open/unmerged. Jira [FORM-61](https://cafenetpayamsystem.atlassian.net/browse/FORM-61) and [FORM-19](https://cafenetpayamsystem.atlassian.net/browse/FORM-19) remain In Progress pending ordered integration and remaining acceptance criteria. See [Integration Readiness](https://github.com/payamsystems/FormStudio/blob/feat/declarative-rules-calculations/docs/INTEGRATION_READINESS.md).

## Explicit non-goals for the current MVP

- Mandatory account, login or cloud dependency.
- Cloud sync/collaboration as a prerequisite.
- App-store publication as a prerequisite.
- Microservices.
- Arbitrary code execution inside templates.
- Production PDF renderer selection before the RTL/semantic acceptance gate.
