# Cross-renderer Persian/English PDF comparison

**Status:** Shared corpus has executed through Chromium and Qt 6 in CI. Both generated 5-page A4 PDFs; Qt RTL table order is corrected. A downloaded run #52 artifact was independently inspected with Poppler and PyMuPDF/MuPDF 1.26.7: neither renderer recovers Persian fixture phrases in clean logical order; Chromium retains 7 ZWNJ occurrences while Qt retains zero. Independent viewer search/copy-paste is pending. No production renderer is selected.

## Why this phase exists

Source inspection found credible RTL text pipelines in both Qt (QTextLayout/HarfBuzz/QPdfWriter) and Chromium (Blink/HarfBuzz/Skia PDF). Source-level capability is not runtime proof. The same canonical strings, layout cases, fonts, and page fixtures must be passed through both renderers before an engine decision.

## Shared inputs

- `fixtures/rendering-corpus.json` is the renderer-neutral corpus manifest.
- Each fixture preserves original Unicode code points and records direction, expected logical tokens, and special observations.
- Do not normalize source fixture strings. Normalization is permitted only in comparison helpers where explicitly documented.
- The corpus covers Persian joining, ZWNJ, Persian Yeh/Kaf, combining marks, English LTR, mixed-direction identifiers/email/URLs, Persian and Latin digits, punctuation, long wrapping, font fallback, mixed-direction table cells, and 60-row pagination.

## Chromium execution

The Playwright test creates a deterministic HTML document from the shared corpus, waits for bundled fonts, writes a PDF and screenshot, checks direction metadata and table retention, parses the generated PDF with PDF.js, verifies page count, and asserts selected text remains extractable.

Expected artifacts:
- `artifacts/rendering-corpus-chromium.pdf`
- `artifacts/rendering-corpus-chromium.png`

The screenshot is a review aid, not the sole acceptance oracle. DOM direction checks and PDF text extraction are separate checks. PDF text extraction does not establish visual glyph quality, correct copy/paste in every viewer, or physical printer fidelity.

## First Chromium execution — 2026-12-24

- GitHub Actions run #22 (`51543097067`) passed: TypeScript build, 6 Playwright tests, Chromium PDF generation, and artifact upload.
- Artifact `17749808553` (SHA-256 `d9f32b760f59c052cb07ee6397bfbd722758827e65d4a1c048be1a450a817a85`) contains the corpus PDF, full-page screenshot, and the existing English/Persian invoice sample PDFs.
- The corpus PDF is 5 A4 pages. All 5 pages were rasterized and visually inspected. Persian joining and ZWNJ, mixed RTL/LTR runs, long Persian text, mixed-direction table cells, repeated table headers, and all 60 rows appear visually intact in this Chromium output.
- PDF.js initially returned garbled/non-logical Persian text while Latin tokens remained extractable. The test therefore uses PDF.js for page count and Latin token checks, and Poppler `pdftotext` as an independent Persian extraction cross-check.
- Poppler recovers the expected Persian character sequences after NFKC/whitespace compatibility normalization, but its raw output inserts spaces between many glyphs. This is a material limitation: passing normalized extraction is not proof of correct logical text selection, search, or copy/paste. Independent viewer tests remain mandatory.
- PDF SHA-256: `2f601ad41f39eaf628e5b8a4a1d946ed31ee091cf9e0db543f0362db50bf6919`. Screenshot SHA-256: `1db57b01008e74e3b94df948a0d9103ba81c673808ff301d88268035f31c6d50`.
- The current test run is a Chromium-only result. No Qt build or runtime comparison has been executed.

## Qt execution target

The corresponding native implementation must consume the exact same fixture manifest (not translated or retyped strings) and use Qt 6 text layout plus QPdfWriter. Record:
- Qt version and platform/compiler;
- HarfBuzz and font versions where available;
- page size, resolution, margins, and font registration;
- output page count and PDF text extraction results;
- screenshots/rasterized page previews and manual glyph/line-break findings.

Context7 documentation was checked for Qt 6.8 `QTextDocument::pageCount`, `QTextBlock::textDirection`, and `QPdfWriter::newPage`; these APIs support pagination and PDF output, but the docs do not certify Persian fidelity. Playwright `page.pdf` behavior and PDF.js binary text extraction APIs were also checked against current documentation.

## Qt 6 adapter implementation — PR #13

Branch: `poc/qt-rendering-corpus-adapter`.

