import Ajv2020 from "ajv/dist/2020.js";
import type { AnySchema } from "ajv";
import schema from "../../../schemas/backup-encryption-envelope/1.0.0.schema.json" with { type: "json" };
import { canonicalJsonStringify } from "./canonical-json.ts";
import { BackupDecryptionError, BackupEncryptionFormatError, BackupLimitExceededError } from "./errors.ts";
import type {
  Argon2idParameters,
  BackupEncryptionCryptoProvider,
  BackupEncryptionLimits,
  BackupUnlockCredential,
  EncryptedBackupResult,
  BackupEncryptionOptions,
} from "./encryption-types.ts";

const MAGIC_TEXT = "FSBENC01";
const MAGIC = new TextEncoder().encode(MAGIC_TEXT);
const FORMAT_VERSION = "1.0.0";
const CIPHER = "AES-256-GCM";
const CHUNK_SIZE = 1_048_576 as const;
const TAG_BYTES = 16;
const DEK_BYTES = 32;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const NONCE_PREFIX_BYTES = 8;
const RECOVERY_PREFIX = "FSR1-";
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export const BACKUP_ARGON2ID_PARAMETERS: Argon2idParameters = Object.freeze({
  memoryKiB: 19_456,
  iterations: 2,
  parallelism: 1,
  outputBytes: 32,
});

export const DEFAULT_BACKUP_ENCRYPTION_LIMITS: BackupEncryptionLimits = Object.freeze({
  maxEnvelopeBytes: 301 * 1024 * 1024,
  maxPlaintextBytes: 300 * 1024 * 1024,
  maxHeaderBytes: 64 * 1024,
  chunkSizeBytes: CHUNK_SIZE,
});

interface PasswordKeySlot {
  readonly kind: "password";
  readonly kdf: "Argon2id-v1.3";
  readonly memoryKiB: number;
  readonly iterations: number;
  readonly parallelism: number;
  readonly salt: string;
  readonly nonce: string;
  readonly wrappedKey: string;
}

interface RecoveryKeySlot {
  readonly kind: "recovery-key";
  readonly nonce: string;
  readonly wrappedKey: string;
}

type BackupKeySlot = PasswordKeySlot | RecoveryKeySlot;

interface EnvelopeHeader {
  readonly formatVersion: "1.0.0";
  readonly cipher: "AES-256-GCM";
  readonly chunkSizeBytes: 1_048_576;
  readonly plaintextSizeBytes: number;
  readonly chunkCount: number;
  readonly noncePrefix: string;
  readonly keySlots: readonly BackupKeySlot[];
}

interface ParsedEnvelope {
  readonly header: EnvelopeHeader;
  readonly headerBytes: Uint8Array;
  readonly ciphertextOffset: number;
}

const validateHeader = new Ajv2020({ allErrors: true, strict: true }).compile(schema as AnySchema);

function fail(message: string): never {
  throw new BackupEncryptionFormatError(message);
}

function concatBytes(...values: readonly Uint8Array[]): Uint8Array {
  const length = values.reduce((sum, value) => sum + value.byteLength, 0);
  const result = new Uint8Array(length);
  let offset = 0;
  for (const value of values) {
    result.set(value, offset);
    offset += value.byteLength;
  }
  return result;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary).replace(/\+/gu, "-").replace(/\//gu, "_").replace(/=+$/gu, "");
}

function decodeBase64Url(value: string, expectedBytes: number, label: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/u.test(value)) fail(`${label} is not valid base64url.`);
  const normalized = value.replace(/-/gu, "+").replace(/_/gu, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    return fail(`${label} is not valid base64url.`);
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (bytes.byteLength !== expectedBytes) fail(`${label} has an invalid byte length.`);
  if (encodeBase64Url(bytes) !== value) fail(`${label} is not canonically encoded.`);
  return bytes;
}

export function encodeBackupRecoveryKey(bytes: Uint8Array): string {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== DEK_BYTES) {
    throw new BackupEncryptionFormatError("A recovery key must contain exactly 32 random bytes.");
  }
  return RECOVERY_PREFIX + encodeBase64Url(bytes);
}

