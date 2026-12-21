# Roadmap | نقشه راه

**Status:** Evidence-informed strategic roadmap — 2026-12-21. Scope and sequencing remain subject to prototype evidence.  
**Technology status:** No production UI framework, database, or document engine is finally selected.

## Guiding rules
- Complete architecture and product validation before broad implementation.
- Build one complete, user-visible vertical workflow before expanding into disconnected features.
- Keep the product accountless and local-first by default; cloud identity/sync is optional future scope.
- Keep Form Runtime and Document Engine separate, with stable shared data contracts.
- Support both flowing documents and fixed-layout canvas documents; do not force one layout model onto every use case.
- Templates and extensions are data-only in the initial product. Never execute arbitrary JavaScript or Python from a template.
- Persian/RTL and English/LTR are first-class requirements, not post-release localization.
- Avoid rebuilding every platform for unrelated small changes; use change-aware and platform-specific CI where practical.
- Full cross-platform release builds are deliberate release activities, not the default for every commit.
- Do not claim a feature is complete based only on a successful build. Require test evidence and, where relevant, visual or physical-device inspection.

## Phase 0 — Product and architecture foundation
- [x] Define product vision and primary product areas.
- [x] Define proposed modular-monolith architecture.
- [x] Define conceptual domain/data model.
- [x] Draft portable template package format.
- [x] Draft security model and threat boundaries.
- [x] Define technology evaluation criteria.
- [ ] Validate requirements against representative real-world workflows: invoice/receipt, agreement, certificate, and attendance/administrative form.
- [ ] Review ownership, licensing, fonts, icons, and third-party asset policy.
- [ ] Define a golden corpus of Persian/English reference documents and expected output checks.

**Exit gate:** each target workflow has a user journey, field catalogue, rules/calculations, representative data, expected PDF/print, and explicit non-goals. Dependency and asset licensing review is recorded.

## Phase 1 — Technology and document-engine proof of concept

### 1A. Current POC evidence
- [x] Build the first bilingual invoice vertical slice in Chromium.
- [x] Inspect one-page Persian and English PDF output and correct RTL/LTR corner behavior.
- [x] Add a 60-row pagination fixture with repeated table headers and PDF page counters.
- [x] Add Playwright checks and PDF artifact generation for the multi-page fixture.
- [ ] Complete cross-engine comparison and record a justified decision.
- [ ] Verify actual Persian complex-script shaping and mixed-direction edge cases beyond the current sample.
- [ ] Verify real printer output and at least one non-Chromium engine.

The current Document Engine POC is evidence of a working narrow browser path, not production readiness. PR #4 and PR #5 remain open Draft PRs; neither is merged. PR #5's two recorded CI runs (50737619318 and 50737607688) completed successfully, including build, browser tests, Persian/English PDF generation, and artifact upload. These runs validate the workflow in Chromium/Linux only.

### 1B. Required benchmark matrix
- [ ] Compare pdfme as a TypeScript/JSON schema and PDF generation reference.
- [ ] Compare edof as a canonical document model, paragraph pagination, serialization, and batch-generation reference.
- [ ] Compare browser-native/Chromium output with at least one alternative rendering path.
- [ ] Evaluate fixed-layout canvas and flowing content separately.
- [ ] Inspect PDF text extraction, font embedding, page dimensions, visual regression, and physical print output.
- [ ] Record dependency licenses, transitive licenses, maintenance signals, platform constraints, and security surface.

### 1C. Document correctness gate
The benchmark must cover Persian-only and English-only paragraphs; mixed Persian/Latin names, IDs, URLs, numbers, and punctuation; Persian, Arabic, and Latin digits with explicit locale policy; glyph joining, ligatures, marks, font fallback, and embedded fonts; RTL tables, mixed-direction cells, long labels, and variable-length fields; 60+ row tables, repeated headers, row splitting, oversized rows, long paragraphs, forced page breaks, widows/orphans; headers, footers, page counters, signatures, images, and QR codes; preview/PDF/print consistency and PDF text extraction.

**Exit gate:** approved golden fixtures pass defined visual, structural, and text-extraction checks. Unsupported cases and limitations are documented. A physical printer comparison is recorded.

### 1D. Storage and recovery gate
- [ ] Define shared storage ports and run the same contract tests against SQLite and IndexedDB prototypes.
- [ ] Prove offline create/read/update/delete and persistence after restart.
- [ ] Define backup manifest, integrity checks, version compatibility, and attachment handling.
- [ ] Test successful restore and rejection of corrupted/incompatible backups.
- [ ] Document PWA browser-profile, quota, eviction, and clear-data risks in the first-run and backup UX.

**Exit gate:** data and attachments survive a verified backup/restore cycle; the same domain contract works across both storage adapters without domain-layer platform branching.

