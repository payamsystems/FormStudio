import type { Argon2idParameters, BackupEncryptionCryptoProvider } from "../../core/backup/encryption-types.ts";

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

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
    if (typeof Worker !== "undefined") {
      return this.deriveInWorker(password, salt, parameters);
    }
    const { argon2id } = await import("hash-wasm");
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

  private deriveInWorker(
    password: Uint8Array,
    salt: Uint8Array,
    parameters: Argon2idParameters,
  ): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL("./argon2id.worker.ts", import.meta.url), { type: "module" });
      const passwordCopy = new Uint8Array(password);
      const saltCopy = new Uint8Array(salt);
      worker.onmessage = (event: MessageEvent<{ readonly key?: ArrayBuffer; readonly error?: string }>) => {
        worker.terminate();
        if (event.data.error || !event.data.key) {
          reject(new Error(event.data.error ?? "Argon2id worker returned no key."));
          return;
        }
        resolve(new Uint8Array(event.data.key));
      };
      worker.onerror = () => {
        worker.terminate();
        reject(new Error("Argon2id worker failed."));
      };
      try {
        worker.postMessage(
          { password: passwordCopy.buffer, salt: saltCopy.buffer, parameters },
          [passwordCopy.buffer, saltCopy.buffer],
        );
      } catch (error) {
        worker.terminate();
        reject(error);
      }
    });
  }

  async encryptAesGcm(
    keyBytes: Uint8Array,
    nonce: Uint8Array,
    plaintext: Uint8Array,
    additionalData: Uint8Array,
  ): Promise<Uint8Array> {
    const key = await this.cryptoProvider.subtle.importKey("raw", toArrayBuffer(keyBytes), { name: "AES-GCM" }, false, ["encrypt"]);
    const encrypted = await this.cryptoProvider.subtle.encrypt(
      { name: "AES-GCM", iv: toArrayBuffer(nonce), additionalData: toArrayBuffer(additionalData), tagLength: 128 },
      key,
      toArrayBuffer(plaintext),
    );
    return new Uint8Array(encrypted);
  }

  async decryptAesGcm(
    keyBytes: Uint8Array,
    nonce: Uint8Array,
    ciphertext: Uint8Array,
    additionalData: Uint8Array,
  ): Promise<Uint8Array> {
    const key = await this.cryptoProvider.subtle.importKey("raw", toArrayBuffer(keyBytes), { name: "AES-GCM" }, false, ["decrypt"]);
    const decrypted = await this.cryptoProvider.subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(nonce), additionalData: toArrayBuffer(additionalData), tagLength: 128 },
      key,
      toArrayBuffer(ciphertext),
    );
    return new Uint8Array(decrypted);
  }
}
