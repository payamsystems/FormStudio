export class WorkspaceNameValidationError extends Error {
  readonly code = "WORKSPACE_NAME_INVALID";

  constructor(message: string) {
    super(message);
    this.name = "WorkspaceNameValidationError";
  }
}

export class WorkspaceClockError extends Error {
  readonly code = "WORKSPACE_CLOCK_INVALID";

  constructor() {
    super("Clock must provide a valid date.");
    this.name = "WorkspaceClockError";
  }
}
