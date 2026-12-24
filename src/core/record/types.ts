import type { TemplateVersion } from "../template/types.ts";

export type RecordStatus = "active" | "archived";
export type RecordData = Readonly<Record<string, unknown>>;

export interface FormRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly templateId: string;
  readonly templateVersionId: string;
  readonly templateVersion: string;
  readonly currentRevisionId: string;
  readonly status: RecordStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RecordRevision {
  readonly id: string;
  readonly workspaceId: string;
  readonly recordId: string;
  readonly revisionNumber: number;
  readonly templateId: string;
  readonly templateVersionId: string;
  readonly templateVersion: string;
  readonly templateContentSha256: string;
  readonly data: RecordData;
  readonly createdAt: string;
}

export interface RecordRepository {
  getById(recordId: string): Promise<FormRecord | null>;
  listByWorkspace(workspaceId: string): Promise<readonly FormRecord[]>;
  getRevisionById(revisionId: string): Promise<RecordRevision | null>;
  listRevisions(recordId: string): Promise<readonly RecordRevision[]>;
  createWithInitialRevision(record: FormRecord, revision: RecordRevision): Promise<void>;
  appendRevision(
    record: FormRecord,
    revision: RecordRevision,
    expectedCurrentRevisionId: string,
  ): Promise<void>;
}

export interface RecordDependencies {
  readonly clock: { now(): Date };
  readonly idGenerator: { next(): string };
  readonly repository: RecordRepository;
}

export interface RecordTemplateSnapshot {
  readonly version: TemplateVersion;
}
