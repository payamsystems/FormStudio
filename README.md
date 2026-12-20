# FormStudio

**An offline-first, cross-platform platform for designing forms, producing documents, issuing certificates, and managing records.**

**FormStudio** یک پلتفرم متن‌باز و آفلاین‌محور برای طراحی فرم، تولید اسناد، صدور گواهی و مدیریت سوابق است.

> **Project status / وضعیت پروژه:** Architecture and product definition. Technology choices are candidates until validated by proof-of-concept work. No production application implementation is claimed yet.

## Product scope | دامنه محصول

FormStudio brings together three connected capabilities:

1. **Form Builder & Runtime** — design and complete structured forms with fields, validation, conditional rules, and calculated values.
2. **Document Designer & Engine** — create printable, multi-page documents such as receipts, invoices, agreements, certificates, and administrative forms.
3. **Records & Archive** — store submissions, search and filter records, manage attachments, and reproduce previously generated documents.

It also plans to support batch document generation from CSV/Excel data, reusable template packages, and certificate issuance workflows.

سه بخش اصلی محصول عبارت‌اند از:
۱. طراحی و اجرای فرم؛ ۲. طراحی و تولید سند؛ ۳. نگهداری و بایگانی سوابق.
تولید گروهی اسناد، بسته‌های قابل‌نصب قالب و گردش‌کار صدور گواهی نیز در دامنه توسعه قرار دارند.

## Product principles | اصول محصول

- Offline-first: core workflows must work without a network connection.
- Accountless by default: no mandatory registration, username, password, or login. First launch creates a local workspace; later launches reopen it directly.
- Simple onboarding: create a workspace with an editable name, or restore an existing workspace; no account setup or credentials are involved.
- Local ownership: workspaces and user data remain under the user's local control.
- Portable data: backup, restore, and export are first-class capabilities.
- Cross-platform: desktop and PWA clients use shared domain and application contracts.
- Reproducibility: records and generated documents retain the exact template and engine versions used.
- Extensibility: templates are portable packages and do not execute arbitrary code.
- Accessibility and localization: Persian/RTL and English/LTR are first-class requirements.
- Privacy and security by design.

## Planned clients | سکوهای هدف

- Desktop: Windows, Linux, and macOS.
- PWA: installable browser application for desktop, tablet, and mobile browsers.
- Native mobile clients may be evaluated later; they are not a prerequisite for the first usable release.

## Documentation | مستندات

- [Product vision](docs/PRODUCT_VISION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data model](docs/DATA_MODEL.md)
- [Template package format](docs/TEMPLATE_FORMAT.md)
- [Security model](docs/SECURITY_MODEL.md)
- [Technology evaluation](docs/TECHNOLOGY_EVALUATION.md)
- [Roadmap](docs/ROADMAP.md)
- [ADR-0002: Accountless, local-first product model](docs/decisions/ADR-0002-accountless-local-first.md)

## Current decisions | تصمیم‌های فعلی

The proposed direction is a modular monolith with a technology-independent domain core. TypeScript is the leading candidate for shared application logic; Tauri 2 + Rust is the leading desktop-shell candidate. These are **proposals, not final technology decisions**. The document engine and PDF pipeline require practical Persian/RTL and pagination tests before selection.

جهت معماری پیشنهادی، یک Modular Monolith با هسته دامنه مستقل از فناوری رابط کاربری است. TypeScript و Tauri 2 + Rust گزینه‌های پیشرو هستند، اما انتخاب نهایی آن‌ها منوط به نمونه‌سازی و آزمون عملی است.

## Non-goals for the initial foundation

- Microservices.
- Mandatory cloud accounts or online-only operation.
- Mandatory user identity, username/password login, or remote authentication for local use.
- Arbitrary JavaScript execution inside templates.
- Claiming that a generated certificate is legally or academically accredited by the software itself.
- Building every platform and store distribution before validating the core workflow.

## License

License selection is pending ownership and third-party dependency review. No license is declared until that review is complete.
