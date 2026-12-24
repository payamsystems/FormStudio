import type { FormRecord, RecordRepository, RecordRevision } from "../../core/record/types.ts";
import type { BackupFingerprint, BackupPackage, BackupPackageLimits, BackupPayloadEntry, BackupRestoreTarget, BackupSnapshotSource, RestoreMode } from "../../core/backup/types.ts";
import { BackupValidationError } from "../../core/backup/errors.ts";
import { validateBackupPackage } from "../../core/backup/validate-package.ts";
import { DEFAULT_BACKUP_ZIP_LIMITS } from "../../core/backup/zip-store-codec.ts";
import type { IdGenerator } from "../../core/shared/ports.ts";
import { asWorkspaceId } from "../../core/workspace/workspace-id.ts";
import { canonicalJsonStringify } from "../../core/backup/canonical-json.ts";
import type { TemplateDraft, TemplateDraftRepository, TemplateField, TemplateVersion, TemplateVersionRepository } from "../../core/template/types.ts";
import { validateTemplateDefinition } from "../../core/template/validate.ts";
import { validateRecordData } from "../../core/record/validate-data.ts";
import type { Workspace, WorkspaceRepository } from "../../core/workspace/types.ts";
import type {
  AssetRepository,
  StorageAdapter,
  StorageAdapterCapabilities,
  StorageAdapterDescriptor,
  StorageAdapterFactory,
  StorageHealth,
  StoredAsset,
} from "../../core/storage/types.ts";
import {
  StorageConflictError,
  StorageCorruptionError,
  StorageQuotaExceededError,
  StorageUnavailableError,
} from "../../core/storage/errors.ts";

const DATABASE_SCHEMA_VERSION = 2;

const webCryptoFingerprint: BackupFingerprint = {
  async sha256(content: Uint8Array): Promise<string> {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new Uint8Array(content));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  },
};

const defaultIdGenerator: IdGenerator = {
  next: () => globalThis.crypto.randomUUID(),
};

const STORE = {
  workspaces: "workspaces",
  templateVersions: "templateVersions",
  templateDrafts: "templateDrafts",
  records: "records",
  revisions: "revisions",
  assets: "assets",
} as const;

export interface IndexedDbStorageOptions {
  readonly factory: IDBFactory;
  readonly databaseName: string;
  readonly now?: () => Date;
  readonly idGenerator?: IdGenerator;
  readonly fingerprint?: BackupFingerprint;
  readonly backupLimits?: BackupPackageLimits;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result), { once: true });
    request.addEventListener("error", () => reject(request.error ?? new Error("IndexedDB request failed.")), { once: true });
  });
}

function transactionCompletion(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve(), { once: true });
    transaction.addEventListener("abort", () => reject(transaction.error ?? new Error("IndexedDB transaction aborted.")), { once: true });
    transaction.addEventListener("error", () => reject(transaction.error ?? new Error("IndexedDB transaction failed.")), { once: true });
  });
}

function normalizeStorageError(error: unknown): Error {
  if (error instanceof StorageConflictError || error instanceof StorageCorruptionError
    || error instanceof StorageQuotaExceededError || error instanceof StorageUnavailableError) return error;
  if (error instanceof DOMException) {
    if (error.name === "ConstraintError") return new StorageConflictError(error.message);
    if (error.name === "QuotaExceededError") return new StorageQuotaExceededError(error.message);
    if (error.name === "DataError" || error.name === "DataCloneError") return new StorageCorruptionError(error.message);
    if (error.name === "InvalidStateError" || error.name === "NotFoundError" || error.name === "UnknownError") {
      return new StorageUnavailableError(error.message);
    }
  }
  return error instanceof Error ? error : new StorageUnavailableError(String(error));
}

async function runTransaction<T>(
  database: IDBDatabase,
  isClosed: () => boolean,
  storeNames: string | string[],
  mode: IDBTransactionMode,
  action: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  if (isClosed()) throw new StorageUnavailableError("IndexedDB adapter is closed.");
  let transaction: IDBTransaction;
  try {
    transaction = database.transaction(storeNames, mode);
  } catch (error) {
    throw normalizeStorageError(error);
  }
  const completion = transactionCompletion(transaction);
  try {
    const result = await action(transaction);
    await completion;
    return result;
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // The transaction may already have completed or aborted.
    }
    await completion.catch(() => undefined);
    throw normalizeStorageError(error);
  }
}

function parseTemplateVersion(value: string): readonly [number, number, number] {
  const match = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/u.exec(value);
  if (!match) throw new StorageConflictError("Template versions must use numeric major.minor.patch.");
  const parts = [Number(match[1]), Number(match[2]), Number(match[3])] as const;
  if (!parts.every(Number.isSafeInteger)) throw new StorageConflictError("Template version components must be safe integers.");
  return parts;
}

