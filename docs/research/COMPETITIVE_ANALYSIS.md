# Competitive and Technical Research | پژوهش فنی و مقایسه نمونه‌ها

**Status:** Evidence-based research snapshot — 2026-12-21  
**Purpose:** Inform FormStudio's roadmap and proof-of-concept work. This document does not approve a production technology or dependency.

## Executive findings

1. **pdfme is the strongest TypeScript-oriented reference for positioned PDF templates, designer/runtime separation, schema-driven rendering, and browser/Node generation.** Its MIT-licensed monorepo has distinct common, schema, generator, UI, PDF library, manipulator, converter, and CLI packages. Its dynamic layout implementation is real, but the inspected generator applies it to blank base PDFs and built-in dynamic schema types; it should not be mistaken for proof of a complete word-processor-style flowing document engine.
2. **edof is a useful reference for a unified visual/programmatic document model, document serialization, batch generation, and paragraph-aware pagination.** Its repository declares MIT, Python >=3.10, and PyQt6 as an optional desktop-editor extra. Its own package metadata calls the project Beta. The GitHub repository snapshot showed 3 stars, 0 forks, one open issue, and last push 2026-07-14; treat the maintenance signal as limited rather than infer long-term support.
3. **Neither project proves FormStudio's hardest requirement: dependable Persian shaping and mixed RTL/LTR typography in exported PDFs and real printer output across target platforms.** That must be tested with FormStudio's own corpus. A simple screenshot or one-page PDF is not enough.
4. **No production dependency or desktop framework is selected by this research.** Reuse architectural ideas and benchmark candidate engines before adopting code or locking the stack.

## Research method and evidence boundary

- Inspected public repository metadata, README, package metadata, license files, and selected implementation files in the projects linked below.
- For pdfme, inspected the root package workspace layout, generator implementation, box model, and dynamic-layout dispatcher.
- For edof, inspected README, pyproject metadata, MIT license, document pagination implementation, text engine, serializer, format package structure, batch package structure, and test tree.
- Repository metadata and source code are snapshots and can change. Feature descriptions in a project's README are maintainer claims; they are not independent validation of FormStudio requirements.
- No third-party code was copied into FormStudio and no dependency was added.

## Candidate 1 — pdfme

Repository: https://github.com/pdfme/pdfme  
Documentation: https://pdfme.com/docs/getting-started  
License declared by repository metadata and root package: MIT  
Language and UI: TypeScript core/packages; React-based UI components  
Repository snapshot: 5,210 stars, 587 forks, pushed 2026-12-16; public, not archived.

### Architecture observed

The root workspace separates packages including:
- common contracts and shared utilities;
- schemas and built-in schema types;
- generator and PDF library;
- UI;
- manipulator and converter;
- JSX helpers and CLI.

The README describes browser and Node generation, JSON templates, a WYSIWYG designer, viewer, and form workflow. The package scripts show distinct build, type-check, lint, test, consumer-type tests, and playground tests. This is a useful example of package boundaries around a document-generation domain.

### Rendering model and pagination

The inspected generator:
- validates template and input data;
- clones the supplied template;
- renders schema elements onto PDF pages;
- supports a base PDF or blank PDF;
- calculates variables such as current page and total pages;
- dispatches rendering by schema type;
- includes dynamic layout for tables, lists, and expandable text/multi-variable text.

Important limitation from the inspected code: dynamic layout is activated for blank base PDFs. It is not evidence that arbitrary flowing prose, complex page composition, and every schema type automatically paginate like a word processor. FormStudio should benchmark the exact behaviors it needs rather than assume that “dynamic layout” means universal pagination.

The schema box utilities model position, width, height, per-side border widths, and per-side padding. This is a useful reminder that physical layout primitives need explicit units and independent edge measurements.

### What FormStudio can learn

- Keep shared contracts, schemas, renderer, designer UI, and CLI independently testable.
- Use declarative JSON/data templates instead of executable template scripts.
- Make the renderer consume stable, versioned schema contracts.
- Treat template validation and preflight diagnostics as first-class features.
- Provide visual inspection tools for generated page images as well as PDFs.
- Support plugins/renderers behind explicit interfaces, not arbitrary template code.

### Risks / open questions

- Test Persian and Arabic shaping, mixed bidi runs, font embedding/subsetting, punctuation, and digit modes using FormStudio fixtures.
- Test long tables with repeated headers, row splitting, oversized rows, footers, and page counters.
- Establish whether the designer's positioned schema is sufficient for FormStudio's flowing documents or whether a separate flow/layout engine is required.
- Audit the licenses of all transitive dependencies and fonts independently; the root MIT license does not replace dependency/license review.
- Confirm browser and Node behavior separately, including deterministic output and resource limits.

