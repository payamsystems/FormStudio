import assert from "node:assert/strict";
import test from "node:test";
import { publishTemplateVersion } from "../src/core/template/publish-template-version.ts";
import { validateTemplateDefinition } from "../src/core/template/validate.ts";
import { TemplateDefinitionValidationError, TemplateVersionConflictError } from "../src/core/template/errors.ts";

const definition = (version = "1.0.0") => ({
  schemaVersion: "0.1.0",
  templateId: "invoice.standard",
  version,
  defaultLocale: "fa-IR",
  supportedLocales: ["fa-IR", "en-US"],
  metadata: { name: { "fa-IR": "فاکتور", "en-US": "Invoice" } },
  fields: [
    { id: "customer.name", type: "text", label: { "fa-IR": "نام مشتری", "en-US": "Customer name" }, required: true },
    { id: "items", type: "table", label: { "fa-IR": "اقلام", "en-US": "Items" }, repeatable: true,
      columns: [{ id: "description", label: { "fa-IR": "شرح", "en-US": "Description" }, valueType: "text" }] },
    { id: "notes", type: "group", label: { "fa-IR": "توضیحات", "en-US": "Notes" }, repeatable: true,
      fields: [{ id: "note.text", type: "textarea", label: { "fa-IR": "متن", "en-US": "Text" } }] },
  ],
});

function deps(overrides = {}) {
  const state = { versions: [] };
  return {
    state,
    clock: { now: () => new Date("2026-12-24T10:00:00.000Z") },
    idGenerator: { next: () => `template-version:${state.versions.length + 1}` },
    fingerprint: { sha256: async () => "a".repeat(64) },
    repository: {
      getVersion: async (workspaceId, templateId, version) => state.versions.find((v) => v.workspaceId === workspaceId && v.templateId === templateId && v.version === version) ?? null,
      getLatestVersion: async (workspaceId, templateId) => state.versions.filter((v) => v.workspaceId === workspaceId && v.templateId === templateId).sort((a,b) => b.version.localeCompare(a.version))[0] ?? null,
      publish: async (version) => { state.versions.push(version); },
    },
    ...overrides,
  };
}

test("accepts a bilingual template with stable fields, a repeatable table and a repeatable group", () => {
  const result = validateTemplateDefinition(definition());
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("rejects a default locale not listed among supported locales", () => {
  const value = definition();
  value.supportedLocales = ["en-US"];
  const result = validateTemplateDefinition(value);
  assert.equal(result.valid, false);
  assert.match(result.issues[0].message, /Default locale/u);
});

test("rejects duplicate stable field IDs across nested groups", () => {
  const value = definition();
  value.fields[2].fields[0].id = "customer.name";
  const result = validateTemplateDefinition(value);
  assert.equal(result.valid, false);
  assert.match(result.issues[0].message, /Duplicate stable field ID/u);
});

test("rejects executable or unknown template properties", () => {
  const value = definition();
  value.onSubmit = "fetch('/exfiltrate')";
  assert.equal(validateTemplateDefinition(value).valid, false);
});

test("publishes an immutable first version with a content fingerprint", async () => {
  const dependencies = deps();
  const published = await publishTemplateVersion({ workspaceId: "workspace-1", definition: definition() }, dependencies);
  assert.equal(published.version, "1.0.0");
  assert.equal(published.status, "published");
  assert.equal(published.contentSha256, "a".repeat(64));
  assert.equal(published.publishedAt, "2026-12-24T10:00:00.000Z");
  assert.equal(Object.isFrozen(published), true);
  assert.equal(Object.isFrozen(published.definition.fields[0]), true);
  assert.equal(dependencies.state.versions.length, 1);
});

test("rejects republishing the same version", async () => {
  const dependencies = deps();
  await publishTemplateVersion({ workspaceId: "workspace-1", definition: definition("1.0.0") }, dependencies);
  await assert.rejects(
    publishTemplateVersion({ workspaceId: "workspace-1", definition: definition("1.0.0") }, dependencies),
    TemplateVersionConflictError,
  );
  assert.equal(dependencies.state.versions.length, 1);
});

test("rejects a version older than the latest published version", async () => {
  const dependencies = deps();
  await publishTemplateVersion({ workspaceId: "workspace-1", definition: definition("2.0.0") }, dependencies);
  await assert.rejects(
    publishTemplateVersion({ workspaceId: "workspace-1", definition: definition("1.9.9") }, dependencies),
    TemplateVersionConflictError,
  );
});

test("rejects invalid definitions before repository writes", async () => {
  const dependencies = deps();
  const value = definition();
  value.fields = [];
  await assert.rejects(
    publishTemplateVersion({ workspaceId: "workspace-1", definition: value }, dependencies),
    TemplateDefinitionValidationError,
  );
  assert.equal(dependencies.state.versions.length, 0);
});

test("propagates repository uniqueness/transaction conflicts", async () => {
  const dependencies = deps({ repository: { getLatestVersion: async () => null, publish: async () => { throw new Error("unique version conflict"); } } });
  await assert.rejects(
    publishTemplateVersion({ workspaceId: "workspace-1", definition: definition() }, dependencies),
    /unique version conflict/u,
  );
});


test("rejects recursive group nesting beyond the supported depth", () => {
  const value = definition();
  let nestedFields = [];
  value.fields = [{ id: "group.level.1", type: "group", label: { "fa-IR": "گروه", "en-US": "Group" }, fields: nestedFields }];
  for (let depth = 2; depth <= 9; depth += 1) {
    const child = { id: "group.level." + depth, type: "group", label: { "fa-IR": "گروه", "en-US": "Group" }, fields: [] };
    nestedFields.push(child);
    nestedFields = child.fields;
  }
  nestedFields.push({ id: "group.leaf", type: "text", label: { "fa-IR": "متن", "en-US": "Text" } });
  const result = validateTemplateDefinition(value);
  assert.equal(result.valid, false);
  assert.match(result.issues[0].message, /8 levels/u);
});
