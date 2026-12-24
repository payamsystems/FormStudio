# Architecture | معماری

**Status:** Architecture Baseline 1.0 — approved for the MVP direction. Individual technology adapters remain subject to explicit proof-of-concept gates.
**Scope:** Product architecture and enforceable boundaries; not a claim that all runtime technologies have been selected or implemented.

## 1. Architectural decisions

| Area | Baseline decision | Confidence |
|---|---|---|
| Product topology | Offline-first, local-first application; core workflows never require a network | Accepted |
| User identity | No mandatory account, username, password, or login for local use | Accepted |
| Application structure | Modular monolith; no microservices for the initial product | Accepted |
| Shared core | TypeScript is the implementation baseline for shared domain/application logic | Accepted direction; package/tooling details remain implementation work |
| Client targets | Desktop (Windows/Linux/macOS) and PWA; shared contracts, platform-specific adapters | Accepted |
| Desktop shell | Tauri 2 + Rust is the leading candidate, not yet production-approved | Provisional; POC gate |
| PWA persistence | IndexedDB is the leading browser adapter | Provisional; adapter contract and quota/recovery tests required |
| Desktop persistence | SQLite is the leading desktop adapter | Provisional; migration, backup, concurrency and recovery tests required |
| Document representation | Renderer-neutral, versioned canonical document model; schema 0.1.0 is the first implementation slice | Accepted |
| Layout model | Explicit Flow and Positioned layout modes | Accepted baseline; capabilities evolve by version |
| Form execution | Declarative, validated schema and restricted rules; no arbitrary template code | Accepted |
| PDF renderer | No production renderer selected | Open; release gate |
| Sync/cloud | Optional future capability; not required for local operation or MVP | Deferred |
| Security/encryption | Threat boundaries and least privilege are required; encryption policy requires a separate ADR and threat-model evidence | Partially decided |

## 2. Architectural style and dependency rule

FormStudio is a **modular monolith**. Modules are separated by stable contracts and may be packaged independently later, but the MVP is deployed as one application.

Dependency direction:

`Presentation → Application → Domain`
`Infrastructure → declared ports/contracts`

- Domain has no dependency on UI frameworks, browser APIs, Tauri, filesystem APIs, SQL libraries, or network clients.
- Application orchestrates use cases and transactions through ports.
- Infrastructure implements ports and owns platform-specific persistence, files, printing, and OS integration.
- Presentation calls application use cases; it must not write database tables directly.
- Modules communicate through exported application/domain contracts, not private tables or internal implementation imports.
- Cyclic module dependencies are prohibited.

## 3. Logical module map

| Module | Owns | Must not own |
|---|---|---|
| Workspace | Local workspace identity, metadata, settings, lifecycle | Online user identity or cloud account |
| Template Catalog | Template identity, metadata, package import/export | Form execution or PDF layout |
| Template Schema | Versioned declarative schema, validation, migration compatibility | Arbitrary executable code |
| Form Runtime | Field rendering contract, input state, validation, conditional visibility, calculated values | Persistence implementation or PDF rendering |
| Rules Engine | Safe, deterministic declarative expressions and evaluation | eval/Function/dynamic script execution |
| Records | Captured values, record revisions, lifecycle | Template authoring UI |
| Contacts | Person/organization records and explicit record associations | Authentication principals |
| Document Core | Renderer-neutral document tree, stable node IDs, layout mode and page specification | DOM, React, Tauri, SQL, renderer-specific objects |
| Document Engine | Measurement, layout, pagination and document generation orchestration | Form field input lifecycle |
| Renderer Ports/Adapters | PDF, preview, print and future export implementations | Canonical business data ownership |
| Assets | Content-addressed or stable asset references, metadata and validation | Untrusted executable payloads |
| Issuance | Issuer, serial, issue/revoke lifecycle and verification metadata | Claims of legal validity |
| Import/Export | CSV/spreadsheet mapping and portable data interchange | Direct mutation of other modules' tables |
| Backup/Restore | Consistent workspace snapshots, manifest, integrity checks and recovery | Silent destructive overwrite |
| Localization | UI locale, document locale, content language, direction and language packs | Domain identifiers or translated storage keys |
| Audit | Meaningful lifecycle events and provenance | Unbounded capture of sensitive UI content |
| Sync (future) | Replication protocol, conflict detection and resolution | Required network dependency for local use |

