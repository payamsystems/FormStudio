# ADR-0006: Versioned Template Schema and Immutable Published Versions

- Status: Accepted for the initial core contract; implementation is a reviewable draft in PR #17.
- Date: 2026-12-24
- Related: FORM-17, ADR-0003, ADR-0004, ADR-0005

## Context
FormStudio needs reusable form definitions that can evolve without changing the meaning of historical records. A template definition is distinct from a renderer-neutral document instance and from captured record data. Package format, template schema, template version and application version must evolve independently.

## Decision
1. Define a data-only Template Schema 0.1.0 using JSON Schema Draft 2020-12.
2. Define a separate package manifest schema 0.1.0.
3. Give each template a stable templateId; field and table-column IDs are stable data identity, while labels/locales are presentation.
4. Support localized metadata and field labels, nested groups, repeatable groups and tables, and an initial typed field set.
5. Reject unknown schema properties; arbitrary executable template content is prohibited.
6. Treat drafts as editable working definitions. Publishing creates an immutable TemplateVersion.
7. Require a strictly increasing numeric major.minor.patch version per template identity.
8. Records must later reference the exact published template version used for capture.
9. Keep persistence and hashing behind ports. The repository must atomically enforce unique (templateId, version) and monotonic publication.
10. A SHA-256 fingerprint is stored on the published version; deterministic canonicalization is an infrastructure contract and remains to be finalized before cross-platform fingerprint compatibility is claimed.

## Consequences
- Historical records can continue to resolve their original schema after a template evolves.
- A label change does not change a field's identity.
- Breaking semantic changes require an explicit major-version/migration policy.
- Database adapters and archive import/export are not coupled to the domain contract.
- The first schema does not yet define the complete rules language, all decimal semantics, layout bindings, archive profile or trust/signature model.

## Alternatives considered
- Mutable single template: rejected because edits could silently reinterpret existing records.
- Store only the current JSON schema: rejected because records need a stable historical contract.
- Embed executable template scripts: rejected due to portability, safety and deterministic execution requirements.
- Select a database now: deferred; storage adapters must implement the repository contract later.

## Acceptance evidence
PR #17 adds schema files, Ajv validation, template domain types, an injected publication use case, focused tests and change-aware CI. CI results will be recorded after GitHub reports completion.
