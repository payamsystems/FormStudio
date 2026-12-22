# Real-World Workflow Requirements | نیازمندی‌های گردش‌کار واقعی

**Status:** Draft baseline for architecture and implementation planning. These scenarios are representative acceptance targets, not claims of completed product functionality. Validate priorities and details with real users before freezing scope.

## 1. Purpose

Translate the product vision into end-to-end workflows and observable acceptance criteria. The first implementation should prove one narrow vertical workflow while preserving the shared model needed by the others.

## 2. Representative workflows

### WF-01 — Invoice and receipt

**Actors:** small business operator; customer/contact.

**Flow:** choose an invoice template → enter seller and buyer details → add repeating line items → calculate subtotal, discounts, tax and total → validate → save a record → generate a printable document → export PDF/print → reopen the historical record and its original artifact.

**Requirements**
- Line items support description, quantity, unit, unit price, optional discount and computed line total.
- Decimal precision and rounding policy are explicit; calculations must not depend on localized display strings.
- Currency code and formatting are separate from numeric value.
- Repeating rows paginate without clipping; table headers repeat where appropriate.
- A saved record references the exact template version and record revision.
- Editing a later invoice template does not silently alter old invoices.

**Acceptance evidence**
- Known calculation fixtures pass, including fractional quantities, discounts and tax.
- A long invoice produces readable multi-page PDF output with no lost rows or totals.
- Reopening a saved invoice shows its original data and allows opening the retained artifact.

### WF-02 — Agreement / contract

**Actors:** office operator; two or more parties.

**Flow:** select agreement template → enter party details and structured terms → compose long-form clauses with mixed Persian/English text → validate required identities and dates → save record → generate paginated agreement → print/export → retain the signed scan or attachment if supplied.

**Requirements**
- Long text supports paragraphs, headings, lists and explicit page-break behavior.
- Party/contact data is structured and reusable, while clause content remains document content.
- Mixed RTL/LTR runs, Latin identifiers, dates and numbers preserve intended reading order.
- Paragraphs and table rows must not be split in unsafe ways; oversized content has defined fallback behavior.
- Attachments are linked to the record and included in backup/export according to policy.
- The system distinguishes a generated draft from a user-provided signed copy.

**Acceptance evidence**
- Golden fixtures cover Persian, English and mixed-direction clauses.
- Multi-page output has stable headers/footers and no unintended blank pages.
- Record, template version, generated artifact and attachments remain linked after restart and restore.

### WF-03 — Certificate issuance

**Actors:** issuing organization; recipient; verifier.

**Flow:** select certificate template → enter recipient and achievement data → issue certificate → allocate serial within a defined issuer scope → generate PDF → optionally provide a QR verification pointer → later verify status or record revocation.

**Requirements**
- Issuance is a domain event, not merely the existence of a PDF.
- Serial uniqueness scope and collision handling are explicit.
- Issuer, recipient, issue date, template version and status are retained.
- Verification responses disclose only the minimum intended information.
- Revocation appends a lifecycle event and does not erase historical issuance.
- QR codes are pointers only; they do not prove authenticity without a defined verification and trust mechanism.

**Acceptance evidence**
- Duplicate serial attempts are rejected or resolved deterministically.
- A verifier can distinguish valid, revoked and unknown issuance states when verification is implemented.
- Regenerating a certificate does not silently rewrite its historical issuance metadata.

### WF-04 — Administrative / attendance form

**Actors:** office administrator; participants or staff.

**Flow:** open a reusable form → enter multiple participants or attendance rows → validate required fields → save records → filter/search by date, group or status → export selected data.

**Requirements**
- Form fields support typed values, requiredness, choices and bounded conditional rules.
- Repeating groups have stable row identities and validation feedback.
- Search/filter criteria operate on typed data, not localized display strings.
- Bulk import/export reports row-level errors and does not silently discard invalid rows.
- The user can archive records without deleting historical documents.

**Acceptance evidence**
- Valid and invalid rows are clearly distinguished in import results.
- Search and filtering return deterministic results for dates and statuses.
- Exported data can be mapped back to stable field identifiers.

### WF-05 — Checklist / inspection report

**Actors:** field operator; reviewer.

**Flow:** complete checklist offline → record pass/fail/NA and notes → attach photos/files → save locally → generate a summary report → later export or transfer the record.