export function decodeBackupRecoveryKey(value: string): Uint8Array {
  if (typeof value !== "string" || !value.startsWith(RECOVERY_PREFIX)) {
    fail("Recovery key format is not recognized.");
  }
  return decodeBase64Url(value.slice(RECOVERY_PREFIX.length), DEK_BYTES, "Recovery key");
}

function normalizePassphrase(value: string): Uint8Array {
  if (typeof value !== "string") fail("Passphrase must be text.");
  const normalized = value.normalize("NFC");
  const bytes = encoder.encode(normalized);
  if ([...normalized].length < 12) {
    fail("Passphrase must contain at least 12 Unicode characters. A longer multi-word passphrase is recommended.");
  }
  if (bytes.byteLength > 1024) fail("Passphrase exceeds the 1024-byte limit.");
  return bytes;
}

function randomBytes(crypto: BackupEncryptionCryptoProvider, length: number): Uint8Array {
  const bytes = crypto.randomBytes(length);
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== length) {
    throw new BackupEncryptionFormatError("Cryptographic random source returned an invalid byte sequence.");
  }
  return bytes;
}

function uint32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, false);
  return bytes;
}

function chunkNonce(prefix: Uint8Array, index: number): Uint8Array {
  if (prefix.byteLength !== NONCE_PREFIX_BYTES || index < 0 || index > 0xffff_ffff) {
    throw new BackupEncryptionFormatError("Backup chunk nonce parameters are invalid.");
  }
  return concatBytes(prefix, uint32(index));
}

function chunkAdditionalData(header: EnvelopeHeader, index: number, chunkLength: number): Uint8Array {
  const base = encoder.encode(canonicalJsonStringify({
    magic: MAGIC_TEXT,
    formatVersion: header.formatVersion,
    cipher: header.cipher,
    chunkSizeBytes: header.chunkSizeBytes,
    plaintextSizeBytes: header.plaintextSizeBytes,
    chunkCount: header.chunkCount,
    noncePrefix: header.noncePrefix,
  }));
  return concatBytes(base, uint32(index), uint32(chunkLength));
}

function slotAdditionalData(slot: BackupKeySlot): Uint8Array {
  if (slot.kind === "password") {
    return encoder.encode(canonicalJsonStringify({
      magic: MAGIC_TEXT,
      formatVersion: FORMAT_VERSION,
      kind: slot.kind,
      kdf: slot.kdf,
      memoryKiB: slot.memoryKiB,
      iterations: slot.iterations,
      parallelism: slot.parallelism,
      salt: slot.salt,
      nonce: slot.nonce,
    }));
  }
  return encoder.encode(canonicalJsonStringify({
    magic: MAGIC_TEXT,
    formatVersion: FORMAT_VERSION,
    kind: slot.kind,
    nonce: slot.nonce,
  }));
}

function validateLimits(limits: BackupEncryptionLimits): void {
  if (
    !Number.isSafeInteger(limits.maxEnvelopeBytes) || limits.maxEnvelopeBytes <= 0 ||
    !Number.isSafeInteger(limits.maxPlaintextBytes) || limits.maxPlaintextBytes <= 0 ||
    !Number.isSafeInteger(limits.maxHeaderBytes) || limits.maxHeaderBytes <= 0 ||
    limits.chunkSizeBytes !== CHUNK_SIZE
  ) {
    throw new BackupEncryptionFormatError("Backup encryption limits are invalid or incompatible with envelope 1.0.0.");
  }
  if (limits.maxPlaintextBytes > 300 * 1024 * 1024) {
    throw new BackupEncryptionFormatError("Envelope 1.0.0 does not permit plaintext limits above 300 MiB.");
  }
}

