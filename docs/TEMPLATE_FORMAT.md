# Template Package Format | استاندارد بسته قالب

**Status:** Draft specification. The package layout and JSON schemas require formal validation and compatibility tests before being treated as stable.

## 1. Goals

A template package must be portable, inspectable, versioned, deterministic, and safe to import. It may define an interactive form, printable document, or both. A package must remain usable independently of the application's UI language.

## 2. Proposed package structure

```text
example.fspkg
├── manifest.json
├── schema.json
├── form-layout.json
├── document-layouts/
│   ├── default.json
│   └── compact.json
├── rules/
│   └── rules.json
├── translations/
│   ├── en-US.json
│   └── fa-IR.json
└── assets/
    ├── images/
    └── fonts/
```

The package may be a ZIP container with the `.fspkg` extension. The exact archive profile, canonicalization, and checksum rules remain to be specified.

## 3. Manifest

The manifest should contain:
- package format identifier and format version;
- stable template identifier;
- template version;
- default document locale (BCP 47) and supported locale tags;
- default writing direction where the template requires one;
- display name, description, and author/publisher metadata;
- minimum and maximum compatible FormStudio versions where meaningful;
- entry-point paths for schema and layouts;
- declared asset inventory and checksums;
- license/provenance metadata for included assets.

Do not trust publisher fields as proof of identity. A future signing/trust mechanism must be specified separately. The template's default document locale is a default only; generation may explicitly override it.

## 4. Schema

The schema defines field identifiers, types, labels/translation keys, constraints, defaults, and data semantics. Candidate field types:
- string, multiline text, integer, decimal, boolean;
- date, time, date-time;
- single choice and multiple choice;
- signature, image, file;
- table/repeating group;
- calculated/read-only value.

Field IDs must be stable within compatible template versions. Labels are presentation; IDs are data identity. A field may reference stable translation keys for its label, help text, validation messages, and choice labels. Translated strings must not be used as field IDs, rule operands, or persisted enum values.

## 5. Layouts

Form layout describes input presentation and grouping. Document layout describes page geometry, margins, elements, styles, binding expressions, and repeating regions. Multiple document layouts may use the same record schema.

Direction should be explicit at the layout/page/section/block level when necessary, with a locale-derived default only where no explicit override exists. Mixed-direction values (such as identifiers, phone numbers, URLs, and amounts) must support bidirectional isolation. Do not infer the direction of an entire layout from arbitrary field content.

Layout definitions must not contain executable scripts. Binding expressions and rules must use a constrained, documented expression model.

## 6. Rules

Rules may express visibility, requiredness, validation, and calculated values. The initial rule language should be declarative and bounded:
- typed operators and operands;
- explicit field references;
- bounded evaluation cost;
- deterministic results;
- no filesystem, network, reflection, or arbitrary code access.

## 7. Localization resources

Translation resources are data-only JSON catalogs associated with BCP 47 tags. They support localized template display names, field labels, help text, options, validation messages, and static document strings.

- Use stable translation keys; never use translated text as a key.
- Keep canonical field IDs and schema semantics language-neutral.
- Declare supported locales and the template's default document locale in the manifest.
- Define deterministic fallback at the application layer; a missing optional translation must not change data identity or silently alter a saved artifact.
- Preserve user-authored record content verbatim. A template translation catalog is not permission to translate record values.
- A bilingual document may assign language and direction metadata to individual text blocks/fields.
- Locale, calendar, numbering system, currency, time zone, and direction are distinct settings; do not encode all of them in a single locale string.

Template translations are separate from application Language Packs. Application packs localize the product UI; template catalogs localize one template's own labels and static text.

## 8. Assets

Assets must be declared in the manifest and referenced by package-relative paths. Fonts and images require type, size, and checksum validation. Asset licenses and redistribution rights must be recorded. Font fallback metadata may be declared, but the renderer must validate availability and licensing before use.

## 9. Import validation

Before installation:
1. inspect archive structure and reject unsafe paths;
2. enforce compressed and expanded size limits;
3. reject duplicate or ambiguous paths;
4. validate manifest and all JSON against schemas;
5. verify referenced files and checksums;
6. validate rules and expression limits;
7. check compatibility and migration requirements;
8. present package identity and permissions/provenance information.

Reject path traversal, symlinks or archive features not explicitly supported, decompression bombs, unsupported file types, and undeclared executable content.

## 10. Compatibility and evolution

The package format has its own version, independent of the application version and template version. Breaking changes require an explicit format-version increment and migration path. Unknown mandatory features must cause a clear compatibility error rather than silent data loss. Locale metadata and translation catalogs must survive import/export and migrations without changing stable field IDs.

## 11. Open questions

- ZIP profile and canonical JSON rules.
- Formal JSON Schema version and schema publication.
- Signature and publisher trust model.
- Asset licensing metadata requirements.
- Safe migration language and backwards-compatibility policy.
- Exact translation catalog schema, pluralization representation, and template-level fallback policy.
