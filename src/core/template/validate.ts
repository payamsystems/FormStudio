import Ajv2020 from "ajv/dist/2020.js";
import type { AnySchema } from "ajv";
import schema from "../../../schemas/template-schema/0.1.0.schema.json" with { type: "json" };
import type { TemplateDefinition, TemplateField } from "./types.ts";

const ajv = new Ajv2020({ allErrors: true, strict: true });
const validateSchema = ajv.compile(schema as AnySchema);

export interface TemplateValidationIssue {
  readonly path: string;
  readonly message: string;
}

export interface TemplateValidationResult {
  readonly valid: boolean;
  readonly issues: readonly TemplateValidationIssue[];
}

export function validateTemplateDefinition(value: unknown): TemplateValidationResult {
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
  return { valid: issues.length === 0, issues };
}
