import { test, expect } from "@playwright/test";

test("first launch creates a local workspace without an account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "به FormStudio خوش آمدید" })).toBeVisible();
  await expect(page.getByText("بدون حساب کاربری، نام کاربری یا رمز عبور")).toBeVisible();
  await page.getByLabel("نام فضای کاری").fill("دفتر آزمایشی");
  await page.getByRole("button", { name: "ایجاد فضای کاری و شروع" }).click();
  await expect(page.getByTestId("workspace-name")).toHaveText("دفتر آزمایشی");
  await expect(page.getByTestId("invoice")).toHaveAttribute("dir", "rtl");
});

test("workspace is restored after reload and invoice supports English LTR", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("formstudio.poc.workspace", "Test Workspace"));
  await page.reload();
  await expect(page.getByTestId("workspace-name")).toHaveText("Test Workspace");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByTestId("invoice")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { name: "Pro Forma Invoice" })).toBeVisible();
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
