# Template Designer and Runtime | طراح قالب و فرم

**Status:** The bilingual template designer/runtime now includes scalar, choice, nested-group and repeatable-table authoring in Draft PR #35. Core Contracts run #435 and real Chromium Browser Validation run #125 passed; PR #35 remains Draft and unmerged pending dependency-chain review.

## User flow

1. Open **Templates** from a local workspace dashboard.
2. Create a workspace-scoped draft. No account or network is required.
3. Edit the Persian and English template names/descriptions and add fields.
4. Configure each field's stable ID, localized labels, data type and required flag; reorder or remove fields.
5. Save the draft. It remains editable and is stored in IndexedDB across page reloads.
6. Publish an immutable template version. First publication is 1.0.0; a changed draft publishes the next patch version.
7. Fill the published template. Runtime input is validated against the exact published version and stored as a Record with an immutable initial RecordRevision.

## Supported field palette

- Short text
- Long text
- Integer
- Decimal
- Date
- Boolean (yes/no)
- Nested field groups (single object or repeatable collection)
- Repeatable tables with typed columns (text, integer, decimal, date, boolean)

## Choice fields

- Single-select and multi-select fields use stable option values.
- Every option has Persian and English labels; changing a label does not change the stored value.
- Runtime values are validated against the exact published template version.
- Options are entered one per line as `value|Persian label|English label`; malformed and duplicate values are rejected.

Persian and English labels are first-class. Field IDs are generated once and remain stable when labels change or fields are reordered.

## Nested groups and repeatable tables

- Groups contain one or more recursively nested fields and can be configured as a single object or an array of objects.
- Nested fields retain globally unique stable IDs and bilingual labels; groups must contain at least one field.
- Tables are repeatable row collections with stable column IDs, bilingual labels, supported scalar types and optional required-cell rules.
- Runtime users can add/remove group entries and table rows; collected values are validated against the exact immutable TemplateVersion before record persistence.
- Template complexity is bounded before recursive schema validation: at most 8 group levels, 250 fields and 500 table columns.
- Templates remain declarative data only; arbitrary JavaScript, expressions and executable extensions are not accepted.

## Persistence and backup

- One editable draft per (workspaceId, templateId).
- Draft identity, workspace and creation timestamp are immutable; updates use a monotonic updatedAt.
- Published TemplateVersion records remain immutable and are never edited in place.
- Drafts are included in consistent workspace snapshots, backup packages and atomic restore; restore remaps draft IDs and workspace IDs.
- IndexedDB database schema version advances from 1 to 2 with an additive templateDrafts object store and unique workspace/template index.

## Safety and validation

- Template definitions are validated against the existing versioned declarative schema before save and publish.
- The runtime only renders supported data types; no arbitrary script, expression or executable extension is accepted.
- Record data is validated by the core against the exact published TemplateVersion before persistence.
- Repository contracts enforce one draft per template per workspace and prevent draft identity changes.

## Deliberate limitations

This is a form designer/runtime foundation, not the full page/document designer. It does not yet support drag-and-drop canvas positioning, Flow/Positioned page layouts, conditional rules, calculations, signature/file/image fields, template package import/export, draft revision history, collaborative editing or a general PDF renderer. The first UI stores submitted data as records; a document layout and print/export path will be added separately.