**Requirements**
- Checklist outcomes are typed values with explicit allowed states.
- Notes and attachments are associated with the correct item and record.
- Interrupted work can be reopened without data loss.
- The UI communicates storage/backup limitations of the selected platform.
- Large attachments have clear limits and failure handling.

**Acceptance evidence**
- Offline create/edit/reopen succeeds in the supported client.
- Attachment references survive restart and backup/restore.
- A generated report faithfully reflects the stored checklist state.

## 3. Cross-cutting acceptance requirements

### Data and versioning
- Every record references an immutable template version.
- Record revisions and generated artifacts have explicit provenance.
- Reprinting a retained artifact is distinct from regenerating from data.
- Archive, soft-delete and permanent-delete semantics are separate.
- Identifiers are generated locally and are suitable for future synchronization.

### Document rendering
- Persian shaping, RTL, English LTR and mixed-direction runs are tested.
- Font fallback and PDF font embedding are verified with redistributable fonts.
- Tables, repeating regions, headers/footers, page numbering and page breaks are covered.
- Output is tested as parsed PDF and visually inspected; browser preview alone is insufficient.
- Print CSS and printer/browser-added headers/footers are controlled and documented.

### Offline storage and recovery
- Core workflows do not require network access.
- Persistence is tested across application restart.
- Backup includes database plus required assets and attachments.
- Restore validates integrity and reports incompatible or corrupt backups.
- PWA storage quota, browser-profile scope and user-cleared data risks are disclosed.

### Localization and accessibility
- UI locale, document language and content language are independent.
- Stable field identifiers are not translated.
- Date, number, currency and timezone formatting are presentation concerns over typed values.
- Keyboard operation, labels, focus order and contrast are acceptance criteria, not late polish.

### Import and security
- Imported packages and attachments are untrusted.
- Package paths, sizes, file types, schemas and checksums are validated.
- Rules remain declarative, deterministic and resource-bounded.
- No template can execute arbitrary code or access network/filesystem APIs.

## 4. Recommended first vertical slice

Use **invoice/receipt** as the initial end-to-end slice because it exercises structured fields, repeating rows, calculations, localization, pagination, local records and PDF export in one bounded workflow.

The first slice should include:
1. one versioned template and a small set of typed fields;
2. a form runtime with required-field and numeric validation;
3. repeating invoice rows and deterministic totals;
4. local save/reopen through a storage port;
5. a document layout with Persian and English fixtures;
6. PDF export and artifact provenance;
7. backup/restore of the record and generated artifact.

This recommendation is provisional. Before freezing the first release scope, validate it against the user's intended audience and compare it with the agreement workflow.

## 5. Decisions to resolve before implementation

| Decision | Why it matters | Required evidence |
|---|---|---|
| Decimal and currency model | Prevents rounding and localization defects | Calculation fixtures and explicit rounding policy |
| Record revision strategy | Determines history and regeneration semantics | Snapshot/event trade-off and restore tests |
| Template migration policy | Protects old records as schemas evolve | Compatibility fixtures and migration rules |
| Document flow vs positioned layout | Contracts and certificates have different layout needs | Golden corpus covering both |
| Attachment storage | Impacts backup, portability and privacy | Size limits, integrity and restore tests |
| PWA persistence guarantees | Browser storage is not equivalent to managed desktop files | Quota, eviction and data-clear behavior tests |
| Verification trust model | QR alone is not authenticity | Issuer identity, endpoint and revocation design |
| First release workflow | Controls scope and architecture validation | User-prioritized scenario review |

## 6. Out of scope for the first vertical slice

- Mandatory accounts, cloud login or online-only workflows.
- Real-time collaboration and synchronization.
- Arbitrary executable template extensions.
- Legal or academic accreditation claims.
- Full template marketplace and payment/distribution systems.
- Native mobile applications before desktop/PWA core validation.

## 7. Validation checklist

- [ ] Confirm the five workflows reflect real target-user needs.
- [ ] Select the first workflow with explicit user priority.
- [ ] Collect representative anonymized sample documents and edge cases.
- [ ] Define expected calculations and pagination outcomes.
- [ ] Approve data-retention, backup and attachment expectations.
- [ ] Convert accepted requirements into implementation stories and test fixtures.
