# Technology Evaluation | ارزیابی فناوری

**Status:** Candidate comparison. No stack is final until proof-of-concept acceptance criteria are met.

## 1. Decision method

Select technology by measured product requirements, not familiarity or popularity. Build a comparable prototype for the same representative workflow and evaluate packaging, RTL, rendering, offline storage, accessibility, maintainability, and platform coverage.

## 2. Candidates

| Candidate | Strengths | Risks / validation needs |
|---|---|---|
| TypeScript + Tauri 2 + Rust | Shared web/PWA logic, modern UI ecosystem, desktop integration, comparatively lean shell | WebView differences, Rust boundary complexity, PDF/print engine remains separate |
| Qt 6 + C++ | Mature desktop toolkit, native controls, strong performance and printing ecosystem | Higher implementation complexity; PWA requires a separate client; shared core strategy needs design |
| Python + PySide6 | Fast iteration, Python ecosystem, Qt UI and print support | Packaging/runtime distribution, performance and long-term deployment; mobile print/support constraints |
| Avalonia + C# | .NET ecosystem, cross-platform desktop UI, RTL support capabilities | Validate platform-specific printing and PDF behavior; PWA/client strategy remains separate |

## 3. Leading hypothesis

A shared TypeScript domain/application core with a Tauri 2 + Rust desktop shell and a PWA client is the current leading hypothesis. It is not approved as final. Qt/C++ and Avalonia/C# remain credible alternatives; PySide6 remains useful as a rapid-prototype candidate.

## 4. Mandatory document-engine prototype

Use the same test corpus across candidates:
- Persian-only and English-only text;
- mixed Persian/English, numbers, punctuation, and identifiers;
- Persian shaping and correct glyph joining;
- RTL tables and mixed-direction table cells;
- embedded fonts and missing-font behavior;
- headers, footers, page numbering, and page breaks;
- long tables spanning pages;
- images, signatures, and variable-length fields;
- PDF output and physical printer output.

A browser screenshot or simple one-page PDF is not sufficient.

## 5. Proof-of-concept workflow

Implement a narrow invoice/receipt or agreement workflow:
1. load a versioned template;
2. complete a form;
3. validate and persist a record offline;
4. render a document with realistic Persian content;
5. export PDF and print;
6. close/reopen and verify data persistence;
7. package and install on target operating systems.

## 6. First-run workspace acceptance checks

The prototype must demonstrate the accountless entry experience, not merely render a static welcome mockup:

1. Fresh launch with empty storage presents a welcome state with an editable workspace name and a create action.
2. Workspace creation initializes durable local storage and transitions into the usable application.
3. Relaunch restores the last-used workspace without login or network access.
4. Two workspaces can be created and switched without data crossing workspace boundaries.
5. Restore/import is discoverable before a workspace exists; backup/export is discoverable after entry.
6. A simulated storage initialization/quota failure produces a clear error and never reports a workspace as saved when it is not.
7. PWA copy explicitly explains browser-profile/device scope and backup responsibility.

These checks are implementation acceptance criteria. A design screenshot or a hard-coded demo state does not pass them.

## 7. Evaluation criteria

- Correctness and fidelity of Persian/RTL rendering.
- Cross-platform output consistency.
- Offline persistence and backup/restore.
- Accessibility and keyboard operation.
- Startup time, memory use, and large-document performance.
- Packaging, signing, and update complexity.
- Security boundaries and dependency health.
- Developer productivity and testability.
- Long-term maintenance and availability of libraries.

## 8. Decision gates

Do not freeze the stack until:
- the document prototype passes the RTL and pagination corpus;
- desktop and PWA storage adapters prove the shared contracts;
- packaging is demonstrated on at least the first target desktop OS;
- dependency licenses and maintenance status are reviewed;
- the architecture can support a PWA without duplicating business rules.

## 9. Research references

Primary documentation to consult during implementation:
- Tauri: https://v2.tauri.app/
- Qt for Python: https://doc.qt.io/qtforpython-6/
- Qt 6: https://doc.qt.io/qt-6/
- Avalonia: https://docs.avaloniaui.net/

These links are starting points, not proof that a particular feature meets FormStudio's requirements.

## 10. Documentation research notes (Context7)

The following points were checked against current framework documentation through Context7. They are documentation findings, not proof that FormStudio's specific workflow is solved.

### Tauri 2
- Tauri 2 uses capability files to grant explicit permissions to windows/webviews. Filesystem permissions can be scoped to specific paths and capabilities can be platform-scoped. This supports a least-privilege desktop design; FormStudio must still define and test its own capability set.
- Tauri documents Linux packages including Debian, Snap, AppImage, Flatpak, RPM and AUR; macOS App Bundle/DMG and App Store routes; and Windows installers/Store distribution.
- macOS distribution requires code signing; distribution outside the App Store also requires notarization.
- Sources: [Tauri capabilities](https://v2.tauri.app/security/capabilities/), [Tauri filesystem plugin](https://v2.tauri.app/plugin/file-system/), [Tauri distribution](https://v2.tauri.app/distribute/), [Tauri macOS signing](https://v2.tauri.app/distribute/sign/macos/).

### Qt for Python / PySide6
- Qt Print Support supports printing to local/network printers and PDF generation on supported desktop platforms.
- The Qt Print Support module is not available on Android or iOS.
- Qt for Python documents deployment paths for Windows, Linux and macOS, including `pyside6-deploy`; Python application packaging remains an explicit evaluation concern.
- Sources: [Qt Print Support](https://doc.qt.io/qtforpython-6/PySide6/QtPrintSupport/index.html), [Qt for Python deployment](https://doc.qt.io/qtforpython-6/deployment/index.html).

### Avalonia
- Avalonia documents RTL layout through `FlowDirection.RightToLeft`, including localization guidance relevant to Persian interfaces.
- Avalonia targets desktop and additional platforms, but support tiers vary. The PDF print API surfaced in the documentation belongs to the Avalonia PDF control/service surface; it must not be interpreted as proof of a complete document-authoring and pagination engine.
- Sources: [Avalonia localization](https://docs.avaloniaui.net/docs/concepts/localization), [Avalonia supported platforms](https://docs.avaloniaui.net/docs/reference/supported-platforms).

### Impact on the decision
These findings reinforce that:
1. Tauri's security model is compatible with a carefully scoped local-first desktop shell.
2. PySide6 has a credible desktop print/PDF path but its Qt Print Support limitation on Android/iOS matters if mobile-native support becomes an early requirement.
3. Avalonia offers RTL UI primitives, but RTL UI support is not equivalent to correct Persian shaping and deterministic PDF pagination.
4. None of these framework documents replaces the shared FormStudio rendering proof-of-concept. The same Persian/English test corpus remains mandatory before stack selection.