function compareTemplateVersions(left: string, right: string): number {
  const a = parseTemplateVersion(left);
  const b = parseTemplateVersion(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}

function assertInitialRecordPair(record: FormRecord, revision: RecordRevision): void {
  if (revision.recordId !== record.id || revision.revisionNumber !== 1 || record.currentRevisionId !== revision.id
    || revision.templateId !== record.templateId || revision.templateVersionId !== record.templateVersionId
    || revision.templateVersion !== record.templateVersion || revision.workspaceId !== record.workspaceId) {
    throw new StorageConflictError("Initial record and revision do not form a valid immutable pair.");
  }
}

function assertRevisionAppend(record: FormRecord, current: FormRecord, revision: RecordRevision, expectedId: string, historyLength: number): void {
  if (current.currentRevisionId !== expectedId) throw new StorageConflictError("Record revision changed; reload before appending.");
  if (record.id !== current.id || record.currentRevisionId !== revision.id || revision.recordId !== current.id) {
    throw new StorageConflictError("Record pointer and appended revision do not match.");
  }
  if (revision.revisionNumber !== historyLength + 1) throw new StorageConflictError("Revision numbers must be contiguous and append-only.");
  if (record.workspaceId !== current.workspaceId || revision.workspaceId !== current.workspaceId) throw new StorageConflictError("A revision cannot cross workspace boundaries.");
  if (record.templateId !== current.templateId || record.templateVersionId !== current.templateVersionId
    || record.templateVersion !== current.templateVersion || revision.templateId !== current.templateId
    || revision.templateVersionId !== current.templateVersionId || revision.templateVersion !== current.templateVersion) {
    throw new StorageConflictError("A record cannot change its pinned template version.");
  }
  if (record.createdAt !== current.createdAt) throw new StorageConflictError("A record's creation timestamp is immutable.");
}

function createSchema(database: IDBDatabase, upgradeTransaction: IDBTransaction): void {
  if (!database.objectStoreNames.contains(STORE.templateDrafts)) {
    const drafts = database.createObjectStore(STORE.templateDrafts, { keyPath: "id" });
    drafts.createIndex("byWorkspaceId", "workspaceId", { unique: false });
    drafts.createIndex("byWorkspaceTemplate", ["workspaceId", "templateId"], { unique: true });
  } else {
    const drafts = upgradeTransaction.objectStore(STORE.templateDrafts);
    if (!drafts.indexNames.contains("byWorkspaceId")) drafts.createIndex("byWorkspaceId", "workspaceId", { unique: false });
    if (!drafts.indexNames.contains("byWorkspaceTemplate")) drafts.createIndex("byWorkspaceTemplate", ["workspaceId", "templateId"], { unique: true });
  }

  if (!database.objectStoreNames.contains(STORE.workspaces)) {
    database.createObjectStore(STORE.workspaces, { keyPath: "id" });
  }

  let templateVersions: IDBObjectStore;
  if (!database.objectStoreNames.contains(STORE.templateVersions)) {
    templateVersions = database.createObjectStore(STORE.templateVersions, { keyPath: "id" });
  } else {
    templateVersions = upgradeTransaction.objectStore(STORE.templateVersions);
  }
  if (!templateVersions.indexNames.contains("byWorkspaceId")) {
    templateVersions.createIndex("byWorkspaceId", "workspaceId", { unique: false });
  }
  if (!templateVersions.indexNames.contains("byWorkspaceTemplate")) {
    templateVersions.createIndex("byWorkspaceTemplate", ["workspaceId", "templateId"], { unique: false });
  }
  if (!templateVersions.indexNames.contains("byWorkspaceTemplateVersion")) {
    templateVersions.createIndex("byWorkspaceTemplateVersion", ["workspaceId", "templateId", "version"], { unique: true });
  }

  let records: IDBObjectStore;
  if (!database.objectStoreNames.contains(STORE.records)) {
    records = database.createObjectStore(STORE.records, { keyPath: "id" });
  } else {
    records = upgradeTransaction.objectStore(STORE.records);
  }
  if (!records.indexNames.contains("byWorkspaceId")) records.createIndex("byWorkspaceId", "workspaceId", { unique: false });

  let revisions: IDBObjectStore;
  if (!database.objectStoreNames.contains(STORE.revisions)) {
    revisions = database.createObjectStore(STORE.revisions, { keyPath: "id" });
  } else {
    revisions = upgradeTransaction.objectStore(STORE.revisions);
  }
  if (!revisions.indexNames.contains("byWorkspaceId")) revisions.createIndex("byWorkspaceId", "workspaceId", { unique: false });
  if (!revisions.indexNames.contains("byRecordId")) revisions.createIndex("byRecordId", "recordId", { unique: false });
  if (!revisions.indexNames.contains("byRecordRevision")) {
    revisions.createIndex("byRecordRevision", ["recordId", "revisionNumber"], { unique: true });
  }

  let assets: IDBObjectStore;
  if (!database.objectStoreNames.contains(STORE.assets)) {
    assets = database.createObjectStore(STORE.assets, { keyPath: "id" });
  } else {
    assets = upgradeTransaction.objectStore(STORE.assets);
  }
  if (!assets.indexNames.contains("byWorkspaceId")) assets.createIndex("byWorkspaceId", "workspaceId", { unique: false });
}

function openDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(name, DATABASE_SCHEMA_VERSION);
    } catch (error) {
      reject(normalizeStorageError(error));
      return;
    }
    request.addEventListener("upgradeneeded", () => {
      try {
        createSchema(request.result, request.transaction!);
      } catch (error) {
        try {
          request.transaction?.abort();
        } catch {
          // The upgrade transaction may already have aborted.
        }
        reject(normalizeStorageError(error));
      }
    });
    request.addEventListener("error", () => reject(normalizeStorageError(request.error ?? new Error("Could not open IndexedDB."))), { once: true });
    request.addEventListener("success", () => resolve(request.result), { once: true });
  });
}

class IndexedDbWorkspaceRepository implements WorkspaceRepository {
  private readonly database: IDBDatabase;
  private readonly isClosed: () => boolean;

  constructor(database: IDBDatabase, isClosed: () => boolean) {
    this.database = database;
    this.isClosed = isClosed;
  }

  async create(workspace: Workspace): Promise<void> {
    await runTransaction(this.database, this.isClosed, STORE.workspaces, "readwrite", async (transaction) => {
      await requestResult(transaction.objectStore(STORE.workspaces).add(workspace));
    });
  }

  async getById(id: Workspace["id"]): Promise<Workspace | null> {
    return runTransaction(this.database, this.isClosed, STORE.workspaces, "readonly", async (transaction) =>
      (await requestResult(transaction.objectStore(STORE.workspaces).get(id))) ?? null);
  }

  async list(): Promise<readonly Workspace[]> {
    return runTransaction(this.database, this.isClosed, STORE.workspaces, "readonly", async (transaction) =>
      await requestResult(transaction.objectStore(STORE.workspaces).getAll()));
  }
}

class IndexedDbTemplateVersionRepository implements TemplateVersionRepository {
  private readonly database: IDBDatabase;
  private readonly isClosed: () => boolean;

  constructor(database: IDBDatabase, isClosed: () => boolean) {
    this.database = database;
    this.isClosed = isClosed;
  }

  async getVersion(workspaceId: string, templateId: string, version: string): Promise<TemplateVersion | null> {
    return runTransaction(this.database, this.isClosed, STORE.templateVersions, "readonly", async (transaction) => {
      const index = transaction.objectStore(STORE.templateVersions).index("byWorkspaceTemplateVersion");
      return (await requestResult(index.get([workspaceId, templateId, version]))) ?? null;
    });
  }

