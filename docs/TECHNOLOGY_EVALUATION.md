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

## 6. Evaluation criteria

- Correctness and fidelity of Persian/RTL rendering.
- Cross-platform output consistency.
- Offline persistence and backup/restore.
- Accessibility and keyboard operation.
- Startup time, memory use, and large-document performance.
- Packaging, signing, and update complexity.
- Security boundaries and dependency health.
- Developer productivity and testability.
- Long-term maintenance and availability of libraries.

## 7. Decision gates

Do not freeze the stack until:
- the document prototype passes the RTL and pagination corpus;
- desktop and PWA storage adapters prove the shared contracts;
- packaging is demonstrated on at least the first target desktop OS;
- dependency licenses and maintenance status are reviewed;
- the architecture can support a PWA without duplicating business rules.

## 8. Research references

Primary documentation to consult during implementation:
- Tauri: https://v2.tauri.app/
- Qt for Python: https://doc.qt.io/qtforpython-6/
- Qt 6: https://doc.qt.io/qt-6/
- Avalonia: https://docs.avaloniaui.net/

These links are starting points, not proof that a particular feature meets FormStudio's requirements.
