import assert from "node:assert/strict";
import test from "node:test";
import { evaluateTemplateRules, validateTemplateRules } from "../src/core/template/rules.ts";
import { validateTemplateDefinition } from "../src/core/template/validate.ts";

const base = () => ({
  schemaVersion: "0.2.0",
  templateId: "rules.sample",
  version: "1.0.0",
  defaultLocale: "fa-IR",
  supportedLocales: ["fa-IR", "en-US"],
  fields: [
    { id: "kind", type: "select", label: { "fa-IR": "نوع", "en-US": "Type" }, options: [
      { value: "company", label: { "fa-IR": "شرکت", "en-US": "Company" } },
      { value: "person", label: { "fa-IR": "شخص", "en-US": "Person" } },
    ] },
    { id: "companyName", type: "text", label: { "fa-IR": "نام شرکت", "en-US": "Company name" },
      visibleWhen: { op: "equals", fieldId: "kind", value: "company" },
      requiredWhen: { op: "equals", fieldId: "kind", value: "company" } },
    { id: "quantity", type: "integer", label: { "fa-IR": "تعداد", "en-US": "Quantity" } },
    { id: "unitPrice", type: "decimal", label: { "fa-IR": "قیمت", "en-US": "Price" } },
    { id: "total", type: "decimal", label: { "fa-IR": "جمع", "en-US": "Total" },
      calculation: { op: "multiply", left: { op: "field", fieldId: "quantity" }, right: { op: "field", fieldId: "unitPrice" } } },
    { id: "items", type: "table", label: { "fa-IR": "اقلام", "en-US": "Items" }, repeatable: true,
      columns: [{ id: "amount", label: { "fa-IR": "مبلغ", "en-US": "Amount" }, valueType: "decimal" }] },
    { id: "sum", type: "decimal", label: { "fa-IR": "جمع اقلام", "en-US": "Items sum" },
      calculation: { op: "sumTableColumn", tableId: "items", columnId: "amount" } },
    { id: "count", type: "integer", label: { "fa-IR": "تعداد ردیف", "en-US": "Row count" },
      calculation: { op: "countTableRows", tableId: "items" } },
  ],
});

test("validates and evaluates conditional visibility and conditional requiredness", () => {
  const definition = base();
  assert.equal(validateTemplateDefinition(definition).valid, true);
  const company = evaluateTemplateRules(definition, { kind: "company" });
  assert.equal(company.visibleFieldIds.has("companyName"), true);
  assert.equal(company.requiredFieldIds.has("companyName"), true);
  const person = evaluateTemplateRules(definition, { kind: "person" });
  assert.equal(person.visibleFieldIds.has("companyName"), false);
  assert.equal(person.requiredFieldIds.has("companyName"), false);
});

test("supports compound conditions, negation, empty checks and contains", () => {
  const definition = base();
  definition.fields[1].visibleWhen = { op: "and", conditions: [
    { op: "not", condition: { op: "isEmpty", fieldId: "kind" } },
    { op: "or", conditions: [
      { op: "equals", fieldId: "kind", value: "company" },
      { op: "contains", fieldId: "kind", value: "person" },
    ] },
  ] };
  assert.equal(evaluateTemplateRules(definition, { kind: "company" }).visibleFieldIds.has("companyName"), true);
  assert.equal(evaluateTemplateRules(definition, { kind: "" }).visibleFieldIds.has("companyName"), false);
});

test("evaluates arithmetic, dependent calculations and table aggregates", () => {
  const definition = base();
  definition.fields[4].calculation = { op: "multiply", left: { op: "field", fieldId: "quantity" }, right: { op: "field", fieldId: "unitPrice" } };
  const result = evaluateTemplateRules(definition, {
    quantity: 3, unitPrice: 12.5, items: [{ amount: 10 }, { amount: 15.5 }],
  });
  assert.equal(result.computedValues.total, 37.5);
  assert.equal(result.computedValues.sum, 25.5);
  assert.equal(result.computedValues.count, 2);
});

test("does not execute expressions and reports division by zero as a safe null", () => {
  const definition = base();
  definition.fields[4].calculation = { op: "divide", left: { op: "literal", value: 10 }, right: { op: "literal", value: 0 } };
  const result = evaluateTemplateRules(definition, {});
  assert.equal(result.computedValues.total, null);
  assert.ok(result.issues.some((issue) => /division by zero/u.test(issue.message)));
});

test("rejects unknown field and table references", () => {
  const definition = base();
  definition.fields[1].visibleWhen = { op: "equals", fieldId: "missing", value: "x" };
  definition.fields[4].calculation = { op: "sumTableColumn", tableId: "missing", columnId: "amount" };
  const result = validateTemplateRules(definition);
  assert.ok(result.some((issue) => /unknown field/u.test(issue.message)));
  assert.ok(result.some((issue) => /unknown table/u.test(issue.message)));
});

test("rejects circular calculated-field dependencies", () => {
  const definition = base();
  definition.fields[4].calculation = { op: "field", fieldId: "sum" };
  definition.fields[6].calculation = { op: "field", fieldId: "total" };
  const result = validateTemplateRules(definition);
  assert.ok(result.some((issue) => /circular dependencies/u.test(issue.message)));
});

test("rejects non-numeric calculation targets and invalid rule schema", () => {
  const definition = base();
  definition.fields[1].calculation = { op: "literal", value: 5 };
  assert.equal(validateTemplateDefinition(definition).valid, false);
  assert.ok(validateTemplateRules(definition).some((issue) => /integer or decimal/u.test(issue.message)));
});


test("rejects condition operators and values incompatible with referenced field types", () => {
  const definition = base();
  definition.fields[1].visibleWhen = { op: "greaterThan", fieldId: "kind", value: 1 };
  let issues = validateTemplateRules(definition);
  assert.ok(issues.some((issue) => /numeric comparison conditions accept only/iu.test(issue.message)));

  definition.fields[1].visibleWhen = { op: "contains", fieldId: "quantity", value: "2" };
  issues = validateTemplateRules(definition);
  assert.ok(issues.some((issue) => /contains conditions accept/iu.test(issue.message)));

  definition.fields[1].visibleWhen = { op: "equals", fieldId: "quantity", value: "2" };
  issues = validateTemplateRules(definition);
  assert.ok(issues.some((issue) => /equality conditions must use/iu.test(issue.message)));
});

test("numeric comparisons do not coerce missing or non-numeric runtime values to zero", () => {
  const definition = base();
  definition.fields[1].visibleWhen = { op: "greaterThan", fieldId: "quantity", value: -1 };
  assert.equal(evaluateTemplateRules(definition, {}).visibleFieldIds.has("companyName"), false);
  assert.equal(evaluateTemplateRules(definition, { quantity: "0" }).visibleFieldIds.has("companyName"), false);
  assert.equal(evaluateTemplateRules(definition, { quantity: 0 }).visibleFieldIds.has("companyName"), true);
});
