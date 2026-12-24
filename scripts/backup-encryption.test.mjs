import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJsonStringify } from "../src/core/backup/canonical-json.ts";
import {
  BackupDecryptionError,
  BackupEncryptionFormatError,
} from "../src/core/backup/errors.ts";
import {
  BACKUP_ARGON2ID_PARAMETERS,
  DEFAULT_BACKUP_ENCRYPTION_LIMITS,
  EncryptedBackupEnvelopeCodec,
  decodeBackupRecoveryKey,
  encodeBackupRecoveryKey,
} from "../src/core/backup/encrypted-envelope.ts";
import { WebCryptoBackupEncryptionProvider } from "../src/platform/crypto/webcrypto-backup-provider.ts";

const webcrypto = globalThis.crypto;

class FastTestCryptoProvider {
  randomBytes(length) {
    return webcrypto.getRandomValues(new Uint8Array(length));
  }

  async deriveArgon2id(password, salt, parameters) {
    const metadata = new TextEncoder().encode(JSON.stringify(parameters));
    const input = new Uint8Array(password.length + salt.length + metadata.length);
    input.set(password, 0);
    input.set(salt, password.length);
    input.set(metadata, password.length + salt.length);
    return new Uint8Array(await webcrypto.subtle.digest("SHA-256", input));
  }

  async encryptAesGcm(keyBytes, nonce, plaintext, additionalData) {
    const key = await webcrypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"]);
    return new Uint8Array(await webcrypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce, additionalData, tagLength: 128 },
      key,
      plaintext,
    ));
  }

  async decryptAesGcm(keyBytes, nonce, ciphertext, additionalData) {
    const key = await webcrypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"]);
    return new Uint8Array(await webcrypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce, additionalData, tagLength: 128 },
      key,
      ciphertext,
    ));
  }
}

function codec() {
  return new EncryptedBackupEnvelopeCodec(new FastTestCryptoProvider());
}

function headerOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(8, false);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + length)));
}

function replaceHeader(bytes, header) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const oldLength = view.getUint32(8, false);
  const headerBytes = new TextEncoder().encode(canonicalJsonStringify(header));
  const ciphertext = bytes.subarray(12 + oldLength);
  const result = new Uint8Array(12 + headerBytes.length + ciphertext.length);
  result.set(bytes.subarray(0, 8), 0);
  new DataView(result.buffer).setUint32(8, headerBytes.length, false);
  result.set(headerBytes, 12);
  result.set(ciphertext, 12 + headerBytes.length);
  return result;
}

const passphrase = "correct horse battery staple 2026";

test("Argon2id provider matches an independently generated v1.3 test vector", async () => {
  const provider = new WebCryptoBackupEncryptionProvider();
  const password = new TextEncoder().encode("FormStudio test passphrase");
  const salt = Uint8Array.from({ length: 16 }, (_, index) => index);
  const derived = await provider.deriveArgon2id(password, salt, BACKUP_ARGON2ID_PARAMETERS);
  assert.equal(
    Buffer.from(derived).toString("hex"),
    "e79ed86d1484503f619a7a57c73e974ce6e2dbed99ef3c9953ef0983db79a045",
  );
});

test("encrypts and decrypts with a real Argon2id + WebCrypto provider", async () => {
  const realCodec = new EncryptedBackupEnvelopeCodec(new WebCryptoBackupEncryptionProvider());
  const plaintext = new TextEncoder().encode("FormStudio encrypted backup: فارسی و English");
  const encrypted = await realCodec.encrypt(plaintext, passphrase);
  assert.ok(encrypted.recoveryKey?.startsWith("FSR1-"));
  assert.deepEqual(await realCodec.decrypt(encrypted.bytes, { type: "passphrase", value: passphrase }), plaintext);
  assert.deepEqual(await realCodec.decrypt(encrypted.bytes, { type: "recovery-key", value: encrypted.recoveryKey }), plaintext);
});

