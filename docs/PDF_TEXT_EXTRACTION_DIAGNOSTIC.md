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
