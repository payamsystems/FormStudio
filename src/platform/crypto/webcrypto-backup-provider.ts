import { argon2id } from "hash-wasm";
import type { Argon2idParameters, BackupEncryptionCryptoProvider } from "../../core/backup/encryption-types.ts";

export class WebCryptoBackupEncryptionProvider implements BackupEncryptionCryptoProvider {
  private readonly cryptoProvider: Crypto;

  constructor(cryptoProvider: Crypto = globalThis.crypto) {
    if (!cryptoProvider?.subtle || typeof cryptoProvider.getRandomValues !== "function") {
      throw new Error("A secure Web Crypto implementation is required for encrypted backups.");
    }
    this.cryptoProvider = cryptoProvider;
  }

  randomBytes(length: number): Uint8Array {
    if (!Number.isSafeInteger(length) || length < 1 || length > 65_536) {
      throw new RangeError("Cryptographic random byte length must be between 1 and 65536.");
    }
    return this.cryptoProvider.getRandomValues(new Uint8Array(length));
  }

  async deriveArgon2id(
    password: Uint8Array,
    salt: Uint8Array,
    parameters: Argon2idParameters,
  ): Promise<Uint8Array> {
    const derived = await argon2id({
      password,
      salt,
      memorySize: parameters.memoryKiB,
      iterations: parameters.iterations,
      parallelism: parameters.parallelism,
      hashLength: parameters.outputBytes,
      outputType: "binary",
    });
    if (!(derived instanceof Uint8Array)) throw new Error("Argon2id returned an unexpected output type.");
    return derived;
  }

  async encryptAesGcm(
    keyBytes: Uint8Array,
    nonce: Uint8Array,
    plaintext: Uint8Array,
    additionalData: Uint8Array,
  ): Promise<Uint8Array> {
    const key = await this.cryptoProvider.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"]);
    const encrypted = await this.cryptoProvider.subtle.encrypt(
      { name: "AES-GCM", iv: nonce, additionalData, tagLength: 128 },
      key,
      plaintext,
    );
    return new Uint8Array(encrypted);
  }

  async decryptAesGcm(
    keyBytes: Uint8Array,
    nonce: Uint8Array,
    ciphertext: Uint8Array,
    additionalData: Uint8Array,
  ): Promise<Uint8Array> {
    const key = await this.cryptoProvider.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"]);
    const decrypted = await this.cryptoProvider.subtle.decrypt(
      { name: "AES-GCM", iv: nonce, additionalData, tagLength: 128 },
      key,
      ciphertext,
    );
    return new Uint8Array(decrypted);
  }
}
