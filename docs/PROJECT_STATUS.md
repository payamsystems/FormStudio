# FormStudio — Current Project Status

**Reconciled:** 2026-12-25  
**Repository:** https://github.com/payamsystems/FormStudio  
**Jira:** FORM · https://cafenetpayamsystem.atlassian.net/browse/FORM  
**Confluence:** Software Development space · Project Hub page 1277953

## Executive status

FormStudio has moved beyond research and basic architecture. The current review stack contains a working PWA-first vertical workflow: local workspace, invoice creation, immutable record revisions, bilingual template design/runtime with nested/repeatable structures and declarative root-level rules/calculations, IndexedDB persistence, encrypted backup and restore UI, and browser print/PDF.

This is **not yet a production release**. All open PRs remain Draft and unmerged; the current main branch does not yet contain the implementation stack. Desktop/Tauri/SQLite is not implemented. General document layout design is not implemented. Persian PDF semantic extraction, selection/copy and ZWNJ fidelity remain a release gate.

## Verified implementation evidence

| Area | Current evidence | Status |
|---|---|---|
| Product/architecture | Architecture Baseline 1.0, ADRs and renderer-neutral model in reviewable PR stack | Baseline accepted; PRs unmerged |
| Workspace/core | Accountless workspace, injected IDs/clock, domain ports and boundary tests | Implemented in Draft stack |
| Template schema | Versioned schema, immutable publication and bilingual metadata | Implemented in Draft stack |
| Records | Exact template-version pinning, immutable revisions and validation | Implemented in Draft stack |
| PWA persistence | IndexedDB adapter, migrations and real Chromium tests | Implemented/tested in PWA |
| Backup container | Manifest, strict Store-only ZIP, path/size/integrity validation | Implemented/tested in Draft stack |
| Backup security | Encrypted envelope, passphrase/recovery-key path and explicit plaintext warning | Implemented/tested; independent security review remains |
| Backup UX | PWA export, restore preview, explicit confirmation and restore into new workspace | Implemented/tested in Draft stack |
| First business workflow | Invoice create/save/reopen/revision/workspace isolation/print | Implemented/tested in Draft stack |
| Template designer | Draft/save/reopen/publish/fill; Persian/English labels; scalar, choice, nested/repeatable groups/tables and root-level rules/calculations | Implemented in Draft PRs #31, #32, #35 and #36; PRs remain unmerged |
| Nested groups and repeatable tables | Recursive editor/runtime, single/repeatable groups, typed rows and structured record collection | Implemented in Draft PR #35; Core Contracts #435 and Chromium #125 passed
| General page-layout designer | Flow/Positioned model foundations only | Not implemented |
| PDF production engine | First print/Save-as-PDF path exists; production renderer not selected | Release gate open |
| Desktop | Tauri/SQLite candidate only | Not implemented |
| Batch import/generation | Roadmap/Jira scope | Not implemented |
| Certificates | Roadmap/Jira scope | Not implemented |
| Sync/collaboration | Explicitly deferred | Not implemented |

## Latest validation — PR #36

