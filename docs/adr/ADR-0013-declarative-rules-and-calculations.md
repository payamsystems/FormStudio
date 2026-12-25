# ADR-0013 — Declarative Rules and Calculations

- **Status:** Implemented in Draft PR #36; Core Contracts #470 passed, Chromium Browser Validation #137 is in progress, and dependency-chain review/integration remain pending.
- **Date:** 2026-12-25
- **Scope:** Template Schema 0.2.0, deterministic form-runtime conditions and numeric calculations.

## Context

The first designer increments support scalar fields, choice fields, nested groups and repeatable tables. Practical forms also need conditional visibility, conditional requiredness and computed values. Templates are portable, untrusted data and must never become executable programs.

The previous Template Schema 0.1.0 is already published in the repository. Adding new properties to its strict schema would cause older clients and validators to disagree about the same version. The rules increment therefore introduces Template Schema 0.2.0 and preserves 0.1.0 unchanged.

## Decision

1. Rules are represented by a JSON-compatible, discriminated-union AST. No source text, JavaScript snippets, function names, module paths or executable callbacks are accepted.
2. Conditions support equals, not-equals, contains, numeric comparisons, empty checks, and/or/not.
3. A field may declare visibleWhen and requiredWhen conditions. A false visibility condition hides and disables that field; hidden root-level values are omitted from the saved record payload.
4. Integer/decimal fields may declare a calculation. The allow-list supports numeric literals, references to other root-level numeric fields, add/subtract/multiply/divide, repeatable-table numeric column sums and table row counts.
5. Calculation dependencies are evaluated deterministically. Cycles, unknown references, unsupported table columns and non-numeric targets are rejected before publication.
6. Expression trees are bounded to depth 12 and 100 nodes. Existing template complexity bounds continue to apply.
7. Division by zero, missing operands and non-finite results produce null plus an evaluation issue; they do not throw or silently persist Infinity/NaN.
8. Schema 0.2.0 is selected explicitly by schemaVersion. Schema 0.1.0 remains validated by its original schema and does not acquire rule semantics implicitly.
9. This first increment targets top-level fields only. Nested-group local contexts, row-local formulas, cross-field visual dependency graphs and a graphical rule builder are deferred.

## Security properties

- The evaluator uses an explicit switch over a closed operation set.
- It does not call eval, Function, dynamic imports, global lookups or template-provided code.
- Unknown fields, tables and columns fail validation.
- Complexity and recursion limits are enforced before evaluation.
- Published TemplateVersions remain immutable; editing a rule creates a new draft and publication version.

## Consequences

- Existing 0.1.0 templates remain valid and unchanged.
- New templates use 0.2.0 and can carry optional rule/calculation AST nodes.
- Older clients that only understand 0.1.0 must not be expected to interpret 0.2.0 templates; package/runtime compatibility checks must report unsupported schema versions clearly.
- The current authoring surface uses JSON text areas for the AST. This keeps the contract testable while the future visual rule builder is designed.
- Runtime evaluation is deterministic and local; no API, account or network dependency is introduced.

## Acceptance evidence

- Core unit tests cover conditions, compound logic, arithmetic, field dependencies, table aggregation, invalid references, cycles and division by zero.
- Chromium acceptance covers rule authoring, save/publish, conditional visibility and live calculated values.
- CI results and known limitations are recorded in PR #36 and the synchronized project status documents.