### 1E. Technology decision gate
Do not freeze the stack until document correctness and layout gates pass; shared storage contracts and backup/restore are demonstrated; at least one desktop installation and PWA offline workflow are tested; dependency/asset licenses and maintenance are reviewed; performance, accessibility, and packaging costs are measured; and the decision record compares alternatives and documents consequences.

## Phase 2 — Core foundation
- [ ] Establish repository workspace and module boundaries.
- [ ] Implement versioned template schema, manifest, validation, and migration policy.
- [ ] Implement canonical document model with flow and positioned-layout primitives.
- [ ] Implement domain/application contracts and deterministic error/event behavior.
- [ ] Implement SQLite and IndexedDB adapters behind shared ports.
- [ ] Implement localization foundations: UI locale, document language, content locale, direction, number/date/currency policies.
- [ ] Add automated tests, dependency/license checks, security checks, and change-aware CI.
- [ ] Define safe import/package handling, resource limits, and archive path validation.

**Exit gate:** core modules build/test independently; document/template models round-trip; no UI/database/platform dependency leaks into the domain; storage adapters pass the same contract suite.

## Phase 3 — First usable workflow
Deliver a complete accountless offline workflow: first-run creates a local workspace without login; user opens or creates a versioned template; user fills a form and receives actionable validation; record is saved locally and linked to the exact template version; Document Engine generates a reproducible PDF; user previews, exports, prints, closes, and reopens the app; record and generated output can be backed up and restored.

- [ ] Implement first template authoring/import path.
- [ ] Implement form runtime, validation, conditional rules, and calculations.
- [ ] Implement local record creation, immutable revisions, and archive.
- [ ] Implement deterministic document layout and PDF generation.
- [ ] Implement reopen, export, print, and backup/restore.
- [ ] Validate the complete workflow on desktop and PWA.
- [ ] Add keyboard/accessibility checks and user-facing recovery/error states.

**Exit gate:** an end user completes the full workflow offline on both target client types; data survives restart and verified backup/restore; generated artifacts retain provenance.

## Phase 4 — High-value capabilities
Prioritize only after Phase 3 is stable:
- [ ] Batch generation from CSV/XLSX with column mapping, preview, row validation, cancellation, retry, and per-row results.
- [ ] Advanced tables, repeating regions, calculations, conditional rules, and multiple layouts per template.
- [ ] Certificate issuance, issuer/recipient profiles, unique serials, QR verification, revocation, and history.
- [ ] Rich record search/filter, attachments, archive, and audit history.
- [ ] Snapshot/reprint semantics: distinguish original stored output from regeneration with newer renderer/template versions.

**Exit gate:** batch and issuance workflows are traceable, recoverable, and tested against realistic data volumes. A failed row or revoked certificate cannot silently appear successful.

## Phase 5 — Ecosystem and expansion
- [ ] Template library and package distribution with provenance, compatibility, and trust policy.
- [ ] Import/export ecosystem and documented extension points.
- [ ] Optional synchronization only after explicit identity, authorization, encryption, revision, idempotency, deletion, conflict, retention, and recovery ADRs.
- [ ] Evaluate native mobile clients against actual PWA limitations and storage/printing requirements.
- [ ] Broader accessibility, performance, localization, and platform compatibility improvements.

## Cross-cutting quality gates
- **Security:** malicious template/resource fixtures, ZIP traversal and decompression limits, MIME/content validation, safe renderer boundaries, least-privilege platform permissions, dependency triage.
- **Reliability:** crash/restart tests, migration rollback strategy, backup integrity, restore rehearsal, no silent data loss.
- **Rendering:** golden PDF images, text extraction, fonts, multi-page edge cases, printer output, deterministic metadata policy.
- **Accessibility:** keyboard-only flows, focus order, labels, contrast, screen-reader semantics for form and record workflows.
- **Performance:** representative 1/100/1,000-row workloads, memory and cancellation behavior, large attachments, cold start.
- **CI:** path-aware jobs for domain, UI, POC, docs, and platform shell; full platform release builds only for deliberate release checkpoints.

## Current external research
- docs/research/COMPETITIVE_ANALYSIS.md records the source-level review of pdfme and edof, findings, caveats, and benchmark implications.
- docs/TECHNOLOGY_EVALUATION.md records framework comparison and decision gates.
- Research findings are references, not adoption decisions. Recheck upstream versions and licenses before implementation.

## Release principles
The first public releases should focus on validated desktop/PWA workflows and transparent user-controlled downloads. App-store publication is not a prerequisite for the initial roadmap. Release readiness requires platform-specific installation tests, data persistence checks, backup/restore verification, rendering/print evidence, and documented known limitations.