function parseEnvelope(bytes: Uint8Array, limits: BackupEncryptionLimits): ParsedEnvelope {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < MAGIC.byteLength + 4) {
    fail("Encrypted backup envelope is truncated.");
  }
  if (bytes.byteLength > limits.maxEnvelopeBytes) {
    throw new BackupLimitExceededError("Encrypted backup exceeds the configured envelope-size limit.");
  }
  if (MAGIC.some((byte, index) => bytes[index] !== byte)) fail("Encrypted backup magic header is not recognized.");

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLength = view.getUint32(MAGIC.byteLength, false);
  if (headerLength < 2 || headerLength > limits.maxHeaderBytes) {
    throw new BackupLimitExceededError("Encrypted backup header size is outside the configured limit.");
  }
  const ciphertextOffset = MAGIC.byteLength + 4 + headerLength;
  if (ciphertextOffset > bytes.byteLength) fail("Encrypted backup header is truncated.");

  const headerBytes = bytes.slice(MAGIC.byteLength + 4, ciphertextOffset);
  let headerText: string;
  let parsed: unknown;
  try {
    headerText = decoder.decode(headerBytes);
    parsed = JSON.parse(headerText);
  } catch {
    return fail("Encrypted backup header is not valid UTF-8 JSON.");
  }
  if (!validateHeader(parsed)) fail("Encrypted backup header does not match the supported 1.0.0 schema.");
  if (canonicalJsonStringify(parsed) !== headerText) fail("Encrypted backup header is not canonically serialized.");

  const header = parsed as EnvelopeHeader;
  if (header.plaintextSizeBytes > limits.maxPlaintextBytes) {
    throw new BackupLimitExceededError("Encrypted backup plaintext exceeds the configured size limit.");
  }
  if (header.chunkSizeBytes !== limits.chunkSizeBytes) fail("Encrypted backup chunk size is not supported.");
  const expectedChunks = Math.ceil(header.plaintextSizeBytes / header.chunkSizeBytes);
  if (header.chunkCount !== expectedChunks) fail("Encrypted backup chunk count does not match its plaintext size.");

  const contentNoncePrefix = decodeBase64Url(header.noncePrefix, NONCE_PREFIX_BYTES, "Content nonce prefix");
  contentNoncePrefix.fill(0);
  const kinds = new Set(header.keySlots.map((slot) => slot.kind));
  if (!kinds.has("password") || kinds.size !== header.keySlots.length) {
    fail("Encrypted backup must contain exactly one password slot and at most one recovery slot.");
  }
  for (const slot of header.keySlots) {
    decodeBase64Url(slot.nonce, NONCE_BYTES, "Key-slot nonce");
    decodeBase64Url(slot.wrappedKey, DEK_BYTES + TAG_BYTES, "Wrapped data key");
    if (slot.kind === "password") decodeBase64Url(slot.salt, SALT_BYTES, "Password salt");
  }

  const expectedCiphertextBytes = header.plaintextSizeBytes + (header.chunkCount * TAG_BYTES);
  if (bytes.byteLength - ciphertextOffset !== expectedCiphertextBytes) {
    fail("Encrypted backup ciphertext length does not match the authenticated chunk layout.");
  }
  return { header, headerBytes, ciphertextOffset };
}

function assembleEnvelope(header: EnvelopeHeader, ciphertext: Uint8Array, limits: BackupEncryptionLimits): Uint8Array {
  const headerBytes = encoder.encode(canonicalJsonStringify(header));
  if (headerBytes.byteLength > limits.maxHeaderBytes) {
    throw new BackupLimitExceededError("Encrypted backup header exceeds the configured size limit.");
  }
  const result = new Uint8Array(MAGIC.byteLength + 4 + headerBytes.byteLength + ciphertext.byteLength);
  if (result.byteLength > limits.maxEnvelopeBytes) {
    throw new BackupLimitExceededError("Encrypted backup exceeds the configured envelope-size limit.");
  }
  result.set(MAGIC, 0);
  new DataView(result.buffer).setUint32(MAGIC.byteLength, headerBytes.byteLength, false);
  result.set(headerBytes, MAGIC.byteLength + 4);
  result.set(ciphertext, MAGIC.byteLength + 4 + headerBytes.byteLength);
  return result;
}

export class EncryptedBackupEnvelopeCodec {
  private readonly crypto: BackupEncryptionCryptoProvider;
  private readonly limits: BackupEncryptionLimits;

  constructor(crypto: BackupEncryptionCryptoProvider, limits: BackupEncryptionLimits = DEFAULT_BACKUP_ENCRYPTION_LIMITS) {
    validateLimits(limits);
    this.crypto = crypto;
    this.limits = limits;
  }

