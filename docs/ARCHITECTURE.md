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
- workspace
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
- sync (future, optional)

A module must not bypass another module's application contract by directly modifying its database tables.

## 5. Core domain concepts

- **Workspace:** a local organizational boundary for a collection of templates, records, documents, contacts, assets, and preferences. It is not a remote account.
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

## 7. Form and document engines

Keep the **Form Runtime** and **Document Engine** separate but connected through stable schema and data contracts.

The form runtime handles field presentation, input, validation, conditional behavior, and data capture. The document engine handles page layout, measurement, pagination, text shaping, asset placement, and output.

The document model must be independent of React, Tauri, browser DOM, and database implementation. Candidate primitives include pages, text runs, images, lines, shapes, tables, and repeating regions.

## 8. Accountless, local-first operation

FormStudio does not require registration, a username, a password, an in-app login, or an online identity provider for normal use. The application opens directly into a local workspace or a first-run workspace creation flow.

- Desktop persistence uses an application-managed local data directory; SQLite remains the leading database candidate.
- PWA persistence uses browser-managed storage; IndexedDB remains the leading database candidate.
- Workspaces are local organizational containers, not user accounts.
- Core create/edit/read/search/generate/print workflows must work offline.
- Local identifiers must be generated without a server and remain suitable for future optional synchronization.
- Backup, restore, and portable export are first-class requirements. The PWA must clearly communicate browser-profile and storage-quota limitations.
- Multiple local workspaces may be created for separate personal or business contexts.

### First-run and workspace lifecycle

The presentation layer must implement a small first-run state flow, not an authentication flow:

1. **No local workspace:** show welcome, local-storage explanation, create-workspace action, and a discoverable restore/import path.
2. **Workspace creation:** collect only the workspace name (with an editable default); initialize storage and persist the workspace before entering the application.
3. **Workspace available:** open the last-used workspace on launch; expose workspace switching and creation when more than one exists.
4. **Storage failure:** surface a blocking, actionable error if durable storage cannot be initialized. Never imply that unsaved in-memory work is safely stored.

Workspace lifecycle operations belong to the workspace/application module. UI components must not create or mutate workspace database records directly. PWA messaging must explain browser-profile scope, quota/eviction risks, and the user's backup responsibility.
- Cloud sync, remote sharing, and collaboration are future optional capabilities and require separate security/identity decisions.

See [ADR-0002](decisions/ADR-0002-accountless-local-first.md).

## 9. Synchronization (future, optional)

Synchronization is not required for the first usable release. The data model should preserve the option without imposing accounts or servers on local use. Future sync requires stable client-generated identifiers, idempotent operations, revision metadata, deletion/tombstone semantics, and explicit conflict detection/resolution. Do not assume last-write-wins is safe for every record. Any remote service must be separately opt-in and define authentication, authorization, encryption, conflict handling, retention, and recovery.

## 10. Localization and document fidelity

Persian/RTL and English/LTR are architectural requirements. Validation must cover mixed-direction text, Persian shaping, numerals, dates, table direction, font embedding, page breaks, and printer output. Browser preview alone is not sufficient evidence of PDF/print fidelity.

## 11. Architectural constraints

- Domain packages contain no UI or platform-specific imports.
- Template packages cannot execute arbitrary code.
- Application use cases own transactions and orchestration.
- Infrastructure adapters implement declared ports.
- Renderer inputs must be deterministic and versioned where reproducibility matters.
- External data and imported packages are untrusted until validated.
- No core use case may depend on account identity or network availability.

## 12. Decisions still open

Final UI framework, desktop shell, database libraries, PDF engine, text-shaping implementation, and packaging pipeline remain open until comparative prototypes pass the acceptance criteria in [TECHNOLOGY_EVALUATION.md](TECHNOLOGY_EVALUATION.md).
