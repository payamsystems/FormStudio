export interface Argon2idParameters {
  readonly memoryKiB: number;
  readonly iterations: number;
  readonly parallelism: number;
  readonly outputBytes: 32;
}

export interface BackupEncryptionCryptoProvider {
  randomBytes(length: number): Uint8Array;
  deriveArgon2id(password: Uint8Array, salt: Uint8Array, parameters: Argon2idParameters): Promise<Uint8Array>;
  encryptAesGcm(key: Uint8Array, nonce: Uint8Array, plaintext: Uint8Array, additionalData: Uint8Array): Promise<Uint8Array>;
  decryptAesGcm(key: Uint8Array, nonce: Uint8Array, ciphertext: Uint8Array, additionalData: Uint8Array): Promise<Uint8Array>;
}

export type BackupUnlockCredential =
  | { readonly type: "passphrase"; readonly value: string }
  | { readonly type: "recovery-key"; readonly value: string };

export interface BackupEncryptionLimits {
  readonly maxEnvelopeBytes: number;
  readonly maxPlaintextBytes: number;
  readonly maxHeaderBytes: number;
  readonly chunkSizeBytes: number;
}

export interface EncryptedBackupResult {
  readonly bytes: Uint8Array;
  /** Display once and store separately from the backup file. */
  readonly recoveryKey?: string;
}

export interface BackupEncryptionOptions {
  readonly includeRecoveryKey?: boolean;
}
