# Template Designer and Runtime | طراح قالب و فرم

**Status:** First usable bilingual no-code template authoring slice is implemented in Draft PR #31; validation is pending.

## User flow

1. Open **Templates** from a local workspace dashboard.
2. Create a workspace-scoped draft. No account or network is required.
3. Edit the Persian and English template names/descriptions and add fields.
4. Configure each field's stable ID, localized labels, data type and required flag; reorder or remove fields.
5. Save the draft. It remains editable and is stored in IndexedDB across page reloads.
6. Publish an immutable template version. First publication is 1.0.0; a changed draft publishes the next patch version.
7. Fill the published template. Runtime input is validated against the exact published version and stored as a Record with an immutable initial RecordRevision.

## Supported field palette in the first increment

- Short text
- Long text
- Integer
- Decimal
- Date
- Boolean (yes/no)

## Choice fields

- Single-select and multi-select fields use stable option values.
- Every option has Persian and English labels; changing a label does not change the stored value.
- Runtime values are validated against the exact published template version.
- Options are entered one per line as `value|Persian label|English label`; malformed and duplicate values are rejected.

Persian and English labels are first-class. Field IDs are generated once and remain stable when labels change or fields are reordered.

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

This is a form designer/runtime foundation, not the full page/document designer. It does not yet support drag-and-drop canvas positioning, Flow/Positioned page layouts, groups, repeating tables, select options, conditional rules, calculations, signature/file/image fields, template package import/export, draft revision history, collaborative editing or a general PDF renderer. The first UI stores submitted data as records; a document layout and print/export path will be added separately.
