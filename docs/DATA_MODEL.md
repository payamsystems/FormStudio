# Data Model | مدل داده

**Status:** Conceptual model. This is not yet a finalized SQL schema or migration.

## 1. Design goals

The model must preserve historical meaning, support offline identifiers, keep templates portable, and distinguish captured data from generated output and issuance events.

## 2. Core entities

| Entity | Responsibility |
|---|---|
| Template | Stable reusable template identity and metadata |
| TemplateVersion | Immutable published schema, rules, and layout references |
| Record | A captured submission tied to one TemplateVersion |
| RecordRevision | A versioned snapshot or auditable change to record data |
| Document | Generated output metadata and references to its source |
| DocumentArtifact | Stored PDF or other immutable output artifact |
| Asset | Image, font, or resource referenced by a template/document |
| Contact | Person or organization |
| Attachment | User file linked to a record or document |
| Issuance | Issuer, serial, issue date, status, and verification metadata |
| AuditEvent | Append-oriented record of significant actions |

## 3. Relationships

- Template 1 — N TemplateVersion.
- TemplateVersion 1 — N Record.
- Record 1 — N RecordRevision.
- Record 1 — N Document.
- Document 1 — N DocumentArtifact (for alternate formats or retained outputs).
- TemplateVersion 1 — N referenced Assets.
- Record N — M Contact through an explicit association entity.
- Record/Document 1 — N Attachments, according to ownership rules.
- Document/Record 1 — N AuditEvents.
- Issuance references the relevant record and document; it must not be inferred solely from the existence of a PDF.

## 4. Identity and offline safety

Use globally unique, client-generated identifiers (for example UUIDs) for entities that may later synchronize. IDs must not depend on an online server. Timestamps should be stored in a consistent machine-readable form, with timezone semantics documented. Preserve user-entered local date/time where it has business meaning.

## 5. Record data

Record values must be validated against the exact TemplateVersion. Store typed values in a schema-governed representation rather than relying on display strings alone. Define explicit representations for decimals, dates, times, files, signatures, and repeating table rows.

A record must remain readable if its original template is later archived. Therefore, retain or export the versioned template definition and required assets with the record's provenance.

## 6. Document provenance

A Document should identify:
- source Record and RecordRevision;
- Template and TemplateVersion;
- document layout identifier/version;
- renderer and rendering configuration version;
- generation timestamp;
- artifact checksum and storage reference, where applicable.

Do not silently overwrite a historical artifact when a record changes. “Open/reprint saved artifact” and “regenerate from selected record revision” are distinct operations.

## 7. Issuance lifecycle

Issuance metadata may include issuer identity, serial number, issued-at time, recipient reference, verification token/URL, status, and revocation event. Serial uniqueness scope must be defined by issuer or issuing authority. Revocation should append a lifecycle event rather than erase the historical issuance.

QR codes are pointers to verification information; they do not by themselves establish authenticity or legal validity.

## 8. Deletion and retention

Define archive, soft-delete, permanent-delete, and retention semantics separately. Referential integrity must prevent accidental loss of historical records and documents when a template or contact is removed. Provide export and backup paths for user-controlled data.

## 9. Pending schema decisions

- Snapshot versus event-based representation for RecordRevision.
- Decimal precision and currency model.
- Attachment deduplication and encryption policy.
- Contact merge behavior.
- Audit retention and privacy controls.
- Schema migration and compatibility guarantees.


## Canonical Document Model boundary

The Document Model is a renderer-neutral document instance, not a Template Definition or a persisted business Record. A generated document may reference a source record revision and template version, but its content is represented through stable block IDs and ordered text runs.

Text runs preserve exact Unicode and carry their own language and direction. The schema is versioned independently from template and record schemas. See [DOCUMENT_MODEL.md](DOCUMENT_MODEL.md) and [ADR-0003](adr/ADR-0003-renderer-neutral-document-core.md).


## Workspace ownership

`TemplateVersion`, `RecordRevision` and `StoredAsset` carry `workspaceId`. Template version identity is unique within `(workspaceId, templateId, version)`. Record revisions remain pinned to the same workspace and exact template version. Assets are workspace-owned and preserve optional original `fileName` metadata. This supports a one-workspace consistent backup snapshot; see [ADR-0010](adr/ADR-0010-workspace-scoped-data-and-backup-snapshots.md).
