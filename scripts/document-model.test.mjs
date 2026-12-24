import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

const schema = JSON.parse(
  await readFile(new URL("../schemas/document-model/0.1.0.schema.json", import.meta.url), "utf8"),
);
const sample = JSON.parse(
  await readFile(new URL("../fixtures/document-model/valid-persian-mixed.json", import.meta.url), "utf8"),
);
const ajv = new Ajv2020({ allErrors: true, strict: true });
const validateSchema = ajv.compile(schema);

function validateModel(value) {
  if (!validateSchema(value)) return { valid: false, errors: validateSchema.errors ?? [] };
  const errors = [];
  for (const block of value.blocks) {
    if (block.type !== "table") continue;
    for (const row of block.rows) {
      if (row.cells.length !== block.columns.length) {
        errors.push({ path: `/blocks/${block.id}/rows/${row.id}/cells`, message: "Table cell count must match column count" });
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

test("accepts a Persian/English mixed document model", () => {
  assert.equal(validateModel(sample).valid, true);
});

test("round-trip preserves exact Persian Unicode and ZWNJ", () => {
  const roundTrip = JSON.parse(JSON.stringify(sample));
  const text = roundTrip.blocks[0].runs[0].text;
  assert.equal(text, "این نرم‌افزار می‌تواند سندهای چندصفحه‌ای تولید کند.");
  assert.equal((text.match(/\u200c/g) ?? []).length, 3);
});

test("rejects a block without a stable id", () => {
  const invalid = structuredClone(sample);
  delete invalid.blocks[0].id;
  assert.equal(validateModel(invalid).valid, false);
});

test("rejects arbitrary executable or unknown properties", () => {
  const invalid = structuredClone(sample);
  invalid.blocks[0].onRender = "globalThis.run()";
  assert.equal(validateModel(invalid).valid, false);
});

test("positioned layout requires a position for each top-level block", () => {
  const invalid = structuredClone(sample);
  invalid.layoutMode = "positioned";
  assert.equal(validateModel(invalid).valid, false);
  const valid = structuredClone(invalid);
  for (const block of valid.blocks) block.position = { x: 0, y: 0, width: 100, height: 20 };
  assert.equal(validateModel(valid).valid, true);
});

test("rejects table rows whose cell count differs from the columns", () => {
  const invalid = structuredClone(sample);
  invalid.blocks[1].rows[0].cells.pop();
  assert.equal(validateModel(invalid).valid, false);
});

test("rejects an unsupported schema version", () => {
  const invalid = structuredClone(sample);
  invalid.schemaVersion = "0.2.0";
  assert.equal(validateModel(invalid).valid, false);
});
