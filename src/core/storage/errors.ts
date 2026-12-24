export class StorageConflictError extends Error {
  constructor(message = "The storage operation conflicts with existing data.") {
    super(message);
    this.name = "StorageConflictError";
  }
}

export class StorageUnavailableError extends Error {
  constructor(message = "The storage adapter is unavailable.") {
    super(message);
    this.name = "StorageUnavailableError";
  }
}

export class StorageCorruptionError extends Error {
  constructor(message = "Stored data failed integrity validation.") {
    super(message);
    this.name = "StorageCorruptionError";
  }
}

export class StorageQuotaExceededError extends Error {
  constructor(message = "The storage adapter quota has been exceeded.") {
    super(message);
    this.name = "StorageQuotaExceededError";
  }
}
