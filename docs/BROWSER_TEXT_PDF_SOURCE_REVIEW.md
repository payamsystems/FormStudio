# Browser Text and PDF Pipeline — Source Review

**Status:** Source/test inspection only; no Chromium or Skia builds/tests run. **Reviewed:** 2026-12-22.

Snapshots:
- [Chromium](https://github.com/chromium/chromium) at `f7ef9c290d148d97a6161db84d9db73c28dc15e2`
- [Skia](https://github.com/google/skia) at `796ab41b13d828eab3473376c312cfad82105ef8`

## 1. Why inspect this stack

The PWA and HTML/CSS renderer path depends on browser text layout and printing. Chromium's Blink shaping code and Skia's paragraph/PDF code provide useful implementation evidence for how bidi, script shaping, line breaking, glyph placement, and PDF output fit together. SkParagraph is a Skia paragraph library; it is not the entirety of Blink's page layout engine. The distinction matters when interpreting the findings.

## 2. Chromium Blink shaping

Inspected:
- `third_party/blink/renderer/platform/fonts/shaping/harfbuzz_shaper.cc`
- `third_party/blink/renderer/platform/fonts/shaping/harfbuzz_shaper.h`
- `third_party/blink/renderer/platform/fonts/shaping/shape_result.cc`
- `third_party/blink/renderer/platform/fonts/shaping/shape_result_test.cc`

The Blink `HarfBuzzShaper`:
- accepts an explicit `TextDirection` for a shaped range;
- maps run script and language into HarfBuzz buffer properties;
- sets the HarfBuzz direction, then invokes HarfBuzz shaping;
- stores glyph IDs, advances, offsets, character clusters, and safe-to-break metadata in `ShapeResult`;
- handles backward/RTL direction while mapping shaped glyph clusters back to source character ranges;
- supports font fallback and reshaping ranges when a font cannot cover the full text.

The header warns that shape-range boundaries must be valid break boundaries; arbitrary offsets are not guaranteed correct. This reinforces an important architectural point: line breaking and shaping are coupled. A renderer cannot safely slice a shaped Arabic run at arbitrary code-unit offsets and expect correct joining or glyph clusters.

### Tests inspected

`shape_result_test.cc` explicitly registers a Noto Naskh Arabic test font and has Arabic-specific shape-result range-copy tests. This is stronger evidence than generic RTL alignment tests: the tests exercise Arabic glyph-run data and preservation of ranges through shaped output. It still does not certify complete HTML print/PDF output.

## 3. Skia Paragraph implementation

Inspected:
- `modules/skparagraph/src/ParagraphImpl.cpp`
- `modules/skparagraph/src/TextLine.cpp`
- `modules/skshaper/src/SkShaper_harfbuzz.cpp`
- `modules/skparagraph/tests/SkParagraphBidiTest.cpp`
- `modules/skparagraph/tests/SkParagraphLineBreakTest.cpp`

The paragraph implementation computes bidi regions through `SkUnicode`, computes Unicode code-unit flags for whitespace and hard breaks, shapes content through SkShaper/HarfBuzz, then breaks shaped content into lines. `TextLine` reorders runs visually using bidi levels and handles RTL glyph/cluster ordering during painting and justification.

The test suite includes:
- an Arabic paragraph fixture with Noto-like Arabic font selection, justified alignment, decorations, two-line layout, and zero unresolved glyphs;
- Arabic text embedded in an LTR paragraph and range-rectangle checks;
- RTL paragraph font-resolution and style cases;
- RTL glyph positions in empty lines and RTL line-metric tests;
- soft-hyphen behavior in RTL context and line-breaking regressions.

Caution: the Arabic paragraph test is marked `Checked: disabled for TxtLib`, and some tests are conditional on fonts/platform. Test presence does not mean every backend executes every fixture. The review did not run the suite.

## 4. Skia PDF output

Inspected `src/pdf/SkPDFDevice.cpp`.

The PDF device receives glyph runs rather than reshaping source text itself. It uses glyph IDs and positions, obtains PDF font strikes and glyph-to-Unicode mappings, and writes PDF text operators. Some paint cases fall back to glyph paths. This is a more suitable conceptual path for shaped text than passing raw RTL strings to a simplistic PDF writer.

However, the presence of a glyph-to-Unicode map does not prove that every font, ligature, fallback run, combining mark, or Arabic cluster round-trips perfectly in every PDF viewer. FormStudio must test actual output for embedded/subset fonts, ToUnicode mapping, selectable text, copy/paste, search, and accessibility reading order. Visual correctness and logical Unicode extraction are separate acceptance dimensions.

## 5. Chromium printing boundary

The inspected Chromium printing helper uses Blink's `WebView` print path and Skia metafile infrastructure. This confirms that browser print/PDF is a browser layout pipeline feeding a graphics/PDF backend, rather than a separate high-level document model. The inspected printing browser tests are broad infrastructure tests; they were not found to be a dedicated Persian typography acceptance suite.

For FormStudio PWA, this means Chromium print can be a strong renderer baseline, but print CSS, font loading completion, pagination, and PDF extraction still need explicit product fixtures. A successful browser render is not enough to establish reproducible PDF semantics across browser versions.

## 6. FormStudio implications

1. The browser stack has a mature shaping path: Blink segments and shapes runs with HarfBuzz and tracks source clusters and safe break boundaries.
2. Browser-native shaping is a strong reason to keep HTML/CSS rendering as a serious PWA candidate.
3. The PWA and desktop renderer should not rely on arbitrary string slicing after shaping; line-break decisions must respect cluster and safe-break information.
4. Skia's PDF backend is a useful reference for glyph-run PDF output, but actual Unicode extraction must be verified.
5. Qt and Chromium are both credible text-layout baselines. Their differences are now more about document pagination, PDF fidelity, platform packaging, and integration cost than whether they have a shaping engine.

## 7. Next validation

Create a compact golden suite and run it through Qt/QPdfWriter and Chromium print/PDF:
- Persian words containing U+06A9 and U+06CC, ZWNJ, combining marks, and punctuation;
- mixed Persian/Latin, URLs, product IDs, brackets, and both digit systems;
- font fallback and missing glyphs;
- a multi-line paragraph, long table, and multi-page contract;
- visual screenshots plus PDF text extraction and copy/paste checks.

## 8. Source references

- [Blink HarfBuzzShaper](https://github.com/chromium/chromium/blob/f7ef9c290d148d97a6161db84d9db73c28dc15e2/third_party/blink/renderer/platform/fonts/shaping/harfbuzz_shaper.cc)
- [Blink HarfBuzzShaper API](https://github.com/chromium/chromium/blob/f7ef9c290d148d97a6161db84d9db73c28dc15e2/third_party/blink/renderer/platform/fonts/shaping/harfbuzz_shaper.h)
- [Blink ShapeResult](https://github.com/chromium/chromium/blob/f7ef9c290d148d97a6161db84d9db73c28dc15e2/third_party/blink/renderer/platform/fonts/shaping/shape_result.cc)
- [Blink ShapeResult Arabic tests](https://github.com/chromium/chromium/blob/f7ef9c290d148d97a6161db84d9db73c28dc15e2/third_party/blink/renderer/platform/fonts/shaping/shape_result_test.cc)
- [Skia Paragraph bidi tests](https://github.com/google/skia/blob/796ab41b13d828eab3473376c312cfad82105ef8/modules/skparagraph/tests/SkParagraphBidiTest.cpp)
- [Skia Paragraph line-break tests](https://github.com/google/skia/blob/796ab41b13d828eab3473376c312cfad82105ef8/modules/skparagraph/tests/SkParagraphLineBreakTest.cpp)
- [Skia paragraph implementation](https://github.com/google/skia/blob/796ab41b13d828eab3473376c312cfad82105ef8/modules/skparagraph/src/ParagraphImpl.cpp)
- [Skia text-line bidi implementation](https://github.com/google/skia/blob/796ab41b13d828eab3473376c312cfad82105ef8/modules/skparagraph/src/TextLine.cpp)
- [Skia HarfBuzz shaper](https://github.com/google/skia/blob/796ab41b13d828eab3473376c312cfad82105ef8/modules/skshaper/src/SkShaper_harfbuzz.cpp)
- [Skia PDF glyph-run output](https://github.com/google/skia/blob/796ab41b13d828eab3473376c312cfad82105ef8/src/pdf/SkPDFDevice.cpp)
