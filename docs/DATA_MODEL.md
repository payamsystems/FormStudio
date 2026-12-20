# Data Model | مدل داده

**Status:** Conceptual model. This is not yet a finalized SQL schema or migration.

## 1. Design goals

The model must preserve historical meaning, support offline identifiers, keep templates portable, and distinguish captured data from generated output and issuance events. Localization metadata must be explicit without making translated display strings part of domain identity.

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

## 5. Locale and language contracts

Locale metadata is contextual and must not be collapsed into one global "language" field.

- **UI locale** belongs to application/user preferences, not to Record or Template identity. Changing it must not rewrite persisted business data.
- **Workspace formatting preferences** may define defaults for calendar, numbering system, currency display, and time zone. These are preferences, not implicit properties of every stored value.
- **Template locale metadata** belongs to the immutable TemplateVersion/manifest: default document locale, supported locales, and localized resource references.
- **Document locale** is an explicit generation input and is captured in Document provenance. It may override the template default and must not be inferred from the current UI locale.
- **Content language** may be recorded for authored text blocks or fields when needed for correct shaping, accessibility, or bilingual output. It must not be used as a replacement for the original text.

Use BCP 47 language tags (for example `en-US` and `fa-IR`) for locale/language metadata. Keep language, writing direction, calendar, numbering system, currency, and time zone as separate concepts. Direction may be explicitly overridden at document/page/section/block level.

Persist semantic values, not localized display strings:
- Decimal and currency amounts use a canonical numeric representation with explicit precision, rounding, and currency code.
- Dates and timestamps use unambiguous canonical representations; preserve a business-significant local date/time and its timezone semantics where required.
- Calendar choice controls parsing/display and does not change the underlying instant or semantic date.
- User-authored text is preserved as entered; do not silently translate or normalize it.

A localized label, translated option, or formatted value must never become a field ID, enum value, database key, or relationship key.

## 6. Record data

Record values must be validated against the exact TemplateVersion. Store typed values in a schema-governed representation rather than relying on display strings alone. Define explicit representations for decimals, dates, times, files, signatures, and repeating table rows.

A record must remain readable if its original template is later archived. Therefore, retain or export the versioned template definition and required assets with the record's provenance. Locale-specific labels are presentation resources; stable field IDs and canonical values preserve the record's meaning across UI language changes.

## 7. Document provenance

A Document should identify:
- source Record and RecordRevision;
- Template and TemplateVersion;
- document layout identifier/version;
- renderer and rendering configuration version;
- explicit document locale (BCP 47), resolved writing direction, and any explicit calendar/numbering/time-zone context that affects output;
- generation timestamp;
- artifact checksum and storage reference, where applicable.

The resolved rendering context must be sufficient to explain how the output was produced. Retain references or immutable versions of required language/font resources where practical; do not rely on whatever language pack happens to be installed at reprint time.

Do not silently overwrite a historical artifact when a record changes. “Open/reprint saved artifact” and “regenerate from selected record revision” are distinct operations. Re-generation must make its locale and renderer inputs explicit.

## 8. Issuance lifecycle

Issuance metadata may include issuer identity, serial number, issue date/time, recipient reference, verification token/URL, status, and revocation event. Serial uniqueness scope must be defined by issuer or issuing authority. Revocation should append a lifecycle event rather than erase the historical issuance.

QR codes are pointers to verification information; they do not by themselves establish authenticity or legal validity.

## 9. Deletion and retention

Define archive, soft-delete, permanent-delete, and retention semantics separately. Referential integrity must prevent accidental loss of historical records and documents when a template or contact is removed. Provide export and backup paths for user-controlled data. Removing a language pack must not delete or rewrite records, templates, or generated artifacts.

## 10. Pending schema decisions

- Snapshot versus event-based representation for RecordRevision.
- Exact canonical decimal representation, precision, and currency model.
- Attachment deduplication and encryption policy.
- Contact merge behavior.
- Audit retention and privacy controls.
- Schema migration and compatibility guarantees.
- Exact persisted representation for calendar-sensitive business dates and locale-sensitive authored text metadata.
