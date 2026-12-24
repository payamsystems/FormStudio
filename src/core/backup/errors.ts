export class BackupValidationError extends Error {
  constructor(readonly issues: readonly { readonly path: string; readonly message: string }[]) {
    super("Backup package failed validation.");
    this.name = "BackupValidationError";
  }
}

export class BackupLimitExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupLimitExceededError";
  }
}
