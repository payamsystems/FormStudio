# Architecture Baseline 1.0 | خط مبنای معماری

**Decision status:** Accepted as the MVP architectural baseline on 2026-12-24.
**Decision scope:** Stable product boundaries and implementation constraints. It does not freeze every technology choice.
**Supersedes:** The earlier status where the entire architecture was labelled only “proposed”. It does not supersede ADR-0001 or ADR-0003.

## Context

The project has accumulated product requirements, competitor/source research, a renderer-neutral document model proposal, and early rendering/storage experiments. Without a consolidated baseline, the roadmap risks mixing accepted product constraints with unverified technology candidates.

The baseline must enable core development now while keeping renderer, persistence implementation, and platform-specific decisions evidence-driven.

## Decisions

### A. Accepted product and architecture decisions

1. **Local-first and offline-first:** local workflows must operate without a network connection.
2. **Accountless local use:** no mandatory registration, username, password, or login to create and use a local workspace.
3. **Modular monolith:** one application with explicit module contracts; microservices are out of scope for the MVP.
4. **Shared domain/application core:** TypeScript is the baseline implementation language for shared business logic; domain behavior must not depend on a client or storage adapter.
5. **Desktop and PWA:** both are planned clients. Shared contracts and behavior are required; identical UI implementation is not.
6. **Template safety:** templates are versioned declarative data packages. Arbitrary code execution is prohibited.
7. **Independent engines:** Form Runtime captures and validates data; Document Engine lays out and produces documents.
8. **Canonical document model:** renderer-neutral versioned document data is the integration boundary. Schema 0.1.0 is the initial proposal in PR #14.
9. **Layout modes:** Flow and Positioned are explicit layout modes, not competing application architectures.
10. **Historical reproducibility:** immutable published template versions, record revisions, and document provenance are required.
11. **Localization:** UI locale, document locale, content language, and direction are separate; Persian/RTL and English/LTR are first-class.
12. **Backup/restore:** user-controlled portable backup is a prerequisite for trusted local data use, not a post-launch convenience.
13. **No mandatory cloud service:** synchronization and collaboration are optional future capabilities.

### B. Technology candidates — not final selections

| Concern | Candidate | Why it remains provisional |
|---|---|---|
| Desktop shell | Tauri 2 + Rust | Must prove permission scoping, packaging, native integration and storage recovery |
| Desktop database | SQLite | Must prove migrations, consistency, backup and adapter contracts |
| PWA database | IndexedDB | Browser quota, eviction, persistence and profile lifecycle vary |
| PDF/text renderer | None selected | Persian shaping, ZWNJ, logical extraction, selection/copy and pagination remain open |
| UI framework | Not frozen | Should follow interaction requirements and platform POC |
| Encryption policy | Not frozen | Requires threat model, key lifecycle and recovery design |

### C. Module boundaries

The application is divided into Workspace, Template Catalog/Schema, Form Runtime, Rules Engine, Records, Contacts, Document Core, Document Engine, Renderer Adapters, Assets, Issuance, Import/Export, Backup/Restore, Localization, Audit, and future Sync modules.

Ownership, responsibilities and allowed interactions are defined in `docs/ARCHITECTURE.md`. A module must not directly mutate another module's persistence tables. Cross-module operations use application contracts.

### D. Storage and backup contract

Desktop and PWA may use different persistence engines behind the same repository/transaction ports. A portable backup package must contain a versioned manifest, data payload, assets, checksums and compatibility metadata. Restore validates before mutation. Browser storage must be described as browser-managed and potentially removable; persistent-storage requests do not replace backup.

### E. Document and template constraints

- Canonical document data is independent of React, DOM, Tauri, SQL and renderer-specific types.
- Unicode text must be preserved exactly, including ZWNJ and mixed-direction runs.
- Flow is intended for reflowing content; Positioned is intended for fixed composition.
- PDF production readiness requires both visual and semantic validation.
- Templates are data-only and rules are restricted/deterministic.

### F. Security constraints

Local/accountless operation is not equivalent to anonymous remote access or automatic encryption. Imported content is untrusted. Platform capabilities must follow least privilege. Encryption at rest, backup encryption defaults, recovery/key lifecycle, and optional remote identity remain explicit follow-up decisions.

## Consequences

- Core domain/application contracts, schemas, template safety, record lifecycle and renderer-neutral document work may proceed without choosing the PDF engine.
- Desktop/PWA persistence adapters may be prototyped against shared contracts.
- No production renderer or storage adapter may be described as selected until its gate passes.
- Sync implementation is excluded from MVP scope.
- Changes to accepted decisions require a new ADR with rationale, alternatives, migration/compatibility impact and synchronized GitHub/Jira/Confluence updates.

## Evidence reviewed

- Existing `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/ROADMAP.md`.
- ADR-0001 localization boundaries.
- ADR-0003 renderer-neutral document core.
- Document Model 0.1.0 proposal and shared Persian/mixed-direction fixtures in PR #14.
- Context7 Tauri 2 documentation: SQL plugin requires explicit capability permissions; SQLite is enabled through the plugin feature and should be scoped deliberately.
- Context7 MDN storage documentation: IndexedDB/browser storage is quota-managed; `navigator.storage.estimate()` reports approximate quota/usage and `navigator.storage.persist()` is a request that may be denied.
- Existing PDF extraction diagnostics: renderer semantic extraction and ZWNJ preservation are not yet production-acceptable.

## Open follow-up records

1. ADR-0005 — Workspace storage, transaction and backup package contract.
2. ADR-0006 — Threat model, local encryption and backup key/recovery policy.
3. ADR-0007 — Template schema and deterministic rules language.
4. Technology decision — Desktop/PWA adapter implementation after shared contract tests.
5. Renderer decision — only after the golden corpus passes visual and semantic gates.

## Acceptance checklist

- [x] Product architecture boundaries documented.
- [x] Module responsibilities and interaction rules documented.
- [x] Accepted decisions separated from provisional technology choices.
- [x] Offline/accountless behavior and template safety constraints recorded.
- [x] Storage/backup direction and PWA limitations recorded.
- [x] Renderer selection explicitly left open with measurable gate.
- [ ] Architecture guardrail checks implemented in CI.
- [ ] Follow-up ADRs completed before production storage/security commitments.
- [ ] GitHub/Jira/Confluence synchronization verified.
