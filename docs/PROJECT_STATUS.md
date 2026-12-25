# FormStudio — Current Project Status

**Reconciled:** 2026-12-25  
**Repository:** https://github.com/payamsystems/FormStudio  
**Jira:** FORM · https://cafenetpayamsystem.atlassian.net/browse/FORM  
**Confluence:** Software Development space · Project Hub page 1277953

## Executive status

FormStudio has moved beyond research and basic architecture. The current PWA-first review stack contains local workspace, invoice creation, immutable record revisions, bilingual template design/runtime with scalar/choice fields, nested/repeatable structures and root-level declarative rules/calculations, IndexedDB persistence, encrypted backup/restore UI and browser print/PDF. The exact feature dependency chain is PR #28 → #29 → #31 → #32 → #35 → #36.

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
| Nested groups and repeatable tables | Recursive editor/runtime, single/repeatable groups, typed rows and structured record collection | Implemented in Draft PR #35; Core Contracts #438 and Chromium #126 passed |
| General page-layout designer | Flow/Positioned model foundations only | Not implemented |
| PDF production engine | First print/Save-as-PDF path exists; production renderer not selected | Release gate open |
| Desktop | Tauri/SQLite candidate only | Not implemented |
| Batch import/generation | Roadmap/Jira scope | Not implemented |
| Certificates | Roadmap/Jira scope | Not implemented |
| Sync/collaboration | Explicitly deferred | Not implemented |

## Latest validation — PR #36

- [Core Contracts run #484](https://github.com/payamsystems/FormStudio/actions/runs/51712443613) passed on code/test commit bff54e9, including TypeScript build, template/schema tests, record/storage/backup suites and dependency-boundary checks.
- [IndexedDB Browser Validation run #145](https://github.com/payamsystems/FormStudio/actions/runs/51712443628) passed on the same code/test commit, including real Chromium IndexedDB, encrypted backup, invoice, backup UI and template designer/runtime workflows.
- The code/test increment includes semantic condition operand validation and strict numeric comparisons; subsequent PR #36 commits are documentation-only.
- The final documentation-only PR #36 head e86d2f23 also passed [Core Contracts #488](https://github.com/payamsystems/FormStudio/actions/runs/51713174317) and [Chromium Browser Validation #149](https://github.com/payamsystems/FormStudio/actions/runs/51713174327).

PR #36 introduces Template Schema 0.2.0 while preserving 0.1.0 unchanged. It adds safe data-only conditions, conditional requiredness, numeric calculations and table aggregates. The current scope is root-level fields only; nested contexts, row-local formulas and a visual rule builder remain deferred. These results are not cross-browser, desktop, security-audit or production-release certification.

## Pull request inventory

At initial reconciliation, GitHub reported 30 open PRs numbered #1–#32, with #25 and #30 absent; all were Draft and unmerged. This reconciliation itself is PR #33, also Draft/open/unmerged. PR #34 extends the reconciled roadmap; PR #35 implements nested groups and repeatable tables, stacked on PR #32; PR #36 implements declarative rules/calculations, stacked on PR #35. All remain Draft and unmerged. PRs #28/#29 are upstream prerequisites for the template-authoring chain.

- PRs #1–#13: early vertical-slice, rendering, pagination, research and diagnostic work. PR #7 benchmark POC is explicitly not on the active implementation path.
- PR #14 and #16–#32: core implementation and PWA workflow stack, with many PRs stacked on prior feature branches.
- PR #15: independent Architecture Baseline 1.0 documentation PR based on main.
- PR #31: first bilingual no-code template designer/runtime, stacked on backup UI.
- PR #32: bilingual single-/multi-select field authoring/runtime, stacked on PR #31; CI run #113 passed.
- PR #33: roadmap/status reconciliation based on main.
- PR #34: roadmap extension for FORM-61, stacked on PR #33.
- PR #35: nested/repeatable groups and typed tables, stacked on PR #32; Core Contracts #438 and Chromium #126 passed.
- PR #36: declarative visibility/requiredness and numeric calculations, Template Schema 0.2.0, Core Contracts #484 and Chromium #145 passed on bff54e9; stacked on PR #35.

Do not merge PR #32, #35 or #36 independently of their dependency chain, and do not reorder stacked PRs without reviewing dependencies. The full chain is PR #28 → #29 → #31 → #32 → #35 → #36. Non-approving COMMENT reviews are posted on #31/#32/#35/#36; no APPROVE review or merge authorization has been granted. See [Integration Readiness](https://github.com/payamsystems/FormStudio/blob/feat/declarative-rules-calculations/docs/INTEGRATION_READINESS.md).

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

## Integration review and next actions

1. The dependency chain PR #28 → #29 → #31 → #32 → #35 → #36 has been reviewed. Exact base/head SHA relationships align; current-head Core and Chromium checks passed for each relevant feature PR.
2. Non-approving COMMENT reviews are posted on PRs #31, #32, #35 and #36. No APPROVE reviews or inline review threads exist. Human approval remains outstanding.
3. Merge only in dependency order and only after explicit user authorization. Do not merge any stacked PR independently of its ancestors.
4. Confirm branch-protection requirements in GitHub; the connected integration could not read them (HTTP 403).
5. Keep Jira FORM-61 and FORM-19 In Progress until ordered integration and their full acceptance criteria are satisfied. FORM-19 still includes safe template import/export work not delivered by PR #36.
6. After integration, continue with nested-context rules, row-local formulas, visual rule builder, asset fields and draft history according to the roadmap.
7. Review PR #33 (this roadmap/status reconciliation) and keep it unmerged until explicitly approved.
8. Continue page-layout designer, PDF semantic RTL gate and desktop adapter in the roadmap order.

## Governance

- Branch-protection settings could not be read through the connected GitHub integration; confirm required checks/review rules in GitHub before merging.
- No Sprint has been started.
- No PR has been merged.
- No production renderer has been selected.
- No desktop SQLite/Tauri adapter is claimed.
- Every status must be tied to a specific implementation and validation record.