**Assessment:** High-value reference and a candidate for a controlled TypeScript/PDF benchmark. Not yet approved as the sole Document Engine.

## Candidate 2 — edof

Repository: https://github.com/DavidSchobl/edof  
Documentation: https://davidschobl.github.io/edof/  
License: MIT (repository LICENSE and pyproject metadata)  
Package metadata inspected: version 4.4.0, Python >=3.10, Development Status Beta. PyQt6 is an optional extra for the visual editor.

### Architecture observed

The README describes one Python document model shared by a programmatic API and a PyQt6 WYSIWYG editor. The format package is divided into document, body, boxes, objects, styles, variables, and serializer modules. The engine package separates rendering, text engine/layout, document flow, pagination, and transforms. Batch generation is a separate package.

The document format is a ZIP-based package containing a manifest, document JSON, and resources; optional encrypted modes use an encrypted payload. The serializer checks format compatibility and reports older/newer format conditions. This provides concrete design ideas for a portable template/document package and migrations, although FormStudio must define its own threat model and robust ZIP/resource validation.

### Layout, pagination, and batch behavior

The inspected pagination module documents a canonical paragraph body from which page viewports are regenerated. It applies paragraph-aware rules including page-break-before, keep-lines, keep-next, and widow/orphan handling. Header/footer containers are generated for pages, while user overlays are preserved on their original page.

The README describes a batch workflow that can generate one file per row or one multipage output, preview rows, and cancel work. This is a strong reference for future CSV/XLSX-driven generation and batch progress/error UX.

### What FormStudio can learn

- Keep one canonical document model shared by visual editing and programmatic generation.
- Separate semantic flowing content from positioned overlays and page decorations.
- Model paragraph pagination rules explicitly rather than relying only on CSS break hints.
- Treat document serialization, format versioning, migration warnings, and embedded resources as part of the product contract.
- Design batch generation around preview, cancellation, per-row outcomes, and either separate files or a combined document.
- Make export adapters explicit and test each format independently.

### Risks / open questions

- The project is marked Beta in package metadata. Repository activity snapshot: last push 2026-07-14, 3 stars, 0 forks, and one open issue. This is not a judgment of code quality, but it is a limited public maintenance signal and should be weighed before dependency adoption.
- The inspected text engine uses Pillow's ImageFont for text measurement/rendering. That alone does not establish correct complex-script shaping or bidi behavior. Verify Persian glyph joining, ligatures, mark placement, mixed direction, and PDF text extraction independently.
- PyQt6 makes the included editor a desktop-oriented reference, not a direct PWA solution.
- Its feature-rich document format and renderer are substantial; embedding the whole library may impose a larger model and dependency surface than FormStudio needs.
- Validate encryption implementation, key derivation, archive parsing, resource extraction, and format migration before treating the package as a security reference.

**Assessment:** Valuable model/pagination/batch reference. Not selected as FormStudio's cross-platform engine or dependency.

## Comparative assessment

| Dimension | pdfme | edof | FormStudio implication |
|---|---|---|---|
| Primary ecosystem | TypeScript + React UI | Python + PyQt6 editor | Shared domain contracts matter more than UI framework |
| Core model | JSON schema with positioned elements | Document/pages/objects and flowing body | Evaluate hybrid flow + positioned canvas model |
| Browser generation | Documented | Not a primary target | PWA needs browser-native validated pipeline |
| Batch generation | Inputs-driven PDF generation | Explicit batch workflow and row preview/cancel | Add dedicated batch acceptance tests |
| Pagination | Dynamic schema layout for selected types | Paragraph-aware page viewport pagination | Benchmark both flow and fixed-layout use cases |
| Template/package versioning | JSON template structure | ZIP manifest and compatibility logic | Define a versioned, inspectable FormStudio package |
| Persian RTL proof | Not established by inspected evidence | Not established by inspected evidence | Mandatory FormStudio-specific corpus |
| License | MIT root repository | MIT | Still audit all transitive dependencies and assets |
| Maintenance signal | Active large public repository at snapshot | Smaller project, last push July 2026 at snapshot | Prefer dependency-health review and isolation |

## Product architecture conclusions

These are recommendations for FormStudio's design, not final technology decisions:

