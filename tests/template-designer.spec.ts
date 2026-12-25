import { expect, test } from "@playwright/test";

test("creates, saves, reopens, publishes and fills a bilingual custom template", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#first-workspace-form")).toBeVisible();
  await page.locator("#first-workspace-name").fill("Template designer workspace");
  await page.locator("#first-workspace-form button[type=submit]").click();

  await page.locator("#templates-button").click();
  await expect(page.locator("#template-new")).toBeVisible();
  await page.locator("#template-new").click();
  await expect(page.locator("#template-editor-card, .template-editor-card")).toBeVisible();

  await page.locator("#template-name-fa").fill("فرم درخواست");
  await page.locator("#template-name-en").fill("Request form");
  await page.locator('.template-field-row [data-label="fa-IR"]').fill("نام متقاضی");
  await page.locator('.template-field-row [data-label="en-US"]').fill("Applicant name");
  await page.locator("#template-add-field").click();
  await page.locator(".template-field-row").nth(1).locator('[data-label="fa-IR"]').fill("تاریخ درخواست");
  await page.locator(".template-field-row").nth(1).locator('[data-label="en-US"]').fill("Request date");
  await page.locator(".template-field-row").nth(1).locator("[data-field-type]").selectOption("date");
  await page.locator("#template-add-field").click();
  await page.locator(".template-field-row").nth(2).locator('[data-label="fa-IR"]').fill("وضعیت درخواست");
  await page.locator(".template-field-row").nth(2).locator('[data-label="en-US"]').fill("Request status");
  await page.locator(".template-field-row").nth(2).locator("[data-field-type]").selectOption("select");
  await page.locator(".template-field-row").nth(2).locator("[data-choice-options]").fill("pending|در انتظار|Pending\napproved|تأیید شده|Approved");
  await page.locator("#template-add-field").click();
  await page.locator(".template-field-row").nth(3).locator('[data-label="fa-IR"]').fill("روش اطلاع‌رسانی");
  await page.locator(".template-field-row").nth(3).locator('[data-label="en-US"]').fill("Notification methods");
  await page.locator(".template-field-row").nth(3).locator("[data-field-type]").selectOption("multiSelect");
  await page.locator(".template-field-row").nth(3).locator("[data-choice-options]").fill("email|ایمیل|Email\nsms|پیامک|SMS");
  await page.locator("#template-save").click();

  await page.locator("#template-studio-back").click();
  await page.locator("#templates-button").click();
  await expect(page.locator(".template-card")).toContainText("فرم درخواست");
  await page.locator(".template-card [data-edit-draft]").click();
  await expect(page.locator("#template-name-fa")).toHaveValue("فرم درخواست");
  await expect(page.locator(".template-field-row")).toHaveCount(4);

  await page.locator("#template-publish").click();
  await expect(page.locator("#template-studio-notice")).toContainText("1.0.0");
  await page.locator("#template-fill").click();
  await expect(page.locator("#template-fill-form")).toBeVisible();
  await page.locator('[data-runtime-field="field_1"]').fill("مریم رضایی");
  await page.locator('[data-runtime-field^="field_"]').nth(1).fill("2026-12-25");
  await page.locator('[data-runtime-field^="field_"]').nth(2).selectOption("approved");
  await page.locator('[data-runtime-field^="field_"]').nth(3).selectOption(["email", "sms"]);
  await page.locator('#template-fill-form button[type="submit"]').click();
  await expect(page.locator(".template-runtime-card h1")).toContainText("سند با موفقیت ذخیره شد.");
});
