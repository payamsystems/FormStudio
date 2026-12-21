import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const baseURL = process.env.POC_BASE_URL ?? "http://127.0.0.1:4173";
await mkdir("artifacts", { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const locale of ["fa", "en"]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    await page.goto(baseURL);
    await page.evaluate(() => localStorage.setItem("formstudio.poc.workspace", "FormStudio POC"));
    await page.goto(`${baseURL}/?locale=${locale}&rows=60`);
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({
      path: `artifacts/invoice-${locale}-multipage.pdf`,
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true
    });
    await page.close();
    console.log(`Created artifacts/invoice-${locale}-multipage.pdf (60 rows)`);
  }
} finally {
  await browser.close();
}
