# Document Engine Benchmark POC

This isolated benchmark compares a browser-flow baseline (Chromium/print CSS) with a positioned-schema baseline (pdfme). Shared fixtures cover a 60-row bilingual invoice, a long bilingual agreement, and a fixed certificate composition.

## Run

From this directory: `npm install`, `npx playwright install chromium`, `npm run typecheck`, `npm run benchmark`.

Artifacts are written to `artifacts/`: individual PDFs, a full-page preview, and `metrics.json`.

## Interpretation limits

- Chromium is evaluated for flowing HTML and print pagination; its PDFs must be inspected for actual page count, clipping, repeating table headings, and footer behavior.
- pdfme is currently evaluated as a positioned-schema generator. Its documented table plugin/dynamic-layout capability needs a separate exact schema fixture before drawing conclusions about multi-page tables.
- edof remains a source-reviewed reference in this first automated pass. Its Python/PyQt6 runtime and headless export must be independently validated before a fair runtime comparison.
- PDF generation success does not prove Persian shaping, correct bidi, font embedding, accessibility, or physical printer fidelity. Inspect rasterized pages and extracted text.
- No production dependency decision is made by this experiment.
