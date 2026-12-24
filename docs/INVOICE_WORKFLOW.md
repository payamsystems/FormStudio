# First Invoice Workflow | اولین گردش‌کار فاکتور

**Status:** Implemented in Draft PR #28; Core Contracts run #319/#320 passed. Basic real Chromium workflow passed in run #76. Extended Persian/mixed-direction PDF and duplicate-number test is being re-run after a test assertion correction.

## User journey

1. Open FormStudio without an account, username or password.
2. Create a local workspace.
3. FormStudio publishes the built-in `invoice.standard` template version 1.0.0 for that workspace.
4. Create an invoice with customer, date, currency, line items, tax percentage and optional notes.
5. Save the invoice as a Record with an immutable initial RecordRevision.
6. Reopen an existing invoice and save changes; each save appends a new immutable revision rather than mutating history.
7. Print the invoice or use the browser's Save as PDF destination.
8. Switch between local workspaces; records remain isolated by workspace.

## Template fields

| Stable field ID | Type | Required | Purpose |
|---|---|---:|---|
| `invoiceNumber` | text | Yes | User-visible invoice identifier |
| `issueDate` | date | Yes | Issue date |
| `customerName` | text | Yes | Customer/person name |
| `customerIdentifier` | text | No | Optional customer reference |
| `currency` | select | Yes | USD, EUR or GBP; no FX conversion |
| `items` | table | Yes | Description, integer quantity, decimal unit price |
| `taxRate` | decimal | Yes | Percentage from 0 to 100 |
| `notes` | textarea | No | Additional notes |

The built-in template has Persian (`fa-IR`) and English (`en-US`) labels. Stable field IDs are independent of displayed labels.

## Persistence and history

- Workspace, template versions, records and revisions are persisted through the PWA IndexedDB adapter.
- Record listing is workspace-scoped through `RecordRepository.listByWorkspace`.
- A record points to the exact published template version it uses.
- Editing creates a new revision; existing revisions remain immutable.
- localStorage stores only the selected workspace ID and UI locale, not invoice content.
- Invoice number duplicate checking currently occurs in the UI at save time; cross-tab database-level uniqueness is not yet guaranteed.

## Print behavior

The invoice preview uses A4 print CSS and preserves the selected currency and current locale. The browser print dialog can send the document to a printer or Save as PDF. This is not yet the general multi-page document engine or a separately archived immutable PDF artifact.

## Validation

- Core Contracts CI run #319 passed the initial app/core slice; run #320 passed the extended Persian/PDF test compile and core suites.
- IndexedDB Browser Validation run #76 passed the basic first-invoice test: create workspace, save invoice, reload, create revision 2, switch locale and verify workspace isolation.
- Browser run #77 exposed an incorrect English expected string in the Persian test fixture (the actual persisted Persian value was correct). The assertion was corrected; run #78 is verifying the corrected test and duplicate-number rejection.

## Deliberate limitations

This is one built-in invoice template, not the general no-code designer. It does not yet include custom template design, multiple invoice layouts, batch generation, attachments, archive search, invoice deletion/voiding, payment tracking, tax jurisdiction rules, currency conversion, PDF archival, backup UI, restore preview, quota-aware storage UX, or desktop/SQLite integration.
