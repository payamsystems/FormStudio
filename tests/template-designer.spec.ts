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


test("authors nested repeatable groups and typed tables, then saves and records their values", async ({ page }) => {
  await page.goto("/");
  await page.locator("#first-workspace-name").fill("Nested template workspace");
  await page.locator("#first-workspace-form button[type=submit]").click();
  await page.locator("#templates-button").click();
  await page.locator("#template-new").click();

  await page.locator("#template-name-fa").fill("فرم اطلاعات اعضا");
  await page.locator("#template-name-en").fill("Member details");
  await page.locator('.template-field-row [data-label="fa-IR"]').fill("نام فرم‌ساز");
  await page.locator('.template-field-row [data-label="en-US"]').fill("Form owner");

  await page.locator("#template-add-field").click();
  let group = page.locator("#template-field-list > .template-field-row").nth(1);
  await group.locator("[data-field-type]").selectOption("group");
  group = page.locator("#template-field-list > .template-field-row").nth(1);
  await group.locator(':scope > .template-field-config > label > [data-label="fa-IR"]').fill("اعضای خانواده");
  await group.locator(':scope > .template-field-config > label > [data-label="en-US"]').fill("Family members");
  await group.locator("[data-repeatable]").check();
  await group.locator("[data-add-nested-field]").click();

  group = page.locator(".template-field-row").nth(1);
  const children = group.locator(":scope > .template-field-config > [data-nested-fields] > .template-field-row");
  await expect(children).toHaveCount(2);
  await children.nth(0).locator('[data-label="fa-IR"]').fill("سن");
  await children.nth(0).locator('[data-label="en-US"]').fill("Age");
  await children.nth(0).locator("[data-field-type]").selectOption("integer");
  await children.nth(0).locator("[data-required]").check();
  await children.nth(1).locator("[data-field-type]").selectOption("group");
  const locationGroup = children.nth(1);
  await locationGroup.locator(':scope > .template-field-config > label > [data-label="fa-IR"]').fill("اطلاعات سکونت");
  await locationGroup.locator(':scope > .template-field-config > label > [data-label="en-US"]').fill("Residence");
  await locationGroup.locator(".template-nested-fields [data-label='fa-IR']").fill("شهر");
  await locationGroup.locator(".template-nested-fields [data-label='en-US']").fill("City");

  await page.locator("#template-add-field").click();
  let table = page.locator("#template-field-list > .template-field-row").nth(2);
  await table.locator("[data-field-type]").selectOption("table");
  table = page.locator("#template-field-list > .template-field-row").nth(2);
  await table.locator(':scope > .template-field-config > label > [data-label="fa-IR"]').fill("اقلام");
  await table.locator(':scope > .template-field-config > label > [data-label="en-US"]').fill("Items");
  await table.locator("[data-table-columns]").fill("quantity|تعداد|Quantity|integer|required\nitem|شرح|Description|text|required");

  await page.locator("#template-save").click();
  await page.locator("#template-studio-back").click();
  await page.locator("#templates-button").click();
  await page.locator(".template-card [data-edit-draft]").click();
  await expect(page.locator("#template-field-list > .template-field-row").nth(1).locator(":scope > .template-field-config > [data-nested-fields] > .template-field-row")).toHaveCount(2);
  await expect(page.locator("#template-field-list > .template-field-row").nth(2).locator("[data-table-columns]")).toHaveValue("quantity|تعداد|Quantity|integer|required\nitem|شرح|Description|text|required");

  await page.locator("#template-publish").click();
  await page.locator("#template-fill").click();
  await page.locator('[data-runtime-field="field_1"]').fill("مریم رضایی");

  const groupRuntime = page.locator("[data-runtime-repeatable]");
  const firstEntry = groupRuntime.locator("[data-group-entry]").first();
  await firstEntry.locator("[data-runtime-field]").nth(0).fill("34");
  await firstEntry.locator("[data-runtime-field]").nth(1).fill("Hamburg");
  await groupRuntime.locator("[data-add-group]").click();
  const secondEntry = groupRuntime.locator("[data-group-entry]").nth(1);
  await secondEntry.locator("[data-runtime-field]").nth(0).fill("12");
  await secondEntry.locator("[data-runtime-field]").nth(1).fill("Berlin");

  const tableRuntime = page.locator("[data-runtime-table]");
  await tableRuntime.locator('[data-runtime-column="quantity"]').fill("2");
  await tableRuntime.locator('[data-runtime-column="item"]').fill("دفتر");
  await tableRuntime.locator("[data-add-table-row]").click();
  await tableRuntime.locator("[data-table-row]").nth(1).locator('[data-runtime-column="quantity"]').fill("5");
  await tableRuntime.locator("[data-table-row]").nth(1).locator('[data-runtime-column="item"]').fill("خودکار");

  await page.locator('#template-fill-form button[type="submit"]').click();
  await expect(page.locator(".template-runtime-card h1")).toContainText("سند با موفقیت ذخیره شد.");
});


