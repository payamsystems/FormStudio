# ADR-0003: Renderer-Neutral Document Core and Deferred PDF Engine Selection

- **Status:** Accepted
- **Date:** 2026-12-24
- **Decision owners:** FormStudio project
- **Related:** ADR-0001 (localization), ADR-0002 (accountless/local-first), FORM-20, FORM-48, FORM-49, FORM-60

## Context

The shared Persian/English corpus has been executed through Chromium and Qt 6.10.2. Both candidates produce visually readable five-page PDFs, but neither currently meets the semantic-text acceptance gate:

- Chromium preserves some ZWNJ characters, but raw extraction does not recover the complete Persian fixture text in clean logical order.
- Qt's QTextDocument retains the rendered source text, but QPdfWriter output loses ZWNJ in independent extraction. Qt 6.10.2 source contains an unfinished/disabled ActualText path for complex scripts.
- A local ActualText overlay restored the corrected fixture tokens without changing raster output, but its selection geometry and PDF structure are not acceptable.
- No independent desktop viewer has yet demonstrated reliable Persian search, selection, and copy/paste.

The evidence and artifacts are tracked in PR #13, FORM-60, and the Confluence PDF Text Extraction Diagnostic.

## Decision

1. **Do not select Qt or Chromium as the production PDF renderer yet.** Both remain isolated proof-of-concept adapters.
2. **Close broad renderer research for now.** Permit one final, bounded investigation of ActualText on original shaped text runs. Do not expand into another open-ended survey of engines.
3. **Start renderer-neutral core development immediately.** Document schema, domain/application contracts, template/form logic, and local storage must not depend on either renderer.
4. **Define a stable renderer port.** The document model is the canonical source; each renderer consumes it and returns a versioned output artifact plus diagnostics. Renderer-specific APIs, DOM, glyph IDs, and database details must not leak into the model.
5. **Preserve semantic text exactly.** Text runs store original Unicode code points, BCP 47 language tags, and explicit direction. Do not normalize, strip, or reconstruct ZWNJ, combining marks, punctuation, or bidi controls in the canonical model.
6. **Keep production PDF acceptance separate from core-model acceptance.** No release/export feature is marked production-ready until PDF text extraction, search, selection granularity, and copy/paste pass independent viewer tests.

## Consequences

- The core can progress without waiting for a final renderer.
- The first canonical document schema is versioned independently from template definitions and form-record schemas.
- Flow layout and positioned layout are explicit modes; the model is serializable and contains no executable template code.
- Renderer adapters must declare capabilities and version/provenance metadata.
- Searchable/selectable PDF text is a release gate, not a reason to block domain-model and storage work.
- The renderer decision remains open and must be revisited after the bounded ActualText experiment.

## Alternatives considered

- **Choose Qt now:** rejected because current QPdfWriter output loses ZWNJ and logical text mapping is incomplete.
- **Choose Chromium now:** rejected because raw Persian extraction/order is not yet reliable and desktop webview behavior is not proven.
- **Block all implementation until a renderer passes:** rejected because it couples the domain model to an unresolved infrastructure choice and stalls unrelated core work.
- **Accept page-level/invisible ActualText overlay:** rejected as production behavior because selection geometry and PDF integrity are not validated.

## Follow-up

- Define and validate Document Model schema 0.1.0.
- Add round-trip and semantic invariants for text runs and tables.
- Define renderer port/capability contracts.
- Continue one bounded ActualText-on-original-runs experiment; then record a final renderer decision or explicit deferral.
