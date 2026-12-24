# ADR-0005: Workspace Core Ports and Accountless Local Identity

- **Status:** Accepted for the first core implementation slice
- **Date:** 2026-12-24
- **Related:** ADR-0002 (accountless/local-first), ADR-0004 (Architecture Baseline 1.0), PR #14

## Context

The application needs a local boundary for organizing templates, records, assets and settings. The product explicitly does not require user accounts or online login. The core must remain independent of the selected persistence engine and platform shell.

## Decision

1. A Workspace is a local application container, not a remote account, user profile, or authentication principal.
2. The Workspace domain uses a branded string ID with a bounded safe-character contract. The ID algorithm is injected; the core does not depend on browser or Node crypto.
3. Time is supplied through an injected Clock. The core does not read the system clock directly.
4. The initial WorkspaceRepository port supports create, get-by-ID and list. A repository must reject duplicate IDs and preserve the Workspace identity and timestamps.
5. The first createWorkspace use case trims and validates the name, rejects empty names, control characters and names longer than 120 Unicode code points, obtains one timestamp and one ID through ports, and persists only after validation succeeds.
6. Persistence adapters are intentionally not selected in this ADR. SQLite and IndexedDB remain candidates and must implement the same contract tests.
7. No transaction/unit-of-work abstraction is introduced until a concrete use case spans multiple aggregates and requires atomicity. The need must be demonstrated, not assumed.
8. Workspace rename, archive/restore, deletion, switching, encryption and backup are separate follow-up decisions.

## Consequences

- The first application core can be tested without a database, browser, filesystem, network or Tauri runtime.
- Desktop and PWA adapters can be implemented independently behind the same repository port.
- Duplicate-ID handling and persistence failure behavior are adapter contract requirements.
- The Workspace model does not imply a user identity or cloud synchronization.

## Validation

- Workspace creation behavior tests cover normalization, valid creation, empty/control-character/overlength names, invalid clock values and ID validation.
- A focused architecture-boundary script rejects direct dependencies on UI, browser, Node platform and persistence APIs in the Workspace core.
- CI uses Node.js 22's built-in TypeScript type stripping for the focused test entry point; the normal TypeScript build remains a separate validation step.

## Follow-up

- Define rename/archive/restore and workspace switching semantics.
- Define repository contract tests for all adapters.
- Define storage transactions only when justified by multi-aggregate operations.
- Define portable backup/restore and threat-model-driven encryption policy before production data adapters are approved.