- `native/qt-renderer/main.cpp` reads the same `fixtures/rendering-corpus.json` and creates a multi-page document using Qt 6 QTextDocument and QPdfWriter.
- The adapter sets block-level direction from the fixture and converts inline `bdi dir=ltr/rtl` runs to Unicode LRI/RLI isolates closed by PDI. This follows the documented Qt rich-text subset, which documents `dir` on block elements but does not document HTML5 `bdi`.
- The Qt CI job installs Qt 6, Noto fonts, CMake, and Poppler; builds the C++ adapter; generates a second PDF; checks that it is multi-page; and verifies that the final row identifier can be extracted.
- Font parity is not yet exact: Chromium uses bundled Fontsource WOFF assets, while the initial Qt CI job registers a system Noto Sans Arabic font. Record actual font file and version before drawing cross-renderer conclusions.

**Initial runtime evidence — CI run #29 (before the table-direction fix):**

- Qt 6.10.2 compiled successfully and generated a 5-page A4 PDF from the shared corpus.
- The 60-row table spans pages 3–5; repeated table headers are present, and rows 1–60 are present.
- All five pages were rasterized locally and visually inspected. Persian text, joining, long wrapping, mixed RTL/LTR runs, and numeric fields are readable in this first Qt output.
- Visual inspection found a real layout defect: Qt placed the RTL table columns in left-to-right order, unlike the Chromium output. Setting the table format direction alone was insufficient. An initial attempt to apply `QTextTableFormat::setLayoutDirection(Qt::RightToLeft)` did not change the visual column order in run #35. The adapter now also reverses the cell sequence in RTL table rows and the 60-row table header/cells (commit `598b0285ac961f9d69c6a9aa6997051c99aea121`). CI run #40 passed after the cell-order correction; the updated artifact includes rasterized images for all five pages.
- Poppler extraction of the first Qt PDF yielded normalized Persian presentation forms, but the extracted text contained **zero U+200C ZWNJ characters** even though the source corpus includes ZWNJ. This is a material semantic limitation to investigate. The CI smoke test currently checks the final row identifier, not ZWNJ preservation.
- **Corrected run #40:** Qt 6.10.2 generated a 5-page A4 PDF; all five uploaded rasterized pages were visually inspected. The RTL table now has the expected visual column order, repeated headers, and all 60 rows.
- Corrected Qt PDF SHA-256: `b9981e76b32b616c873c36c100c59f798f2fe57e31a12b7577a5d9cde06d00cc`. Artifact #17750991848, digest `sha256:75645849c8c5604fe25b88683ecbf78a9fc873a82efe391f7b0acbfb30268135`.
- **Remaining text-semantic gap:** the corrected Qt PDF still yields zero U+200C ZWNJ characters in Poppler extraction. The Chromium PDF preserves ZWNJ (7 occurrences in the same extraction check), but its raw output inserts spaces between many glyphs. Both need independent PDF viewer search/copy-paste tests before acceptance.
- Font parity is not exact: Chromium uses bundled Fontsource WOFF assets; Qt registers the runner's system Noto Sans Arabic font.

A successful compile/PDF export does not by itself prove correct Persian shaping, bidi behavior, pagination, or copy/paste. The corrected RTL table order is visually confirmed; ZWNJ preservation and viewer-level text behavior remain unresolved.
 
## Latest artifact forensic review — 2026-12-24, CI run #52

