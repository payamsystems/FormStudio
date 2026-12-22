# RTL Text Stack — Source and Test Review

**Status:** Source/test inspection; no local build or runtime rendering performed. **Reviewed:** 2026-12-22.

Snapshots inspected:
- [Qt qtbase](https://github.com/qt/qtbase) at `47ec6ea93129a7af25cc2b534393c9e58ccd9f4c`
- [HarfBuzz](https://github.com/harfbuzz/harfbuzz) at `8b91135df759d0a43ae1774ca9a9f4d2e07eb7fd`

## 1. Executive conclusion

The source-level evidence is materially stronger for Qt's text stack than for the earlier PDF candidates. Qt's `QTextEngine` contains a Unicode Bidirectional Algorithm implementation, itemizes text by script and bidi level, and has a HarfBuzz-backed shaping path. `QTextLayout` exposes shaped glyph runs and layout direction. Qt's `QPdfWriter` is a QPainter paint device, so the intended route is to shape/layout with Qt and paint through the PDF engine.

HarfBuzz itself has dedicated Arabic shaper code and a detailed test corpus for joining, normalization, mark ordering, fallback shaping, and feature ordering. This is strong evidence for the shaping layer, but HarfBuzz is not a complete paragraph layout engine: it does not, by itself, solve paragraph-level bidi, line breaking, document pagination, tables, headers/footers, or PDF authoring.

**Important qualification:** the inspected Qt `QTextLayout` tests include bidi cursor/alignment/neutral handling and grapheme cases, but the inspected test inventory does not establish a comprehensive Persian-specific golden suite. The inspected `QPdfWriter` tests focus on PDF structure, metadata, page metrics, and related behavior; they do not prove Persian text embedding, extraction, copy/paste, or final viewer fidelity. Qt is therefore a strong candidate baseline, not a certified solution yet.

## 2. Qt — implementation evidence

### 2.1 Paragraph bidi and script itemization

Inspected `src/gui/text/qtextengine.cpp` and `qtextengine_p.h`.

- `qtextengine.cpp` contains an explicit `QBidiAlgorithm` implementation, with a source comment identifying the Unicode Bidirectional Algorithm (UAX #9).
- It reads Unicode directional properties, including Arabic Letter (`AL`), right-to-left (`R`), European/Arabic numbers, neutral classes, embedding/override controls, and isolate controls.
- `QScriptAnalysis` stores script, bidi level, and bidi direction for text items.
- Text is itemized so runs can be shaped with script and bidi context rather than treating each character independently.
- The private engine declares `shapeTextWithHarfbuzzNG`, and the active implementation is present in `qtextengine.cpp`.

This is the key architectural distinction from a character-by-character renderer: Qt has a paragraph bidi stage and script-aware shaping stage before glyph placement.

### 2.2 Layout and glyph runs

Inspected `src/gui/text/qtextlayout.cpp` and the private text-engine header.

- `QTextLayout` is documented as Unicode-compliant and supports line creation, independent line positioning, cursor mapping, and drawing.
- `QTextInlineObject::textDirection()` returns direction from the bidi level of its script item.
- `glyphRuns()` can expose glyph indexes, glyph positions, source-string indexes, and the original string.
- Layout and painting are separated: text can be laid out and then drawn to a paint device.

For FormStudio, this separation is useful for a document engine that needs measurable lines, stable pagination, selection/copy mapping, and a renderer that can target screen or PDF.

### 2.3 Qt tests inspected

Inspected `tests/auto/gui/text/qtextlayout/tst_qtextlayout.cpp`.

The test inventory includes:
- cursor positions at bidi boundaries;
- x-to-cursor behavior at bidi run ends;
- right-to-left neutral handling;
- RTL alignment and wrapping combinations;
- grapheme boundaries and surrogate pairs;
- shaping-related regressions such as unmatched shaped substrings.

This is meaningful bidi/layout regression coverage. However, the inspected test file's explicit RTL data cases do not by themselves prove Persian-script joining and mark placement through PDF output. We should not overstate the test coverage.

### 2.4 Qt PDF path and tests

Inspected `src/gui/painting/qpdfwriter.cpp` and `tests/auto/gui/painting/qpdfwriter/tst_qpdfwriter.cpp`.

`QPdfWriter` is a paint device that generates PDF from QPainter drawing commands and supports multiple pages through `newPage()`. This makes a natural pipeline possible:

`QString/QTextDocument → QTextLayout/QTextEngine → shaped glyph runs → QPainter → QPdfWriter`

The inspected PDF tests cover writer basics, metadata, page metrics, font-related cases, and PDF-specific behaviors. They do not form a Persian PDF typography acceptance suite. A real POC must inspect font embedding/subsetting, Unicode text extraction, copy/paste, visual output in more than one PDF viewer, and fallback behavior when a font lacks a glyph.

## 3. HarfBuzz — implementation and test evidence

### 3.1 Arabic shaping implementation

Inspected `src/hb-ot-shaper-arabic.cc`, `src/hb-ot-shape.cc`, and `src/hb-buffer.h`.

- HarfBuzz has a dedicated Arabic OpenType shaper.
- The Arabic shaper contains joining-type tables/state logic and Arabic-specific shaping actions.
- The OpenType shaping planner selects a shaper based on script and direction.
- RTL direction enables RTL-specific OpenType features (including `rtla` and `rtlm` in the planner path).
- The buffer model carries direction, script, language, cluster values, and glyph flags. Cluster and unsafe-to-break metadata matter when a line breaker wraps shaped text.

This is the shaping layer FormStudio should rely on rather than implementing Arabic joining rules itself.

### 3.2 Arabic test corpus

Inspected `test/shape/data/in-house/meson.build` and representative fixtures:
- `arabic-feature-order.tests`
- `arabic-mark-order.tests`
- `arabic-normalization.tests`
- `arabic-fallback-shaping.tests`

The fixtures include Arabic Unicode code points, contextual forms, ligature/feature-order cases, combining marks, normalization-equivalent sequences, fallback fonts, Arabic punctuation, and Arabic/Persian-range characters such as U+06CC. Expected results are expressed as glyph IDs/names and positions.

This is substantially more direct Arabic shaping evidence than was found in the candidate document-engine suites. It is still a shaping test corpus, not a complete application-level test of paragraph bidi, mixed Latin/numeric runs, line breaking, PDF export, or searchable text.

## 4. What this means for FormStudio

1. **Qt is a credible native text-layout baseline.** It already integrates bidi analysis, script itemization, HarfBuzz shaping, line layout, and painter-based output.
2. **HarfBuzz should be treated as a dependency/layer, not as the whole document engine.** FormStudio still needs paragraph composition, line breaking, pagination, tables, repeated headers, and document semantics.
3. **A Qt PDF POC is now justified.** It should be compared against Chromium/Paged.js/Vivliostyle using the same golden corpus, not selected solely from source inspection.
4. **Do not assume Qt automatically solves Persian.** Test Persian-specific letters and marks, mixed RTL/LTR text, digits, punctuation, and fonts with missing glyphs.
5. **Keep the canonical document model renderer-independent.** Qt should be one adapter candidate, not the public template serialization format.

## 5. Required golden cases for the next validation stage

- Persian sentence with joining forms and ZWNJ ( نیم‌فاصله ), including Persian-specific letters U+06A9 and U+06CC.
- Arabic sentence with combining marks and ligature opportunities.
- Mixed Persian + Latin product codes + URLs + parentheses + punctuation.
- Persian and Latin digits in the same paragraph, with explicit locale policy.
- Multi-paragraph contract text with justified alignment and line/page breaks.
- Table with Persian cells, numeric columns, repeated headers, and a long unbreakable identifier.
- Font fallback case where the primary font lacks one symbol.
- PDF inspection for visual correctness, embedded fonts, selectable/searchable text, Unicode extraction, and copy/paste.

## 6. Source references

- [Qt QTextEngine / bidi and shaping](https://github.com/qt/qtbase/blob/47ec6ea93129a7af25cc2b534393c9e58ccd9f4c/src/gui/text/qtextengine.cpp)
- [Qt private text-engine model](https://github.com/qt/qtbase/blob/47ec6ea93129a7af25cc2b534393c9e58ccd9f4c/src/gui/text/qtextengine_p.h)
- [Qt QTextLayout](https://github.com/qt/qtbase/blob/47ec6ea93129a7af25cc2b534393c9e58ccd9f4c/src/gui/text/qtextlayout.cpp)
- [Qt QTextLayout tests](https://github.com/qt/qtbase/blob/47ec6ea93129a7af25cc2b534393c9e58ccd9f4c/tests/auto/gui/text/qtextlayout/tst_qtextlayout.cpp)
- [Qt QPdfWriter](https://github.com/qt/qtbase/blob/47ec6ea93129a7af25cc2b534393c9e58ccd9f4c/src/gui/painting/qpdfwriter.cpp)
- [Qt QPdfWriter tests](https://github.com/qt/qtbase/blob/47ec6ea93129a7af25cc2b534393c9e58ccd9f4c/tests/auto/gui/painting/qpdfwriter/tst_qpdfwriter.cpp)
- [HarfBuzz Arabic shaper](https://github.com/harfbuzz/harfbuzz/blob/8b91135df759d0a43ae1774ca9a9f4d2e07eb7fd/src/hb-ot-shaper-arabic.cc)
- [HarfBuzz OpenType shaping planner](https://github.com/harfbuzz/harfbuzz/blob/8b91135df759d0a43ae1774ca9a9f4d2e07eb7fd/src/hb-ot-shape.cc)
- [HarfBuzz Arabic shaping test inventory](https://github.com/harfbuzz/harfbuzz/blob/8b91135df759d0a43ae1774ca9a9f4d2e07eb7fd/test/shape/data/in-house/meson.build)
- [HarfBuzz Arabic normalization tests](https://github.com/harfbuzz/harfbuzz/blob/8b91135df759d0a43ae1774ca9a9f4d2e07eb7fd/test/shape/data/in-house/tests/arabic-normalization.tests)
- [HarfBuzz Arabic mark-order tests](https://github.com/harfbuzz/harfbuzz/blob/8b91135df759d0a43ae1774ca9a9f4d2e07eb7fd/test/shape/data/in-house/tests/arabic-mark-order.tests)
- [HarfBuzz Arabic fallback tests](https://github.com/harfbuzz/harfbuzz/blob/8b91135df759d0a43ae1774ca9a9f4d2e07eb7fd/test/shape/data/in-house/tests/arabic-fallback-shaping.tests)
