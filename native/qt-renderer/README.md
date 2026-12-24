# Qt 6 rendering corpus adapter

This is an isolated evaluation adapter, not production application code and not a renderer-selection decision.

## Purpose

Consume the same `fixtures/rendering-corpus.json` used by the Chromium/Playwright harness and generate an A4 PDF through Qt 6 `QTextDocument` and `QPdfWriter`.

## Build and run

On Debian/Ubuntu with Qt 6 development packages, CMake, and Noto fonts installed:

```bash
cmake -S native/qt-renderer -B build/qt-renderer -DCMAKE_BUILD_TYPE=Release
cmake --build build/qt-renderer --parallel
FONT_PATH="$(fc-match -f '%{file}' 'Noto Sans Arabic' | head -n 1)"
QT_QPA_PLATFORM=offscreen ./build/qt-renderer/formstudio-qt-corpus \
  fixtures/rendering-corpus.json artifacts/rendering-corpus-qt.pdf "$FONT_PATH"
pdfinfo artifacts/rendering-corpus-qt.pdf
pdftotext -layout artifacts/rendering-corpus-qt.pdf artifacts/rendering-corpus-qt-poppler.txt
```

The focused GitHub Actions workflow installs Qt 6, Noto fonts, CMake, and Poppler; builds this adapter; generates the PDF; checks that the output is multi-page; and verifies that the final row identifier is present in extracted text.

## Direction handling

Qt 6.8's rich-text HTML subset documents `dir` for block elements such as `div`, `p`, and headings, but does not document HTML5 `bdi` as a supported element. The adapter therefore:

- applies `dir=rtl` / `dir=ltr` to block containers;
- converts inline `bdi dir=ltr` and `bdi dir=rtl` runs to Unicode LRI/RLI isolates, each closed by PDI;
- reverses the cell sequence in RTL table rows because QTextDocument preserves source cell order rather than automatically mirroring the table columns;
- preserves the original JSON fixture strings; only the HTML wrapper representation changes.

This conversion is an explicit POC compatibility strategy. The adapter also sets QTextTableFormat layout direction and reverses RTL table cell order. Both behaviors must be checked against the generated PDF; they are not assumed correct merely because the code compiles.

## Font policy

The CI run registers a Noto Sans Arabic font file discovered from the runner's fontconfig database. The requested missing-family fixture deliberately exercises font fallback. Record the actual font path and package version from each run when comparing outputs. The current CI environment may not use byte-identical font files to the Fontsource WOFF assets used by the Chromium POC; font parity is therefore an open comparison variable.

## Known scope and limitations

- The adapter covers the shared corpus and a 60-row repeated-header table.
- It does not implement a production document model, editor, pagination API, page counters, or application storage.
- The HTML subset supported by QTextDocument differs from browser HTML/CSS. Unsupported styling must be recorded rather than silently assumed equivalent.
- PDF extraction and copy/paste must be assessed separately from visual rendering.
- A successful build or PDF generation does not establish correct Persian shaping, fallback, pagination, or viewer compatibility.

## Context7 references checked

- Qt 6.8 `QTextDocument::print(QPagedPaintDevice*)`, `QTextDocument::setPageSize`, and `QPdfWriter` page layout.
- Qt 6.8 `QTextOption::setTextDirection` and supported rich-text HTML subset, including block `dir` attributes and `thead` behavior when printing multi-page tables.
- Qt 6.8 `QFontDatabase::addApplicationFont`.

Official API documentation confirms the interfaces, not the Persian fidelity of this adapter.
