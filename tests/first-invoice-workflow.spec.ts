import { expect, test } from "@playwright/test";

test("creates, persists, revises and isolates invoices in local workspaces", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#first-workspace-form")).toBeVisible();
  await page.locator("#first-workspace-name").fill("My FormStudio workspace");
  await page.locator("#first-workspace-form button[type=submit]").click();

  await expect(page.locator("#invoice-form")).toBeVisible();
  await page.locator('input[name="invoiceNumber"]').fill("INV-2026-0001");
  await page.locator('input[name="issueDate"]').fill("2026-12-24");
  await page.locator('input[name="customerName"]').fill("شرکت آفتاب");
  await page.locator('input[name="customerIdentifier"]').fill("شناسه-۴۲");
  await page.locator('select[name="currency"]').selectOption("EUR");
  await page.locator('input[name="taxRate"]').fill("10");
  await page.locator('.line-item-row [data-field="description"]').fill("طراحی و چاپ اسناد");
  await page.locator('.line-item-row [data-field="quantity"]').fill("2");
  await page.locator('.line-item-row [data-field="unitPrice"]').fill("125");
  await page.getByTestId("save-invoice").click();

  await expect(page.locator("#record-list")).toContainText("INV-2026-0001");
  await expect(page.locator("#record-list")).toContainText("شرکت آفتاب");
  await expect(page.locator(".revision-pill")).toContainText("1");
  await expect(page.getByTestId("invoice-total")).toHaveAttribute("data-total-value", "275.00");
  const pdf = await page.pdf({ format: "A4", printBackground: true });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.byteLength).toBeGreaterThan(1000);

  await page.locator("#new-invoice").click();
  await expect(page.locator('input[name="invoiceNumber"]')).not.toHaveValue("INV-2026-0001");
  await page.locator('input[name="invoiceNumber"]').fill("INV-2026-0001");
  await page.locator('input[name="customerName"]').fill("مشتری تکراری");
  await page.locator('.line-item-row [data-field="description"]').fill("ردیف آزمایشی");
  await page.locator('.line-item-row [data-field="quantity"]').fill("1");
  await page.locator('.line-item-row [data-field="unitPrice"]').fill("10");
  await page.getByTestId("save-invoice").click();
  await expect(page.locator("#app-notice")).toContainText("این شماره فاکتور قبلاً استفاده شده است.");
  await expect(page.locator("#record-list .record-list-item")).toHaveCount(1);
  await page.locator("#record-list").getByRole("button", { name: /INV-2026-0001/u }).click();

  await page.reload();
  await expect(page.locator("#record-list")).toContainText("INV-2026-0001");
  await page.locator("#record-list").getByRole("button", { name: /INV-2026-0001/u }).click();
  await expect(page.locator('input[name="customerName"]')).toHaveValue("شرکت آفتاب");

  await page.locator('input[name="customerName"]').fill("گروه فناوری آفتاب");
  await page.getByTestId("save-invoice").click();
  await expect(page.locator(".revision-pill")).toContainText("2");
  await expect(page.locator("#record-list")).toContainText("گروه فناوری آفتاب");

  await page.locator("#locale-toggle").click();
  await expect(page.locator("#invoice-form")).toContainText("Invoice number");
  await expect(page.locator('input[name="customerName"]')).toHaveValue("گروه فناوری آفتاب");

  await page.locator("#new-workspace").click();
  await page.locator('#workspace-form input[name="name"]').fill("Second workspace");
  await page.locator('#workspace-form button[type="submit"]').click();
  await expect(page.locator("#record-list")).toContainText("No invoices have been saved yet.");

  await page.locator("#workspace-select").selectOption({ label: "My FormStudio workspace" });
  await expect(page.locator("#record-list")).toContainText("INV-2026-0001");
  await expect(page.locator("#record-list")).toContainText("گروه فناوری آفتاب");
});
