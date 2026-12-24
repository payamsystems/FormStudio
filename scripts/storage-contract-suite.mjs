import assert from "node:assert/strict";
import test from "node:test";

const templateVersion = (version = "1.0.0", id = `template-version-${version}`) => ({
  id,
  workspaceId: "workspace-1",
  templateId: "contract.template",
  version,
  status: "published",
  contentSha256: "a".repeat(64),
  publishedAt: "2026-12-24T00:00:00.000Z",
  definition: {
    schemaVersion: "0.1.0",
    templateId: "contract.template",
    version,
    defaultLocale: "en-US",
    supportedLocales: ["en-US"],
    fields: [{ id: "name", type: "text", label: { "en-US": "Name" }, required: true }],
  },
});

const recordPair = (suffix = "1", revisionNumber = 1, workspaceId = "workspace-1") => {
  const recordId = `record-${suffix}`;
  const revisionId = `revision-${suffix}-${revisionNumber}`;
  const version = { ...templateVersion(), workspaceId };
  const record = {
    id: recordId, workspaceId, templateId: version.templateId,
    templateVersionId: version.id, templateVersion: version.version,
    currentRevisionId: revisionId, status: "active",
    createdAt: "2026-12-24T00:00:00.000Z", updatedAt: "2026-12-24T00:00:00.000Z",
  };
  const revision = {
    id: revisionId, workspaceId: record.workspaceId, recordId, revisionNumber, templateId: version.templateId,
    templateVersionId: version.id, templateVersion: version.version,
    templateContentSha256: version.contentSha256, data: { name: "First" },
    createdAt: "2026-12-24T00:00:00.000Z",
  };
  return { record, revision, version };
};

