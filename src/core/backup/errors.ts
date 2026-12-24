export class BackupValidationError extends Error {
  readonly issues: readonly { readonly path: string; readonly message: string }[];

  constructor(issues: readonly { readonly path: string; readonly message: string }[]) {
    super("Backup package failed validation.");
    this.name = "BackupValidationError";
    this.issues = issues;
  }
}

export class BackupLimitExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupLimitExceededError";
  }
}

export class BackupArchiveFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupArchiveFormatError";
  }
}

export class BackupEncryptionFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupEncryptionFormatError";
  }
}

export class BackupDecryptionError extends Error {
  constructor() {
    super("The backup could not be decrypted. The passphrase/recovery key may be incorrect, or the encrypted data may be damaged.");
    this.name = "BackupDecryptionError";
  }
}

export class BackupCredentialsRequiredError extends Error {
  constructor() {
    super("This backup is encrypted and requires a passphrase or recovery key.");
    this.name = "BackupCredentialsRequiredError";
  }
}

export class BackupPreparedRestoreUnavailableError extends Error {
  constructor() {
    super("The prepared backup restore is no longer available; inspect the file again before restoring.");
    this.name = "BackupPreparedRestoreUnavailableError";
  }
}
