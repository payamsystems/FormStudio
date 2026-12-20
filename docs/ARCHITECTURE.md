# Architecture | معماری

**Status:** Proposed architecture. Technology choices remain provisional until proof-of-concept validation.

## 1. Architectural style

Use a **modular monolith** with explicit module contracts. Do not introduce microservices for the initial product. The domain and application layers must not depend on UI frameworks, operating-system APIs, or a particular database.

معماری پایه یک Modular Monolith با مرزبندی روشن ماژول‌هاست. در مرحله اول نیازی به Microservices نیست.

## 2. Logical layers

1. **Presentation:** Desktop shell, PWA shell, form designer/runtime, document designer/preview, records UI.
2. **Application:** use cases, orchestration, validation flows, import/export, template lifecycle, batch generation.
3. **Domain:** templates, versions, records, documents, issuance, contacts, attachments, audit concepts and business invariants.
4. **Infrastructure:** SQLite/IndexedDB adapters, filesystem, PDF/print adapters, migrations, backup, platform APIs.

Dependency direction points inward. UI calls application services; application coordinates domain operations and ports; infrastructure implements ports.

## 3. Platform topology

- **Desktop:** proposed Tauri 2 shell with Rust for narrowly scoped operating-system integration; shared TypeScript packages for domain/application logic.
- **PWA:** browser client using the same shared domain/application contracts, with browser-appropriate local persistence.
- **Mobile:** native or packaged client is a later decision; PWA remains an explicit early platform target.

The desktop and PWA may have different interfaces. Shared business behavior and data contracts matter more than forcing identical UI code.

## 4. Module boundaries

Candidate modules:
- domain
- template-schema and template-package
- template-engine
- form-runtime
- rules-engine
- document-model and document-engine
- rendering adapters
- records
- issuance
- import-export
- storage contracts
- localization
- backup-restore
- sync (future)

The **localization module** owns locale resolution, translation catalog loading, fallback diagnostics, language-pack lifecycle, and access to formatting/calendar adapters. It exposes explicit contracts to presentation and rendering layers. It must not own business entities or rewrite domain data.

Rendering adapters consume an explicit, resolved rendering context (document locale, direction, formatting preferences, and required font resources). They must not read ambient UI locale or global machine settings during deterministic document generation.

A module must not bypass another module's application contract by directly modifying its database tables.

## 5. Core domain concepts

- **Template:** reusable identity and metadata.
- **TemplateVersion:** immutable published definition.
- **Record:** captured data bound to a specific template version.
- **Document:** generated output with references to record, template version, layout, and renderer version.
- **Asset:** image, font, or other packaged resource.
- **Contact:** person or organization linked to records.
- **Issuance:** certificate/document issuance metadata and lifecycle.
- **Attachment:** user-provided file associated with a record or document.
- **AuditEvent:** meaningful lifecycle event.

## 6. Versioning and reproducibility

- Editing a published template creates a new version; it does not mutate the published version.
- A record retains the exact template version used when the record was created.
- A generated document records the source record revision, template version, layout identifier/version, and renderer version.
- Reprinting a stored original output is distinct from regenerating a document from current data.
- Deleting or archiving a template must not cascade-delete historical records or documents.
- Migrations must be explicit, reviewable, and testable.
- Deterministic rendering must use explicit locale and formatting inputs, not whichever UI locale happens to be active.

## 7. Form and document engines

Keep the **Form Runtime** and **Document Engine** separate but connected through stable schema and data contracts.

The form runtime handles field presentation, input, validation, conditional behavior, and data capture. The document engine handles page layout, measurement, pagination, text shaping, asset placement, and output.

The document model must be independent of React, Tauri, browser DOM, and database implementation. Candidate primitives include pages, text runs, images, lines, shapes, tables, and repeating regions.

## 8. Storage and offline behavior

- Desktop candidate: SQLite plus managed local asset storage.
- PWA candidate: IndexedDB plus browser-managed asset storage.
- Define storage ports and serialization contracts so adapters can differ without changing domain behavior.
- Core create/edit/read/print workflows must not require a network connection.
- Backup/restore must be designed before users entrust important records to the application.
- Locale metadata, template translation catalogs, and required font assets must be included in backup/export paths when needed to reproduce historical documents.

## 9. Synchronization (future)

Synchronization is not required for the first usable release, but the data model should not make it impossible. Future sync requires stable client-generated identifiers, idempotent operations, revision metadata, deletion/tombstone semantics, and explicit conflict detection/resolution. Do not assume last-write-wins is safe for every record.

## 10. Localization and document fidelity

Persian/RTL and English/LTR are architectural requirements. Follow [ADR-0001](decisions/ADR-0001-internationalization-localization.md) for the language-neutral core, BCP 47 locale metadata, versioned data-only language packs, independent UI/template/document/content language contexts, and explicit formatting settings.

Validation must cover mixed-direction text, Persian shaping, numerals, dates, table direction, font embedding, page breaks, and printer output. Browser preview alone is not sufficient evidence of PDF/print fidelity. Preview, PDF, and print must consume the same explicit rendering context.

## 11. Architectural constraints

- Domain packages contain no UI or platform-specific imports.
- Template packages cannot execute arbitrary code.
- Application use cases own transactions and orchestration.
- Infrastructure adapters implement declared ports.
- Renderer inputs must be deterministic and versioned where reproducibility matters.
- External data and imported packages are untrusted until validated.
- UI locale must never be an implicit source of document locale or persisted business values.

## 12. Decisions still open

Final UI framework, desktop shell, database libraries, PDF engine, text-shaping implementation, and packaging pipeline remain open until comparative prototypes pass the acceptance criteria in [TECHNOLOGY_EVALUATION.md](TECHNOLOGY_EVALUATION.md).
