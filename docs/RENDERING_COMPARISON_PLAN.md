# Cross-renderer Persian/English PDF comparison

**Status:** Shared corpus and Chromium/PDF.js test harness added. CI execution and artifact inspection are pending. Qt runtime comparison is the next adapter to add. No production renderer is selected.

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

## Qt execution target

The corresponding native implementation must consume the exact same fixture manifest (not translated or retyped strings) and use Qt 6 text layout plus QPdfWriter. Record:
- Qt version and platform/compiler;
- HarfBuzz and font versions where available;
- page size, resolution, margins, and font registration;
- output page count and PDF text extraction results;
- screenshots/rasterized page previews and manual glyph/line-break findings.

Context7 documentation was checked for Qt 6.8 `QTextDocument::pageCount`, `QTextBlock::textDirection`, and `QPdfWriter::newPage`; these APIs support pagination and PDF output, but the docs do not certify Persian fidelity. Playwright `page.pdf` behavior and PDF.js binary text extraction APIs were also checked against current documentation.

## Comparison gates

1. **Unicode integrity:** source strings retain ZWNJ, Persian code points, combining marks, and punctuation.
2. **Shaping:** joining forms, mark placement, and fallback are visually reviewed at normal and zoomed scale.
3. **Bidirectional layout:** RTL paragraphs, LTR runs, URLs, email addresses, numeric values, and punctuation maintain expected logical and visual order.
4. **Tables:** headers, cell direction, column alignment, row retention, and repeated headers are checked.
5. **Pagination:** 60-row fixture spans multiple A4 pages without lost or duplicated rows; page counters and footer placement are reviewed.
6. **PDF semantics:** page count and extractable text are checked. Copy/paste must additionally be tested in at least two independent PDF viewers before a release claim.
7. **Reproducibility:** each run records OS, architecture, renderer/runtime version, fonts, settings, and artifact hashes.

## Evidence boundary

Until CI runs and artifacts are inspected, the Chromium harness is implementation work only—not a passed test. The Qt comparison is not implemented yet. No renderer ranking or production selection should be inferred from this plan.
