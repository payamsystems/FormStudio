# Roadmap | نقشه راه

**Status:** Strategic roadmap. Scope and sequencing may change after prototype evidence.

## Guiding rules

- Complete architecture and product validation before broad implementation.
- Build a complete vertical workflow before expanding into many disconnected features.
- Avoid rebuilding every platform for unrelated small changes; use change-aware and platform-specific CI where practical.
- Full cross-platform release builds are deliberate release activities, not the default for every commit.
- Offline-first behavior, Persian/RTL fidelity, backup/restore, and template safety are foundational requirements.
- Do not claim a feature is complete based only on a successful build.

## Phase 0 — Product and architecture foundation
- [x] Define product vision and primary product areas.
- [x] Define proposed modular-monolith architecture.
- [x] Define conceptual domain/data model.
- [x] Draft portable template package format.
- [x] Draft security model and threat boundaries.
- [x] Define technology evaluation criteria.
- [ ] Validate requirements with representative real-world templates.
- [ ] Review ownership, licensing, and third-party asset policy.

## Phase 1 — Technology proof of concept
- [ ] Compare leading desktop/PWA technology candidates.
- [x] Inspect pdfme and edof rendering implementations and representative tests ([source review](./RENDERING_ENGINE_SOURCE_REVIEW.md)).
- [x] Inspect Paged.js and Vivliostyle pagination internals and regression fixtures ([source review](./PAGED_MEDIA_SOURCE_REVIEW.md)).
- [x] Inspect Qt's bidi/shaping pipeline and HarfBuzz Arabic shaping implementation/tests ([source review](./RTL_TEXT_STACK_SOURCE_REVIEW.md)).
- [x] Inspect Chromium Blink's HarfBuzz shaping path and Skia Paragraph/PDF implementation and RTL tests ([source review](./BROWSER_TEXT_PDF_SOURCE_REVIEW.md)).
- [ ] Build a Persian/English document-rendering prototype.
- [ ] Validate RTL shaping, tables, fonts, pagination, PDF, and print.
- [ ] Prove shared domain contracts across desktop and PWA storage adapters.
- [ ] Demonstrate local persistence, backup, and restore.
- [ ] Record evidence and make an explicit technology decision.

## Phase 2 — Core foundation
- [ ] Establish repository workspace and module boundaries.
- [ ] Implement template schema validation and versioning.
- [ ] Implement domain/application contracts.
- [ ] Implement storage adapters and migrations.
- [ ] Implement localization foundations.
- [ ] Add automated tests, security checks, and change-aware CI.

## Phase 3 — First usable workflow
- [ ] Implement a first template authoring/import path.
- [ ] Implement form runtime and validation.
- [ ] Implement local record creation and archive.
- [ ] Implement document layout and deterministic PDF generation.
- [ ] Implement reopen, export, print, and backup/restore.
- [ ] Validate the workflow on desktop and PWA.

## Phase 4 — High-value capabilities
- [ ] Batch generation from CSV/Excel.
- [ ] Advanced tables, repeating regions, calculations, and conditional rules.
- [ ] Multiple layouts per template.
- [ ] Certificate issuance, serials, verification, and revocation.
- [ ] Rich record search, filtering, attachments, and audit history.

## Phase 5 — Ecosystem and expansion
- [ ] Template library and package distribution.
- [ ] Import/export ecosystem and documented extension points.
- [ ] Optional synchronization with explicit conflict handling.
- [ ] Evaluate native mobile clients.
- [ ] Broader accessibility, performance, and localization improvements.

## Release principles

The first public releases should focus on validated desktop/PWA workflows and transparent user-controlled downloads. App-store publication is not a prerequisite for the initial roadmap. Release readiness requires platform-specific installation tests, data persistence checks, backup/restore verification, and documented known limitations.
