# Template Package and Versioning Format | استاندارد قالب و بسته قالب

**Status:** Template schemas 0.1.0 and 0.2.0 and package manifest 0.1.0 are implemented in Draft PRs. Core Contracts #470 and Chromium Browser Validation #137 both passed on PR #36. Archive profile, canonical serialization, migration execution, and trust/signature model remain open.

## 1. Independent version dimensions

FormStudio keeps four independent version numbers:
- Template schema version describes the structure and meaning of a template definition (0.1.0 baseline; 0.2.0 adds declarative rules/calculations).
- Template version is the semantic version of one template identity (for example 1.2.0).
- Package format version describes the portable .fspkg container and manifest contract (currently 0.1.0).
- Application version is independent of all three.

A change to one dimension must not silently imply a change to another.

## 2. Package manifest

The initial manifest schema is schemas/template-package/0.1.0-manifest.schema.json. It defines stable template identity/version, package format version, display metadata, author metadata, locale declarations, optional app compatibility bounds, entry-point paths, and declared assets with media type, SHA-256 digest and optional license/source provenance.

Publisher/author text is descriptive metadata, not proof of identity. Signing and publisher trust are deferred to a separate security decision.

## 3. Template definition

Schema 0.1.0 is preserved at schemas/template-schema/0.1.0.schema.json; Schema 0.2.0 is defined at schemas/template-schema/0.2.0.schema.json (JSON Schema Draft 2020-12). Validators select the exact schema from the definition's schemaVersion; 0.1.0 is not silently reinterpreted as 0.2.0. The definition is data-only and includes stable template ID and semantic version; default and supported BCP 47 locales; localized metadata; stable field IDs, localized labels/help text and required/default/constraint metadata; text, textarea, integer, decimal, boolean, date, time, date-time, select, multi-select, signature, image, file, group and table field types; nested groups and repeatable groups/tables.

Stable IDs are data identity. Labels, translated strings and layout positions are presentation. Renaming a label must not change stored field identity.

The validator also enforces invariants beyond JSON Schema: globally unique field/column IDs across nested groups, unique option values, and inclusion of the default locale in the supported locale list.

## 4. Published version lifecycle

A template has one stable identity and zero or more published versions.
- A draft is editable and is not a historical data contract.
- Publishing creates a new immutable TemplateVersion.
- Published versions are never updated in place or deleted as a side effect of editing.
- A new publication must use a strictly greater numeric major.minor.patch version than the latest published version for that template ID.
- A record must reference the exact published template version used to capture it.
- Breaking field meaning/type changes require a major version increment and an explicit migration plan. The full compatibility matrix remains open.
- Repository implementations must enforce unique (templateId, version) and monotonic publication atomically. Use-case preflight checks cannot replace storage-level uniqueness/transaction guarantees.

The first core implementation is src/core/template/publish-template-version.ts. It injects clock, ID generation, repository and fingerprint ports. It does not choose SQLite or IndexedDB.

## 5. Content fingerprint

A published version carries a SHA-256 fingerprint. The core depends on a fingerprint port and does not implement filesystem, crypto or storage APIs. The infrastructure implementation must hash a deterministic canonical representation; canonical JSON profile and byte-level rules remain open. Cross-platform fingerprint equality is not claimed yet.

## 6. Safe package boundary

Templates remain data-only. Arbitrary JavaScript, WASM, SQL, shell commands, event handlers or dynamically loaded code are prohibited. The initial schema rejects unknown properties. Schema 0.2.0 adds a restricted, typed, deterministic expression AST with bounded evaluation cost. Conditions support comparisons, contains, empty checks and compound boolean logic; calculations support arithmetic, numeric field references, table-column sums and row counts. The first implementation targets top-level fields only. No eval/Function or executable template code is permitted.

Before package import is production-ready, the importer must reject path traversal, duplicate/ambiguous paths, unsupported archive features, symlinks, decompression bombs, oversized assets, undeclared files and checksum mismatches. JSON Schema validation alone is not a complete archive-security boundary.

## 7. Open decisions

- ZIP archive profile, path normalization and duplicate-entry policy.
- Canonical JSON/fingerprint byte contract.
- Migration language and compatibility matrix.
- Full constraints/default-value semantics and decimal precision.
- Trust/signature and publisher identity model.
- Asset licensing and redistribution evidence.
- Nested-context rules, row-local formulas, visual rule builder and layout binding.
- Draft editing/history persistence strategy.

## 8. Validation approach

Ajv 8.17.1 with the dedicated Draft 2020-12 implementation compiles the schemas in strict mode. Focused tests cover bilingual definitions, nested/repeatable structures, stable-ID uniqueness, rejection of unknown executable properties, schema-version compatibility, condition evaluation, arithmetic/table aggregates, invalid references, cycle detection, immutable publication and version monotonicity. The focused CI workflow runs the template suite alongside existing model/workspace checks.
