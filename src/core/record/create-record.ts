import type { TemplateVersion } from "../template/types.ts";
import type { FormRecord, RecordData, RecordDependencies, RecordRevision } from "./types.ts";
import { validateRecordData } from "./validate-data.ts";

export interface CreateRecordCommand {
  readonly workspaceId: string;
  readonly templateVersion: TemplateVersion;
  readonly data: unknown;
}

export async function createRecord(command: CreateRecordCommand, dependencies: RecordDependencies): Promise<{
  readonly record: FormRecord;
  readonly revision: RecordRevision;
}> {
  if (command.templateVersion.workspaceId !== command.workspaceId) throw new TypeError("Template version belongs to a different workspace.");
  validateRecordData(command.templateVersion, command.data);
  const now = dependencies.clock.now();
  if (Number.isNaN(now.getTime())) throw new RangeError("Clock returned an invalid date.");
  const timestamp = now.toISOString();
  const recordId = dependencies.idGenerator.next();
  const revisionId = dependencies.idGenerator.next();
  if (!recordId || !revisionId || recordId === revisionId) throw new TypeError("ID generator must return distinct non-empty IDs.");

  const template = command.templateVersion;
  const record: FormRecord = Object.freeze({
    id: recordId,
    workspaceId: command.workspaceId,
    templateId: template.templateId,
    templateVersionId: template.id,
    templateVersion: template.version,
    currentRevisionId: revisionId,
    status: "active",
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  const revision: RecordRevision = Object.freeze({
    id: revisionId,
    workspaceId: command.workspaceId,
    recordId,
    revisionNumber: 1,
    templateId: template.templateId,
    templateVersionId: template.id,
    templateVersion: template.version,
    templateContentSha256: template.contentSha256,
    data: deepFreeze(cloneJson(command.data as RecordData)),
    createdAt: timestamp,
  });

  await dependencies.repository.createWithInitialRevision(record, revision);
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