  async getLatestVersion(workspaceId: string, templateId: string): Promise<TemplateVersion | null> {
    return runTransaction(this.database, this.isClosed, STORE.templateVersions, "readonly", async (transaction) => {
      const index = transaction.objectStore(STORE.templateVersions).index("byWorkspaceTemplate");
      const versions = await requestResult(index.getAll([workspaceId, templateId])) as TemplateVersion[];
      versions.sort((left, right) => compareTemplateVersions(right.version, left.version));
      return versions[0] ?? null;
    });
  }

  async publish(version: TemplateVersion): Promise<void> {
    if (!version.workspaceId || version.status !== "published" || version.definition.templateId !== version.templateId
      || version.definition.version !== version.version) {
      throw new StorageConflictError("Published template metadata must match its immutable definition.");
    }
    parseTemplateVersion(version.version);
    await runTransaction(this.database, this.isClosed, STORE.templateVersions, "readwrite", async (transaction) => {
      const store = transaction.objectStore(STORE.templateVersions);
      const index = store.index("byWorkspaceTemplate");
      const existing = await requestResult(index.getAll([version.workspaceId, version.templateId])) as TemplateVersion[];
      if (existing.some((item) => item.version === version.version)) {
        throw new StorageConflictError("This template version has already been published.");
      }
      existing.sort((left, right) => compareTemplateVersions(right.version, left.version));
      const latest = existing[0];
      if (latest && compareTemplateVersions(version.version, latest.version) <= 0) {
        throw new StorageConflictError("Published template versions must increase monotonically.");
      }
      await requestResult(store.add(version));
    });
  }
}

class IndexedDbTemplateDraftRepository implements TemplateDraftRepository {
  private readonly database: IDBDatabase;
  private readonly isClosed: () => boolean;

  constructor(database: IDBDatabase, isClosed: () => boolean) {
    this.database = database;
    this.isClosed = isClosed;
  }

  async getById(draftId: string): Promise<TemplateDraft | null> {
    return runTransaction(this.database, this.isClosed, STORE.templateDrafts, "readonly", async (transaction) =>
      (await requestResult(transaction.objectStore(STORE.templateDrafts).get(draftId))) ?? null);
  }

  async getByTemplateId(workspaceId: string, templateId: string): Promise<TemplateDraft | null> {
    return runTransaction(this.database, this.isClosed, STORE.templateDrafts, "readonly", async (transaction) => {
      const index = transaction.objectStore(STORE.templateDrafts).index("byWorkspaceTemplate");
      return (await requestResult(index.get([workspaceId, templateId]))) ?? null;
    });
  }

  async listByWorkspace(workspaceId: string): Promise<readonly TemplateDraft[]> {
    return runTransaction(this.database, this.isClosed, STORE.templateDrafts, "readonly", async (transaction) => {
      const drafts = await requestResult(transaction.objectStore(STORE.templateDrafts).index("byWorkspaceId").getAll(workspaceId)) as TemplateDraft[];
      return drafts.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || left.templateId.localeCompare(right.templateId));
    });
  }

  async save(draft: TemplateDraft): Promise<void> {
    const validation = validateTemplateDefinition(draft.definition);
    if (!validation.valid || draft.definition.templateId !== draft.templateId
      || !draft.workspaceId || !draft.templateId || !draft.id
      || !Number.isFinite(Date.parse(draft.createdAt)) || !Number.isFinite(Date.parse(draft.updatedAt))
      || draft.updatedAt < draft.createdAt) {
      throw new StorageCorruptionError("Template draft metadata or definition is invalid.");
    }
    await runTransaction(this.database, this.isClosed, [STORE.templateDrafts, STORE.workspaces], "readwrite", async (transaction) => {
      const workspace = await requestResult(transaction.objectStore(STORE.workspaces).get(draft.workspaceId));
      if (!workspace) throw new StorageConflictError("Template draft workspace does not exist.");
      const store = transaction.objectStore(STORE.templateDrafts);
      const existing = await requestResult(store.get(draft.id)) as TemplateDraft | undefined;
      const byTemplate = await requestResult(store.index("byWorkspaceTemplate").get([draft.workspaceId, draft.templateId])) as TemplateDraft | undefined;
      if (existing && (existing.workspaceId !== draft.workspaceId || existing.templateId !== draft.templateId
        || existing.createdAt !== draft.createdAt || draft.updatedAt < existing.updatedAt)) {
        throw new StorageConflictError("A template draft cannot change identity, workspace or creation timestamp.");
      }
      if (byTemplate && byTemplate.id !== draft.id) {
        throw new StorageConflictError("Only one editable draft is allowed per template in a workspace.");
      }
      await requestResult(store.put(draft));
    });
  }

  async delete(draftId: string): Promise<void> {
    await runTransaction(this.database, this.isClosed, STORE.templateDrafts, "readwrite", async (transaction) => {
      await requestResult(transaction.objectStore(STORE.templateDrafts).delete(draftId));
    });
  }
}

class IndexedDbRecordRepository implements RecordRepository {
  private readonly database: IDBDatabase;
  private readonly isClosed: () => boolean;

  constructor(database: IDBDatabase, isClosed: () => boolean) {
    this.database = database;
    this.isClosed = isClosed;
  }

  async getById(recordId: string): Promise<FormRecord | null> {
    return runTransaction(this.database, this.isClosed, STORE.records, "readonly", async (transaction) =>
      (await requestResult(transaction.objectStore(STORE.records).get(recordId))) ?? null);
  }