  async encrypt(
    plaintext: Uint8Array,
    passphrase: string,
    options: BackupEncryptionOptions = {},
  ): Promise<EncryptedBackupResult> {
    if (!(plaintext instanceof Uint8Array) || plaintext.byteLength === 0) fail("Backup plaintext must be a non-empty byte array.");
    if (plaintext.byteLength > this.limits.maxPlaintextBytes) {
      throw new BackupLimitExceededError("Backup plaintext exceeds the configured size limit.");
    }

    const passwordBytes = normalizePassphrase(passphrase);
    const dataKey = randomBytes(this.crypto, DEK_BYTES);
    const noncePrefix = randomBytes(this.crypto, NONCE_PREFIX_BYTES);
    let recoveryBytes: Uint8Array | undefined;
    try {
      const keySlots = await this.createKeySlots(dataKey, passwordBytes, options.includeRecoveryKey !== false, (value) => {
        recoveryBytes = value;
      });
      const chunkCount = Math.ceil(plaintext.byteLength / CHUNK_SIZE);
      const header: EnvelopeHeader = {
        formatVersion: FORMAT_VERSION,
        cipher: CIPHER,
        chunkSizeBytes: CHUNK_SIZE,
        plaintextSizeBytes: plaintext.byteLength,
        chunkCount,
        noncePrefix: encodeBase64Url(noncePrefix),
        keySlots,
      };
      const headerBytes = encoder.encode(canonicalJsonStringify(header));
      if (headerBytes.byteLength > this.limits.maxHeaderBytes) {
        throw new BackupLimitExceededError("Encrypted backup header exceeds the configured size limit.");
      }
      const ciphertextBytes = plaintext.byteLength + (chunkCount * TAG_BYTES);
      const totalBytes = MAGIC.byteLength + 4 + headerBytes.byteLength + ciphertextBytes;
      if (totalBytes > this.limits.maxEnvelopeBytes) {
        throw new BackupLimitExceededError("Encrypted backup exceeds the configured envelope-size limit.");
      }
      const output = new Uint8Array(totalBytes);
      output.set(MAGIC, 0);
      new DataView(output.buffer).setUint32(MAGIC.byteLength, headerBytes.byteLength, false);
      output.set(headerBytes, MAGIC.byteLength + 4);

      let sourceOffset = 0;
      let targetOffset = MAGIC.byteLength + 4 + headerBytes.byteLength;
      for (let index = 0; index < chunkCount; index += 1) {
        const chunkLength = Math.min(CHUNK_SIZE, plaintext.byteLength - sourceOffset);
        const chunk = plaintext.subarray(sourceOffset, sourceOffset + chunkLength);
        const encrypted = await this.crypto.encryptAesGcm(
          dataKey,
          chunkNonce(noncePrefix, index),
          chunk,
          chunkAdditionalData(header, index, chunkLength),
        );
        if (encrypted.byteLength !== chunkLength + TAG_BYTES) {
          throw new BackupEncryptionFormatError("AES-GCM provider returned an invalid ciphertext length.");
        }
        output.set(encrypted, targetOffset);
        encrypted.fill(0);
        sourceOffset += chunkLength;
        targetOffset += chunkLength + TAG_BYTES;
      }

      return {
        bytes: output,
        ...(recoveryBytes === undefined ? {} : { recoveryKey: encodeBackupRecoveryKey(recoveryBytes) }),
      };
    } finally {
      passwordBytes.fill(0);
      dataKey.fill(0);
      noncePrefix.fill(0);
      recoveryBytes?.fill(0);
    }
  }

  async decrypt(bytes: Uint8Array, credential: BackupUnlockCredential): Promise<Uint8Array> {
    const parsed = parseEnvelope(bytes, this.limits);
    const dataKey = await this.unwrapDataKey(parsed.header, credential);
    const output = new Uint8Array(parsed.header.plaintextSizeBytes);
    try {
      const noncePrefix = decodeBase64Url(parsed.header.noncePrefix, NONCE_PREFIX_BYTES, "Content nonce prefix");
      let sourceOffset = parsed.ciphertextOffset;
      let targetOffset = 0;
      try {
      for (let index = 0; index < parsed.header.chunkCount; index += 1) {
        const chunkLength = Math.min(CHUNK_SIZE, output.byteLength - targetOffset);
        const cipherLength = chunkLength + TAG_BYTES;
        const cipherChunk = bytes.subarray(sourceOffset, sourceOffset + cipherLength);
        const plainChunk = await this.crypto.decryptAesGcm(
          dataKey,
          chunkNonce(noncePrefix, index),
          cipherChunk,
          chunkAdditionalData(parsed.header, index, chunkLength),
        );
        if (plainChunk.byteLength !== chunkLength) {
          plainChunk.fill(0);
          throw new BackupDecryptionError();
        }
        output.set(plainChunk, targetOffset);
        plainChunk.fill(0);
        sourceOffset += cipherLength;
        targetOffset += chunkLength;
      }
      } finally {
        noncePrefix.fill(0);
      }
      return output;
    } catch {
      output.fill(0);
      throw new BackupDecryptionError();
    } finally {
      dataKey.fill(0);
    }
  }