export function registerStorageAdapterContractSuite(createAdapter, suiteName = "storage adapter") {
  test(`${suiteName}: workspace IDs are unique and records can be listed`, async (t) => {
    const adapter = await createAdapter();
    t.after(() => adapter.close());
    const workspace = { id: "workspace-1", name: "Local", status: "active",
      createdAt: "2026-12-24T00:00:00.000Z", updatedAt: "2026-12-24T00:00:00.000Z" };
    await adapter.workspaces.create(workspace);
    assert.deepEqual(await adapter.workspaces.getById(workspace.id), workspace);
    assert.equal((await adapter.workspaces.list()).length, 1);
    await assert.rejects(adapter.workspaces.create(workspace));
  });

  test(`${suiteName}: template versions are retrievable and immutable by identity`, async (t) => {
    const adapter = await createAdapter();
    t.after(() => adapter.close());
    const first = templateVersion("1.0.0");
    await adapter.templateVersions.publish(first);
    assert.deepEqual(await adapter.templateVersions.getVersion(first.workspaceId, first.templateId, first.version), first);
    assert.deepEqual(await adapter.templateVersions.getLatestVersion(first.workspaceId, first.templateId), first);
    await assert.rejects(adapter.templateVersions.publish(first));
    await assert.rejects(adapter.templateVersions.publish(templateVersion("0.9.0", "older")));
    const next = templateVersion("1.1.0");
    await adapter.templateVersions.publish(next);
    assert.deepEqual(await adapter.templateVersions.getLatestVersion(first.workspaceId, first.templateId), next);
    assert.deepEqual(await adapter.templateVersions.getVersion(first.workspaceId, first.templateId, first.version), first);
  });

  test(`${suiteName}: template identities are isolated by workspace`, async (t) => {
    const adapter = await createAdapter();
    t.after(() => adapter.close());
    const first = templateVersion("1.0.0", "template-version-workspace-1");
    const second = { ...first, id: "template-version-workspace-2", workspaceId: "workspace-2" };
    await adapter.templateVersions.publish(first);
    await adapter.templateVersions.publish(second);
    assert.deepEqual(await adapter.templateVersions.getVersion(first.workspaceId, first.templateId, first.version), first);
    assert.deepEqual(await adapter.templateVersions.getVersion(second.workspaceId, second.templateId, second.version), second);
    assert.deepEqual(await adapter.templateVersions.getLatestVersion(second.workspaceId, second.templateId), second);
  });

  test(`${suiteName}: editable template drafts are workspace-scoped and can be saved, reopened and deleted`, async (t) => {
    const adapter = await createAdapter();
    t.after(() => adapter.close());
    await adapter.workspaces.create({ id: "workspace-1", name: "Local", status: "active", createdAt: "2026-12-24T00:00:00.000Z", updatedAt: "2026-12-24T00:00:00.000Z" });
    const definition = templateVersion().definition;
    const draft = {
      id: "template-draft-1",
      workspaceId: "workspace-1",
      templateId: definition.templateId,
      definition,
      createdAt: "2026-12-24T00:00:00.000Z",
      updatedAt: "2026-12-24T00:00:00.000Z",
    };
    await assert.rejects(adapter.templateDrafts.save({ ...draft, id: "draft-missing-workspace", workspaceId: "workspace-missing" }));
    await adapter.templateDrafts.save(draft);
    assert.deepEqual(await adapter.templateDrafts.getById(draft.id), draft);
    assert.deepEqual(await adapter.templateDrafts.getByTemplateId(draft.workspaceId, draft.templateId), draft);
    assert.deepEqual(await adapter.templateDrafts.listByWorkspace(draft.workspaceId), [draft]);
    const updated = { ...draft, updatedAt: "2026-12-24T00:01:00.000Z", definition: {
      ...definition, fields: [...definition.fields, { id: "email", type: "text", label: { "en-US": "Email" } }],
    } };
    await adapter.templateDrafts.save(updated);
    assert.deepEqual(await adapter.templateDrafts.getById(draft.id), updated);
    await assert.rejects(adapter.templateDrafts.save({ ...updated, id: "other-draft" }));
    await adapter.templateDrafts.delete(draft.id);
    assert.equal(await adapter.templateDrafts.getById(draft.id), null);
  });

  test(`${suiteName}: record and initial revision persist atomically and remain readable`, async (t) => {
    const adapter = await createAdapter();
    t.after(() => adapter.close());
    const first = recordPair("1", 1, "workspace-1");
    const second = recordPair("2", 1, "workspace-2");
    await adapter.records.createWithInitialRevision(first.record, first.revision);
    await adapter.records.createWithInitialRevision(second.record, second.revision);
    assert.deepEqual(await adapter.records.getById(first.record.id), first.record);
    assert.deepEqual(await adapter.records.listByWorkspace("workspace-1"), [first.record]);
    assert.deepEqual(await adapter.records.listByWorkspace("workspace-2"), [second.record]);
    assert.deepEqual(await adapter.records.getRevisionById(first.revision.id), first.revision);
    assert.deepEqual(await adapter.records.listRevisions(first.record.id), [first.revision]);
    await assert.rejects(adapter.records.createWithInitialRevision(first.record, first.revision));
  });

  test(`${suiteName}: revision append uses compare-and-swap and preserves history`, async (t) => {
    const adapter = await createAdapter();
    t.after(() => adapter.close());
    const first = recordPair();
    await adapter.records.createWithInitialRevision(first.record, first.revision);
    const secondRevision = { ...first.revision, id: "revision-1-2", revisionNumber: 2,
      data: { name: "Second" }, createdAt: "2026-12-24T00:01:00.000Z" };
    const secondRecord = { ...first.record, currentRevisionId: secondRevision.id, updatedAt: secondRevision.createdAt };
    await adapter.records.appendRevision(secondRecord, secondRevision, first.revision.id);
    assert.equal((await adapter.records.getById(first.record.id)).currentRevisionId, secondRevision.id);
    assert.equal((await adapter.records.listRevisions(first.record.id)).length, 2);
    await assert.rejects(adapter.records.appendRevision(
      { ...secondRecord, currentRevisionId: "revision-stale" },
      { ...secondRevision, id: "revision-stale", revisionNumber: 3 },
      first.revision.id,
    ));
    assert.equal((await adapter.records.listRevisions(first.record.id)).length, 2);
  });

  test(`${suiteName}: binary assets round-trip byte-for-byte and delete cleanly`, async (t) => {
    const adapter = await createAdapter();
    t.after(() => adapter.close());
    const asset = {
      id: "asset-1", workspaceId: "workspace-1", mediaType: "application/octet-stream", fileName: "sample.bin",
      sizeBytes: 4, contentSha256: "c".repeat(64), createdAt: "2026-12-24T00:00:00.000Z",
      content: new Uint8Array([0, 1, 127, 255]),
    };
    await adapter.assets.put(asset);
    const restored = await adapter.assets.getById(asset.id);
    assert.deepEqual([...restored.content], [...asset.content]);
    assert.equal(restored.contentSha256, asset.contentSha256);
    await adapter.assets.delete(asset.id);
    assert.equal(await adapter.assets.getById(asset.id), null);
  });

  test(`${suiteName}: health reports adapter availability and schema version`, async (t) => {
    const adapter = await createAdapter();
    t.after(() => adapter.close());
    const health = await adapter.health();
    assert.ok(["available", "degraded", "unavailable"].includes(health.status));
    assert.equal(health.schemaVersion, adapter.descriptor.schemaVersion);
    assert.ok(Number.isFinite(Date.parse(health.checkedAt)));
  });
}
