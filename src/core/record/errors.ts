export class RecordDataValidationError extends Error {
  constructor(readonly issues: readonly { readonly path: string; readonly message: string }[]) {
    super("Record data does not satisfy its published template version.");
    this.name = "RecordDataValidationError";
  }
}

export class RecordRevisionConflictError extends Error {
  constructor(message = "The record has changed since this revision was loaded.") {
    super(message);
    this.name = "RecordRevisionConflictError";
  }
}