  async rewrap(
    bytes: Uint8Array,
    credential: BackupUnlockCredential,
    newPassphrase: string,
    options: BackupEncryptionOptions = {},
  ): Promise<EncryptedBackupResult> {
    const parsed = parseEnvelope(bytes, this.limits);
    const dataKey = await this.unwrapDataKey(parsed.header, credential);
    let passwordBytes: Uint8Array | undefined;
    try {
      passwordBytes = normalizePassphrase(newPassphrase);
      try {
        await this.verifyCiphertext(parsed, bytes, dataKey);
      } catch {
        throw new BackupDecryptionError();
      }
      let recoveryBytes: Uint8Array | undefined;
      try {
        const keySlots = await this.createKeySlots(dataKey, passwordBytes, options.includeRecoveryKey !== false, (value) => {
          recoveryBytes = value;
        });
        const nextHeader: EnvelopeHeader = { ...parsed.header, keySlots };
        const ciphertext = bytes.slice(parsed.ciphertextOffset);
        const result = assembleEnvelope(nextHeader, ciphertext, this.limits);
        const recoveryKey = recoveryBytes === undefined ? undefined : encodeBackupRecoveryKey(recoveryBytes);
        return { bytes: result, ...(recoveryKey === undefined ? {} : { recoveryKey }) };
      } finally {
        recoveryBytes?.fill(0);
      }
    } finally {
      dataKey.fill(0);
      passwordBytes?.fill(0);
    }
  }

  private async createKeySlots(
    dataKey: Uint8Array,
    passwordBytes: Uint8Array,
    includeRecoveryKey: boolean,
    onRecoveryKey: (value: Uint8Array) => void,
  ): Promise<BackupKeySlot[]> {
    const salt = randomBytes(this.crypto, SALT_BYTES);
    const nonce = randomBytes(this.crypto, NONCE_BYTES);
    const parameters = BACKUP_ARGON2ID_PARAMETERS;
    let passwordKey: Uint8Array | undefined;
    let wrappedPasswordKey: Uint8Array | undefined;
    try {
      passwordKey = await this.crypto.deriveArgon2id(passwordBytes, salt, parameters);
      if (passwordKey.byteLength !== DEK_BYTES) {
        throw new BackupEncryptionFormatError("Argon2id provider returned an invalid key length.");
      }
      const passwordSlotBase = {
        kind: "password" as const,
        kdf: "Argon2id-v1.3" as const,
        memoryKiB: parameters.memoryKiB,
        iterations: parameters.iterations,
        parallelism: parameters.parallelism,
        salt: encodeBase64Url(salt),
        nonce: encodeBase64Url(nonce),
        wrappedKey: "",
      };
      wrappedPasswordKey = await this.crypto.encryptAesGcm(
        passwordKey,
        nonce,
        dataKey,
        slotAdditionalData(passwordSlotBase),
      );
      if (wrappedPasswordKey.byteLength !== DEK_BYTES + TAG_BYTES) {
        throw new BackupEncryptionFormatError("AES-GCM provider returned an invalid wrapped-key length.");
      }
      const passwordSlot: PasswordKeySlot = {
        ...passwordSlotBase,
        wrappedKey: encodeBase64Url(wrappedPasswordKey),
      };
      const slots: BackupKeySlot[] = [passwordSlot];
    if (includeRecoveryKey) {
      const recoveryKey = randomBytes(this.crypto, DEK_BYTES);
      const recoveryNonce = randomBytes(this.crypto, NONCE_BYTES);
      try {
        const recoveryNonceText = encodeBase64Url(recoveryNonce);
        const wrappedRecoveryKey = await this.crypto.encryptAesGcm(
          recoveryKey,
          recoveryNonce,
          dataKey,
          slotAdditionalData({ kind: "recovery-key", nonce: recoveryNonceText, wrappedKey: "" }),
        );
        if (wrappedRecoveryKey.byteLength !== DEK_BYTES + TAG_BYTES) {
          throw new BackupEncryptionFormatError("AES-GCM provider returned an invalid recovery-key slot length.");
        }
        slots.push({ kind: "recovery-key", nonce: recoveryNonceText, wrappedKey: encodeBase64Url(wrappedRecoveryKey) });
        wrappedRecoveryKey.fill(0);
        onRecoveryKey(recoveryKey.slice());
      } finally {
        recoveryKey.fill(0);
        recoveryNonce.fill(0);
      }
    }
    return slots;
    } finally {
      passwordKey?.fill(0);
      wrappedPasswordKey?.fill(0);
      salt.fill(0);
      nonce.fill(0);
    }
  }