1. **Keep Form Runtime and Document Engine separate.** A form schema describes data capture and validation; a document schema describes presentation and pagination. They share stable field/data identifiers but do not become one schema.
2. **Use a canonical, serializable document model.** It must be independent of React, DOM, Tauri, SQLite, and IndexedDB. Provide adapters for designer UI, preview, PDF, and print.
3. **Support two layout modes deliberately:**
   - flowing content for paragraphs, variable-length text, and multi-page tables;
   - positioned canvas elements for certificates, badges, forms, and fixed visual layouts.
   Do not force every use case into a single layout paradigm.
4. **Separate semantic content from page decorations.** Headers, footers, page numbering, repeating table headings, and user-placed overlays need explicit semantics and deterministic behavior.
5. **Make output provenance mandatory.** A generated artifact must record document/record revision, template version, renderer version, locale, font/resource identifiers, and generation settings.
6. **Keep templates data-only.** Validate schema, resource paths, sizes, media types, and version compatibility. Do not execute arbitrary JavaScript or Python from a template.
7. **Build a shared golden test corpus.** Include Persian-only, English-only, mixed RTL/LTR, Latin identifiers, Persian/Arabic/Latin digits, punctuation, long names, tables, long paragraphs, headers/footers, signatures, QR codes, and multi-page edge cases.
8. **Test actual output, not only successful generation.** Compare rasterized PDF pages against approved references, inspect text extraction, verify page dimensions, and run physical printer checks on target platforms.

## Expanded proof-of-concept plan

The current POC establishes a first browser/Chromium invoice path and a 60-row pagination fixture. It does not yet prove production readiness.

### Gate A — Document correctness
- Persian and English fixtures render without missing glyphs, broken joining, reordered punctuation, or clipped content.
- Mixed-direction values (for example Persian labels with Latin IDs, URLs, and numbers) remain readable.
- Font resources are bundled and output embedding/subsetting behavior is verified.
- 60-row and long-paragraph fixtures verify page count, table header repetition, row split rules, summary placement, headers/footers, and page numbering.
- PDF dimensions and text extraction are checked; output is visually inspected.

### Gate B — Layout coverage
- Fixed-layout certificate/badge and flowing invoice/agreement use cases are both represented.
- Oversized table rows, long unbreakable tokens, empty pages, forced breaks, widows/orphans, and content overflow have explicit expected behavior.
- Preview, generated PDF, and print handoff are compared.

### Gate C — Storage and recovery
- Shared repository contract tests run against SQLite and IndexedDB adapters.
- Data survives restart and offline use.
- Backup integrity, partial/corrupt backup rejection, restore, and attachment recovery are tested.
- PWA browser-profile/quota/clear-data limitations are documented to users.

### Gate D — Platform and quality
- At least one real desktop installation is tested end-to-end.
- PWA installation and offline reopen are tested in supported browsers.
- Keyboard navigation, accessibility, memory, large document performance, and cancellation are measured.
- Cross-platform release builds remain deliberate; unrelated changes do not trigger every platform build.

## Roadmap additions justified by this research

Prioritize these in dependency order:
1. Complete the representative use-case and golden document corpus.
2. Extend the current PDF POC with RTL stress cases, flow-vs-positioned layout, PDF text extraction, and visual regression.
3. Define and test the canonical document model and versioned package/manifest.
4. Prove renderer portability and deterministic export independently of UI and storage.
5. Validate SQLite/IndexedDB contracts and backup/restore before building a records archive.
6. Add batch import/generation only after single-record form-to-document persistence is reliable.
7. Add certificate issuance/verification after the generic template, record, and document lifecycle is stable.

## References

- pdfme repository: https://github.com/pdfme/pdfme
- pdfme getting started: https://pdfme.com/docs/getting-started
- pdfme generator source: https://github.com/pdfme/pdfme/blob/main/packages/generator/src/generate.ts
- pdfme dynamic layout source: https://github.com/pdfme/pdfme/blob/main/packages/schemas/src/dynamicLayout.ts
- edof repository: https://github.com/DavidSchobl/edof
- edof package metadata: https://github.com/DavidSchobl/edof/blob/main/pyproject.toml
- edof pagination source: https://github.com/DavidSchobl/edof/blob/main/edof/engine/document_paginate.py
- edof serializer source: https://github.com/DavidSchobl/edof/blob/main/edof/format/serializer.py

---
این مستند یک snapshot پژوهشی است. پیش از هر تصمیم وابستگی، نسخه و مجوز dependencyها، فونت‌ها، دارایی‌ها و تغییرات upstream باید دوباره بررسی شود.
