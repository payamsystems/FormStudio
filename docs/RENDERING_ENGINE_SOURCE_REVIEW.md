# Rendering Engine Source Review

**Status:** In progress — source and test inspection, not a runtime compatibility certification  
**Reviewed:** 2026-12-22  
**Repositories / snapshots:**
- [pdfme/pdfme](https://github.com/pdfme/pdfme) at `272f7dce3b0fe483fc250f7f23c25cee89d46ac7`
- [DavidSchobl/edof](https://github.com/DavidSchobl/edof) at `7c85726848531bd517af2ac8e64512a5a7431abc`

This review reads implementation paths and representative automated tests. It does not claim that either project was installed, built, or executed in this review. Conclusions below distinguish source-observed behavior from unverified runtime behavior.

## 1. Executive findings

| Concern | pdfme | edof |
|---|---|---|
| Text measurement | Uses Fontkit `font.layout(text)` glyph advances for width measurement | Pillow/FreeType font metrics; text layout decomposes text into tokens and per-character boxes |
| Line wrapping | Shared structured wrapping engine with Unicode line-break classes, grapheme-aware fallback, language-specific rules | Word/space token wrapping with character-level fallback for oversized words |
| Dynamic content | Text/MVT expansion and List/Table pagination are implemented for supported schemas; split ranges preserve chunks | Fixed-position page/object model; auto-height helpers and multi-page document support, but no evidence of automatic flow pagination equivalent to a word processor |
| Font embedding in PDF | Custom font is prepared through pdfme's PDF font embedding path; actual Arabic shaping/bidi still needs direct proof | Vector PDF text path maps to Standard 14 fonts / WinAnsi. Raster fallback uses Pillow-rendered pages and loses selectable text |
| RTL / Persian | No explicit bidi or Arabic/Persian shaping stage found in inspected PDF path; no Persian/Arabic regression tests found in inspected text test files | No RTL/bidi stage found in inspected text layout/render paths; per-character placement is left-to-right; no Persian/Arabic regression tests found |
| Automated test focus | Extensive line-breaking, Unicode, dynamic-layout and table tests; sample tests include Japanese, Thai, grapheme and punctuation cases | Broad object/export/regression suite; representative PDF tests cover structural correctness, annotations, transparency and repeat-save behavior rather than complex-script typography |

**Current decision:** neither implementation is proven ready to serve as FormStudio's single document engine for Persian-first, mixed RTL/LTR, multi-page documents. pdfme has stronger evidence for dynamic flow and Unicode line breaking. edof has a useful fixed-layout object/editor model, but its current PDF vector text path is a material limitation for Persian output.

## 2. pdfme — source path

### 2.1 Text rendering and font metrics

Inspected:
- `packages/schemas/src/text/pdfRender.ts`
- `packages/schemas/src/text/helper.ts`
- `packages/schemas/src/text/wrap.ts`
- `packages/schemas/src/text/richTextPdfRender.ts`

The plain text PDF renderer:
1. Resolves the configured/fallback font.
2. Parses font data with Fontkit (via pdfme's PDF font utilities).
3. Calls `fontKitFont.layout(text)` in `widthOfTextAtSize` and sums glyph advance widths.
4. Wraps content to the text box width.
5. Applies the selected text-line range for a dynamic page chunk.
6. Draws each resulting line through the PDF page text API.

This is more sophisticated than measuring each Unicode code point independently: Fontkit's layout API returns glyphs and advances. However, the inspected PDF render path does not expose an explicit paragraph direction, Unicode bidi resolution, or Arabic/Persian shaping configuration. Fontkit layout/embedding must not be treated as proof that visual order, joining behavior, punctuation, mixed Latin/numeric runs, and PDF extraction are correct for Persian.

The UI renderer is a separate browser path. Browser-native text behavior in the Designer/preview is not evidence that the generated PDF has equivalent shaping and bidi behavior.

### 2.2 Wrapping and dynamic layout

The inspected wrap tests demonstrate substantial coverage:
- Unicode line-break class table pinned to Unicode 18.0.0 and a checksum.
- Punctuation attachment and line-start/line-end restrictions.
- Japanese small kana and punctuation rules.
- Thai segmentation when ICU's word segmenter is available.
- Grapheme-boundary fallback for long unbreakable strings.
- CRLF/LF equivalence, blank paragraphs, and consistent dynamic font-size measurement.

The dynamic text tests cover expanded text chunks and line ranges. The project plan documents recent work on split-range unification and constraints around custom `basePdf` inputs. Supported dynamic behavior is schema-specific: Text/MVT expansion and List/Table pagination are not a general-purpose word-processor layout engine for arbitrary nested content.

**Interpretation:** pdfme has the stronger tested wrapping and pagination foundation among these two candidates. Its current test corpus still does not establish Persian/Arabic typography.

### 2.3 Tests inspected

- `packages/schemas/__tests__/wrap.test.ts`
- `packages/schemas/__tests__/text.test.ts`
- `packages/generator/__tests__/table-image-cell.test.ts`

The inspected wrap tests use a mock Fontkit font for many algorithmic cases, which is appropriate for deterministic wrapping logic but does not validate real Persian font shaping. The text test file uses Japanese font fixtures and tests PDF rendering, dynamic text, and rich text. Searches and inspected fixtures did not reveal a Persian/Arabic shaping or bidi regression suite.

### 2.4 FormStudio implications

- Keep pdfme as a candidate for a PDF generation adapter, not the canonical document model.
- Add a real-font golden corpus before adopting its PDF output: Persian-only, Arabic, English, Persian/Latin mixed runs, digits, punctuation, nested rich text, and long paragraphs.
- Validate visual output and extracted Unicode text independently.
- Test both browser preview and generated PDF; do not infer one from the other.
- Test dynamic text and table pagination with mixed-direction content, not only Latin or CJK fixtures.

## 3. edof — source path

### 3.1 Text layout and raster rendering

Inspected:
- `edof/engine/text_engine.py`
- `edof/engine/text_layout.py`
- `edof/engine/renderer.py` (via imports and rendering path)
- `edof/export/pdf.py`

The text engine uses Pillow/FreeType for font loading and width measurement. `wrap_lines` normalizes newline sequences, splits paragraphs, packs space-delimited words, and falls back to splitting oversized words character by character. The richer text layout engine creates per-character boxes and places characters along a left-to-right line coordinate. The raster renderer ultimately calls Pillow's `draw.text` for individual characters (or an equivalent cached glyph-mask fast path).

No explicit bidi resolution, shaping pass, script itemization, or right-to-left run ordering was found in the inspected path. Rendering a Persian string one character at a time is particularly risky: joining forms and contextual substitutions need to be resolved before independent glyph placement. This is a source-level concern, not a claim that every possible Pillow build is incapable of RTL; the current EDOF call path does not pass direction/language/features to Pillow.

### 3.2 Vector PDF output — source/docs discrepancy

The source contains an important inconsistency:
- The module docstring at the top of `edof/export/pdf_writer.py` claims TTF embedding using Type0/CID fonts and a ToUnicode CMap.
- The actual `PdfPage.text` implementation calls `map_to_standard(font_family, bold, italic)`, registers the result with `use_font_on_page`, and writes text using `_pdf_string`.
- The writer's font registration path restricts font resources to the Standard 14 families; the export adapter's `_emit_runs` also measures and emits text using `map_to_standard`.
- The repository README and font/export documentation state that arbitrary TTF embedding is not available in vector mode and direct users to raster mode for custom fonts.

The executable path and the user-facing limitations agree with each other; the module-level TTF claim appears stale or describes functionality not wired into the current export path. No active TTF registration/embedding path was found in the inspected calls.

The vector writer's WinAnsi encoding maps unsupported code points to '?'. Persian/Arabic characters are outside that encoding. Therefore the inspected vector text path cannot preserve Persian text correctly as Unicode vector text. This is a concrete blocker, not merely an untested feature.

Raster PDF export routes rendered page images through ReportLab. It can preserve the appearance of the rasterized page if Pillow renders the script correctly, but PDF text is no longer selectable/searchable as text and output size/resolution become DPI-dependent.

### 3.3 Tests inspected

- `tests/test_beta_review_440.py`
- `tests/test_v410.py`
- `edof/engine/text_engine.py` and `edof/engine/text_layout.py` test-related implementation paths

Representative PDF tests cover:
- PDF writer save idempotence and valid catalog/EOF structure.
- Link annotations and unsafe URL rejection.
- Transparent image masks.
- Vector path geometry.
- QR and table rendering smoke/regression cases.

These are useful reliability tests, but they do not establish Unicode PDF text, Persian shaping, bidi order, or extraction fidelity. The inspected test corpus includes Czech/Latin diacritics and ordinary Latin strings, not a Persian/Arabic typography fixture.

### 3.4 FormStudio implications

- Do not use the current EDOF vector PDF writer for Persian documents.
- EDOF's positioned object model and editor interactions may still inform fixed-layout design tools (certificates, badges, forms), but its rendering path needs a script-aware text engine.
- Raster fallback is a visual workaround, not an acceptable default for a document product that should support searchable/copyable PDF text.
- If evaluating EDOF further, isolate a small test that compares Pillow's full-string RTL rendering with the engine's per-character layout, then inspect PDF appearance and text extraction separately.

## 4. Comparative conclusions

### What is evidenced

1. **pdfme leads on flow-oriented PDF generation.** Its code and tests show dynamic text chunks, table/list page breaks, Unicode line-break classes, and grapheme-aware wrapping.
2. **edof leads on a fixed-position editor/document object model.** It offers a rich set of positioned objects, a desktop editor, local document packages, and batch filling workflows.
3. **Neither is a proven Persian-first rendering solution.** The gap is not solved by simply bundling a Persian font.
4. **The two engines solve different problems.** A FormStudio architecture should not force a single layout model onto both flowing contracts and precisely positioned certificates.

### Recommended architecture consequences

- Keep a canonical serializable document model independent of any candidate engine.
- Keep explicit `flow` and `positioned` layout modes.
- Keep form schema/runtime separate from document layout/rendering.
- Use renderer adapters so PDF engines can be replaced without migrating templates.
- Require visual and text-extraction golden tests for Persian, English, mixed RTL/LTR, tables, and pagination.
- Record renderer/version/font provenance for each generated artifact.
- Treat Persian support as a release gate, not a later localization polish item.

## 5. Next source-level research tasks

1. Inspect Paged.js and Vivliostyle pagination internals and their regression tests, particularly fragmentation, footnotes, running headers/footers, and page counters.
2. Determine whether either HTML/CSS pipeline can use browser/Pango-grade Arabic shaping consistently in print/PDF, and identify platform differences.
3. Inspect Qt's QTextLayout/QTextDocument and PDF printing path in implementation/tests for a stronger RTL baseline.
4. Build a small neutral golden fixture set (not a full benchmark): Persian invoice, mixed RTL/LTR contract paragraph, long table, positioned certificate.
5. Only after source review, decide which candidate merits a bounded runtime POC.

## 6. Source references

- [pdfme text PDF renderer](https://github.com/pdfme/pdfme/blob/272f7dce3b0fe483fc250f7f23c25cee89d46ac7/packages/schemas/src/text/pdfRender.ts)
- [pdfme text helper and Fontkit measurement](https://github.com/pdfme/pdfme/blob/272f7dce3b0fe483fc250f7f23c25cee89d46ac7/packages/schemas/src/text/helper.ts)
- [pdfme wrapping tests](https://github.com/pdfme/pdfme/blob/272f7dce3b0fe483fc250f7f23c25cee89d46ac7/packages/schemas/__tests__/wrap.test.ts)
- [pdfme text tests](https://github.com/pdfme/pdfme/blob/272f7dce3b0fe483fc250f7f23c25cee89d46ac7/packages/schemas/__tests__/text.test.ts)
- [edof text engine](https://github.com/DavidSchobl/edof/blob/7c85726848531bd517af2ac8e64512a5a7431abc/edof/engine/text_engine.py)
- [edof text layout](https://github.com/DavidSchobl/edof/blob/7c85726848531bd517af2ac8e64512a5a7431abc/edof/engine/text_layout.py)
- [edof PDF writer](https://github.com/DavidSchobl/edof/blob/7c85726848531bd517af2ac8e64512a5a7431abc/edof/export/pdf_writer.py)
- [edof PDF export adapter](https://github.com/DavidSchobl/edof/blob/7c85726848531bd517af2ac8e64512a5a7431abc/edof/export/pdf.py)
- [edof representative regression tests](https://github.com/DavidSchobl/edof/blob/7c85726848531bd517af2ac8e64512a5a7431abc/tests/test_beta_review_440.py)
