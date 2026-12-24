import Ajv2020 from "ajv/dist/2020.js";
import type { AnySchema } from "ajv";
import schema from "../../../schemas/document-model/0.1.0.schema.json";
import type { DocumentModel } from "./types";

const ajv = new Ajv2020({ allErrors: true, strict: true });
const validateSchema = ajv.compile(schema as AnySchema);

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export function validateDocumentModel(value: unknown): ValidationResult {
  if (!validateSchema(value)) {
    return {
      valid: false,
      issues: (validateSchema.errors ?? []).map((error) => ({
        path: error.instancePath,
        message: error.message ?? "Schema validation failed",
      })),
    };
  }

  const model = value as DocumentModel;
  const issues: ValidationIssue[] = [];

  for (const block of model.blocks) {
    if (block.type !== "table") continue;
    for (const row of block.rows) {
      if (row.cells.length !== block.columns.length) {
        issues.push({
          path: `/blocks/${block.id}/rows/${row.id}/cells`,
          message: `Expected ${block.columns.length} cells, received ${row.cells.length}`,
        });
      }
    }
  }

  return { valid: issues.length === 0, issues };
}
