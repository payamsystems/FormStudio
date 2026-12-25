# Integration Readiness — Template Authoring Stack

**Date:** 2026-12-25  
**Repository:** https://github.com/payamsystems/FormStudio  
**Status:** Dependency chain and automated validation are coherent; human review and explicit merge authorization remain outstanding.

## Executive decision

The template-authoring increment is ready for an ordered integration review. It is **not approved for merge**. All feature PRs remain open Drafts and the current `main` branch does not contain this stack.

The exact branch bases line up without gaps:

| Order | PR | Head branch | Base branch | Head SHA |
|---:|---|---|---|---|
| 1 | [#28](https://github.com/payamsystems/FormStudio/pull/28) | `feat/first-invoice-workflow` | `feat/backup-workflow-integration` | `ea533b970e88b62cad835ffe6e229c3548f498a9` |
| 2 | [#29](https://github.com/payamsystems/FormStudio/pull/29) | `feat/backup-management-ui` | `feat/first-invoice-workflow` | `7692f2f46f08ce2e8454ffa6dde55781ecbb73d2` |
| 3 | [#31](https://github.com/payamsystems/FormStudio/pull/31) | `feat/template-designer-first-slice` | `feat/backup-management-ui` | `9f338850b177cd2d89a484424744c4048d8f3fac` |
| 4 | [#32](https://github.com/payamsystems/FormStudio/pull/32) | `feat/template-choice-fields` | `feat/template-designer-first-slice` | `c08a2c932175f92939c6953962ecd164cb758996` |
| 5 | [#35](https://github.com/payamsystems/FormStudio/pull/35) | `feat/nested-groups-repeating-tables` | `feat/template-choice-fields` | `9d4253d067869321e6f48a0c0f3b1cc92dc2e387` |
| 6 | [#36](https://github.com/payamsystems/FormStudio/pull/36) | `feat/declarative-rules-calculations` | `feat/nested-groups-repeating-tables` | `bff54e914b8fa777010f261845d5e6bdef0a86fe` |

PRs #28 and #29 are upstream prerequisites because the template designer is stacked on the backup-management branch. Do not treat PR #31 as independently mergeable into `main` without first integrating its ancestors.

## Current-head validation evidence

| PR | Core Contracts | Chromium Browser Validation | Result |
|---|---|---|---|
| #28 | [#338](https://github.com/payamsystems/FormStudio/actions/runs/51657002355) | [#90](https://github.com/payamsystems/FormStudio/actions/runs/51657002446) | Passed |
| #29 | [#361](https://github.com/payamsystems/FormStudio/actions/runs/51658958710) | [#101](https://github.com/payamsystems/FormStudio/actions/runs/51658958709) | Passed |
| #31 | [#404](https://github.com/payamsystems/FormStudio/actions/runs/51684938649) | [#110](https://github.com/payamsystems/FormStudio/actions/runs/51684938650) | Passed |
| #32 | [#408](https://github.com/payamsystems/FormStudio/actions/runs/51695356399) | [#113](https://github.com/payamsystems/FormStudio/actions/runs/51695363279) | Passed |
| #35 | [#438](https://github.com/payamsystems/FormStudio/actions/runs/51703629396) | [#126](https://github.com/payamsystems/FormStudio/actions/runs/51703629336) | Passed |
| #36 | [#484](https://github.com/payamsystems/FormStudio/actions/runs/51712443613) | [#145](https://github.com/payamsystems/FormStudio/actions/runs/51712443628) | Passed |

PR #36's latest code/test head, `bff54e914b8fa777010f261845d5e6bdef0a86fe`, includes additional semantic validation. After the documentation-only updates, the current PR head `a26199de0c164e4645534f9e181b463dd419c08d` also passed [Core Contracts #487](https://github.com/payamsystems/FormStudio/actions/runs/51712896698) and [Chromium Browser Validation #148](https://github.com/payamsystems/FormStudio/actions/runs/51712896685).
- Numeric comparisons accept only integer/decimal fields and finite numeric operands.
- `contains` accepts text/multi-select fields with string values.
- Equality operands must match the referenced field type.
- Runtime numeric comparisons do not coerce missing, string or non-finite values to zero.
- New core tests cover these constraints.

Earlier failed CI runs during this hardening were diagnosed and corrected. The current head's Core Contracts #484 and Chromium #145 both pass; earlier failures are superseded by these final-head results.

## Review and mergeability

- GitHub reports PRs #28, #29, #31, #32, #35 and #36 as open, Draft, unmerged and mergeable at the time of this review.
- Posted non-approving COMMENT reviews on PRs #31 (review 6503496712), #32 (6503497017), #35 (6503497312) and #36 (6503497723). These record the dependency/validation review and do not approve merging.
- No APPROVE reviews or inline review threads are present; human merge approval remains outstanding.
- The connected GitHub integration could not read branch-protection settings (HTTP 403). Confirm required checks/review rules in GitHub before any merge.
- The documentation-only PRs #33/#34 are a separate documentation stack, not part of this feature dependency chain.
- Current `main` head at review time: `b0981666954da77ff1c618c9b019a5fd3fac4ecf`.

## Ordered integration sequence

1. Review and integrate upstream PR #28, then PR #29, respecting their own base chain.
2. Integrate PR #31 (draft lifecycle, IndexedDB schema v2, designer/runtime).
3. Integrate PR #32 (single-/multi-select choice fields).
4. Integrate PR #35 (nested groups and repeatable tables).
5. Integrate PR #36 (Template Schema 0.2.0, declarative rules and calculations).
6. Run a fresh full Core Contracts and Chromium Browser Validation pair on the resulting integration branch and compare behavior with the current tested head.
7. Only then consider moving the PRs out of Draft and merging, with explicit user authorization.

Do not rebase or retarget the stack casually: each PR's base SHA currently matches the preceding PR's head SHA exactly.

## Remaining scope and governance

- Rules/calculations currently target top-level fields; nested-group rule contexts, row-local formulas and a visual rule builder remain future work.
- Template Schema 0.1.0 remains unchanged; rule-bearing templates use 0.2.0.
- The JSON-based rule authoring controls are an interim authoring surface, not the final visual designer.
- No PR has been merged. No Sprint has been started. No production-release claim is made.