- [Core Contracts run #470](https://github.com/payamsystems/FormStudio/actions/runs/51705512144) passed TypeScript build, template/schema tests, record/storage/backup suites and dependency-boundary checks.
- [IndexedDB Browser Validation run #137](https://github.com/payamsystems/FormStudio/actions/runs/51705518801) passed real Chromium IndexedDB, encrypted backup, invoice, backup UI and template designer/runtime workflows, including conditional visibility and live calculated values.
- Both runs validated code/test commit cb29ce4729ba9a10be3c33398751c3bc47516829; subsequent commits in PR #36 are documentation-only.

PR #36 introduces Template Schema 0.2.0 while preserving 0.1.0 unchanged. It adds safe data-only conditions, conditional requiredness, numeric calculations and table aggregates. The current scope is root-level fields only; nested contexts, row-local formulas and a visual rule builder remain deferred. These results are not cross-browser, desktop, security-audit or production-release certification.

## Pull request inventory

At initial reconciliation, GitHub reported 30 open PRs numbered #1–#32, with #25 and #30 absent; all were Draft and unmerged. This reconciliation itself is PR #33, also Draft/open/unmerged. PR #34 extends the reconciled roadmap; PR #35 implements nested groups and repeatable tables, stacked on PR #32; PR #36 implements declarative rules/calculations, stacked on PR #35. All remain Draft and unmerged.

- PRs #1–#13: early vertical-slice, rendering, pagination, research and diagnostic work. PR #7 benchmark POC is explicitly not on the active implementation path.
- PR #14 and #16–#32: core implementation and PWA workflow stack, with many PRs stacked on prior feature branches.
- PR #15: independent Architecture Baseline 1.0 documentation PR based on main.
- PR #31: first bilingual no-code template designer/runtime, stacked on backup UI.
- PR #32: bilingual single-/multi-select field authoring/runtime, stacked on PR #31; CI run #113 passed.
- PR #33: roadmap/status reconciliation based on main.
- PR #34: roadmap extension for FORM-61, stacked on PR #33.
- PR #35: nested/repeatable groups and typed tables, stacked on PR #32; Core Contracts #435 and Chromium #125 passed.
- PR #36: declarative visibility/requiredness and numeric calculations, Template Schema 0.2.0, Core Contracts #470 and Chromium #137 passed; stacked on PR #35.

Do not merge PR #32 or PR #35 independently of their dependency chain, and do not reorder stacked PRs without reviewing dependencies. PR #35 is Draft/open/unmerged. No PR is authorized for merge by this status report.

## Documentation reconciliation findings

1. GitHub main's prior `docs/ROADMAP.md` still described the initial December 20 plan and marked nearly every phase unchecked, despite implementation evidence through PR #32.
2. Confluence Project Hub still described the pre-core-development rendering POC as the active increment and said production implementation had not started.
3. Several detailed Confluence pages have accurate historical evidence but old status headers or incomplete later updates. Keep them as technical history; link the reconciled roadmap/status rather than silently rewriting evidence.
4. Jira has 10 Epics, but all 10 currently show To Do while several associated Stories/Sub-tasks show In Progress. This is a tracking inconsistency, not proof that the Epic work has not started.
5. Jira stories for records, storage adapters and backup remain To Do even though corresponding implementation is present in Draft PRs. They need a deliberate issue-by-issue reconciliation against acceptance criteria before any status is moved to Done.

## Current blockers and risks

- **Integration risk:** all implementation remains in open Draft PRs; main does not contain the integrated workflow.
- **PDF/RTL risk:** visual output alone is insufficient. Logical Persian extraction, ZWNJ, search and selection/copy are not yet accepted.
- **Platform gap:** PWA IndexedDB exists; SQLite/Tauri desktop adapter and desktop packaging are not implemented.
- **Storage durability:** browser data can be cleared/evicted; cross-browser, process/OS restart, quota and power-loss guarantees are not established.
- **Backup recovery:** collision-safe restore currently fails safely rather than fully remapping all entity IDs; independent cryptographic review and key-recovery UX testing remain.
- **Template capability gap:** nested/repeating groups/tables and root-level declarative rules/calculations are implemented in open Draft PRs #35/#36; nested-context rules, row-local formulas, visual rule builder, signature/file/image fields and advanced draft conflict/history behavior remain.
- **Product breadth:** archive/search/contacts, agreements, batch import/generation and certificates remain.
- **Governance/documentation:** Jira Epic/Story states and some Confluence status text lag implementation evidence.

## Immediate next actions

1. Review PR #31/#32 as one template-designer increment and preserve their stacked dependency.
2. Complete Chromium acceptance and review [PR #35](https://github.com/payamsystems/FormStudio/pull/35) for [FORM-61](https://cafenetpayamsystem.atlassian.net/browse/FORM-61); keep it stacked on PR #32.
3. Review the dependency chain for PRs #31, #32, #35 and #36 as one coherent template-authoring increment; do not merge any PR without explicit authorization. Extend nested-context rules, row-local formulas and the visual rule builder in a later increment.
4. Reconcile Jira stories against actual PRs and acceptance criteria; only move issues to Done after evidence and review.
5. Keep Confluence Project Hub and detailed page status headers synchronized with PR #36 and its validation evidence.
6. Decide the integration/merge sequence only after explicit user approval.
7. Review PR #33 (this roadmap/status reconciliation) and keep it unmerged until explicitly approved.
8. Continue page-layout designer, PDF semantic RTL gate and desktop adapter in the roadmap order.

## Governance

- No Sprint has been started.
- No PR has been merged.
- No production renderer has been selected.
- No desktop SQLite/Tauri adapter is claimed.
- Every status must be tied to a specific implementation and validation record.
