# Persian / English Rendering Test Corpus

**Status:** Test specification; fixture outputs are not yet generated or validated.
**Related work:** FORM-12, FORM-21, FORM-22, FORM-44, FORM-45, FORM-50–FORM-53.

This corpus is the common acceptance set for preview, PDF and print. It is intentionally small enough to run during development and broad enough to expose common bidirectional-layout failures.

## Text fixtures

| ID | Direction/content | Example | Required observation |
|---|---|---|---|
| RTL-01 | Persian paragraph | فاکتور فروش کالا و خدمات | Correct joining, right alignment, no isolated glyphs |
| LTR-01 | English paragraph | Sales Invoice — FormStudio | Correct left-to-right ordering |
| MIX-01 | Persian with Latin identifier | شماره سفارش: FS-2026-0042 | Identifier remains internally LTR |
| MIX-02 | Latin email in Persian sentence | ایمیل: buyer@example.com | Email punctuation and order remain correct |
| NUM-01 | Persian digits | ۱۲۳۴۵۶۷۸۹۰ | Digits render in intended glyph form |
| NUM-02 | Latin digits in RTL text | مبلغ: 1,250.75 USD | Decimal/group separators remain attached correctly |
| PUNC-01 | Parentheses and punctuation | شرح (نسخه A-12) — فوری | Brackets and punctuation do not migrate unexpectedly |
| LONG-01 | Long Persian text | شرح کالا با توضیحات طولانی که باید در چند خط شکسته شود | Wrapping preserves words and line order |
| TABLE-01 | RTL table | شرح | تعداد | مبلغ | Column order, alignment and numeric cells are stable |
| TABLE-02 | Mixed table cells | کالا A-12 | ۲ | 1,250.00 | Cell direction is independent where required |
| FONT-01 | Font fallback | Persian text with an unavailable optional font | Predictable fallback or explicit actionable error |
| PAGE-01 | Pagination | Many invoice rows across multiple pages | No clipped, duplicated or missing rows |
| PAGE-02 | Repeated header/footer | Multi-page invoice | Stable page numbering and repeated regions |
| ASSET-01 | Embedded image/signature placeholder | Seller logo and signature area | Aspect ratio preserved; missing asset reported |

## Required output checks

For every applicable fixture compare:
1. semantic text order (extracted PDF text where available);
2. visual glyph shaping and bidirectional order;
3. alignment, wrapping and clipping;
4. table row/column order;
5. page count, page breaks, headers and footers;
6. embedded-font behavior and fallback;
7. PDF output against preview and printer output.

## Acceptance policy

- Keep fixture input and expected observations version-controlled.
- Record OS, runtime, renderer, fonts and output settings with each comparison.
- A visual baseline may assist review but must not be the only oracle; include semantic assertions.
- Any intentional baseline change requires review and a reason.
- Do not claim RTL support based on a single Persian heading or one-page screenshot.

## Execution record

No renderer has been selected and no output has been measured yet. Record results here only after a reproducible prototype run, including environment details and linked artifacts.
