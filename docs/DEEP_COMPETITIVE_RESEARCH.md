# Deep Competitive and Technology Research | پژوهش عمیق رقبا و فناوری‌ها

**Research snapshot:** 2026-12-22  
**Status:** Evidence-based research in progress. This document records repository/documentation findings, not hands-on validation of every application. No technology is selected by this report.

## Executive summary

FormStudio is not simply a form builder, invoice app, or PDF editor. Its intended product combines:
1. a no-code form designer and runtime;
2. a document designer and multi-page rendering engine;
3. local records, attachments, archive and recovery;
4. portable versioned templates and optional future batch issuance.

The reviewed projects solve different parts of this problem. The strongest architectural direction is to keep the canonical domain/template model independent from both the visual editor and output renderer, then integrate specialized components only behind stable contracts.

## Research program — four tracks

### Track 1 — Product and workflow competitors

Compare complete user workflows, product boundaries, offline behavior, account requirements, template flexibility, history, import/export, backup and license.

Repositories reviewed:
- [Invoice Builder](https://github.com/piratuks/invoice-builder)
- [Fatura](https://github.com/MaMissaoui/fatura)
- [edof](https://github.com/DavidSchobl/edof)
- [Formbricks](https://github.com/formbricks/formbricks)

### Track 2 — Form schema, builder and runtime

Compare JSON schema design, stable field identity, validation, conditional rules, repeaters, localization, UI-framework independence, accessibility and storage independence.

Repositories reviewed:
- [SurveyJS Form Library](https://github.com/surveyjs/survey-library)
- [Form.io renderer](https://github.com/formio/formio.js)
- [pdfme](https://github.com/pdfme/pdfme)

### Track 3 — Document model, layout and rendering

Compare fixed-position/canvas layouts against flowing text, page fragmentation, dynamic tables, font embedding, bidi shaping, PDF generation, print output and batch generation.

Repositories/projects reviewed:
- [pdfme](https://github.com/pdfme/pdfme)
- [edof](https://github.com/DavidSchobl/edof)
- [Paged.js](https://github.com/pagedjs/pagedjs)
- [Vivliostyle](https://github.com/vivliostyle/vivliostyle.js)
- Qt rich-text and print APIs

### Track 4 — Platform, local-first storage and security

Compare desktop/PWA deployment, local database options, filesystem access, permissions, backup/recovery, cross-platform printing, RTL UI support, runtime footprint and licensing.

Candidates reviewed:
- Tauri 2 + TypeScript
- Qt 6 / C++
- PySide6
- Avalonia / .NET
- Browser PWA with IndexedDB

These tracks are interdependent; the final technology decision remains blocked until representative workflows and golden-document fixtures are exercised.

## 1. Product-level findings

### Invoice Builder — local-first business workflow

Repository: https://github.com/piratuks/invoice-builder  
License: MIT (repository README).

The project is a useful reference for a complete offline invoicing product rather than a standalone rendering library. Its documented features include SQLite desktop storage, optional Docker/web deployment, invoices and quotations, contacts/items/currencies, XLSX import/export, a visual layout builder, PDF preview, database backup/restore and per-document snapshots for historical accuracy.

**Lessons for FormStudio**
- Backup/restore and historical snapshots are core product behavior, not later conveniences.
- Real workflows need contacts, catalog items, currencies, partial payments and document states.
- A local-first product can still offer an optional self-hosted multi-device mode without making accounts mandatory for local use.
- Database migration discipline matters: the repository explicitly documents a migration-chain upgrade caveat.

**Boundary:** it is an invoicing application, not a general-purpose form/document authoring platform.

### Fatura — small local desktop application

Repository: https://github.com/MaMissaoui/fatura  
License: GPLv3 (repository README).

Fatura documents offline SQLite storage, Wails + React, cross-platform desktop builds, internationalization and backup/restore.

**Lessons**
- Wails is another viable web-UI/native-shell comparator and should not be ignored in platform research.
- Translation files and backup/restore are visible user-facing capabilities.
- A small focused desktop product is a useful complexity benchmark.

**Boundary:** its workflow is centered on invoicing and time tracking, not arbitrary document templates.

### edof — visual document composition and batch generation

Repository: https://github.com/DavidSchobl/edof  
Version observed in repository metadata: 4.4.0; Python >=3.10; MIT; development status Beta.

The project combines a Python document model with a PyQt6 WYSIWYG editor. It supports positioned page objects in millimetres, text boxes/runs, images, vector shapes, tables, QR codes, groups, conditional visibility, layers, batch variables, multi-page templates and several export formats.

**Important technical limitation:** its README states that vector PDF output currently uses Standard 14 fonts and does not yet embed arbitrary TTF fonts; custom-font output uses a raster fallback. Therefore, advertised general font import does not establish fully vector Persian PDF fidelity.

**Lessons**
- A canonical document model that is shared by the GUI and programmatic API is a strong design pattern.
- Fixed-position layouts are valuable for certificates, badges, forms and branded stationery.
- Batch generation should be a first-class engine capability, not a sequence of manual exports.
- Visual editor capability and document model capability should be tested separately.

**Boundary:** the project describes itself as Beta; its documentation does not establish reliable Persian/Arabic shaping and bidi output. A dedicated RTL test is required before treating it as a rendering solution.

### Formbricks — server-centric form product

Repository: https://github.com/formbricks/formbricks  
License: AGPLv3 core plus separately licensed enterprise areas, according to its README.

It is a large TypeScript/Next.js/React application with database and service infrastructure, designed around surveys and feedback with hosted/self-hosted deployments.

**Lessons**
- Mature form products need much more than field widgets: logic, lifecycle, response handling, governance and integrations matter.
- Its architecture and operational complexity are not a direct fit for a local accountless desktop-first product.
- AGPL and enterprise-code boundaries must be reviewed carefully before reusing code.

**Boundary:** Formbricks is not a drop-in offline form/document engine.

## 2. Form schema and runtime findings

### SurveyJS

Repository: https://github.com/surveyjs/survey-library  
The Form Library is MIT-licensed. Its README describes a framework-independent `survey-core` model for validation, conditional logic, calculations, navigation and localization, with separate renderers for React, Angular, Vue and plain JavaScript. SurveyJS also documents RTL support and many built-in question types.

Its PDF Generator uses the same JSON definition to produce editable or read-only PDFs, including browser-side generation. However, the PDF Generator is commercially licensed; Survey Creator and other product-family components also have commercial boundaries.

**Lessons**
- Separate schema/domain behavior from framework-specific presentation.
- Reuse one stable form definition for rendering and data capture.
- Treat the license of each package independently; do not infer that the entire product family is MIT because the core library is MIT.

### Form.io

Repository: https://github.com/formio/formio.js  
Form.io documents a JSON-schema-oriented builder/renderer model and nested components, layouts, date/time, input masks and an API SDK. The renderer repository is MIT, while the broader platform uses multiple licenses (including OSL 3.0 for core API engine according to its license page).

**Lessons**
- A visual builder should produce inspectable, serializable data rather than private UI state.
- Nested layout components and reusable controls are valuable.
- API/data-management coupling is a concern for FormStudio: local storage should remain an application-owned adapter, not a mandatory hosted service.

### pdfme

Repository: https://github.com/pdfme/pdfme  
License: MIT.

The project is a TypeScript monorepo with separate packages for common types, PDF library, schemas, generator, UI, manipulator and CLI. Its JSON template is used across Designer, Form, Viewer and Generator.

The current supported-features documentation describes:
- text and multi-variable text;
- custom TTF/OTF/TTC fonts, fallback and subsetting;
- dynamic text expansion and page splitting for supported schemas;
- dynamic table and list layout/page breaks under a blank `basePdf`;
- plugin extension points for custom schemas.

**Important constraint:** when a custom PDF is supplied as `basePdf`, the original pages remain fixed and dynamic reflow/page breaks are not applied. Dynamic layout is therefore conditional on the selected template mode.

**RTL evidence gap:** the reviewed supported-features and font documentation establishes custom font loading and embedding, but does not by itself prove correct Persian shaping, Unicode bidi reordering, punctuation, mixed-direction runs or PDF text extraction. Treat RTL as unverified until golden fixtures pass.

**Lessons**
- A serializable schema and separate designer/generator packages are worth studying.
- Plugins can extend element rendering without allowing arbitrary executable template code.
- Fixed PDF backgrounds and flowing dynamic layouts are different modes; the product model should make this distinction explicit.
- Do not assume a PDF library's custom-font support proves correct complex-script shaping.

## 3. Document layout and rendering findings

### Fixed-position vs flowing layout

The reviewed projects show two different layout families:

**Positioned/canvas layout**
- Strong for certificates, badges, letterheads, forms and visually fixed documents.
- Each object has explicit geometry and stacking order.
- Fits drag/drop editing and precise brand composition.
- Dynamic long text and multi-page overflow require additional rules.

**Flow layout**
- Strong for agreements, reports and long administrative documents.
- Paragraphs, lists and tables consume space and continue across pages.
- Requires a robust line-breaking, shaping and pagination engine.
- Exact placement of decorative elements is less direct.

**Architectural recommendation:** FormStudio should model both layout modes explicitly, with shared semantic content/data binding where appropriate. Do not force long contracts into a pure canvas model or certificates into a word-processor-only model.

### Paged.js

Repository: https://github.com/pagedjs/pagedjs  
Paged.js polyfills parts of CSS Paged Media and Generated Content and fragments HTML content into pages. Its repository describes browser-based rendering and PDF comparison tests using Chrome/Puppeteer and Ghostscript.

**Lessons**
- Web technologies can provide page-oriented document preview and print output.
- Automated page-image comparison is a valuable test strategy.
- CSS print support still needs a constrained, tested subset and regression fixtures.

**Boundary:** Paged.js is a paged-media layer, not a full visual form designer, domain model or local record system. Persian shaping/bidi and complex table edge cases still need independent validation.

### Qt rich text and print pipeline

Official Qt documentation describes:
- `QTextDocument` as a structured rich-text model with blocks, frames, tables and images;
- `QTextLayout` as a Unicode-aware layout engine with line breaking and bidi cursor behavior;
- support for Arabic/Hebrew bidirectional text and shaping-sensitive scripts when fonts are installed;
- `QPrinter` and `QPdfWriter` for multi-page print/PDF output.

**Lessons**
- Qt offers a mature native text and print stack that deserves a serious benchmark, especially for Persian/Arabic.
- The existence of Qt text shaping does not mean a custom canvas editor, document serialization format or PWA renderer comes for free.
- A Qt rendering backend may be useful even if the application shell is not ultimately Qt; portability and deployment implications must be assessed.

## 4. Platform and storage findings

### Tauri 2

Official documentation describes explicit command permissions and scoped capabilities. Its SQL plugin uses sqlx and supports SQLite, MySQL and PostgreSQL on desktop and mobile platforms; its filesystem plugin has platform-specific scope and resource-directory restrictions.

**Lessons**
- Tauri supports a narrow native privilege boundary and local SQLite integration.
- Filesystem access is not simply unrestricted browser-style access; scopes and platform behavior must be designed deliberately.
- Tauri is a plausible desktop shell, but does not solve document layout or the PWA storage problem.

### Qt 6 / PySide6

Official Qt documentation confirms bidi writing-system support, shaping-sensitive text layout, rich text structures and multi-page printing/PDF output. PySide6 is the official Python binding set for Qt.

**Lessons**
- Qt is a strong candidate for a desktop-first document-centric application.
- It provides more native printing/text-layout primitives than a typical web shell.
- A PWA cannot share the Qt UI/runtime directly; shared domain contracts and potentially a separate web renderer would still be required.
- Review Qt/PySide licensing obligations (LGPL/GPL/commercial) and deployment details before adoption.

### Avalonia

Avalonia 12 documentation lists Windows, macOS, Linux, iOS, Android and WebAssembly targets and describes its own cross-platform rendering engine.

**Lessons**
- It is a credible .NET cross-platform UI candidate.
- Cross-platform UI support is not evidence of a mature paginated document/PDF engine or Persian document fidelity.
- A dedicated document engine and PWA implementation still need to be evaluated.

### PWA storage

The existing FormStudio architecture correctly treats IndexedDB and browser-managed storage as a candidate rather than equivalent to a managed desktop database. Browser storage is scoped to browser profiles/origins and may be subject to quota and user clearing. Backup/restore must be explicit and must include assets and attachments.

## 5. Provisional comparison matrix

| Area | Strong evidence from reviewed project | Main gap / risk for FormStudio |
|---|---|---|
| Form schema/runtime | SurveyJS core separation; Form.io JSON builder | License boundaries; avoid backend coupling |
| Visual PDF designer | pdfme Designer; edof editor | Need both fixed and flowing modes; RTL not proven |
| Flow pagination | Paged.js; Qt QTextDocument | Need stable mixed-script, table and print fixtures |
| Batch output | edof; Invoice Builder exports | Progress, cancellation, per-row errors and provenance |
| Local-first product | Invoice Builder; Fatura | Must generalize beyond invoice-specific entities |
| Native text/print | Qt 6 | PWA parity and shared renderer remain open |
| Cross-platform UI | Tauri, Qt, Avalonia, Wails | No single candidate removes all platform trade-offs |
| Security | Tauri permissions; declarative schema approach | Package validation, backup protection and data encryption remain application responsibilities |

## 6. Architectural implications for FormStudio

1. **Canonical model first:** template schema, record values, document semantics and provenance must be serializable and independent of editor framework.
2. **Two layout modes:** explicit `flow` and `positioned` document layouts; allow a template to contain both only through well-defined regions/contracts.
3. **Separate form and document engines:** a form runtime captures/validates data; a document engine measures, paginates and renders output.
4. **Stable data identity:** field IDs, template IDs and version IDs must never be localized display labels.
5. **Renderer adapters:** define a renderer interface and golden test corpus before committing to a specific engine.
6. **No arbitrary template code:** custom elements must be application-installed trusted extensions or declarative built-ins; template packages remain data-only.
7. **Provenance:** every generated artifact stores source record revision, template version, renderer version and configuration.
8. **Local-first recovery:** backup/restore includes database, package definitions, assets and attachments, with integrity validation.
9. **RTL as a release gate:** use Persian-only, English-only and mixed-direction golden fixtures; validate shaping, bidi, extraction, line breaks, tables and page breaks.
10. **License inventory:** maintain package-level license/provenance records; review MIT, GPL, AGPL, OSL, LGPL and commercial components individually.

## 7. Required next research and validation work

- [ ] Inspect pdfme source and tests for text shaping, font embedding, bidi handling and page-splitting edge cases.
- [ ] Inspect edof source/tests for text layout, PDF writer, font fallback and pagination implementation details.
- [ ] Compare Paged.js and Vivliostyle using the same multi-page Persian/mixed-direction fixture.
- [ ] Build a neutral golden corpus: invoice with long table, agreement with long paragraphs, certificate with positioned elements, and mixed RTL/LTR administrative form.
- [ ] Compare Tauri, Qt/PySide6, Avalonia and Wails deployment/printing/storage trade-offs with actual build prototypes.
- [ ] Review all dependency licenses and font/image asset redistribution rights.
- [ ] Update the technology decision only after the above evidence is recorded.

## 8. Sources

- pdfme README and package structure: https://github.com/pdfme/pdfme
- pdfme supported features: https://pdfme.com/docs/supported-features
- pdfme custom fonts: https://pdfme.com/docs/custom-fonts
- edof README and implementation: https://github.com/DavidSchobl/edof
- SurveyJS Form Library: https://github.com/surveyjs/survey-library
- SurveyJS PDF Generator licensing/features: https://github.com/surveyjs/survey-pdf
- Form.io renderer: https://github.com/formio/formio.js
- Invoice Builder: https://github.com/piratuks/invoice-builder
- Fatura: https://github.com/MaMissaoui/fatura
- Formbricks: https://github.com/formbricks/formbricks
- Paged.js: https://github.com/pagedjs/pagedjs
- Vivliostyle: https://github.com/vivliostyle/vivliostyle.js
- Qt internationalization: https://doc.qt.io/qt-6.12/internationalization.html
- Qt QTextLayout: https://doc.qt.io/qt-6/qtextlayout.html
- Qt Print Support: https://doc.qt.io/qt-6/qtprintsupport-index.html
- PySide6 QTextDocument: https://doc.qt.io/qtforpython-6/PySide6/QtGui/QTextDocument.html
- PySide6 QPdfWriter: https://doc.qt.io/qtforpython-6/PySide6/QtGui/QPdfWriter.html
- Tauri permissions: https://v2.tauri.app/security/permissions/
- Tauri SQL plugin: https://v2.tauri.app/plugin/sql/
- Avalonia platform overview: https://docs.avaloniaui.net/docs/welcome
