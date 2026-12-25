# Template Designer and Runtime | طراح قالب و فرم

**Status:** The bilingual template designer/runtime includes scalar, choice, nested-group and repeatable-table authoring plus declarative conditional rules and calculations in Draft PR #36. Core Contracts #484 and Chromium Browser Validation #145 passed on code/test commit bff54e9, including condition operand type validation and strict numeric comparisons. PR #36 is stacked on PR #35 and remains Draft/unmerged.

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

## Declarative rules and calculations

- Conditions use a versioned, data-only AST: equals/not-equals, contains, numeric comparisons, empty checks, and/or/not.
- Rules can control root-level field visibility and conditional requiredness; hidden values are omitted from the saved root record payload.
- Numeric integer/decimal fields can be calculated using literal values, other numeric fields, addition, subtraction, multiplication, division, table-column sums and table row counts.
- Calculations are evaluated deterministically in the core; division by zero or missing/non-finite operands produce a safe null and a validation/evaluation issue.
- Circular calculation dependencies, unknown field/table/column references, non-numeric targets and excessive expression complexity are rejected.
- The evaluator never uses eval, Function, dynamic imports or template-supplied executable code.
- Template Schema 0.2.0 supports root-level rule targets/references only; Schema 0.1.0 remains unchanged and is still validated separately. Nested-group rule contexts and row-local table formulas are intentionally deferred.
- The authoring UI currently exposes the AST as JSON text so the contract can be tested and evolved before a richer visual rule builder is introduced.

## Persistence and backup

- One editable draft per (workspaceId, templateId).
- Draft identity, workspace and creation timestamp are immutable; updates use a monotonic updatedAt.
- Published TemplateVersion records remain immutable and are never edited in place.
- Drafts are included in consistent workspace snapshots, backup packages and atomic restore; restore remaps draft IDs and workspace IDs.
- IndexedDB database schema version advances from 1 to 2 with an additive templateDrafts object store and unique workspace/template index.

## Safety and validation

- Template definitions are validated against their exact versioned schema before save and publish (0.1.0 remains unchanged; 0.2.0 adds declarative expressions).
- The runtime only renders supported data types and evaluates the allow-listed declarative AST; no arbitrary script, eval, Function or executable extension is accepted.
- Record data is validated by the core against the exact published TemplateVersion before persistence.
- Repository contracts enforce one draft per template per workspace and prevent draft identity changes.

## Deliberate limitations

This is a form designer/runtime foundation, not the full page/document designer. It does not yet support drag-and-drop canvas positioning, Flow/Positioned page layouts, nested-context rules, row-local formulas, a visual rule builder, signature/file/image fields, template package import/export, draft revision history, collaborative editing or a general PDF renderer. The first UI stores submitted data as records; a document layout and print/export path will be added separately.
