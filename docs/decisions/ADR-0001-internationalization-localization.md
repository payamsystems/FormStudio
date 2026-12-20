# ADR-0001: Internationalization, Localization, and Language Packs

- **Status:** Proposed
- **Date:** 2026-12-21
- **Decision owners:** FormStudio maintainers
- **Scope:** Cross-cutting application, template, data, and document architecture

## Context

FormStudio must support users who work in different languages and create documents whose language may differ from the application's interface. Persian and English are first-class requirements from the beginning. Arabic and other locales must be addable without rewriting domain logic or changing existing user data.

Treating English as the only internal language, hard-coding left-to-right layout, or using the current UI locale to determine document output would make localization fragile. Language, locale, writing direction, calendar, numbering system, currency, and time zone are related but distinct concerns.

## Decision

### 1. Language-neutral core

- Domain entities, commands, events, validation identifiers, field IDs, and persisted enum values use stable, language-neutral identifiers.
- Translated labels are presentation resources, never identifiers or database keys.
- Persist semantic values in canonical forms. Do not persist locale-formatted numbers or dates as the source of truth.
- Preserve user-authored content as entered; do not silently translate or normalize its language.
- Localization and formatting occur at explicit input/output boundaries.

### 2. Independent language and locale contexts

The system distinguishes:
- **UI locale:** language and locale used by application navigation, controls, messages, and accessibility labels.
- **Workspace preferences:** defaults for a user's/workspace's number, date, calendar, and time display.
- **Template locale:** default language and formatting context declared by a template.
- **Document locale:** explicit language/formatting context for a generated document.
- **Content language:** language of an individual user-authored value or text block, which may differ from the document locale.

Changing UI locale must not silently change stored data, template semantics, or an already configured document's output.

### 3. Locale identifiers and language packs

- Use BCP 47 language tags (for example `en-US`, `fa-IR`, and `ar`).
- Language packs are versioned, data-only resources. They must not contain executable code or scripts.
- A pack may contain:
  - locale identifier and native display name;
  - writing direction (LTR or RTL);
  - translation catalog keyed by stable identifiers;
  - pluralization rules and locale metadata;
  - number, date, and time formatting preferences;
  - calendar adapter identifier/capabilities;
  - font family/fallback metadata and required font asset references;
  - pack version and supported application compatibility range.
- Initial first-class product locales are **English (en-US)** and **Persian (fa-IR)**. The architecture must allow adding Arabic and other locales through packs, without requiring them to ship in the first release.
- Translation catalogs use stable keys, not translated strings as keys.
- Define deterministic fallback, initially `fa-IR → fa → en-US`. Missing translations are diagnosed during development/CI; production must use a safe fallback and must never expose raw translation keys to users.
- Pack installation, update, and removal must not mutate user records or templates. The application must retain a usable fallback locale.

### 4. RTL, LTR, and bidirectional text

- Layout code uses logical properties and start/end concepts rather than hard-coded left/right assumptions (for example `margin-inline-start`, `padding-inline-end`, and `text-align: start`).
- Direction is explicit at document, page, section, block, and field levels where needed.
- Mixed-script values such as invoice numbers, phone numbers, URLs, email addresses, identifiers, and code samples use appropriate bidirectional isolation.
- UI navigation, keyboard order, focus behavior, tables, dialogs, menus, and accessibility semantics must work in both directions.
- Direction must not be inferred solely from the first character of arbitrary user content.

### 5. Numbers, dates, calendars, currency, and time zones

- Locale, numbering system, calendar system, currency, and time zone are independent settings.
- Store numeric values in canonical numeric/decimal representations with explicit precision and rounding rules. Parse localized input at the boundary and validate before persistence.
- Store semantic dates/timestamps canonically; localize only for display and document rendering.
- Support Gregorian and Jalali calendar presentation through a calendar adapter boundary. Additional calendars (including Hijri variants) may be added later without changing domain entities.
- Currency code and amount are separate data; localized currency formatting must not change the underlying amount.
- Avoid ambiguous date strings in interchange formats and backups.

### 6. Typography and document rendering

- Rendering must support correct Persian/Arabic glyph shaping, Unicode bidirectional ordering, mixed-script composition, font fallback, and line breaking.
- Font selection and redistribution must respect font licenses. Bundled fonts and their licenses must be documented.
- PDF generation must embed or subset required fonts where licensing permits, and output must render consistently on systems without those fonts installed.
- Preview, PDF export, and print must use the same document locale, direction, typography, and layout rules.
- A document's locale is explicit and independent of the current UI locale.
- Bilingual documents are supported through per-block/per-field language and direction metadata rather than duplicating the whole application locale.

### 7. Templates and data model

- Template field IDs and schema identifiers remain stable and language-neutral.
- Labels, help text, options, and static text may provide localized values keyed by BCP 47 tags.
- Templates declare defaults for document locale and direction, with explicit overrides available during document generation.
- Template formats remain portable and must not require a specific UI language.
- Import/export and migrations preserve locale metadata and user-authored content.

### 8. Offline and distribution behavior

- Required language packs and font resources must be available offline after installation/download.
- PWA and desktop packaging must include the default supported packs and make optional packs available through a safe, integrity-checked distribution mechanism.
- Pack updates are versioned and compatibility-checked. A failed update must leave the previous usable pack intact.
- Removing a pack may change future display fallback but must never delete or rewrite user data, templates, or generated documents.

### 9. Quality gates

Automated and manual verification must cover:
- translation-key parity, missing keys, fallback chains, and pluralization;
- UI locale changes without data mutation;
- Persian shaping, Arabic shaping when supported, bidi ordering, and mixed RTL/LTR strings;
- Persian/Latin/Arabic-Indic digits and punctuation;
- Gregorian/Jalali conversion and display boundaries;
- stable template field IDs with localized labels/help text;
- document locale overriding UI locale;
- bilingual blocks and direction overrides;
- font fallback and PDF font embedding;
- visual/semantic parity across preview, PDF, and print;
- offline pack availability, update rollback, and safe removal;
- keyboard navigation and screen-reader language metadata.

## Consequences

### Positive
- Persian and English are foundational rather than retrofitted.
- New languages can be delivered as versioned resources without changing domain data.
- UI preferences cannot accidentally corrupt document output or persisted values.
- Templates can be reused across languages and support bilingual documents.

### Trade-offs
- Locale and direction become explicit metadata that must be validated and tested.
- Font licensing, shaping, PDF embedding, and calendar adapters require deliberate engineering.
- The first implementation must remain focused: ship en-US and fa-IR first, while keeping extension points for future packs.

## Implementation boundaries

This ADR records an architectural decision; it does not claim that language packs, RTL UI, calendar adapters, shaping, or PDF/print support have been implemented. Implementation and validation are tracked separately in Jira.

## References

- BCP 47 language tags: https://www.rfc-editor.org/rfc/bcp/bcp47.txt
- Unicode Bidirectional Algorithm: https://www.unicode.org/reports/tr9/
- Unicode Locale Data Markup Language (CLDR): https://cldr.unicode.org/
