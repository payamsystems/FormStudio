# PDF text extraction diagnostic — 2026-12-24

**Status:** Runtime evidence collected from the actual GitHub Actions run #52 artifact. Neither renderer currently passes the Persian logical-text acceptance gate. This is a bounded diagnostic increment, not a production renderer decision.

## Reproducible source artifact

- PR: https://github.com/payamsystems/FormStudio/pull/13
- GitHub Actions run #52: https://github.com/payamsystems/FormStudio/actions/runs/51545688238
- Run ID: `51545688238`; head SHA: `9cea8f4b6e1ca1466fc3750d30b02139f6c7f471`.
- Artifact ID: `17751397981`; artifact ZIP SHA-256: `e63abbbe6c6bef45765e1eb7d579dafc077e31b35f692de62ddd84f9112b5c74`.
- The artifact ZIP was downloaded and inspected locally. It contains both renderer PDFs, all five Qt page rasters, the Chromium full-page raster, Qt Poppler extraction text, and PDF metadata.
- Chromium PDF SHA-256: `dc191f5698c985f9d34d29730691148f1841bbf5a19ee5210604ad83301f883f`.
- Qt PDF SHA-256: `1043661fc0121ef460415642f3135638c73b8e1cf79c8ac787fb2594f8f3bc6e`.

## Independent extraction checks

Both PDFs contain five A4 pages. The same files were read with Poppler (`pdftotext` / `pdffonts`) and PyMuPDF/MuPDF 1.26.7.

| Check | Chromium PDF | Qt 6.10.2 PDF |
|---|---:|---:|
| Pages | 5 | 5 |
| U+200C ZWNJ occurrences in PyMuPDF text | 7 | 0 |
| Exact Persian fixture phrase recovery | Failed | Failed |
| Latin identifier `FS-2026-0042` | 2 | 2 |
| Email `buyer@example.com` | 1 | 1 |
| Final row `ROW-060` | 1 | 1 |

### Observed failure modes

- **Chromium:** extracted Persian text is not in clean logical reading order; many glyphs/word segments are spaced or reordered. Seven U+200C characters survive in the extracted stream, but the expected complete Persian tokens do not. This is not a pass for search or copy/paste.
- **Qt:** the extracted Persian is largely represented as presentation-form characters and contains inserted spaces between joining sequences. No U+200C survives in the extracted text. Latin identifiers and email addresses remain extractable.
- **Fonts:** both PDFs embed Unicode-mapped fonts. Chromium uses subsetted Noto Sans/Noto Sans Arabic font resources; Qt's PDF lists Noto Sans, Noto Sans Arabic and DejaVu Sans resources. The font sets are not byte-identical, so this is not yet a controlled font-parity benchmark.
- **Visual evidence:** the Qt page-1 raster was re-opened during this diagnostic and shows readable Persian glyph shaping and mixed LTR/RTL runs. The full five-page raster set is retained in the CI artifact. Visual readability does not imply semantic text fidelity.

## Context7 findings

- Qt documentation distinguishes `QTextDocument::toRawText()` from `toPlainText()`; the latter replaces certain Unicode separators. `QGlyphRun` exposes glyph indexes and positions, not a guarantee of PDF text-to-Unicode round-tripping. These APIs do not certify the generated PDF's ToUnicode mapping.
- PDF.js `TextItem` exposes `str`, `dir`, transform, and `hasEOL`. Its evaluator filters invisible format marks in text extraction. This may contribute to PDF.js behavior for format characters, but does not explain the independent Poppler/MuPDF findings and is not treated as a proven root cause.

## Root-cause boundary

The evidence locates the problem somewhere between source Unicode, rich-text parsing/layout, glyph shaping, PDF text mapping, and extractor interpretation. It does **not** yet identify one proven faulty layer. Do not claim that Qt itself discards ZWNJ before PDF output until the input-to-document-to-glyph pipeline is instrumented.

## Bounded next experiment

One focused remediation cycle only:

1. Instrument the Qt adapter at three boundaries: raw JSON source, `QTextDocument::toRawText()` after `setHtml`, and the generated PDF's extracted text. Record U+200C counts and exact code points without normalizing source strings.
2. Add machine-checked extraction assertions for Persian tokens, ZWNJ, punctuation, mixed-direction identifiers, and word boundaries across Poppler, MuPDF, and PDF.js. Preserve raw outputs; any normalized comparison must be a separate diagnostic.
3. Keep the font variables explicit and record actual font filenames/versions before claiming renderer differences.
4. Test search and copy/paste in two independent desktop PDF viewers. The automated parser matrix is necessary but does not replace viewer behavior.
5. If neither candidate meets the acceptance gate after this one remediation cycle, stop renderer micro-tuning and record an explicit architecture decision with a separate text-accessibility/search strategy as a requirement.

## Current decision

No production renderer is selected. The existing Chromium and Qt paths remain isolated evaluation adapters. Do not start broad product implementation on top of either PDF text path until the bounded acceptance decision is recorded; unrelated core/domain/storage design can proceed independently.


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
