# Roadmap | نقشه راه

**Status:** Phase 2 core-model work has started. Renderer research is closed for now with PDF text fidelity explicitly deferred; no production renderer or framework is selected.

## Architecture checkpoint — 2026-12-24\n\n- Accepted [ADR-0003](adr/ADR-0003-renderer-neutral-document-core.md): do not choose Qt or Chromium as the production renderer yet; close broad renderer research and start renderer-neutral core development.\n- The only remaining renderer investigation is one bounded ActualText-on-original-runs experiment. PDF search/selection/copy-paste remains a production export gate, but it does not block the document model, template/form logic, or storage contracts.\n- First core increment: Document Model schema 0.1.0, strict validation, exact-Unicode round-trip, and table invariants (PR #14).\n\n## Guiding rules

- Complete architecture and product validation before broad implementation.
- Build a complete vertical workflow before expanding into many disconnected features.
- Keep the domain/document model independent from UI, platform, and renderer implementations.
- Avoid rebuilding every platform for unrelated small changes; use change-aware and platform-specific CI where practical.
- Offline-first behavior, Persian/RTL fidelity, backup/restore, and template safety are foundational requirements.
- Do not claim a feature is complete based only on a successful build; retain test logs and inspect generated artifacts.
- Keep GitHub, Jira, and Confluence project records synchronized. Record actual state, evidence, decisions, dependencies, risks, and open questions.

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
- [x] Inspect pdfme and edof rendering implementations and representative tests ([PR #9](https://github.com/payamsystems/FormStudio/pull/9)).
- [x] Inspect Paged.js and Vivliostyle pagination internals and regression fixtures ([PR #10](https://github.com/payamsystems/FormStudio/pull/10)).
- [x] Inspect Qt's bidi/shaping pipeline and HarfBuzz Arabic shaping implementation/tests ([PR #11](https://github.com/payamsystems/FormStudio/pull/11)).
- [x] Inspect Chromium Blink's HarfBuzz shaping path and Skia Paragraph/PDF implementation and RTL tests ([PR #11](https://github.com/payamsystems/FormStudio/pull/11)).
- [x] Complete shared renderer-neutral Persian/English corpus and reproducible Chromium comparison harness.
- [ ] Complete Chromium PDF validation: five-page visual output is available, but independent Poppler/MuPDF extraction does not recover Persian phrases in clean logical order; viewer search/copy-paste remains unverified.
- [ ] Complete Qt 6/QTextDocument/QTextLayout/QPdfWriter adapter acceptance: CI run #52 passed; visual table order is corrected, but Poppler/MuPDF extraction reports zero ZWNJ and Persian text is not recovered as clean logical Unicode.
- [ ] Compare Qt and Chromium visual output, pagination, font behavior, PDF text extraction, and copy/paste in independent viewers.
- [ ] Validate RTL shaping, tables, fonts, pagination, PDF, and print.
- [ ] Prove shared domain contracts across desktop and PWA storage adapters.
- [ ] Demonstrate local persistence, backup, and restore.
- [ ] Record evidence and make an explicit technology decision.

### Current active increment — Qt adapter added

Branch: `poc/qt-rendering-corpus-adapter` (stacked on PR #12).

- Added `native/qt-renderer/main.cpp` and CMake target. The adapter reads the same JSON corpus, converts inline `bdi` runs to Unicode directional isolates, and writes an A4 PDF through Qt 6 QTextDocument/QPdfWriter.
- Added a README describing the HTML-subset constraints, font fallback, build instructions, and evidence boundaries.
- Jira follow-up [FORM-60](https://cafenetpayamsystem.atlassian.net/browse/FORM-60) is In Progress for ZWNJ preservation and PDF text extraction/search/copy-paste fidelity. Related rendering items FORM-12, FORM-21, FORM-22, FORM-44, FORM-50, and FORM-51 are In Progress; no Sprint has been started.
- Extended focused CI to install Qt 6 and Noto fonts, compile the adapter, generate a second PDF, check multi-page output, and verify the final row text.
- **Initial evidence:** CI run #29 built the adapter and generated a 5-page A4 PDF with all 60 rows. CI run #40 passed after the explicit RTL cell-order correction. The Qt 6.10.2 PDF is 5 A4 pages; all 5 pages were visually inspected, the mixed-direction table now has the expected RTL column order, repeated headers are present, and rows 1–60 are present. Poppler extraction still reports zero U+200C ZWNJ characters in the Qt PDF, so text semantics remain unresolved. The Chromium PDF preserves ZWNJ in Poppler output but inserts spaces between many glyphs. Neither output is yet accepted for search/copy-paste. Do not claim Qt runtime parity or select a renderer before the bounded PDF text-semantics experiment and independent viewer checks.

### Chromium corpus implementation and validation

Branch: `poc/shared-rtl-rendering-corpus` (stacked on PR #5).

- Added `fixtures/rendering-corpus.json` with Persian joining, ZWNJ, Persian code points/marks, LTR, mixed-direction identifiers/email/URLs, numerals, punctuation, long wrapping, font fallback, mixed-direction table cells, and 60-row pagination.
- Added a Playwright Chromium test that creates a PDF and screenshot, checks direction metadata and row retention, parses the PDF with PDF.js, and asserts page count and selected extractable text.
- Added `docs/RENDERING_COMPARISON_PLAN.md` defining the Qt adapter contract and comparison gates.
- CI run #22 succeeded: TypeScript build, all 6 Playwright tests, Chromium PDF generation, and artifact upload passed.
- The generated corpus PDF is 5 A4 pages. All 5 pages were rasterized and visually inspected: Persian joining/ZWNJ, mixed RTL/LTR fields, long text, table layout, repeated table headers, and all 60 rows appear visually intact in this Chromium run.
- PDF.js did not recover Persian text as clean logical Unicode in the earlier attempt. Poppler/pdftotext recovered expected character sequences after compatibility normalization, but its raw output inserts spaces between many glyphs. Search/copy-paste semantics remain open and must be tested in independent PDF viewers.
- Artifact: run #22 (51543097067), artifact 17749808553, SHA-256 d9f32b760f59c052cb07ee6397bfbd722758827e65d4a1c048be1a450a817a85.
- PDF SHA-256: 2f601ad41f39eaf628e5b8a4a1d946ed31ee091cf9e0db543f0362db50bf6919; screenshot SHA-256: 1db57b01008e74e3b94df948a0d9103ba81c673808ff301d88268035f31c6d50.
- Jira follow-up [FORM-60](https://cafenetpayamsystem.atlassian.net/browse/FORM-60) is In Progress for ZWNJ preservation and PDF text extraction/search/copy-paste fidelity. Related rendering items FORM-12, FORM-21, FORM-22, FORM-44, FORM-50, and FORM-51 are In Progress; no Sprint has been started.
- Do not mark the cross-renderer comparison or renderer selection complete.

### Latest PDF text-extraction diagnostic — CI run #52\n\n- Downloaded and inspected artifact `17751397981` from run `51545688238`; artifact SHA-256 `e63abbbe6c6bef45765e1eb7d579dafc077e31b35f692de62ddd84f9112b5c74`.\n- Both PDFs are five A4 pages. PyMuPDF/MuPDF 1.26.7 reports 7 U+200C occurrences in Chromium and zero in Qt; neither output recovers the complete Persian fixture phrases in clean logical order. Latin identifiers, email, and final row IDs remain extractable.\n- Exact PDF hashes and the independent Poppler/MuPDF results are recorded in [PDF_TEXT_EXTRACTION_DIAGNOSTIC.md](PDF_TEXT_EXTRACTION_DIAGNOSTIC.md).\n- Context7 documentation confirms Qt raw/plain text distinctions and PDF.js text-item direction/EOL metadata; it does not prove a root cause for the observed PDF mapping.\n- Next increment is deliberately bounded to one remediation cycle: instrument source → QTextDocument → PDF extraction, run a Poppler/MuPDF/PDF.js assertion matrix, normalize fonts, and test two independent PDF viewers. If neither candidate passes, record a decision and move on with an explicit text-accessibility strategy rather than continuing open-ended renderer research.\n\n### CI run #58 — source-to-PDF diagnostic\n\n- Run #58 succeeded at commit 74bca8d33830eb6a057f19baf3ebcd444dedb87d; artifact 17752670977 (SHA-256 ca5dc8bcb421583a75af32ca1fa4fe17d17c4129615f8ba76903d3a48943c9c3).\n- Qt source/document diagnostics: 11 U+200C code points in full JSON; 7 in the rendered QTextDocument (the PAGE-01 fixture is replaced by a custom table). The Qt PDF extraction still returns zero. Chromium PDF extraction returns 7. Both have five pages and retain Latin smoke tokens.\n- Qt 6.10.2 qpdf.cpp v6.10.2 contains a disabled #if 0 ActualText path for complex languages; source reference and interpretation are recorded in docs/PDF_TEXT_EXTRACTION_DIAGNOSTIC.md. A page-level ActualText feasibility probe restores ZWNJ but fails text-selection granularity.\n- Next and final bounded remediation cycle: per-text-run ActualText, then independent viewer search/copy/paste. If that does not pass, record the architecture decision and move to product-core work with an explicit text-accessibility requirement.\n\n### Local ActualText feasibility experiment\n\n- Per-block ActualText overlay restored 33/33 corrected corpus tokens and all 7 rendered U+200C characters; the five page rasters are pixel-identical to the Qt baseline.\n- It is not accepted: PyMuPDF search rectangles are zero-width, Poppler text order needs review, and pdffonts reports an xref reconstruction warning. The corrected corpus token expectations are committed at 21040e7c2d2e6e618dce9fcecc74dd08502b3012; CI run #62 succeeded (artifact 17753168151). Raw extraction still matches only 14/33 tokens for Chromium and 13/33 for Qt.\n- One final bounded experiment remains: ActualText on the original shaped text runs, then valid-PDF and independent viewer selection/search/copy-paste checks.\n\n### Corrected corpus CI — run #62\n\n- CI run #62 passed at commit 21040e7c2d2e6e618dce9fcecc74dd08502b3012; artifact 17753168151 (SHA-256 9cddc54b3326edd0964670057c9d3c24122318d30c7ed111a417afddc7e1748d).\n- Corrected RTL-03 combining-mark and PAGE-01 digit expectations. Base PDF extraction still fails the Persian acceptance gate: Chromium 14/33 tokens and 7 ZWNJ; Qt 13/33 and zero ZWNJ. Both retain Latin smoke tokens.\n- CI run #63 for the subsequent documentation head also succeeded.\n\n## Phase 2 — Core foundation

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
