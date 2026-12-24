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