- Run: [51545688238](https://github.com/payamsystems/FormStudio/actions/runs/51545688238), head `9cea8f4b6e1ca1466fc3750d30b02139f6c7f471`, successful.
- Artifact: `17751397981`, ZIP SHA-256 `e63abbbe6c6bef45765e1eb7d579dafc077e31b35f692de62ddd84f9112b5c74`.
- PDF hashes: Chromium `dc191f5698c985f9d34d29730691148f1841bbf5a19ee5210604ad83301f883f`; Qt `1043661fc0121ef460415642f3135638c73b8e1cf79c8ac787fb2594f8f3bc6e`.
- Both PDFs have five A4 pages. PyMuPDF/MuPDF 1.26.7: Chromium has 7 U+200C occurrences; Qt has 0. Neither returns the full Persian fixture phrases in clean logical order. Latin identifier `FS-2026-0042`, email `buyer@example.com`, and `ROW-060` are extractable from both.
- Poppler extraction confirms the Qt PDF uses Persian presentation-form glyph mappings and loses ZWNJ. The Qt page-1 raster is visually readable; this is separate from semantic text extraction.
- The font sets are not identical (Chromium subsetted Noto font resources; Qt Noto Sans/Noto Sans Arabic plus DejaVu Sans). Font parity remains a controlled-variable gap.
- See [PDF_TEXT_EXTRACTION_DIAGNOSTIC.md](PDF_TEXT_EXTRACTION_DIAGNOSTIC.md) for exact evidence, hashes, Context7 notes, and the bounded remediation plan.

## Comparison gates

1. **Unicode integrity:** source strings retain ZWNJ, Persian code points, combining marks, and punctuation.
2. **Shaping:** joining forms, mark placement, and fallback are visually reviewed at normal and zoomed scale.
3. **Bidirectional layout:** RTL paragraphs, LTR runs, URLs, email addresses, numeric values, and punctuation maintain expected logical and visual order.
4. **Tables:** headers, cell direction, column alignment, row retention, and repeated headers are checked.
5. **Pagination:** 60-row fixture spans multiple A4 pages without lost or duplicated rows; page counters and footer placement are reviewed.
6. **PDF semantics:** page count and extractable text are checked. Copy/paste must additionally be tested in at least two independent PDF viewers before a release claim.
7. **Reproducibility:** each run records OS, architecture, renderer/runtime version, fonts, settings, and artifact hashes.

## Evidence boundary

- Chromium CI run #22 passed the build, 6 Playwright tests, PDF generation, and artifact upload. Its 5-page A4 output was visually inspected.
- Qt 6.10.2 CI run #40 passed the build, corpus render, multi-page check, final-row extraction, page rasterization, and artifact upload. All 5 Qt pages were visually inspected; RTL table columns are now correctly ordered and rows 1–60 are present.
- Text semantics remain unresolved: Chromium Poppler extraction preserves ZWNJ but inserts spaces between many glyphs; Qt Poppler extraction reports zero U+200C ZWNJ characters. PDF.js did not recover clean logical Persian Unicode in the initial Chromium attempt.
- Font parity is not exact between the two runs. Independent viewer search/copy-paste validation has not been completed.
- Jira follow-up [FORM-60](https://cafenetpayamsystem.atlassian.net/browse/FORM-60) is In Progress for ZWNJ preservation and PDF text extraction/search/copy-paste fidelity. Related rendering items FORM-12, FORM-21, FORM-22, FORM-44, FORM-50, and FORM-51 are also In Progress. No Sprint has been started.
- No production renderer has been selected. These remain evaluation POCs; do not infer production readiness from successful builds or visually acceptable pages alone.


## CI run #58 — source-to-PDF boundary instrumentation (2026-12-24)

- GitHub Actions [run #58](https://github.com/payamsystems/FormStudio/actions/runs/51548470485) succeeded at head 74bca8d33830eb6a057f19baf3ebcd444dedb87d. Artifact ID 17752670977; ZIP SHA-256 ca5dc8bcb421583a75af32ca1fa4fe17d17c4129615f8ba76903d3a48943c9c3.
- The Qt adapter now logs ZWNJ counts at source JSON, QTextDocument::toRawText(), and toPlainText(). It reported 11 U+200C code points in the complete JSON file and 7 in the rendered document. The JSON count includes expected-token copies and the PAGE-01 fixture markup, which this adapter deliberately replaces with its own repeated-row table; the 7 document count is the actual generated content passed to Qt.
- The same run's PyMuPDF 1.26.7 report: Chromium PDF 5 pages / 7 U+200C; Qt PDF 5 pages / 0 U+200C. Both retain Latin identifiers, email, and ROW-060. Neither yields clean exact Persian fixture phrases in raw extraction. PDF hashes: Chromium b6d3ec3c9ef712d91e7432d08998dc09d38e15c518da1e09711468b3d9ca2804; Qt 95fd416d5df8b117c89ba17fac13ea93d25901f5a5a56f1264fe2727d626cd1d.

## Qt 6.10.2 source-level finding

Reviewed the exact Qt v6.10.2 source file [src/gui/painting/qpdf.cpp](https://github.com/qt/qtbase/blob/v6.10.2/src/gui/painting/qpdf.cpp#L3491). In QPdfEnginePrivate::drawTextItem, the code under #if 0 is explicitly commented “implement actual text for complex languages”. That disabled path emits marked content with /ActualText derived from the original ti.chars[i].unicode() and logClusters; the active #else path writes shaped glyph IDs. This is strong source evidence for why the PDF can look correct while the extracted logical Unicode and ZWNJ are missing. It is a likely explanation, not proof that simply enabling the block is safe or sufficient.

## ActualText feasibility probe

- Created a local, non-repository probe PDF by wrapping page 1 of the Qt output in one page-level /Span << /ActualText <FEFF...> >> BDC ... EMC marked-content sequence using pypdf.
- Poppler extraction returned the supplied logical Persian text and ZWNJ; PyMuPDF reported three ZWNJ characters and could find the ZWNJ-bearing token.
- The page-level wrapper is not an acceptable solution yet: text segmentation still follows underlying geometry, and the LTR email was split at a line boundary. It demonstrates that ActualText can restore a logical-text alternative, but not that page-level ActualText gives correct selection granularity or viewer behavior.
- Probe PDF SHA-256: 817fe87d5f683dbd92ccb79c7bcf22c6493433af728004666c21b309be0e54fb.

## Revised bounded next experiment

Test one per-text-run ActualText strategy, preferably using the Qt cluster-to-source-text information identified in the disabled Qt source path, or a PDF post-processing equivalent. Acceptance requires exact ZWNJ and logical Persian token recovery, intact LTR identifiers/email, correct page/paragraph selection granularity, and search/copy-paste in two independent viewers. The page-level probe is only feasibility evidence. If a per-run strategy cannot be validated in this one cycle, stop renderer micro-tuning and record the architecture decision plus explicit text-accessibility strategy.


## Per-run ActualText overlay feasibility — local experiment

- A local, uncommitted pypdf prototype wrapped the original Qt page content in an empty ActualText replacement, then added one invisible placeholder glyph per logical fixture block and table row, each with a UTF-16BE ActualText string. The placeholders are in text rendering mode 3; the visible page content remains unchanged.
- Output: five-page PDF, SHA-256 `5ab3ae480bc66ae23db15dca2f0086a5992dde7f6953afa23d98b7deffb28eba`.
- PyMuPDF 1.26.7 extracted all 33/33 corrected corpus required tokens exactly, preserved all 7 U+200C characters in the actual rendered Qt content, and `search_for` found the tested Persian, Latin-ID, email, and final-row tokens.
- Raster comparison at 1.5× found zero differing pixels on all five pages: the visible PDF is pixel-identical to the original Qt output.
- **Not accepted:** PyMuPDF reports degenerate zero-width search rectangles for the invisible ActualText placeholders, so mouse-selection geometry is not established. Poppler's pdftotext output also applies bidi presentation ordering. pdffonts reports an xref reconstruction warning in this experimental output. No desktop PDF viewer test has been performed. This is a promising extraction/search feasibility proof, not a production-ready solution.
- Corrected two corpus expectation mismatches: RTL-03 now expects the exact combining-mark sequence `کِتابخانهٔ`; PAGE-01 expects Latin `60`, matching the generator's QString::number output. This fixture correction is committed separately and its new CI run is pending.

## Remaining bounded acceptance

The only remaining renderer-text experiment is to attach ActualText to the original shaped text runs (rather than synthetic invisible placeholders), following the cluster-to-source mapping pattern found in Qt's disabled source branch. Require exact extraction, non-degenerate selection geometry, intact visual output, valid PDF structure, and two independent viewer search/copy-paste checks. If this cannot be validated in one focused cycle, record the architecture decision and move to product-core work with an explicit text-accessibility requirement.


## Corrected corpus validation — CI run #62

- Run [#62](https://github.com/payamsystems/FormStudio/actions/runs/51550147066) completed successfully at corpus-fix commit 21040e7c2d2e6e618dce9fcecc74dd08502b3012. Artifact ID 17753168151; ZIP SHA-256 9cddc54b3326edd0964670057c9d3c24122318d30c7ed111a417afddc7e1748d.
- The fixture corrections are now validated: RTL-03 checks the exact combining-mark sequence (کِتابخانهٔ), and PAGE-01 checks the Latin row number (60) actually emitted by QString::number.
- The automated raw extraction matrix remains a failure for Persian logical text: Chromium matches 14/33 required tokens and retains 7 ZWNJ; Qt matches 13/33 and retains zero ZWNJ. Both remain five-page PDFs and pass the Latin smoke checks (FS-2026-0042, buyer@example.com, ROW-060).
- A subsequent documentation-only head run [#63](https://github.com/payamsystems/FormStudio/actions/runs/51550205817) also succeeded. No production renderer is selected.
