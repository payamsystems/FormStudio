# Document Engine POC 01

This is an executable, deliberately narrow prototype for FormStudio's first document workflow.

## Scope

- Accountless first-run workspace creation using browser-local storage.
- Workspace name persistence across reloads.
- Persian RTL and English LTR invoice views.
- Mixed Persian/Latin text in content and table cells.
- Locally bundled Noto Sans and Noto Sans Arabic font files.
- A4 PDF export through Playwright/Chromium.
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

## What this prototype proves — and does not prove

It provides an executable browser-based comparison surface for bidi text, bundled fonts, table layout, basic A4 pagination, browser print, and Chromium PDF output. The sample workspace is only a localStorage demonstration; it is not the final workspace/storage implementation.

It does **not** yet prove multi-page table pagination, arbitrary user templates, PDF/A, tagged/accessibility PDF, digital signatures, deterministic output across operating systems, printer-driver fidelity, desktop packaging, IndexedDB/SQLite adapters, or backup/restore. No final framework or PDF engine decision is made by this POC.

## Font licensing

The prototype uses the Noto Sans and Noto Sans Arabic font packages from Fontsource. Noto fonts are distributed under the SIL Open Font License; preserve their license and copyright notices when redistributing the bundled font assets. Review the exact installed package notices before any public release.