  async listByWorkspace(workspaceId: string): Promise<readonly FormRecord[]> {
    return runTransaction(this.database, this.isClosed, STORE.records, "readonly", async (transaction) => {
      const index = transaction.objectStore(STORE.records).index("byWorkspaceId");
      const records = await requestResult(index.getAll(workspaceId)) as FormRecord[];
      return records.sort((left, right) =>
        right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id));
    });
  }

  async getRevisionById(revisionId: string): Promise<RecordRevision | null> {
    return runTransaction(this.database, this.isClosed, STORE.revisions, "readonly", async (transaction) =>
      (await requestResult(transaction.objectStore(STORE.revisions).get(revisionId))) ?? null);
  }

  async listRevisions(recordId: string): Promise<readonly RecordRevision[]> {
    return runTransaction(this.database, this.isClosed, STORE.revisions, "readonly", async (transaction) => {
      const index = transaction.objectStore(STORE.revisions).index("byRecordId");
      const revisions = await requestResult(index.getAll(recordId)) as RecordRevision[];
      return revisions.sort((left, right) => left.revisionNumber - right.revisionNumber);
    });
  }

  async createWithInitialRevision(record: FormRecord, revision: RecordRevision): Promise<void> {
    assertInitialRecordPair(record, revision);
    await runTransaction(this.database, this.isClosed, [STORE.records, STORE.revisions], "readwrite", async (transaction) => {
      await requestResult(transaction.objectStore(STORE.records).add(record));
      await requestResult(transaction.objectStore(STORE.revisions).add(revision));
    });
  }

  async appendRevision(record: FormRecord, revision: RecordRevision, expectedCurrentRevisionId: string): Promise<void> {
    await runTransaction(this.database, this.isClosed, [STORE.records, STORE.revisions], "readwrite", async (transaction) => {
      const recordStore = transaction.objectStore(STORE.records);
      const revisionStore = transaction.objectStore(STORE.revisions);
      const current = await requestResult(recordStore.get(record.id)) as FormRecord | undefined;
      if (!current) throw new StorageConflictError("Cannot append a revision to a missing record.");
      const history = await requestResult(revisionStore.index("byRecordId").getAll(record.id)) as RecordRevision[];
      assertRevisionAppend(record, current, revision, expectedCurrentRevisionId, history.length);
      await requestResult(revisionStore.add(revision));
      await requestResult(recordStore.put(record));
    });
  }
}

class IndexedDbAssetRepository implements AssetRepository {
  private readonly database: IDBDatabase;
  private readonly isClosed: () => boolean;

  constructor(database: IDBDatabase, isClosed: () => boolean) {
    this.database = database;
    this.isClosed = isClosed;
  }

  async put(asset: StoredAsset): Promise<void> {
    if (!(asset.content instanceof Uint8Array) || asset.sizeBytes !== asset.content.byteLength) {
      throw new StorageCorruptionError("Asset byte length does not match its stored metadata.");
    }
    await runTransaction(this.database, this.isClosed, STORE.assets, "readwrite", async (transaction) => {
      await requestResult(transaction.objectStore(STORE.assets).add(asset));
    });
  }

  async getById(assetId: string): Promise<StoredAsset | null> {
    return runTransaction(this.database, this.isClosed, STORE.assets, "readonly", async (transaction) => {
      const asset = (await requestResult(transaction.objectStore(STORE.assets).get(assetId))) as StoredAsset | undefined;
      if (!asset) return null;
      if (!(asset.content instanceof Uint8Array) || asset.sizeBytes !== asset.content.byteLength) {
        throw new StorageCorruptionError("Stored asset bytes do not match their metadata.");
      }
      return asset;
    });
  }

  async delete(assetId: string): Promise<void> {
    await runTransaction(this.database, this.isClosed, STORE.assets, "readwrite", async (transaction) => {
      await requestResult(transaction.objectStore(STORE.assets).delete(assetId));
    });
  }
}

class IndexedDbBackupSnapshotSource implements BackupSnapshotSource {
  private readonly database: IDBDatabase;
  private readonly isClosed: () => boolean;

  constructor(database: IDBDatabase, isClosed: () => boolean) {
    this.database = database;
    this.isClosed = isClosed;
  }

