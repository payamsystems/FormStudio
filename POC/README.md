# Document Engine POC 01 — Multi-page pagination

This executable prototype evaluates the first FormStudio document workflow. The current increment extends the earlier single-page sample with a long-table pagination scenario.

## Scope

- Accountless first-run workspace creation using browser-local storage (demonstration only).
- Persian RTL and English LTR invoice views with mixed-script content.
- Locally bundled Noto Sans and Noto Sans Arabic fonts.
- Chromium A4 PDF generation for a 60-row document in both locales.
- Repeating table header groups on continuation pages.
- Row-level and summary-level break avoidance hints.
- Page numbering through Chromium-supported CSS page-margin counters.
- Browser print stylesheet and automated pagination regression checks.

## Run locally

Requirements: Node.js 22.12+ and npm.

```sh
npm install
npx playwright install chromium
npm run dev
```

Open the local Vite URL. On first launch, create a workspace. Use the language control to switch between Persian and English. Use Print / Save PDF for the browser print dialog. Add `?rows=60` to the URL to load the long-document pagination fixture.

## Build, test, and generate sample PDFs

```sh
npm run build
npm run test:e2e
npm run pdf:samples
```

The sample export writes `artifacts/invoice-fa-multipage.pdf` and `artifacts/invoice-en-multipage.pdf`, each using 60 rows.

## Pagination design under test

- The invoice is one continuous document; it is not split into one fixed-height sheet per page.
- The table header uses `display: table-header-group` so print engines can repeat it on continuation pages.
- Table rows use `break-inside: avoid` and the legacy `page-break-inside: avoid` hint to reduce row splitting.
- The summary block uses break avoidance so totals are not intentionally divided across pages.
- Chromium page-margin boxes render a page counter in the bottom margin.
- The document footer remains part of the content after the summary; page numbering is separate and should appear on every printed page.

These are browser print-engine hints, not a guarantee for every browser, operating system, printer, or pathological row height. A single row taller than the printable page cannot be kept intact. Browser print-dialog output and Playwright-generated PDFs must still be compared visually.

## Validation

The focused CI workflow builds the app, runs Playwright checks, generates Persian and English multi-page PDFs, and uploads them as an artifact. The pagination regression checks that all 60 rows remain in the DOM, the table header is configured as a repeated header group, the summary avoids internal breaks, and Chromium emits a PDF with more than one page.

A successful CI run is evidence for this Chromium/Linux test environment only. It does not establish deterministic byte-for-byte output across operating systems or fidelity to physical printer drivers.

## What this prototype proves — and does not prove

It provides an executable browser-based comparison surface for bidi text, bundled fonts, long-table pagination, print CSS, and Chromium A4 PDF output. The sample workspace is only a single-workspace localStorage demonstration; it is not the final workspace/storage implementation.

It does **not** yet prove arbitrary user templates, PDF/A, tagged/accessibility PDF, digital signatures, deterministic output across operating systems, printer-driver fidelity, desktop packaging, IndexedDB/SQLite adapters, multiple workspace management, or backup/restore. No final framework or PDF engine decision is made by this POC.

## Font licensing

The prototype uses the Noto Sans and Noto Sans Arabic font packages from Fontsource. Preserve their SIL Open Font License and copyright notices when redistributing the bundled font assets. Review the exact installed package notices before any public release.
