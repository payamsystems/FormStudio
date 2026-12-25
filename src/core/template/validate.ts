import Ajv2020 from "ajv/dist/2020.js";
import type { AnySchema } from "ajv";
import schemaV1 from "../../../schemas/template-schema/0.1.0.schema.json" with { type: "json" };
import schemaV2 from "../../../schemas/template-schema/0.2.0.schema.json" with { type: "json" };
import type { TemplateDefinition, TemplateField } from "./types.ts";
import { validateTemplateRules } from "./rules.ts";

const ajv = new Ajv2020({ allErrors: true, strict: true });
const validateSchemaV1 = ajv.compile(schemaV1 as AnySchema);
const validateSchemaV2 = ajv.compile(schemaV2 as AnySchema);

export interface TemplateValidationIssue {
  readonly path: string;
  readonly message: string;
}

export interface TemplateValidationResult {
  readonly valid: boolean;
  readonly issues: readonly TemplateValidationIssue[];
}

export function validateTemplateDefinition(value: unknown): TemplateValidationResult {
  // Bound recursive authoring structures before Ajv traverses the recursive schema.
  const complexityIssues: TemplateValidationIssue[] = [];
  let fieldCount = 0;
  let columnCount = 0;
  const inspect = (fields: unknown, depth: number, path: string): void => {
    if (!Array.isArray(fields)) return;
    if (depth > 8) {
      complexityIssues.push({ path, message: "Template groups cannot be nested more than 8 levels." });
      return;
    }
    for (const [index, candidate] of fields.entries()) {
      fieldCount += 1;
      const fieldPath = path + "/" + index;
      if (fieldCount > 250) {
        complexityIssues.push({ path: fieldPath, message: "A template cannot contain more than 250 fields." });
        return;
      }
      if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) continue;
      const field = candidate as Record<string, unknown>;
      if (Array.isArray(field.columns)) {
        columnCount += field.columns.length;
        if (columnCount > 500) {
          complexityIssues.push({ path: fieldPath + "/columns", message: "A template cannot contain more than 500 table columns." });
          return;
        }
      }
      if (field.type === "group") inspect(field.fields, depth + 1, fieldPath + "/fields");
      if (complexityIssues.length) return;
    }
  };
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    inspect((value as Record<string, unknown>).fields, 1, "/fields");
  }
  if (complexityIssues.length) return { valid: false, issues: complexityIssues };

  const schemaVersion = value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>).schemaVersion : undefined;
  const validateSchema = schemaVersion === "0.1.0" ? validateSchemaV1 : schemaVersion === "0.2.0" ? validateSchemaV2 : undefined;
  if (!validateSchema) return { valid: false, issues: [{ path: "/schemaVersion", message: "Unsupported template schema version." }] };

  if (!validateSchema(value)) {
    return {
      valid: false,
      issues: (validateSchema.errors ?? []).map((error) => ({
        path: error.instancePath,
        message: error.message ?? "Schema validation failed",
      })),
    };
  }

  const definition = value as TemplateDefinition;
  const issues: TemplateValidationIssue[] = [];
  const ids = new Set<string>();

  const visit = (fields: readonly TemplateField[], path: string): void => {
    for (const [index, field] of fields.entries()) {
      const fieldPath = `${path}/${index}`;
      if (ids.has(field.id)) {
        issues.push({ path: `${fieldPath}/id`, message: `Duplicate stable field ID: ${field.id}` });
      } else {
        ids.add(field.id);
      }
      if (field.fields) visit(field.fields, `${fieldPath}/fields`);
      if (field.columns) {
        for (const [columnIndex, column] of field.columns.entries()) {
          if (ids.has(column.id)) {
            issues.push({ path: `${fieldPath}/columns/${columnIndex}/id`, message: `Duplicate stable field ID: ${column.id}` });
          } else {
            ids.add(column.id);
          }
        }
      }
      if (field.options) {
        const values = new Set<string>();
        for (const [optionIndex, option] of field.options.entries()) {
          if (values.has(option.value)) {
            issues.push({ path: `${fieldPath}/options/${optionIndex}/value`, message: `Duplicate option value: ${option.value}` });
          }
          values.add(option.value);
        }
      }
    }
  };

  visit(definition.fields, "/fields");
  if (!definition.supportedLocales.includes(definition.defaultLocale)) {
    issues.push({ path: "/defaultLocale", message: "Default locale must be included in supportedLocales." });
  }
  if (definition.schemaVersion === "0.2.0") issues.push(...validateTemplateRules(definition));
  return { valid: issues.length === 0, issues };
}
