# ADR-0012: Workspace-Scoped Template Draft Lifecycle

- **Status:** Accepted for the first no-code designer increment.
- **Date:** 2026-12-25
- **Related:** ADR-0003, ADR-0004, ADR-0006, Template Schema 0.1.0, Draft PR #31.

## Context

Published template versions are immutable, but users need an editable workspace-local artifact while designing a form. Requiring publication for every keystroke would make editing unsafe and awkward. Drafts must survive reloads and be included in workspace backup/restore without changing the semantics of published versions.

## Decision

1. Introduce a separate `TemplateDraft` entity and `TemplateDraftRepository`; do not overload `TemplateVersion` with mutable status.
2. Draft identity is scoped by workspace and template ID. The first implementation permits one active draft for each (workspaceId, templateId).
3. Drafts carry stable IDs, an optional base published version, a declarative TemplateDefinition, and created/updated timestamps.
4. Draft ID, workspace ID, template ID and createdAt are immutable after creation. updatedAt cannot move backwards.
5. Saving a draft validates the existing Template Schema 0.1.0 and uses an atomic IndexedDB write.
6. Publishing creates a new immutable TemplateVersion. First publication is 1.0.0; changed content after publication advances the patch component. Existing published versions are never overwritten.
7. Filling a template always targets an exact published version. Record data is validated against that version and stored through the existing immutable Record/RecordRevision flow.
8. Drafts are part of a complete workspace snapshot and backup package. New-workspace restore remaps draft and workspace IDs while preserving template IDs and definition content.
9. IndexedDB schema version 2 adds the draft store and a unique workspace/template index. Existing version-1 workspaces are upgraded additively without data loss.
10. The template designer remains platform-neutral at the contract level; this UI increment is the PWA adapter.

## Consequences

- Users can create, save, reopen, publish and fill forms without writing code or creating an account.
- Drafts are mutable; published versions and record history remain immutable.
- A single active draft per template simplifies the first increment. Draft history, branching and concurrent editors are deferred.
- Backup compatibility must preserve drafts as well as published templates, records, revisions and assets.
- The first field palette is intentionally small. Groups, tables, select options, declarative rules and page layout are separate increments.

## Alternatives considered

- **Edit a published version in place:** rejected because records pin exact immutable versions.
- **Keep drafts only in localStorage:** rejected because drafts are workspace data and must participate in backup/restore.
- **Create a new published version for every save:** rejected because routine editing would pollute the immutable publication history.
- **Multiple concurrent drafts per template:** deferred until there is a concrete collaboration/branching use case.
