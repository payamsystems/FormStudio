export class TemplateDefinitionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateDefinitionValidationError";
  }
}

export class TemplateVersionConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateVersionConflictError";
  }
}

export class TemplateVersionClockError extends Error {
  constructor() {
    super("Clock returned an invalid date.");
    this.name = "TemplateVersionClockError";
  }
}