test("authors conditional visibility and calculated fields, then evaluates them in the runtime", async ({ page }) => {
  await page.goto("/");
  await page.locator("#first-workspace-name").fill("Rules workspace");
  await page.locator("#first-workspace-form button[type=submit]").click();
  await page.locator("#templates-button").click();
  await page.locator("#template-new").click();
  await page.locator("#template-name-fa").fill("فرم محاسبات");
  await page.locator("#template-name-en").fill("Calculation form");

  const rows = page.locator("#template-field-list > .template-field-row");
  await rows.nth(0).locator('[data-label="fa-IR"]').fill("نوع مشتری");
  await rows.nth(0).locator('[data-label="en-US"]').fill("Customer type");
  await rows.nth(0).locator("[data-field-type]").selectOption("select");
  await rows.nth(0).locator("[data-choice-options]").fill("person|شخص|Person\ncompany|شرکت|Company");

  for (const [index, type, fa, en] of [
    [1, "text", "نام شرکت", "Company name"],
    [2, "integer", "تعداد", "Quantity"],
    [3, "decimal", "قیمت واحد", "Unit price"],
    [4, "decimal", "مبلغ کل", "Total"],
  ] as const) {
    await page.locator("#template-add-field").click();
    const row = rows.nth(index);
    await row.locator('[data-label="fa-IR"]').fill(fa);
    await row.locator('[data-label="en-US"]').fill(en);
    await row.locator("[data-field-type]").selectOption(type);
  }

  const ids = await rows.evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.fieldId!));
  const companyCondition = JSON.stringify({ op: "equals", fieldId: ids[0], value: "company" });
  await rows.nth(1).locator("[data-visible-when]").fill(companyCondition);
  await rows.nth(1).locator("[data-required-when]").fill(companyCondition);
  await rows.nth(4).locator("[data-calculation]").fill(JSON.stringify({
    op: "multiply",
    left: { op: "field", fieldId: ids[2] },
    right: { op: "field", fieldId: ids[3] },
  }));

  await page.locator("#template-save").click();
  await page.locator("#template-publish").click();
  await page.locator("#template-fill").click();
  await page.locator('[data-runtime-field="' + ids[0] + '"]').selectOption("person");
  await expect(page.locator('[data-runtime-scalar="' + ids[1] + '"]')).toBeHidden();
  await page.locator('[data-runtime-field="' + ids[2] + '"]').fill("4");
  await page.locator('[data-runtime-field="' + ids[3] + '"]').fill("2.5");
  await expect(page.locator('[data-runtime-field="' + ids[4] + '"]')).toHaveValue("10");
  await page.locator('#template-fill-form button[type="submit"]').click();
  await expect(page.locator(".template-runtime-card h1")).toContainText("سند با موفقیت ذخیره شد.");
});
