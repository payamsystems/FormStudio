import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("encrypted backup UI requires separate recovery-key acknowledgement and restores into a new workspace", async ({ page }) => {
  await page.goto("/");
  await page.locator("#first-workspace-name").fill("Backup UI workspace");
  await page.locator("#first-workspace-form button[type=submit]").click();
  await expect(page.locator("#invoice-form")).toBeVisible();

  await page.locator('input[name="invoiceNumber"]').fill("BACKUP-UI-001");
  await page.locator('input[name="issueDate"]').fill("2026-12-24");
  await page.locator('input[name="customerName"]').fill("شرکت بازیابی");
  await page.locator('.line-item-row [data-field="description"]').fill("خدمت آزمایشی");
  await page.locator('.line-item-row [data-field="quantity"]').fill("1");
  await page.locator('.line-item-row [data-field="unitPrice"]').fill("50");
  await page.getByTestId("save-invoice").click();
  await expect(page.locator("#record-list")).toContainText("BACKUP-UI-001");

  await page.locator("#backup-button").click();
  await page.locator("#backup-passphrase").fill("a strong backup passphrase 2026");
  await page.locator("#backup-passphrase-confirm").fill("a strong backup passphrase 2026");
  await page.locator("#export-encrypted").click();
  await expect(page.locator("#recovery-key-panel")).toBeVisible();
  const recoveryKey = await page.locator("#recovery-key-value").textContent();
  expect(recoveryKey).toMatch(/^FSR1-/u);
  await expect(page.locator("#download-encrypted-backup")).toBeDisabled();

  const keyDownloadPromise = page.waitForEvent("download");
  await page.locator("#download-recovery-key").click();
  const keyDownload = await keyDownloadPromise;
  expect(keyDownload.suggestedFilename()).toContain("recovery-key.txt");

  await page.locator("#recovery-key-saved").check();
  await expect(page.locator("#download-encrypted-backup")).toBeEnabled();
  const backupDownloadPromise = page.waitForEvent("download");
  await page.locator("#download-encrypted-backup").click();
  const backupDownload = await backupDownloadPromise;
  expect(backupDownload.suggestedFilename()).toMatch(/\.fsb$/u);
  const backupPath = await backupDownload.path();
  expect(backupPath).not.toBeNull();
  const backupBytes = new Uint8Array(await readFile(backupPath!));
  expect(Buffer.from(backupBytes.subarray(0, 8)).toString("ascii")).toBe("FSBENC01");
  await page.locator("#backup-dialog-close").click();

  await page.locator("#backup-button").click();
  await page.locator("#restore-file").setInputFiles({
    name: "workspace-backup.fsb",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(backupBytes),
  });
  await expect(page.locator("#restore-credentials")).toBeVisible();
  await page.locator("#restore-credential-value").fill("wrong backup passphrase 2026");
  await page.locator("#prepare-restore").click();
  await expect(page.locator("#backup-status[data-state=error]")).toBeVisible();
  await expect(page.locator("#restore-preview")).toBeHidden();

  await page.locator("#restore-credential-type").selectOption("recovery-key");
  await page.locator("#restore-credential-value").fill(recoveryKey!);
  await page.locator("#prepare-restore").click();
  await expect(page.locator("#restore-preview")).toBeVisible();
  await expect(page.locator("#restore-summary")).toContainText("Backup UI workspace");
  await expect(page.locator("#restore-summary")).toContainText("فاکتورها / اسناد");
  await page.locator("#restore-confirm").click();

  await expect(page.locator("#record-list")).toContainText("BACKUP-UI-001");
  await expect(page.locator("#workspace-select option")).toHaveCount(2);
  await expect(page.locator("#app-notice")).toContainText("فضای کاری با موفقیت بازیابی شد.");

  await page.locator("#backup-button").click();
  await expect(page.locator("#export-plaintext")).toBeDisabled();
  await page.locator("#plaintext-export-ack").check();
  await expect(page.locator("#export-plaintext")).toBeEnabled();
  const plaintextDownloadPromise = page.waitForEvent("download");
  await page.locator("#export-plaintext").click();
  const plaintextDownload = await plaintextDownloadPromise;
  expect(plaintextDownload.suggestedFilename()).toMatch(/\.zip$/u);
});
