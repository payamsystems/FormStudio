# Paged Media Engines — Source and Test Review

**Status:** Initial source/test inspection; runtime tests not executed. **Reviewed:** 2026-12-22.

Snapshots: [Paged.js](https://github.com/pagedjs/pagedjs) at `6c720285b967a5f37508f494979281bf90f63458`; [Vivliostyle.js](https://github.com/vivliostyle/vivliostyle.js) at `2dbf1ff795933429ccfebce28704d3daa1afe968`.

## 1. Summary

| Concern | Paged.js | Vivliostyle.js |
|---|---|---|
| Pagination | Browser DOM chunking, overflow detection, break tokens, DOM fragment reconstruction | Dedicated view-tree/column layout engine with break positions, penalties, constraints and retries |
| Tables | Generic chunker plus table reconstruction; inspected suite has a skipped long-table keep-together regression | Dedicated table fragmentation path and many table/pagination regression fixtures |
| Footnotes | Not a primary strength evident in inspected core | Dedicated footnote constraints, policies and fragmentation modules |
| Running headers/footers | CSS/plugin integration; full parity not established here | Named strings, running elements, page counters and page-margin boxes explicitly supported |
| RTL | Relies on browser shaping; no FormStudio-specific RTL validation | Browser text layout may shape scripts, but mixed-direction paginated output still requires direct validation |
| Complexity | Smaller conceptual surface | Much larger and more feature-rich internal layout system |

## 2. Paged.js source observations

Inspected src/chunker/layout.js and specs/splits/tables/long-table.spec.js.

Paged.js walks the source DOM, appends clones into page wrappers, measures overflow using browser element bounds, and creates BreakToken state containing a node/offset and forced-break queue. Overflow fragments are reconstructed from the source tree and appended to the next page. Hooks surround layout, overflow, break-token creation, and render results. Images are awaited before measuring overflow.

This is a browser-DOM chunking layer, not an independent text shaping engine. It can inherit browser typography behavior, but it must reconcile measured rendered DOM with cloned/reconstructed fragments.

The long-table spec contains a skipped test for an oversized table with break-inside: avoid. Its TODO says the table should be allowed to break when it cannot fit on a page, and records the behavior as a known issue in the inspected snapshot. The core layout also has an avoidBreakInside ancestor lookup. This is concrete evidence that keep-together rules around oversized tables need dedicated validation.

## 3. Vivliostyle.js source observations

Inspected packages/core/src/vivliostyle/layout.ts, ops.ts, vgen.ts, layout-helper.ts, page-floats.ts, plus the test fixture inventory.

The engine uses a view tree and column/page contexts. Break positions are represented as candidates with penalties; layout constraints determine acceptable breaks. Operations can snapshot and retry layout from earlier positions while tracking flow chunks. Table fragmentation has a dedicated path rather than generic break detection. Footnotes and page floats have their own modules and constraints. Page counters and named-string snapshots are maintained across reflow and page shifts.

The test inventory explicitly includes table fragmentation, repeated table headers, footnote fragmentation and line policies, footnotes in tables, page floats, named pages, page counters, repeating elements, and running headers/footers. The repository also references browser WPT reftest and reftest-diff workflows. This review inspected source and fixture inventory only; it did not run the full suite or claim all cases pass on every platform.

## 4. Implications for FormStudio

**Paged.js merits a bounded prototype** if HTML/CSS is the authoring language and browser-native shaping is desired. Risks: oversized keep-together blocks, long tables, repeated headers, totals, page counters, async font/image loading, and cross-browser print fidelity.

**Vivliostyle merits serious evaluation** for complex contracts/reports requiring advanced page rules, named pages, counters, running headers/footers, footnotes, floats, and sophisticated fragmentation. Risks: integration/runtime complexity, browser support, reproducible output, and the need to constrain the CSS surface exposed to ordinary users.

Do not make either engine the public template format. Keep a canonical FormStudio document model and place HTML/CSS renderers behind replaceable adapters. Preserve explicit Flow and Positioned modes: contracts/reports/invoices versus certificates/fixed forms/labels. Different renderers may serve those modes without splitting the product's template model.

## 5. Next validation

1. Render the same Persian and mixed RTL/LTR fixtures through Chromium print, Paged.js, and Vivliostyle.
2. Compare long-table pagination, repeated headers, keep-together behavior, totals, and page numbering.
3. Compare running headers/footers and footnote behavior.
4. Inspect PDF text extraction/copy-paste as well as visual output.
5. Measure bundle/runtime footprint and verify license obligations before selecting an engine.

## 6. Source references

- [Paged.js layout/chunker](https://github.com/pagedjs/pagedjs/blob/6c720285b967a5f37508f494979281bf90f63458/src/chunker/layout.js)
- [Paged.js long-table regression spec](https://github.com/pagedjs/pagedjs/blob/6c720285b967a5f37508f494979281bf90f63458/specs/splits/tables/long-table.spec.js)
- [Vivliostyle layout engine](https://github.com/vivliostyle/vivliostyle.js/blob/2dbf1ff795933429ccfebce28704d3daa1afe968/packages/core/src/vivliostyle/layout.ts)
- [Vivliostyle layout operations](https://github.com/vivliostyle/vivliostyle.js/blob/2dbf1ff795933429ccfebce28704d3daa1afe968/packages/core/src/vivliostyle/ops.ts)
- [Vivliostyle break handling](https://github.com/vivliostyle/vivliostyle.js/blob/2dbf1ff795933429ccfebce28704d3daa1afe968/packages/core/src/vivliostyle/vgen.ts)
- [Vivliostyle test fixture inventory](https://github.com/vivliostyle/vivliostyle.js/blob/2dbf1ff795933429ccfebce28704d3daa1afe968/packages/core/test/files/file-list.js)
- [Vivliostyle supported CSS features](https://github.com/vivliostyle/vivliostyle.js/blob/2dbf1ff795933429ccfebce28704d3daa1afe968/docs/supported-css-features.md)