  async createSnapshot(workspaceId: string): Promise<{
    readonly workspaceId: string;
    readonly workspaceName: string;
    readonly sourceStorageSchemaVersion: number;
    readonly entries: readonly BackupPayloadEntry[];
  }> {
    return runTransaction(this.database, this.isClosed, Object.values(STORE), "readonly", async (transaction) => {
      const workspaceRequest = requestResult(transaction.objectStore(STORE.workspaces).get(workspaceId));
      const templateRequest = requestResult(transaction.objectStore(STORE.templateVersions).index("byWorkspaceId").getAll(workspaceId));
      const recordRequest = requestResult(transaction.objectStore(STORE.records).index("byWorkspaceId").getAll(workspaceId));
      const revisionRequest = requestResult(transaction.objectStore(STORE.revisions).index("byWorkspaceId").getAll(workspaceId));
      const assetRequest = requestResult(transaction.objectStore(STORE.assets).index("byWorkspaceId").getAll(workspaceId));
      const draftRequest = requestResult(transaction.objectStore(STORE.templateDrafts).index("byWorkspaceId").getAll(workspaceId));
      const [workspace, templates, records, revisions, assets, drafts] = await Promise.all([
        workspaceRequest,
        templateRequest,
        recordRequest,
        revisionRequest,
        assetRequest,
        draftRequest,
      ]) as [Workspace | undefined, TemplateVersion[], FormRecord[], RecordRevision[], StoredAsset[], TemplateDraft[]];

      if (!workspace) throw new BackupValidationError([{ path: "/workspaceId", message: "Workspace does not exist." }]);

      const templateById = new Map(templates.map((template) => [template.id, template] as const));
      for (const template of templates) {
        const validation = validateTemplateDefinition(template.definition);
        if (template.workspaceId !== workspaceId || template.status !== "published" || !validation.valid) {
          throw new BackupValidationError([{ path: `/templates/${template.id}`, message: "Snapshot contains an invalid or cross-workspace template version." }, ...validation.issues]);
        }
      }
      const recordsById = new Map(records.map((record) => [record.id, record] as const));
      for (const draft of drafts) {
        const validation = validateTemplateDefinition(draft.definition);
        if (draft.workspaceId !== workspaceId || draft.templateId !== draft.definition.templateId || !validation.valid) {
          throw new BackupValidationError([{ path: "/templateDrafts/" + draft.id, message: "Snapshot contains an invalid or cross-workspace template draft." }, ...validation.issues]);
        }
      }
      const revisionsByRecord = new Map<string, RecordRevision[]>();
      for (const revision of revisions) {
        if (revision.workspaceId !== workspaceId || !recordsById.has(revision.recordId)) {
          throw new BackupValidationError([{ path: "/revisions", message: "Snapshot contains an orphaned or cross-workspace revision." }]);
        }
        const history = revisionsByRecord.get(revision.recordId) ?? [];
        history.push(revision);
        revisionsByRecord.set(revision.recordId, history);
      }

      const assetIds = new Set(assets.map((asset) => asset.id));
      for (const asset of assets) {
        if (asset.workspaceId !== workspaceId || asset.sizeBytes !== asset.content.byteLength
          || !/^[a-f0-9]{64}$/u.test(asset.contentSha256) || !Number.isFinite(Date.parse(asset.createdAt))) {
          throw new BackupValidationError([{ path: `/assets/${asset.id}`, message: "Snapshot contains invalid or cross-workspace asset metadata." }]);
        }
      }

      for (const record of records) {
        const template = templateById.get(record.templateVersionId);
        if (record.workspaceId !== workspaceId || !template || template.workspaceId !== workspaceId || template.templateId !== record.templateId
          || template.version !== record.templateVersion) {
          throw new BackupValidationError([{ path: `/records/${record.id}`, message: "Record does not reference an exact template version in this workspace." }]);
        }
        const history = (revisionsByRecord.get(record.id) ?? []).sort((left, right) => left.revisionNumber - right.revisionNumber);
        if (history.length === 0 || history.some((revision, index) => revision.revisionNumber !== index + 1
          || revision.workspaceId !== workspaceId || revision.templateId !== record.templateId
          || revision.templateVersionId !== record.templateVersionId || revision.templateVersion !== record.templateVersion
          || revision.templateContentSha256 !== template.contentSha256)
          || history[history.length - 1].id !== record.currentRevisionId) {
          throw new BackupValidationError([{ path: `/records/${record.id}`, message: "Record revision history is incomplete or does not match its current pointer." }]);
        }
        for (const revision of history) {
          validateRecordData(template, revision.data);
          for (const assetId of collectAssetReferences(template.definition.fields, revision.data)) {
            if (!assetIds.has(assetId)) {
              throw new BackupValidationError([{ path: `/revisions/${revision.id}`, message: `Referenced asset ${assetId} is missing from the workspace snapshot.` }]);
            }
          }
        }
      }

      const entries: BackupPayloadEntry[] = [];
      const jsonEntry = (id: string, entityId: string, kind: BackupPayloadEntry["kind"], path: string, schemaVersion: string, value: unknown): BackupPayloadEntry => ({
        id,
        entityId,
        kind,
        path,
        mediaType: "application/json",
        schemaVersion,
        content: new TextEncoder().encode(canonicalJsonStringify(value)),
      });
      const hex = (value: string): string => Array.from(new TextEncoder().encode(value), (byte) => byte.toString(16).padStart(2, "0")).join("");

      entries.push(jsonEntry("workspace-0", workspace.id, "workspace", "workspace/workspace.json", "workspace/0.1.0", workspace));
      templates.sort((left, right) => {
        if (left.templateId !== right.templateId) return left.templateId < right.templateId ? -1 : 1;
        return compareTemplateVersions(left.version, right.version);
      });
      templates.forEach((template, index) => {
        entries.push(jsonEntry(
          `template-version-${index}`,
          template.id,
          "template-version",
          `templates/${hex(template.templateId)}/${hex(template.version)}.json`,
          "template-version/0.1.0",
          template,
        ));
      });
      drafts.sort((left, right) => left.templateId.localeCompare(right.templateId));
      drafts.forEach((draft, index) => {
        entries.push(jsonEntry(
          `template-draft-${index}`,
          draft.id,
          "template-draft",
          `drafts/${hex(draft.templateId)}.json`,
          "template-draft/0.1.0",
          draft,
        ));
      });
      records.sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
      records.forEach((record, index) => {
        entries.push(jsonEntry(`record-${index}`, record.id, "record", `records/${hex(record.id)}.json`, "record/0.1.0", record));
      });
      revisions.sort((left, right) => left.recordId < right.recordId ? -1 : left.recordId > right.recordId ? 1 : left.revisionNumber - right.revisionNumber);
      revisions.forEach((revision, index) => {
        entries.push(jsonEntry(
          `record-revision-${index}`,
          revision.id,
          "record-revision",
          `revisions/${hex(revision.recordId)}/${String(revision.revisionNumber).padStart(10, "0")}.json`,
          "record-revision/0.1.0",
          revision,
        ));
      });
      assets.sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
      assets.forEach((asset, index) => {
        if (!(asset.content instanceof Uint8Array) || asset.sizeBytes !== asset.content.byteLength) {
          throw new BackupValidationError([{ path: `/assets/${asset.id}`, message: "Asset bytes do not match stored metadata." }]);
        }
        entries.push({
          id: `asset-${index}`,
          entityId: asset.id,
          kind: "asset",
          path: `assets/${hex(asset.id)}.bin`,
          mediaType: asset.mediaType,
          ...(asset.fileName === undefined ? {} : { fileName: asset.fileName }),
          contentSha256: asset.contentSha256,
          createdAt: asset.createdAt,
          content: asset.content.slice(),
        });
      });
      entries.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
      return {
        workspaceId,
        workspaceName: workspace.name,
        sourceStorageSchemaVersion: this.database.version,
        entries,
      };
    });
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function collectAssetReferences(fields: readonly TemplateField[], data: unknown, result = new Set<string>()): Set<string> {
  if (!isPlainRecord(data)) return result;
  for (const field of fields) {
    const value = data[field.id];
    if (value === undefined) continue;
    if (field.type === "image" || field.type === "file" || field.type === "signature") {
      if (isPlainRecord(value) && typeof value.assetId === "string") result.add(value.assetId);
      continue;
    }
    if (field.type === "group") {
      if (field.repeatable && Array.isArray(value)) {
        for (const item of value) collectAssetReferences(field.fields ?? [], item, result);
      } else {
        collectAssetReferences(field.fields ?? [], value, result);
      }
      continue;
    }
  }
  return result;
}

function remapRecordDataAssets(
  fields: readonly TemplateField[],
  data: unknown,
  assetIds: ReadonlyMap<string, string>,
): unknown {
  if (!isPlainRecord(data)) return data;
  const result: Record<string, unknown> = { ...data };
  for (const field of fields) {
    const value = result[field.id];
    if (value === undefined) continue;
    if (field.type === "image" || field.type === "file" || field.type === "signature") {
      if (isPlainRecord(value) && typeof value.assetId === "string") {
        const remapped = assetIds.get(value.assetId);
        if (!remapped) throw new BackupValidationError([{ path: `/recordData/${field.id}`, message: "Referenced asset could not be remapped." }]);
        result[field.id] = { ...value, assetId: remapped };
      }
      continue;
    }
    if (field.type === "group") {
      if (field.repeatable && Array.isArray(value)) {
        result[field.id] = value.map((item) => remapRecordDataAssets(field.fields ?? [], item, assetIds));
      } else {
        result[field.id] = remapRecordDataAssets(field.fields ?? [], value, assetIds);
      }
    }
  }
  return result;
}

function generateRestoreId(idGenerator: IdGenerator, used: Set<string>): string {
  const id = idGenerator.next();
  if (!id || id.trim() !== id || id.length > 128 || used.has(id)) {
    throw new StorageConflictError("The restore ID generator returned an empty, invalid or duplicate ID.");
  }
  used.add(id);
  return id;
}

interface ParsedBackupEntities {
  readonly workspace: Workspace;
  readonly templates: readonly TemplateVersion[];
  readonly drafts: readonly TemplateDraft[];
  readonly records: readonly FormRecord[];
  readonly revisions: readonly RecordRevision[];
  readonly assets: readonly StoredAsset[];
}

function decodeBackupJson<T>(entry: BackupPayloadEntry, expectedSchemaVersion: string): T {
  if (entry.mediaType !== "application/json" || entry.schemaVersion !== expectedSchemaVersion) {
    throw new BackupValidationError([{ path: `/entries/${entry.id}`, message: "Unsupported JSON entry media type or schema version." }]);
  }
  try {
    return JSON.parse(new TextDecoder().decode(entry.content)) as T;
  } catch {
    throw new BackupValidationError([{ path: `/entries/${entry.id}`, message: "JSON entry payload is malformed." }]);
  }
}

function parseBackupEntities(pkg: BackupPackage): ParsedBackupEntities {
  let workspace: Workspace | undefined;
  const templates: TemplateVersion[] = [];
  const drafts: TemplateDraft[] = [];
  const records: FormRecord[] = [];
  const revisions: RecordRevision[] = [];
  const assets: StoredAsset[] = [];
  const entityIds = new Map<string, Set<string>>();

  const registerEntity = (kind: string, id: string | undefined, entryId: string): void => {
    if (!id) throw new BackupValidationError([{ path: `/entries/${entryId}/entityId`, message: "Restorable entries must declare an entity ID." }]);
    const values = entityIds.get(kind) ?? new Set<string>();
    if (values.has(id)) throw new BackupValidationError([{ path: `/entries/${entryId}/entityId`, message: "Duplicate entity ID in backup." }]);
    values.add(id);
    entityIds.set(kind, values);
  };

  for (const entry of pkg.entries) {
    switch (entry.kind) {
      case "workspace": {
        if (workspace) throw new BackupValidationError([{ path: "/entries", message: "Backup must contain exactly one workspace entry." }]);
        workspace = decodeBackupJson<Workspace>(entry, "workspace/0.1.0");
        registerEntity(entry.kind, entry.entityId, entry.id);
        if (workspace.id !== entry.entityId) throw new BackupValidationError([{ path: `/entries/${entry.id}/entityId`, message: "Workspace entity ID does not match its payload." }]);
        break;
      }
      case "template-version": {
        const value = decodeBackupJson<TemplateVersion>(entry, "template-version/0.1.0");
        registerEntity(entry.kind, entry.entityId, entry.id);
        if (value.id !== entry.entityId) throw new BackupValidationError([{ path: `/entries/${entry.id}/entityId`, message: "Template version entity ID does not match its payload." }]);
        templates.push(value);
        break;
      }
      case "template-draft": {
        const value = decodeBackupJson<TemplateDraft>(entry, "template-draft/0.1.0");
        const validation = validateTemplateDefinition(value.definition);
        registerEntity(entry.kind, entry.entityId, entry.id);
        if (value.id !== entry.entityId || value.workspaceId !== pkg.manifest.workspaceId
          || value.templateId !== value.definition.templateId || !validation.valid
          || !Number.isFinite(Date.parse(value.createdAt)) || !Number.isFinite(Date.parse(value.updatedAt))) {
          throw new BackupValidationError([{ path: "/entries/" + entry.id, message: "Template draft is invalid or belongs to another workspace." }, ...validation.issues]);
        }
        drafts.push(value);
        break;
      }
      case "record": {
        const value = decodeBackupJson<FormRecord>(entry, "record/0.1.0");
        registerEntity(entry.kind, entry.entityId, entry.id);
        if (value.id !== entry.entityId) throw new BackupValidationError([{ path: `/entries/${entry.id}/entityId`, message: "Record entity ID does not match its payload." }]);
        records.push(value);
        break;
      }
      case "record-revision": {
        const value = decodeBackupJson<RecordRevision>(entry, "record-revision/0.1.0");
        registerEntity(entry.kind, entry.entityId, entry.id);
        if (value.id !== entry.entityId) throw new BackupValidationError([{ path: `/entries/${entry.id}/entityId`, message: "Revision entity ID does not match its payload." }]);
        revisions.push(value);
        break;
      }
      case "asset": {
        registerEntity(entry.kind, entry.entityId, entry.id);
        if (!entry.contentSha256 || !entry.createdAt || entry.contentSha256 !== pkg.manifest.entries.find((item) => item.id === entry.id)?.sha256) {
          throw new BackupValidationError([{ path: `/entries/${entry.id}`, message: "Asset backup metadata is incomplete or inconsistent." }]);
        }
        assets.push({
          id: entry.entityId!,
          workspaceId: pkg.manifest.workspaceId,
          mediaType: entry.mediaType,
          ...(entry.fileName === undefined ? {} : { fileName: entry.fileName }),
          sizeBytes: entry.content.byteLength,
          contentSha256: entry.contentSha256,
          createdAt: entry.createdAt,
          content: entry.content.slice(),
        });
        break;
      }
    }
  }

  if (!workspace || workspace.id !== pkg.manifest.workspaceId || workspace.name !== pkg.manifest.workspaceName
    || !workspace.name.trim() || !["active", "archived"].includes(workspace.status)
    || !Number.isFinite(Date.parse(workspace.createdAt)) || !Number.isFinite(Date.parse(workspace.updatedAt))) {
    throw new BackupValidationError([{ path: "/workspace", message: "Backup workspace metadata does not match its manifest or is invalid." }]);
  }
  asWorkspaceId(workspace.id);

  const templateById = new Map(templates.map((template) => [template.id, template] as const));
  const recordsById = new Map(records.map((record) => [record.id, record] as const));
  const revisionsByRecord = new Map<string, RecordRevision[]>();

  for (const template of templates) {
    const validation = validateTemplateDefinition(template.definition);
    if (template.workspaceId !== pkg.manifest.workspaceId || template.status !== "published"
      || template.definition.templateId !== template.templateId || template.definition.version !== template.version
      || !/^[a-f0-9]{64}$/u.test(template.contentSha256) || !Number.isFinite(Date.parse(template.publishedAt))
      || !validation.valid) {
      throw new BackupValidationError([{ path: `/templates/${template.id}`, message: "Template version is invalid or belongs to another workspace." }, ...validation.issues]);
    }
  }

  for (const revision of revisions) {
    if (revision.workspaceId !== pkg.manifest.workspaceId || !recordsById.has(revision.recordId)) {
      throw new BackupValidationError([{ path: `/revisions/${revision.id}`, message: "Revision is orphaned or belongs to another workspace." }]);
    }
    const history = revisionsByRecord.get(revision.recordId) ?? [];
    history.push(revision);
    revisionsByRecord.set(revision.recordId, history);
  }

  for (const record of records) {
    const template = templateById.get(record.templateVersionId);
    if (record.workspaceId !== pkg.manifest.workspaceId || !template || template.templateId !== record.templateId
      || template.version !== record.templateVersion || !["active", "archived"].includes(record.status)
      || !Number.isFinite(Date.parse(record.createdAt)) || !Number.isFinite(Date.parse(record.updatedAt))) {
      throw new BackupValidationError([{ path: `/records/${record.id}`, message: "Record does not reference an exact template version in the backup workspace." }]);
    }
    const history = (revisionsByRecord.get(record.id) ?? []).sort((left, right) => left.revisionNumber - right.revisionNumber);
    if (history.length === 0 || history.some((revision, index) => revision.revisionNumber !== index + 1
      || revision.templateId !== record.templateId || revision.templateVersionId !== record.templateVersionId
      || revision.templateVersion !== record.templateVersion || revision.templateContentSha256 !== template.contentSha256
      || !Number.isFinite(Date.parse(revision.createdAt)))
      || history[history.length - 1].id !== record.currentRevisionId) {
      throw new BackupValidationError([{ path: `/records/${record.id}`, message: "Record revision history is incomplete or its current pointer is invalid." }]);
    }
    const assetIds = new Set(assets.map((asset) => asset.id));
    for (const revision of history) {
      validateRecordData(template, revision.data);
      for (const assetId of collectAssetReferences(template.definition.fields, revision.data)) {
        if (!assetIds.has(assetId)) {
          throw new BackupValidationError([{ path: `/revisions/${revision.id}`, message: `Referenced asset ${assetId} is missing from the workspace backup.` }]);
        }
      }
    }
  }

  return { workspace, templates, drafts, records, revisions, assets };
}

class IndexedDbBackupRestoreTarget implements BackupRestoreTarget {
  private readonly database: IDBDatabase;
  private readonly isClosed: () => boolean;
  private readonly idGenerator: IdGenerator;
  private readonly fingerprint: BackupFingerprint;
  private readonly limits: BackupPackageLimits;

  constructor(
    database: IDBDatabase,
    isClosed: () => boolean,
    idGenerator: IdGenerator,
    fingerprint: BackupFingerprint,
    limits: BackupPackageLimits,
  ) {
    this.database = database;
    this.isClosed = isClosed;
    this.idGenerator = idGenerator;
    this.fingerprint = fingerprint;
    this.limits = limits;
  }

  async restoreAtomically(pkg: BackupPackage, mode: RestoreMode): Promise<{ readonly workspaceId: string }> {
    await validateBackupPackage(pkg, this.fingerprint, this.limits);
    const parsed = parseBackupEntities(pkg);
    const sourceWorkspaceId = pkg.manifest.workspaceId;
    const usedIds = new Set<string>([
      sourceWorkspaceId,
      ...parsed.drafts.map((value) => value.id),
      ...parsed.templates.map((value) => value.id),
      ...parsed.records.map((value) => value.id),
      ...parsed.revisions.map((value) => value.id),
      ...parsed.assets.map((value) => value.id),
    ]);
    const newWorkspace = mode === "new-workspace";
    const targetWorkspaceId = asWorkspaceId(newWorkspace
      ? generateRestoreId(this.idGenerator, usedIds)
      : sourceWorkspaceId);
    const createMap = (ids: readonly string[]): Map<string, string> => {
      const result = new Map<string, string>();
      for (const id of ids) result.set(id, newWorkspace ? generateRestoreId(this.idGenerator, usedIds) : id);
      return result;
    };
    const templateIds = createMap(parsed.templates.map((value) => value.id));
    const recordIds = createMap(parsed.records.map((value) => value.id));
    const revisionIds = createMap(parsed.revisions.map((value) => value.id));
    const assetIds = createMap(parsed.assets.map((value) => value.id));
    const draftIds = createMap(parsed.drafts.map((value) => value.id));
    const sourceTemplates = new Map(parsed.templates.map((value) => [value.id, value] as const));

    const workspace: Workspace = { ...parsed.workspace, id: targetWorkspaceId };
    const templates = parsed.templates.map((template) => ({
      ...template,
      id: templateIds.get(template.id)!,
      workspaceId: targetWorkspaceId,
    }));
    const records = parsed.records.map((record) => ({
      ...record,
      id: recordIds.get(record.id)!,
      workspaceId: targetWorkspaceId,
      templateVersionId: templateIds.get(record.templateVersionId)!,
      currentRevisionId: revisionIds.get(record.currentRevisionId)!,
    }));
    const revisions = parsed.revisions.map((revision) => {
      const sourceTemplate = sourceTemplates.get(revision.templateVersionId);
      if (!sourceTemplate) throw new BackupValidationError([{ path: `/revisions/${revision.id}`, message: "Revision template version is missing." }]);
      return {
        ...revision,
        id: revisionIds.get(revision.id)!,
        workspaceId: targetWorkspaceId,
        recordId: recordIds.get(revision.recordId)!,
        templateVersionId: templateIds.get(revision.templateVersionId)!,
        data: remapRecordDataAssets(sourceTemplate.definition.fields, revision.data, assetIds) as RecordRevision["data"],
      };
    });
    const assets = parsed.assets.map((asset) => ({
      ...asset,
      id: assetIds.get(asset.id)!,
      workspaceId: targetWorkspaceId,
      content: asset.content.slice(),
    }));

    return runTransaction(this.database, this.isClosed, Object.values(STORE), "readwrite", async (transaction) => {
      const workspaceStore = transaction.objectStore(STORE.workspaces);
      const existing = await requestResult(workspaceStore.get(targetWorkspaceId)) as Workspace | undefined;

      if (mode === "replace-existing") {
        if (!existing) throw new BackupValidationError([{ path: "/workspaceId", message: "Replace-existing restore requires the target workspace to exist." }]);
        await this.deleteWorkspaceEntries(transaction, STORE.templateVersions, targetWorkspaceId);
        await this.deleteWorkspaceEntries(transaction, STORE.templateDrafts, targetWorkspaceId);
        await this.deleteWorkspaceEntries(transaction, STORE.records, targetWorkspaceId);
        await this.deleteWorkspaceEntries(transaction, STORE.revisions, targetWorkspaceId);
        await this.deleteWorkspaceEntries(transaction, STORE.assets, targetWorkspaceId);
        await requestResult(workspaceStore.put(workspace));
      } else {
        if (existing) throw new StorageConflictError("The generated workspace ID already exists.");
        await requestResult(workspaceStore.add(workspace));
      }

      const templateStore = transaction.objectStore(STORE.templateVersions);
      const draftStore = transaction.objectStore(STORE.templateDrafts);
      const recordStore = transaction.objectStore(STORE.records);
      const revisionStore = transaction.objectStore(STORE.revisions);
      const assetStore = transaction.objectStore(STORE.assets);
      for (const template of templates) await requestResult(templateStore.add(template));
      for (const draft of parsed.drafts) await requestResult(draftStore.add({ ...draft, id: draftIds.get(draft.id)!, workspaceId: targetWorkspaceId }));
      for (const record of records) await requestResult(recordStore.add(record));
      for (const revision of revisions) await requestResult(revisionStore.add(revision));
      for (const asset of assets) await requestResult(assetStore.add(asset));
      return { workspaceId: targetWorkspaceId };
    });
  }

  private async deleteWorkspaceEntries(
    transaction: IDBTransaction,
    storeName: string,
    workspaceId: string,
  ): Promise<void> {
    const store = transaction.objectStore(storeName);
    const keys = await requestResult(store.index("byWorkspaceId").getAllKeys(workspaceId));
    for (const key of keys) await requestResult(store.delete(key));
  }
}

class IndexedDbStorageAdapter implements StorageAdapter {
  readonly descriptor: StorageAdapterDescriptor;
  readonly capabilities: StorageAdapterCapabilities = Object.freeze({
    atomicTransactions: true,
    durableAcrossRestart: true,
    binaryAssets: true,
    consistentBackupExport: true,
    atomicBackupRestore: true,
  });
  readonly workspaces: WorkspaceRepository;
  readonly templateVersions: TemplateVersionRepository;
  readonly templateDrafts: TemplateDraftRepository;
  readonly records: RecordRepository;
  readonly assets: AssetRepository;
  readonly backupSnapshots: BackupSnapshotSource;
  readonly backupRestoreTarget: BackupRestoreTarget;
  private closed = false;
  private readonly database: IDBDatabase;
  private readonly now: () => Date;

  constructor(
    database: IDBDatabase,
    now: () => Date,
    idGenerator: IdGenerator,
    fingerprint: BackupFingerprint,
    backupLimits: BackupPackageLimits,
  ) {
    this.database = database;
    this.now = now;
    this.descriptor = Object.freeze({
      id: `indexeddb:${database.name}`,
      engine: "indexeddb",
      schemaVersion: database.version,
    });
    const isClosed = () => this.closed;
    this.workspaces = new IndexedDbWorkspaceRepository(database, isClosed);
    this.templateVersions = new IndexedDbTemplateVersionRepository(database, isClosed);
    this.templateDrafts = new IndexedDbTemplateDraftRepository(database, isClosed);
    this.records = new IndexedDbRecordRepository(database, isClosed);
    this.assets = new IndexedDbAssetRepository(database, isClosed);
    this.backupSnapshots = new IndexedDbBackupSnapshotSource(database, isClosed);
    this.backupRestoreTarget = new IndexedDbBackupRestoreTarget(database, isClosed, idGenerator, fingerprint, backupLimits);
    database.onversionchange = () => {
      this.closed = true;
      database.close();
    };
  }

  async health(): Promise<StorageHealth> {
    await runTransaction(this.database, () => this.closed, STORE.workspaces, "readonly", async (transaction) => {
      await requestResult(transaction.objectStore(STORE.workspaces).count());
    });
    const checkedAt = this.now();
    if (!(checkedAt instanceof Date) || Number.isNaN(checkedAt.getTime())) {
      throw new StorageUnavailableError("Storage health clock returned an invalid date.");
    }
    return { status: "available", schemaVersion: this.descriptor.schemaVersion, checkedAt: checkedAt.toISOString() };
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.database.close();
  }
}

export class IndexedDbStorageAdapterFactory implements StorageAdapterFactory {
  private readonly factory: IDBFactory;
  private readonly databaseName: string;
  private readonly now: () => Date;
  private readonly idGenerator: IdGenerator;
  private readonly fingerprint: BackupFingerprint;
  private readonly backupLimits: BackupPackageLimits;

  constructor(options: IndexedDbStorageOptions) {
    if (!options.databaseName.trim()) throw new TypeError("IndexedDB database name cannot be empty.");
    this.factory = options.factory;
    this.databaseName = options.databaseName;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? defaultIdGenerator;
    this.fingerprint = options.fingerprint ?? webCryptoFingerprint;
    this.backupLimits = options.backupLimits ?? DEFAULT_BACKUP_ZIP_LIMITS;
  }

  async open(): Promise<StorageAdapter> {
    const database = await openDatabase(this.factory, this.databaseName);
    return new IndexedDbStorageAdapter(database, this.now, this.idGenerator, this.fingerprint, this.backupLimits);
  }
}
