import { registerStorageAdapterContractSuite } from "./storage-contract-suite.mjs";
import { StorageConflictError } from "../src/core/storage/errors.ts";

function createInMemoryAdapter() {
  const workspaces = new Map();
  const templates = new Map();
  const drafts = new Map();
  const records = new Map();
  const revisions = new Map();
  const assets = new Map();
  let closed = false;

  const ensureOpen = () => { if (closed) throw new Error("adapter closed"); };
  const adapter = {
    descriptor: { id: "test-memory", engine: "in-memory-reference", schemaVersion: 1 },
    capabilities: { atomicTransactions: true, durableAcrossRestart: false, binaryAssets: true, consistentBackupExport: false },
    workspaces: {
      create: async (value) => { ensureOpen(); if (workspaces.has(value.id)) throw new StorageConflictError(); workspaces.set(value.id, structuredClone(value)); },
      getById: async (id) => { ensureOpen(); return structuredClone(workspaces.get(id) ?? null); },
      list: async () => { ensureOpen(); return [...workspaces.values()].map((item) => structuredClone(item)); },
    },
    templateVersions: {
      getLatestVersion: async (workspaceId, id) => {
        ensureOpen();
        const values = [...templates.values()].filter((item) => item.workspaceId === workspaceId && item.templateId === id);
        return structuredClone(values.sort((a, b) => compareVersion(b.version, a.version))[0] ?? null);
      },
      getVersion: async (workspaceId, id, version) => { ensureOpen(); return structuredClone(templates.get(`${workspaceId}:${id}@${version}`) ?? null); },
      publish: async (value) => {
        ensureOpen();
        const key = `${value.workspaceId}:${value.templateId}@${value.version}`;
        if (templates.has(key)) throw new StorageConflictError("Duplicate template version.");
        const latest = await adapter.templateVersions.getLatestVersion(value.workspaceId, value.templateId);
        if (latest && compareVersion(value.version, latest.version) <= 0) throw new StorageConflictError("Template version must increase.");
        templates.set(key, structuredClone(value));
      },
    },
    templateDrafts: {
      getById: async (id) => { ensureOpen(); return structuredClone(drafts.get(id) ?? null); },
      getByTemplateId: async (workspaceId, templateId) => { ensureOpen(); return structuredClone([...drafts.values()].find((item) => item.workspaceId === workspaceId && item.templateId === templateId) ?? null); },
      listByWorkspace: async (workspaceId) => { ensureOpen(); return [...drafts.values()].filter((item) => item.workspaceId === workspaceId).map((item) => structuredClone(item)); },
      save: async (draft) => { ensureOpen(); if (!workspaces.has(draft.workspaceId)) throw new StorageConflictError("Workspace missing."); const current = drafts.get(draft.id); const existing = [...drafts.values()].find((item) => item.workspaceId === draft.workspaceId && item.templateId === draft.templateId); if (existing && existing.id !== draft.id) throw new StorageConflictError("Duplicate draft."); if (current && (current.workspaceId !== draft.workspaceId || current.templateId !== draft.templateId || current.createdAt !== draft.createdAt)) throw new StorageConflictError("Draft identity is immutable."); drafts.set(draft.id, structuredClone(draft)); },
      delete: async (id) => { ensureOpen(); drafts.delete(id); },
    },
    records: {
      createWithInitialRevision: async (record, revision) => {
        ensureOpen();
        if (records.has(record.id) || revisions.has(revision.id)) throw new StorageConflictError();
        if (revision.recordId !== record.id || revision.workspaceId !== record.workspaceId || revision.revisionNumber !== 1 || record.currentRevisionId !== revision.id) throw new StorageConflictError("Invalid initial record/revision pair.");
        records.set(record.id, structuredClone(record));
        revisions.set(revision.id, structuredClone(revision));
      },
      appendRevision: async (record, revision, expectedId) => {
        ensureOpen();
        const current = records.get(record.id);
        if (!current || current.currentRevisionId !== expectedId) throw new StorageConflictError("Stale revision.");
        if (revisions.has(revision.id) || revision.recordId !== record.id || revision.revisionNumber !== (await adapter.records.listRevisions(record.id)).length + 1) throw new StorageConflictError("Invalid revision append.");
        if (record.currentRevisionId !== revision.id) throw new StorageConflictError("Record pointer must target appended revision.");
        if (record.workspaceId !== current.workspaceId || revision.workspaceId !== current.workspaceId || record.templateVersionId !== current.templateVersionId || revision.templateVersionId !== current.templateVersionId) throw new StorageConflictError("Template version is pinned.");
        revisions.set(revision.id, structuredClone(revision));
        records.set(record.id, structuredClone(record));
      },
      getById: async (id) => { ensureOpen(); return structuredClone(records.get(id) ?? null); },
      listByWorkspace: async (workspaceId) => { ensureOpen(); return [...records.values()].filter((item) => item.workspaceId === workspaceId).map((item) => structuredClone(item)); },
      getRevisionById: async (id) => { ensureOpen(); return structuredClone(revisions.get(id) ?? null); },
      listRevisions: async (id) => { ensureOpen(); return [...revisions.values()].filter((item) => item.recordId === id).sort((a, b) => a.revisionNumber - b.revisionNumber).map((item) => structuredClone(item)); },
    },
    assets: {
      put: async (asset) => { ensureOpen(); if (assets.has(asset.id)) throw new StorageConflictError(); assets.set(asset.id, { ...structuredClone({ ...asset, content: undefined }), content: new Uint8Array(asset.content) }); },
      getById: async (id) => { ensureOpen(); const asset = assets.get(id); return asset ? { ...asset, content: new Uint8Array(asset.content) } : null; },
      delete: async (id) => { ensureOpen(); assets.delete(id); },
    },
    health: async () => ({ status: closed ? "unavailable" : "available", schemaVersion: 1, checkedAt: new Date().toISOString() }),
    close: async () => { closed = true; },
  };
  return adapter;
}

function compareVersion(a, b) {
  const left = a.split(".").map(Number), right = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] - right[i];
  return 0;
}

registerStorageAdapterContractSuite(async () => createInMemoryAdapter(), "reference in-memory adapter");
