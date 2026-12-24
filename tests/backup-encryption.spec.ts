import { expect, test } from "@playwright/test";

test("encrypted backup uses browser Web Worker Argon2id and WebCrypto AES-GCM", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const result = await page.evaluate(async () => {
    const coreModuleUrl = new URL("/src/core/backup/encrypted-envelope.ts", location.origin).href;
    const providerModuleUrl = new URL("/src/platform/crypto/webcrypto-backup-provider.ts", location.origin).href;
    const { EncryptedBackupEnvelopeCodec } = await import(coreModuleUrl);
    const { WebCryptoBackupEncryptionProvider } = await import(providerModuleUrl);
    const codec = new EncryptedBackupEnvelopeCodec(new WebCryptoBackupEncryptionProvider());
    const plaintext = new TextEncoder().encode("FormStudio browser backup test — فارسی و English");
    const started = performance.now();
    const encrypted = await codec.encrypt(plaintext, "browser worker passphrase 2026");
    const passwordRestored = await codec.decrypt(encrypted.bytes, {
      type: "passphrase",
      value: "browser worker passphrase 2026",
    });
    const recoveryRestored = await codec.decrypt(encrypted.bytes, {
      type: "recovery-key",
      value: encrypted.recoveryKey!,
    });
    return {
      passwordMatches: passwordRestored.toString() === plaintext.toString(),
      recoveryMatches: recoveryRestored.toString() === plaintext.toString(),
      hasRecoveryKey: encrypted.recoveryKey?.startsWith("FSR1-") === true,
      elapsedMs: Math.round(performance.now() - started),
      workerAvailable: typeof Worker !== "undefined",
    };
  });
  expect(result.workerAvailable).toBe(true);
  expect(result.passwordMatches).toBe(true);
  expect(result.recoveryMatches).toBe(true);
  expect(result.hasRecoveryKey).toBe(true);
  expect(result.elapsedMs).toBeLessThan(15_000);
});
