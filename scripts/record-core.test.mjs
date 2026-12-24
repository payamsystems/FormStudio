import assert from "node:assert/strict";
import test from "node:test";
import { createRecord } from "../src/core/record/create-record.ts";
import { reviseRecord } from "../src/core/record/revise-record.ts";
import { RecordDataValidationError, RecordRevisionConflictError } from "../src/core/record/errors.ts";

const templateVersion = {
  id: "tpl-ver-1",
  workspaceId: "workspace-1",
  templateId: "invoice.standard",
  version: "1.0.0",
  status: "published",
  contentSha256: "b".repeat(64),
  publishedAt: "2026-12-24T10:00:00.000Z",
  definition: {
    schemaVersion: "0.1.0",
    templateId: "invoice.standard",
    version: "1.0.0",
    defaultLocale: "fa-IR",
    supportedLocales: ["fa-IR", "en-US"],
    fields: [
      { id: "customer", type: "text", label: { "fa-IR": "مشتری" }, required: true },
      { id: "paid", type: "boolean", label: { "fa-IR": "پرداخت شده" } },
      { id: "items", type: "table", label: { "fa-IR": "اقلام" }, repeatable: true,
        columns: [
          { id: "title", label: { "fa-IR": "شرح" }, valueType: "text", required: true },
          { id: "quantity", label: { "fa-IR": "تعداد" }, valueType: "integer" },
        ] },
      { id: "notes", type: "group", label: { "fa-IR": "یادداشت" }, repeatable: true,
        fields: [{ id: "body", type: "textarea", label: { "fa-IR": "متن" }, required: true }] },
      { id: "attachment", type: "file", label: { "fa-IR": "پیوست" } },
    ],
  },
};

function dependencies() {
  const state = { records: [], revisions: [] };
  let id = 0;
  return {
    state,
    clock: { now: () => new Date("2026-12-24T10:00:00.000Z") },
    idGenerator: { next: () => `id-${++id}` },
    repository: {
      getById: async () => null,
      listByWorkspace: async () => [],
      getRevisionById: async () => null,
      listRevisions: async () => [],
      createWithInitialRevision: async (record, revision) => {
        state.records.push(record);
        state.revisions.push(revision);
      },
      appendRevision: async (record, revision, expectedId) => {
        const current = state.records.find((item) => item.id === record.id);
        if (!current || current.currentRevisionId !== expectedId) throw new RecordRevisionConflictError();
        state.records[state.records.indexOf(current)] = record;
        state.revisions.push(revision);
      },
    },
  };
}

const validData = () => ({
  customer: "شرکت نمونه",
  paid: true,
  items: [{ title: "خدمات", quantity: 2 }],
  notes: [{ body: "پرداخت تا پایان ماه" }],
  attachment: { assetId: "asset-1", mediaType: "application/pdf" },
});

test("creates a record and its first immutable revision atomically", async () => {
  const deps = dependencies();
  const result = await createRecord({ workspaceId: "workspace-1", templateVersion, data: validData() }, deps);
  assert.equal(result.record.currentRevisionId, result.revision.id);
  assert.equal(result.revision.revisionNumber, 1);
  assert.equal(result.revision.templateVersionId, "tpl-ver-1");
  assert.equal(deps.state.records.length, 1);
  assert.equal(deps.state.revisions.length, 1);
  assert.equal(Object.isFrozen(result.revision.data), true);
  assert.equal(Object.isFrozen(result.revision.data.items), true);
});

test("rejects missing required fields and unknown field IDs before persistence", async () => {
  const deps = dependencies();
  await assert.rejects(
    createRecord({ workspaceId: "workspace-1", templateVersion, data: { paid: true, extra: "no" } }, deps),
    (error) => error instanceof RecordDataValidationError && error.issues.length >= 2,
  );
  assert.equal(deps.state.records.length, 0);
});

test("validates nested groups, table cells and asset references", async () => {
  const deps = dependencies();
  const data = validData();
  data.items[0].quantity = "two";
  await assert.rejects(
    createRecord({ workspaceId: "workspace-1", templateVersion, data }, deps),
    RecordDataValidationError,
  );
  assert.equal(deps.state.records.length, 0);
});

test("creates a new revision without mutating the historical revision", async () => {
  const deps = dependencies();
  const first = await createRecord({ workspaceId: "workspace-1", templateVersion, data: validData() }, deps);
  const nextData = { ...validData(), customer: "شرکت دوم" };
  const second = await reviseRecord({
    record: first.record, currentRevision: first.revision, templateVersion, data: nextData,
  }, deps);
  assert.equal(second.revision.revisionNumber, 2);
  assert.equal(second.record.currentRevisionId, second.revision.id);
  assert.equal(first.revision.data.customer, "شرکت نمونه");
  assert.equal(second.revision.data.customer, "شرکت دوم");
  assert.equal(deps.state.revisions.length, 2);
});

test("rejects stale revision writes and template-version drift", async () => {
  const deps = dependencies();
  const first = await createRecord({ workspaceId: "workspace-1", templateVersion, data: validData() }, deps);
  const second = await reviseRecord({ record: first.record, currentRevision: first.revision, templateVersion, data: validData() }, deps);
  await assert.rejects(
    reviseRecord({ record: first.record, currentRevision: first.revision, templateVersion, data: validData() }, deps),
    RecordRevisionConflictError,
  );
  await assert.rejects(
    reviseRecord({
      record: second.record,
      currentRevision: second.revision,
      templateVersion: { ...templateVersion, version: "1.1.0" },
      data: validData(),
    }, deps),
    RecordRevisionConflictError,
  );
});

test("propagates repository transaction failures without reporting success", async () => {
  const deps = dependencies();
  deps.repository.createWithInitialRevision = async () => { throw new Error("transaction failed"); };
  await assert.rejects(
    createRecord({ workspaceId: "workspace-1", templateVersion, data: validData() }, deps),
    /transaction failed/u,
  );
});
