# FormStudio

**An offline-first, cross-platform platform for designing forms, producing documents, issuing certificates, and managing records.**

**FormStudio** یک پلتفرم متن‌باز و آفلاین‌محور برای طراحی فرم، تولید اسناد، صدور گواهی و مدیریت سوابق است.

> **Project status / وضعیت پروژه:** Architecture Baseline 1.0 is established for MVP direction. Core contracts may proceed; platform persistence adapters and the production PDF renderer remain evidence-gated. No production-ready application is claimed yet.

## Product scope | دامنه محصول

FormStudio combines three connected capabilities:

1. **Form Builder & Runtime** — design and complete structured forms with fields, validation, conditional rules, and calculated values.
2. **Document Designer & Engine** — create printable, multi-page documents such as receipts, invoices, agreements, certificates, and administrative forms.
3. **Records & Archive** — store submissions, search and filter records, manage attachments, and reproduce previously generated documents.

Batch generation, reusable template packages, and certificate issuance are planned capabilities.

## Product principles | اصول محصول

- Offline-first: core local workflows do not require a network connection.
- Accountless local use: no mandatory registration, username, password, or login.
- Local ownership: user data remains under the user's control.
- Cross-platform: desktop and PWA clients share domain/application contracts.
- Reproducibility: records and documents retain template and engine provenance.
- Safe templates: declarative, versioned data packages; no arbitrary code execution.
- Persian/RTL and English/LTR are first-class requirements.
- Privacy and security by design.

## Planned clients | سکوهای هدف

- Desktop: Windows, Linux, and macOS; Tauri 2 + Rust is the leading candidate pending validation.
- PWA: installable browser application; IndexedDB is the leading persistence candidate pending validation.
- Native mobile clients may be evaluated later.

## Architecture and documentation

- [Architecture Baseline 1.0](docs/ARCHITECTURE_BASELINE_1.0.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data model](docs/DATA_MODEL.md)
- [Template package format](docs/TEMPLATE_FORMAT.md)
- [Security model](docs/SECURITY_MODEL.md)
- [Technology evaluation](docs/TECHNOLOGY_EVALUATION.md)
- [Roadmap](docs/ROADMAP.md)
- [ADR-0004 — Architecture Baseline 1.0](docs/adr/ADR-0004-architecture-baseline-1.0.md)

## Explicitly not finalized

The production PDF renderer, final UI framework, concrete persistence libraries, encryption policy, and optional synchronization protocol are not selected. Each requires a measurable proof-of-concept or separate ADR. Synchronization is not part of the MVP.

## Non-goals for the initial foundation

- Microservices.
- Mandatory cloud accounts or online-only operation.
- Arbitrary JavaScript execution inside templates.
- Claims of legal or academic accreditation by the software itself.
- App-store publication as a prerequisite for the first usable release.

## License

License selection remains pending ownership and third-party dependency review.
