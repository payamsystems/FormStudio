import { test, expect } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";

type Fixture = {
  id: string;
  direction: "rtl" | "ltr";
  label: string;
  markup: string;
  requiredTokens: string[];
  fontFamily?: string;
  rows?: number;
};

const corpus = JSON.parse(
  await readFile(new URL("../fixtures/rendering-corpus.json", import.meta.url), "utf8")
) as { schemaVersion: string; fixtures: Fixture[] };

const normalize = (value: string) =>
  value.normalize("NFC").replace(/[\s\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069]/g, "")

const normalizeArabicText = (value: string) =>
  normalize(value.normalize("NFKC"))
    .replace(/\u0643/g, "\u06A9")
    .replace(/\u064A/g, "\u06CC")
    .replace(/\u0649/g, "\u06CC")
    .replace(/\u0640/g, "");
test("shared Persian/English corpus renders and remains extractable in Chromium PDF", async ({ page }) => {
  await mkdir("artifacts", { recursive: true });
  await page.goto("/");
  await page.evaluate(async ({ fixtures, schemaVersion }) => {
    await document.fonts.ready;
    const root = document.querySelector<HTMLDivElement>("#app");
    if (!root) throw new Error("Missing #app root");
    const cases = fixtures.filter((fixture: Fixture) => fixture.id !== "PAGE-01");
    const cards = cases.map((fixture: Fixture) => {
      const family = fixture.fontFamily ? `font-family:${fixture.fontFamily};` : "";
      return `<section class="corpus-case" data-case-id="${fixture.id}" dir="${fixture.direction}" style="${family}">
        <h2>${fixture.id} — ${fixture.label}</h2><div class="case-content">${fixture.markup}</div>
      </section>`;
    }).join("");
    const rows = Array.from({ length: 60 }, (_, index) =>
      `<tr><td>${index + 1}</td><td>ردیف آزمایشی ${index + 1} — خدمات و مستندات</td><td dir="ltr">ROW-${String(index + 1).padStart(3, "0")}</td><td dir="ltr">1,250.00</td></tr>`
    ).join("");
    root.innerHTML = `
      <main class="corpus-document" dir="rtl">
        <header><h1>مجموعه آزمون مشترک FormStudio</h1><p dir="ltr">Shared rendering corpus v${schemaVersion}</p></header>
        <div class="corpus-grid">${cards}</div>
        <section class="corpus-case" data-case-id="PAGE-01" dir="rtl">
          <h2>جدول چندصفحه‌ای — ۶۰ ردیف</h2>
          <table class="long-table"><thead><tr><th>#</th><th>شرح</th><th>شناسه</th><th>مبلغ</th></tr></thead><tbody>${rows}</tbody></table>
        </section>
        <footer>FormStudio · آزمون رندر · <span dir="ltr">Page counter fixture</span></footer>
      </main>`;
    const style = document.createElement("style");
    style.textContent = `
      @page { size: A4; margin: 14mm 12mm 18mm; @bottom-center { content: "FormStudio · " counter(page) " / " counter(pages); font: 8pt "Noto Sans"; color: #555; } }
      .corpus-document { color:#202a35; font:12px "Noto Sans Arabic","Noto Sans",sans-serif; }
      .corpus-document header { border-bottom:1px solid #bbb; margin-bottom:16px; padding-bottom:8px; }
      .corpus-document h1 { font-size:20px; }
      .corpus-case { border:1px solid #d5d9dc; border-radius:6px; padding:10px; margin:0 0 10px; break-inside:avoid; }
      .corpus-case h2 { font-size:12px; margin:0 0 7px; }
      .case-content { line-height:2; unicode-bidi:plaintext; }
      .case-content bdi { unicode-bidi:isolate; }
      .case-content table { width:100%; border-collapse:collapse; }
      .case-content th,.case-content td { border:1px solid #aaa; padding:5px; }
      .long-table { width:100%; border-collapse:collapse; font-size:10px; }
      .long-table thead { display:table-header-group; }
      .long-table th { background:#e8eeeb; }
      .long-table th,.long-table td { border:1px solid #c8ceca; padding:5px; }
      .long-table tr { break-inside:avoid; }
      footer { margin-top:12px; border-top:1px solid #bbb; padding-top:8px; }
      @media print { .corpus-case,.long-table tr { break-inside:avoid; } }
    `;
    document.head.appendChild(style);
    await document.fonts.ready;
  }, { fixtures: corpus.fixtures, schemaVersion: corpus.schemaVersion });

  await expect(page.locator("[data-case-id]")).toHaveCount(corpus.fixtures.length);
  for (const fixture of corpus.fixtures) {
    await expect(page.locator(`[data-case-id="${fixture.id}"]`)).toHaveAttribute("dir", fixture.direction);
  }
  await expect(page.locator(".long-table tbody tr")).toHaveCount(60);
  await expect(page.locator(".long-table thead")).toHaveCSS("display", "table-header-group");

  await page.screenshot({ path: "artifacts/rendering-corpus-chromium.png", fullPage: true });
  const pdfBytes = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
  await writeFile("artifacts/rendering-corpus-chromium.pdf", pdfBytes);

  const loadingTask = getDocument({ data: new Uint8Array(pdfBytes), useSystemFonts: true });
  const pdf = await loadingTask.promise;
  expect(pdf.numPages).toBeGreaterThan(1);

  let extracted = "";
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const pdfPage = await pdf.getPage(pageNumber);
    const textContent = await pdfPage.getTextContent();
    extracted += textContent.items
      .filter((item): item is typeof item & { str: string } => "str" in item)
      .map(item => item.str)
      .join(" ");
  }
  const normalizedPdfText = normalize(extracted);
  for (const token of ["FormStudio", "FS-2026-0042", "buyer@example.com", "ROW-060"]) {
    expect(normalizedPdfText).toContain(normalize(token));
  }

  // Cross-check Persian Unicode extraction with Poppler; PDF.js may expose
  // font-glyph mappings differently for complex RTL scripts.
  const popplerText = execFileSync("pdftotext", ["-layout", "artifacts/rendering-corpus-chromium.pdf", "-"], { encoding: "utf8" });
  const normalizedPopplerText = normalizeArabicText(popplerText);
  for (const token of ["می‌تواند", "چندصفحه‌ای", "فاکتور فروش", "FS-2026-0042"]) {
    expect(normalizedPopplerText).toContain(normalizeArabicText(token));
  }
  await pdf.destroy();
});
