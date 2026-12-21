# Document Engine POC 01

This is an executable, deliberately narrow prototype for FormStudio's first document workflow.

## Scope

- Accountless first-run workspace creation using browser-local storage.
- Workspace name persistence across reloads.
- Persian RTL and English LTR invoice views.
- Mixed Persian/Latin text in content and table cells.
- Locally bundled Noto Sans and Noto Sans Arabic font files.
- Single-page A4 PDF export through Playwright/Chromium.
- Browser print stylesheet for the print-dialog path.

## Run locally

Requirements: Node.js 22.12+ and npm.

```sh
npm install
npx playwright install chromium
npm run dev
```

Open the local Vite URL. On first launch, create a workspace. Use the language control to switch between Persian and English. Use Print / Save PDF for the browser print dialog.

## Build, test, and generate sample PDFs

```sh
npm run build
npm run test:e2e
npm run pdf:samples
```

Generated PDFs are written to `artifacts/invoice-fa.pdf` and `artifacts/invoice-en.pdf`.

## Initial CI and PDF review

The focused GitHub Actions run for commit `727f47b` completed successfully: TypeScript/Vite build, Playwright browser tests, Persian and English PDF generation, and artifact upload all passed. The two generated PDFs were then downloaded and inspected as A4, single-page files. Visual inspection confirmed the expected Persian RTL and English LTR layouts, local font rendering, sample table content, and totals.

The review also identified and corrected a direction-sensitive table-header corner treatment: the rounded leading/trailing corners now follow logical inline direction in both RTL and LTR. Regression coverage checks the RTL/LTR corner behavior and the calculated invoice total.

## What this prototype proves — and does not prove

It provides an executable browser-based comparison surface for bidi text, bundled fonts, a single-page table layout, browser print CSS, and Chromium A4 PDF output. The sample workspace is only a single-workspace localStorage demonstration; it is not the final workspace/storage implementation.

It does **not** yet prove multi-page table pagination, arbitrary user templates, PDF/A, tagged/accessibility PDF, digital signatures, deterministic output across operating systems, printer-driver fidelity, desktop packaging, IndexedDB/SQLite adapters, multiple workspace management, or backup/restore. Browser print CSS is present, but physical printer output has not been tested. No final framework or PDF engine decision is made by this POC.

## Font licensing

The prototype uses the Noto Sans and Noto Sans Arabic font packages from Fontsource. Noto fonts are distributed under the SIL Open Font License; preserve their license and copyright notices when redistributing the bundled font assets. Review the exact installed package notices before any public release.