  private async unwrapDataKey(header: EnvelopeHeader, credential: BackupUnlockCredential): Promise<Uint8Array> {
    const slotKind = credential.type === "passphrase" ? "password" : "recovery-key";
    const slot = header.keySlots.find((value) => value.kind === slotKind);
    if (!slot) throw new BackupDecryptionError();

    let wrappingKey: Uint8Array;
    try {
      if (credential.type === "passphrase" && slot.kind === "password") {
        const passwordBytes = normalizePassphrase(credential.value);
        const salt = decodeBase64Url(slot.salt, SALT_BYTES, "Password salt");
        try {
          wrappingKey = await this.crypto.deriveArgon2id(passwordBytes, salt, BACKUP_ARGON2ID_PARAMETERS);
        } finally {
          passwordBytes.fill(0);
          salt.fill(0);
        }
      } else if (credential.type === "recovery-key" && slot.kind === "recovery-key") {
        wrappingKey = decodeBackupRecoveryKey(credential.value);
      } else {
        throw new BackupDecryptionError();
      }
    } catch {
      throw new BackupDecryptionError();
    }

    let nonce: Uint8Array | undefined;
    let wrapped: Uint8Array | undefined;
    try {
      nonce = decodeBase64Url(slot.nonce, NONCE_BYTES, "Key-slot nonce");
      wrapped = decodeBase64Url(slot.wrappedKey, DEK_BYTES + TAG_BYTES, "Wrapped data key");
      const dataKey = await this.crypto.decryptAesGcm(wrappingKey, nonce, wrapped, slotAdditionalData(slot));
      if (dataKey.byteLength !== DEK_BYTES) {
        dataKey.fill(0);
        throw new BackupDecryptionError();
      }
      return dataKey;
    } catch {
      throw new BackupDecryptionError();
    } finally {
      nonce?.fill(0);
      wrapped?.fill(0);
      wrappingKey.fill(0);
    }
  }

  private async verifyCiphertext(parsed: ParsedEnvelope, bytes: Uint8Array, dataKey: Uint8Array): Promise<void> {
    const noncePrefix = decodeBase64Url(parsed.header.noncePrefix, NONCE_PREFIX_BYTES, "Content nonce prefix");
    try {
      let sourceOffset = parsed.ciphertextOffset;
      let plainOffset = 0;
      for (let index = 0; index < parsed.header.chunkCount; index += 1) {
        const chunkLength = Math.min(CHUNK_SIZE, parsed.header.plaintextSizeBytes - plainOffset);
        const cipherLength = chunkLength + TAG_BYTES;
        const chunk = await this.crypto.decryptAesGcm(
          dataKey,
          chunkNonce(noncePrefix, index),
          bytes.subarray(sourceOffset, sourceOffset + cipherLength),
          chunkAdditionalData(parsed.header, index, chunkLength),
        );
        if (chunk.byteLength !== chunkLength) {
          chunk.fill(0);
          throw new BackupDecryptionError();
        }
        chunk.fill(0);
        sourceOffset += cipherLength;
        plainOffset += chunkLength;
      }
    } finally {
      noncePrefix.fill(0);
    }
  }
}

export function isEncryptedBackupEnvelope(bytes: Uint8Array): boolean {
  return bytes instanceof Uint8Array
    && bytes.byteLength >= MAGIC.byteLength
    && MAGIC.every((byte, index) => bytes[index] === byte);
}