### Module interaction

- Template Catalog publishes an immutable Template Version consumed by Form Runtime and Records.
- Form Runtime validates input against that exact version and submits a command to Records.
- Records owns record revisions and emits a stable data snapshot for Document Engine.
- Document Engine consumes the canonical document model plus data/assets and calls a renderer port.
- Issuance references a record revision and generated document artifact; it is not inferred from a PDF alone.
- Backup/Restore coordinates module export/import through explicit contracts; it does not copy arbitrary live database tables.
- Localization provides presentation metadata; stable IDs and stored values remain language-independent.

## 4. Core data and identity rules

- Use client-generated globally unique IDs for entities that may later be exported or synchronized.
- Published Template Versions are immutable. Editing a published template creates a new version.
- Every Record references the exact Template Version used to capture it.
- Record revisions preserve historical values; the final snapshot/event strategy is a later data-model decision.
- Documents retain provenance: source record/revision, template/version, layout version, renderer/version, generation timestamp, and artifact checksum/reference where applicable.
- A saved artifact and a regenerated document are distinct operations.
- Archiving or deleting a template must not cascade-delete historical records or documents.
- Date/time, decimal, currency, file, signature and repeating-row values require typed representations; display strings are not canonical data.

## 5. Storage and offline model

### Desktop candidate
SQLite database plus app-managed asset directory under an OS-managed application-data location. Tauri's SQL plugin and filesystem capabilities must be narrowly scoped; plugin permissions are not enabled wholesale.

### PWA candidate
IndexedDB for structured data and browser-managed storage for binary assets. The application must inspect quota/usage where supported, request persistent storage where appropriate, and clearly explain that browser storage may be cleared or evicted. The app must provide an exportable backup independent of browser profile storage.

### Shared contract
The domain/application layer uses repository and transaction ports. Desktop and PWA adapters may differ internally but must pass the same contract tests and preserve the same portable backup format.

### Backup baseline
A backup is a versioned package with a manifest, schema version, workspace identity, database/data payload, referenced assets, checksums, and compatibility metadata. Restore must validate integrity and compatibility before replacing or importing data. Recovery and migration tests are required before the product is trusted with important records.

## 6. Form and template safety

- Templates are data-only, versioned packages.
- Schema validation occurs at import and use boundaries.
- Rules use a restricted declarative expression model with deterministic inputs/outputs.
- No arbitrary JavaScript, WASM, shell, SQL, or plugin code may execute from a template.
- External assets and imported packages are untrusted; validate type, size, path, references, and resource limits.
- Template compatibility and migration are explicit, reviewable operations.

## 7. Document and rendering model

- The canonical document model is renderer-neutral and versioned (initial schema: 0.1.0).
- Document nodes use stable IDs and preserve exact Unicode, including ZWNJ and mixed Persian/Latin runs.
- Flow layout is for paragraphs, contracts and content that naturally reflows; Positioned layout is for certificates, fixed forms and precise page composition.
- Form Runtime and Document Engine remain separate.
- A renderer adapter must not mutate canonical document data.
- PDF acceptance includes visual fidelity, page count, font handling, text extraction, search, selection/copy, logical text order, and independent viewer checks.
- No production PDF renderer is selected until the shared Persian/English/mixed-direction golden corpus passes.

## 8. Localization and direction

UI locale, document locale, content language, and text direction are independent dimensions. Use BCP 47 language tags, stable language-neutral field IDs, data-only versioned language packs, logical CSS properties, and explicit bidi isolation for mixed-direction content. Persian/RTL and English/LTR are first-class acceptance targets, not a later translation task.

