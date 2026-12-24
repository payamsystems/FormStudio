export class RecordDataValidationError extends Error {
  readonly issues: readonly { readonly path: string; readonly message: string }[];

  constructor(issues: readonly { readonly path: string; readonly message: string }[]) {
    super("Record data does not satisfy its published template version.");
    this.name = "RecordDataValidationError";
    this.issues = issues;
  }
}

export class RecordRevisionConflictError extends Error {
  constructor(message = "The record has changed since this revision was loaded.") {
    super(message);
    this.name = "RecordRevisionConflictError";
  }
}
