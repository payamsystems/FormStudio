# Workspace Core Contracts

**Status:** First implementation slice; platform adapters are intentionally not included.
**Architecture:** Modular monolith, offline-first, accountless local use.

## Scope

This increment establishes the first technology-independent Workspace use case and its ports. It does not choose SQLite, IndexedDB, a UI framework, or a desktop shell.

## Implemented contracts

- `Workspace`: stable local ID, name, lifecycle status, creation timestamp and update timestamp.
- `WorkspaceRepository`: create, retrieve by ID, and list. A repository must reject duplicate IDs and preserve stored identity/timestamps.
- `Clock`: injected source of time; the domain core does not call global time APIs.
- `IdGenerator`: injected ID source; the domain core does not call browser crypto, Node crypto, or OS APIs.
- `createWorkspace`: validates and normalizes a name, obtains ID/time from ports, then persists through the repository port.
- `WorkspaceId`: branded string with a bounded safe-character contract.

## Invariants

1. A workspace is local and does not imply a user account.
2. A workspace name is trimmed, non-empty, at most 120 Unicode code points, and contains no control characters.
3. Creation and update timestamps are ISO 8601 UTC strings generated from one injected clock reading.
4. Invalid input or clock values fail before repository persistence.
5. The core imports no UI, browser, filesystem, database, network, or Tauri API.
6. No storage adapter is selected or claimed complete in this increment.

## Deliberate omissions

- Workspace rename/archive/delete use cases.
- Workspace switching and multiple-workspace UX.
- Repository transaction implementation and concurrency semantics.
- SQLite/IndexedDB adapters.
- Workspace backup/export format and restore.
- Encryption and key recovery.

These require separate contracts and tests before implementation.

## Validation

Run `npm run test:core` with Node.js 22 and `npm run build`. The focused core-contract workflow runs without installing Chromium or Qt build tools.


## Latest CI evidence

- Core Contracts workflow [run #11](https://github.com/payamsystems/FormStudio/actions/runs/51556806028) passed at commit `c9c5c6f3cd9bfb05bb127c1efcd24c7617f6f7b1`.
- Passed: TypeScript build, Document Model tests, Workspace core tests, and core dependency-boundary check.
- The run also validates the strict JSON Schema corrections for positioned blocks and custom page dimensions.

## Later implementation status — 2026-12-24

The initial Workspace Core Foundation described above remains the technology-independent contract baseline. Subsequent Draft PRs add the PWA IndexedDB adapter, multi-workspace local UI and the first invoice workflow:

- Workspace switching and multiple local workspaces are now present in the first invoice UI (PR #28).
- The PWA IndexedDB adapter candidate is implemented behind the shared ports (PR #22); it has real Chromium reload-persistence and transaction tests, but quota/eviction and Firefox/WebKit remain open.
- The backup manifest, strict ZIP, encrypted envelope and atomic restore workflow are implemented in core (PRs #20–27); the PWA backup management UI is implemented in Draft PR #29.
- Workspace records are now listable through `RecordRepository.listByWorkspace(workspaceId)`, implemented by the IndexedDB adapter and covered by the shared contract suite (PR #28).
- No account, username, password or mandatory online login is required.
