# Document Model | مدل سند

**Status:** Initial canonical schema 0.1.0. Renderer-neutral and separate from template definitions.

## Purpose

The Document Model is the serializable, renderer-independent representation of document content after the form/template data has been resolved. It is the shared input contract for preview, PDF, print, and future export adapters.

It is **not** the template definition, form schema, database record, or renderer-specific page tree.

## Core rules

- Every document, block, table row, cell, and asset has a stable identifier.
- The model carries a schema version and BCP 47 locale tags.
- Direction is explicit at document and text-run level: LTR, RTL, or auto.
- Text is stored as authored Unicode. ZWNJ, combining marks, punctuation, and bidi controls must not be normalized or stripped.
- Flow layout and positioned layout are explicit. Positioned blocks require coordinates; flow blocks are measured and paginated by the renderer.
- Template expressions, JavaScript, HTML, and arbitrary executable code are not part of this model.
- Table column/cell count and asset-reference integrity are application-level invariants in addition to JSON Schema validation.
- A template definition and its version remain separate inputs; generated documents retain provenance to the source template/record revision.

## Schema

- JSON Schema Draft 2020-12
- Version: 0.1.0
- File: `schemas/document-model/0.1.0.schema.json`
- Runtime validation: Ajv 8, strict mode
- Sample: `fixtures/document-model/valid-persian-mixed.json`

## Initial node types

- Paragraph with ordered text runs.
- Table with stable columns, rows, and cells.
- Image referencing a packaged asset.
- Shape referencing a style.
- Explicit page break.

Text runs contain text, language, direction, optional emphasis, and optional style reference.

## Layout

- **Flow:** renderer owns measurement, line breaking, pagination, and repeated table headers.
- **Positioned:** each top-level block has x/y/width/height in the document page unit.
- Page specification contains page size, orientation, unit, and margins.

## Validation

The initial validator checks JSON Schema structure and application-level table invariants. Round-trip tests verify that serialization preserves exact Persian Unicode, including U+200C.

## Non-goals for 0.1.0

- Full template/form schema.
- Arbitrary formulas or executable rules.
- Renderer-specific glyph positions or DOM nodes.
- Database persistence, migrations, or sync.
- Final PDF engine selection.

## Evolution

Breaking changes require a new schema version and explicit migration. Existing documents must remain readable by the versioned schema that created them.
