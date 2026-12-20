# First Vertical Workflow — Invoice and Receipt

**Status:** Proof-of-concept specification; not an implemented feature.
**Related work:** FORM-11, FORM-12, FORM-13, FORM-42–FORM-47.

## 1. Why this workflow

An invoice/receipt is a deliberately narrow but representative first use case. It exercises the complete product path: a reusable template, structured data entry, validation and calculations, a printable multi-page-capable document, local persistence, archive/reopen, PDF export, and print. It is not intended to define the limits of FormStudio.

## 2. Primary user journey

1. Open FormStudio without a network connection.
2. Create a workspace or open an existing local workspace.
3. Choose the sample «فاکتور فروش / Sales Invoice» template.
4. Enter seller, buyer, invoice metadata, line items, discounts and notes.
5. See validation messages and calculated totals update deterministically.
6. Preview the document in Persian RTL or English LTR.
7. Save the record locally.
8. Export a PDF and invoke the platform print flow.
9. Close and reopen the application; find the saved record in the archive.
10. Reopen the record and reproduce the same document using the recorded template and renderer versions.
11. Export a backup and restore it into a clean workspace; verify record and asset integrity.

The workflow must not require sign-in, network access, or a remote service.

## 3. Minimum data contract

### Invoice

- `id`: stable client-generated identifier.
- `number`: user-visible invoice number; uniqueness scope must be explicit.
- `issueDate`: ISO date in storage; localized only for presentation.
- `currency`: explicit currency code; never infer from locale.
- `locale`: `fa-IR` or `en`.
- `seller` and `buyer`: name plus optional contact/address/tax identifiers.
- `items[]`: stable row ID, description, quantity, unit, unit price, optional discount and tax.
- `notes`: optional plain text.
- `templateId`, `templateVersion`, `recordRevision`: provenance references.

### Calculations

- Line subtotal = quantity × unit price.
- Line discount and tax rules must be explicit in the template; no hidden jurisdiction-specific tax assumptions.
- Invoice subtotal = sum of line subtotals before invoice-level adjustments.
- Grand total = subtotal − discounts + explicitly configured taxes.
- Currency precision and rounding mode are explicit and tested.
- Calculated values are derived by the application/domain layer, not trusted from imported display fields.

## 4. Form behavior

- Required fields and constraints are declared by the template.
- At least one line item is required.
- Quantity and unit price must be valid non-negative decimals; zero-value policy is explicit.
- Invalid input is shown next to the relevant field and summarized without losing entered data.
- Changing locale changes labels, direction and formatting, not stored semantic values.
- Imported template rules are declarative and bounded; arbitrary scripts are not executed.

## 5. Document output

The invoice document must include:
- seller and buyer identity blocks;
- invoice number and issue date;
- item table with description, quantity, unit price, line amount;
- subtotal, discounts, taxes when configured, and grand total;
- optional notes and signature/stamp areas;
- page header/footer and page numbering where pagination requires them.

The renderer must handle Persian shaping, mixed Persian/Latin identifiers, numerals, punctuation, RTL tables, long descriptions, and page breaks. Preview, PDF and printer output must be compared; a screenshot alone is not acceptance evidence.

## 6. Persistence and reproducibility

A saved record references an immutable template version. Generated output metadata records:
- record ID and revision;
- template ID and version;
- layout ID and version;
- renderer version;
- output format and generation timestamp.

Reprinting a retained original PDF is distinct from regenerating output. Template edits must not silently alter historical records. Offline save, close/reopen, export and restore are acceptance-critical.

## 7. Acceptance gates

The vertical workflow is accepted only when all are demonstrated:
- [ ] A sample template can be loaded and validated.
- [ ] Persian and English data entry works, including mixed-direction values.
- [ ] Invalid data is rejected with actionable messages and no data loss.
- [ ] Totals and rounding match the documented calculation fixtures.
- [ ] A saved record survives application restart while offline.
- [ ] Preview and PDF contain the expected content and ordering.
- [ ] RTL tables, long text and page breaks pass the reference corpus.
- [ ] Printer output is checked on at least one real target printer or a documented print-to-PDF path.
- [ ] Record provenance identifies exact template/layout/renderer versions.
- [ ] Backup restore reproduces the record and referenced assets with integrity checks.

A green build or passing unit tests alone does not satisfy these gates.

## 8. Explicitly out of scope for this first slice

- Tax/legal compliance guarantees for any jurisdiction.
- E-signature legal validity.
- Cloud sync and multi-user collaboration.
- Batch generation and spreadsheet import.
- Certificate issuance.
- Public template marketplace.

## 9. Open decisions to record as ADRs

- Document rendering and PDF pipeline.
- Persian shaping/bidi implementation and font embedding.
- Currency precision and rounding policy.
- Desktop/PWA persistence adapter details.
- Package/archive canonicalization and backup integrity format.
- Third-party fonts, icons and sample asset license/provenance.

These decisions remain open until evidence from the prototype is reviewed.