## 9. Security, privacy and trust boundaries

- Local use does not require an online account.
- Accountless does not mean unprotected: workspace access, device security, optional encryption, backup confidentiality and recovery require a threat-model-driven decision.
- Tauri capabilities follow least privilege and narrow path/command scopes.
- Imported templates, assets, CSV/XLSX data and external packages are untrusted input.
- Secrets, telemetry and network access are not required for core local workflows.
- Optional cloud features require a separate security and data-governance design before implementation.

## 10. Optional synchronization

Sync is explicitly outside the MVP. Future sync must define identity/authentication for remote access, authorization, encryption, stable IDs, idempotency, revisions, tombstones, conflict detection/resolution, retention, recovery and multi-device behavior. Last-write-wins must not be assumed safe for every business record.

## 11. Architecture guardrails

1. No mandatory login for local workflows.
2. No network dependency for create/edit/read/preview/print/export/backup of local data.
3. No microservices in the MVP.
4. No UI/platform/database imports in Domain or Document Core.
5. No direct cross-module table writes.
6. No executable code in templates.
7. No mutation of published template versions or historical document artifacts.
8. No production renderer decision without golden-corpus evidence.
9. No claim of backup safety until restore is tested.
10. Architecture changes require an ADR, impact analysis, and synchronized documentation.

## 12. Explicitly deferred decisions

- Final UI framework and component system.
- Final desktop shell and Rust command surface.
- SQLite and IndexedDB library choices and adapter implementation.
- Record revision snapshot vs event representation.
- PDF engine and text extraction/selection strategy.
- Encryption-at-rest and backup encryption defaults.
- Detailed rules expression language.
- Sync identity, protocol and conflict UX.
- Native mobile packaging.

These are not blockers to building renderer-neutral domain/application contracts and the first local workflow, but their relevant acceptance gates must be satisfied before the affected capability is called production-ready.

## 13. Related decisions and evidence

- ADR-0001: Localization and language boundaries.
- ADR-0003: Renderer-neutral document core.
- ADR-0004: Architecture Baseline 1.0.
- Document Model 0.1.0 and the Persian/mixed-direction corpus.
- Technology evaluation and PDF extraction diagnostics.

## 14. Definition of Done for architecture changes

A change is not complete until code/docs are updated in GitHub, related Jira issues reflect actual state and evidence, Confluence decision/project pages are synchronized, Context7 or authoritative primary documentation has been checked for relevant technical APIs, and any unverified item is explicitly marked open. Sprint start and PR merge remain separately authorized actions.


## 15. Workspace core implementation slice

The first implementation slice is defined in [WORKSPACE_CORE_CONTRACTS.md](WORKSPACE_CORE_CONTRACTS.md).

- `Workspace` is a local container for organizing templates, records, assets and settings; it is not an online user identity.
- `WorkspaceRepository` is a persistence port. Implementations provide create, get-by-ID and list operations and must reject duplicate IDs.
- `Clock` and `IdGenerator` are injected ports. Domain/application logic must not generate time or IDs through platform globals.
- `createWorkspace` validates the name and clock before calling persistence.
- No SQLite/IndexedDB adapter, transaction manager, workspace switching UI, or encryption behavior is implemented by this slice.
- The focused core-contract workflow checks TypeScript build, document-model tests, workspace behavior, and module-boundary rules without installing Chromium or Qt.


## Workspace-scoped backup snapshots

Published TemplateVersion, RecordRevision and StoredAsset entities are explicitly workspace-scoped. The PWA IndexedDB adapter exposes a consistent snapshot source using one read-only transaction and an atomic restore target using one read-write transaction across all workspace stores. New-workspace restore remaps the workspace ID only; entity-ID collisions fail safely. See [ADR-0010](adr/ADR-0010-workspace-scoped-data-and-backup-snapshots.md) and [Workspace Backup Snapshot](WORKSPACE_BACKUP_SNAPSHOT.md). This does not implement restore or encryption.
