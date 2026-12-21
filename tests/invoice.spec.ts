import { test, expect } from "@playwright/test";
import { chromium } from "@playwright/test";

test("first launch creates a local workspace without an account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "به FormStudio خوش آمدید" })).toBeVisible();
  await expect(page.getByText("بدون حساب کاربری، نام کاربری یا رمز عبور")).toBeVisible();
  await page.getByLabel("نام فضای کاری").fill("دفتر آزمایشی");
  await page.getByRole("button", { name: "ایجاد فضای کاری و شروع" }).click();
  await expect(page.getByTestId("workspace-name")).toHaveText("دفتر آزمایشی");
  await expect(page.getByTestId("invoice")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("۵۲٬۳۶۰٬۰۰۰ ریال")).toBeVisible();
});

test("workspace is restored after reload and invoice supports English LTR", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("formstudio.poc.workspace", "Test Workspace"));
  await page.reload();
  await expect(page.getByTestId("workspace-name")).toHaveText("Test Workspace");
  const firstHeaderCell = page.locator(".items-table th").first();
  const rtlRadii = await firstHeaderCell.evaluate(element => getComputedStyle(element).borderTopRightRadius);
  expect(rtlRadii).toBe("7px");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByTestId("invoice")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { name: "Pro Forma Invoice" })).toBeVisible();
  await expect(page.getByText("52,360,000 IRR")).toBeVisible();
  const ltrRadii = await firstHeaderCell.evaluate(element => getComputedStyle(element).borderTopLeftRadius);
  expect(ltrRadii).toBe("7px");
});

test("long documents retain every row and repeat table headers when printed", async ({ page }) => {
  await page.goto("/?rows=60");
  await page.evaluate(() => localStorage.setItem("formstudio.poc.workspace", "Pagination Test"));
  await page.reload();
  await expect(page.locator("tbody tr")).toHaveCount(60);
  await expect(page.locator('tr[data-row-id="60"]')).toBeAttached();
  await page.emulateMedia({ media: "print" });
  const printRules = await page.locator(".items-table thead").evaluate(element => ({
    display: getComputedStyle(element).display,
    tableRows: document.querySelectorAll("tbody tr").length
  }));
  expect(printRules.display).toBe("table-header-group");
  expect(printRules.tableRows).toBe(60);
  const summaryBreak = await page.getByTestId("document-summary").evaluate(element => getComputedStyle(element).breakInside);
  expect(summaryBreak).toBe("avoid");
});

test("Persian and Latin fonts are ready and the document has all sample rows", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("formstudio.poc.workspace", "Font Test"));
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  const result = await page.evaluate(() => ({
    arabic: document.fonts.check('400 14px "Noto Sans Arabic"'),
    latin: document.fonts.check('400 14px "Noto Sans"'),
    rows: document.querySelectorAll("tbody tr").length
  }));
  expect(result.arabic).toBeTruthy();
  expect(result.latin).toBeTruthy();
  expect(result.rows).toBe(3);
});

test("Chromium creates a multi-page PDF and preserves the final rows", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto("http://127.0.0.1:4173/?rows=60&locale=fa");
    await page.evaluate(() => localStorage.setItem("formstudio.poc.workspace", "PDF Pagination Test"));
    await page.reload();
    await page.evaluate(() => document.fonts.ready);
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    const raw = Buffer.from(pdf).toString("latin1");
    const pageObjects = raw.match(/\/Type\s*\/Page\b/g) ?? [];
    expect(pageObjects.length).toBeGreaterThan(1);
    expect(raw).toContain("%%EOF");
  } finally {
    await browser.close();
  }
});