test("round-trips multiple authenticated chunks and preserves a recovery key", async () => {
  const backupCodec = codec();
  const plaintext = webcrypto.getRandomValues(new Uint8Array(1024 * 1024 + 37));
  const encrypted = await backupCodec.encrypt(plaintext, passphrase);
  assert.deepEqual(await backupCodec.decrypt(encrypted.bytes, { type: "passphrase", value: passphrase }), plaintext);
  assert.deepEqual(await backupCodec.decrypt(encrypted.bytes, { type: "recovery-key", value: encrypted.recoveryKey }), plaintext);
  assert.equal(headerOf(encrypted.bytes).chunkCount, 2);
});

test("recovery key is versioned, canonical and exactly 256 bits", () => {
  const key = Uint8Array.from({ length: 32 }, (_, index) => index);
  const encoded = encodeBackupRecoveryKey(key);
  assert.equal(encoded, `FSR1-${Buffer.from(key).toString("base64url")}`);
  assert.deepEqual(decodeBackupRecoveryKey(encoded), key);
  assert.throws(() => decodeBackupRecoveryKey("FSR1-short"), BackupEncryptionFormatError);
});

test("re-wraps the same data key and ciphertext with a new passphrase and recovery key", async () => {
  const backupCodec = codec();
  const plaintext = new TextEncoder().encode("workspace snapshot bytes");
  const original = await backupCodec.encrypt(plaintext, passphrase);
  const oldHeader = headerOf(original.bytes);
  const oldCiphertext = original.bytes.slice(12 + new DataView(original.bytes.buffer).getUint32(8, false));

  const rotated = await backupCodec.rewrap(
    original.bytes,
    { type: "recovery-key", value: original.recoveryKey },
    "a completely new passphrase 2026",
  );
  const newHeader = headerOf(rotated.bytes);
  const newCiphertext = rotated.bytes.slice(12 + new DataView(rotated.bytes.buffer).getUint32(8, false));
  assert.deepEqual(newCiphertext, oldCiphertext);
  assert.notDeepEqual(newHeader.keySlots, oldHeader.keySlots);
  await assert.rejects(
    backupCodec.decrypt(rotated.bytes, { type: "passphrase", value: passphrase }),
    BackupDecryptionError,
  );
  assert.deepEqual(
    await backupCodec.decrypt(rotated.bytes, { type: "passphrase", value: "a completely new passphrase 2026" }),
    plaintext,
  );
  assert.deepEqual(
    await backupCodec.decrypt(rotated.bytes, { type: "recovery-key", value: rotated.recoveryKey }),
    plaintext,
  );
});

test("rejects incorrect credentials and modified authenticated ciphertext", async () => {
  const backupCodec = codec();
  const encrypted = await backupCodec.encrypt(new Uint8Array([1, 2, 3, 4]), passphrase);
  await assert.rejects(
    backupCodec.decrypt(encrypted.bytes, { type: "passphrase", value: "wrong passphrase value 123" }),
    BackupDecryptionError,
  );
  const damaged = encrypted.bytes.slice();
  damaged[damaged.length - 1] ^= 0x01;
  await assert.rejects(
    backupCodec.decrypt(damaged, { type: "recovery-key", value: encrypted.recoveryKey }),
    BackupDecryptionError,
  );
});

test("rejects attacker-controlled KDF parameters before running Argon2id", async () => {
  const backupCodec = codec();
  const encrypted = await backupCodec.encrypt(new Uint8Array([9, 8, 7]), passphrase);
  const header = headerOf(encrypted.bytes);
  header.keySlots[0].memoryKiB = 65_536;
  const malformed = replaceHeader(encrypted.bytes, header);
  await assert.rejects(
    backupCodec.decrypt(malformed, { type: "passphrase", value: passphrase }),
    BackupEncryptionFormatError,
  );
});

test("requires a long passphrase and can omit the recovery slot explicitly", async () => {
  const backupCodec = codec();
  await assert.rejects(backupCodec.encrypt(new Uint8Array([1]), "short"), BackupEncryptionFormatError);
  const encrypted = await backupCodec.encrypt(new Uint8Array([1, 2]), passphrase, { includeRecoveryKey: false });
  assert.equal(headerOf(encrypted.bytes).keySlots.length, 1);
  assert.equal(encrypted.recoveryKey, undefined);
  assert.deepEqual(await backupCodec.decrypt(encrypted.bytes, { type: "passphrase", value: passphrase }), new Uint8Array([1, 2]));
});
