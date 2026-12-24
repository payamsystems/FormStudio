import type { TemplateVersion } from "../template/types.ts";
import type { FormRecord, RecordData, RecordDependencies, RecordRevision } from "./types.ts";
import { RecordRevisionConflictError } from "./errors.ts";
import { validateRecordData } from "./validate-data.ts";

export interface ReviseRecordCommand {
  readonly record: FormRecord;
  readonly currentRevision: RecordRevision;
  readonly templateVersion: TemplateVersion;
  readonly data: unknown;
}

export async function reviseRecord(command: ReviseRecordCommand, dependencies: RecordDependencies): Promise<{
  readonly record: FormRecord;
  readonly revision: RecordRevision;
}> {
  if (command.currentRevision.id !== command.record.currentRevisionId
    || command.currentRevision.recordId !== command.record.id) {
    throw new RecordRevisionConflictError();
  }
  if (command.templateVersion.workspaceId !== command.record.workspaceId
    || command.templateVersion.templateId !== command.record.templateId
    || command.templateVersion.id !== command.record.templateVersionId
    || command.templateVersion.version !== command.record.templateVersion) {
    throw new RecordRevisionConflictError("A record revision must retain its exact published template version.");
  }
  validateRecordData(command.templateVersion, command.data);
  const now = dependencies.clock.now();
  if (Number.isNaN(now.getTime())) throw new RangeError("Clock returned an invalid date.");
  const timestamp = now.toISOString();
  const revisionId = dependencies.idGenerator.next();
  if (!revisionId || revisionId === command.record.id || revisionId === command.currentRevision.id) {
    throw new TypeError("ID generator must return a new non-empty revision ID.");
  }

  const record: FormRecord = Object.freeze({ ...command.record, currentRevisionId: revisionId, updatedAt: timestamp });
  const revision: RecordRevision = Object.freeze({
    id: revisionId,
    workspaceId: command.record.workspaceId,
    recordId: command.record.id,
    revisionNumber: command.currentRevision.revisionNumber + 1,
    templateId: command.record.templateId,
    templateVersionId: command.record.templateVersionId,
    templateVersion: command.record.templateVersion,
    templateContentSha256: command.currentRevision.templateContentSha256,
    data: deepFreeze(cloneJson(command.data as RecordData)),
    createdAt: timestamp,
  });
  await dependencies.repository.appendRevision(record, revision, command.currentRevision.id);
  return { record, revision };
}

function cloneJson<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneJson(item)) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneJson(item)])) as T;
  }
  return value;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}
