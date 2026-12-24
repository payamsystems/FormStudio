import type { TemplateField, TemplateVersion } from "../template/types.ts";
import type { RecordData } from "./types.ts";
import { RecordDataValidationError } from "./errors.ts";

type Issue = { readonly path: string; readonly message: string };

function isObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isJsonValue(value: unknown, seen = new Set<object>()): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object") return false;
  if (seen.has(value)) return false;
  seen.add(value);
  const valid = Array.isArray(value)
    ? value.every((item) => isJsonValue(item, seen))
    : isObject(value) && Object.values(value).every((item) => isJsonValue(item, seen));
  seen.delete(value);
  return valid;
}

function validScalar(type: string, value: unknown, field: TemplateField): boolean {
  switch (type) {
    case "text":
    case "textarea":
      return typeof value === "string"
        && (field.constraints?.minLength === undefined || value.length >= Number(field.constraints.minLength))
        && (field.constraints?.maxLength === undefined || value.length <= Number(field.constraints.maxLength))
        && (field.constraints?.pattern === undefined || (() => {
          try { return new RegExp(String(field.constraints?.pattern), "u").test(value); }
          catch { return false; }
        })());
    case "integer":
      return typeof value === "number" && Number.isInteger(value)
        && (field.constraints?.minimum === undefined || value >= Number(field.constraints.minimum))
        && (field.constraints?.maximum === undefined || value <= Number(field.constraints.maximum));
    case "decimal":
      return typeof value === "number" && Number.isFinite(value)
        && (field.constraints?.minimum === undefined || value >= Number(field.constraints.minimum))
        && (field.constraints?.maximum === undefined || value <= Number(field.constraints.maximum));
    case "boolean":
      return typeof value === "boolean";
    case "date":
      return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value);
    case "time":
      return typeof value === "string" && /^\d{2}:\d{2}(?::\d{2})?$/u.test(value);
    case "dateTime":
      return typeof value === "string" && !Number.isNaN(Date.parse(value));
    case "select":
      return typeof value === "string" && (field.options ?? []).some((option) => option.value === value);
    case "multiSelect":
      return Array.isArray(value) && value.every((item) =>
        typeof item === "string" && (field.options ?? []).some((option) => option.value === item));
    case "signature":
    case "image":
    case "file":
      return isObject(value)
        && typeof value.assetId === "string" && value.assetId.length > 0
        && typeof value.mediaType === "string" && value.mediaType.length > 0;
    default:
      return false;
  }
}

function validateFields(fields: readonly TemplateField[], values: Record<string, unknown>, path: string, issues: Issue[]): void {
  const known = new Set(fields.map((field) => field.id));
  for (const key of Object.keys(values)) {
    if (!known.has(key)) issues.push({ path: `${path}/${key}`, message: "Unknown field ID." });
  }

  for (const field of fields) {
    const fieldPath = `${path}/${field.id}`;
    const present = Object.prototype.hasOwnProperty.call(values, field.id);
    if (!present) {
      if (field.required) issues.push({ path: fieldPath, message: "Required value is missing." });
      continue;
    }
    const value = values[field.id];

    if (field.type === "group") {
      if (field.repeatable) {
        if (!Array.isArray(value)) {
          issues.push({ path: fieldPath, message: "Expected an array of group entries." });
        } else {
          value.forEach((entry, index) => {
            if (!isObject(entry)) issues.push({ path: `${fieldPath}/${index}`, message: "Expected a group object." });
            else validateFields(field.fields ?? [], entry, `${fieldPath}/${index}`, issues);
          });
        }
      } else if (!isObject(value)) {
        issues.push({ path: fieldPath, message: "Expected a group object." });
      } else {
        validateFields(field.fields ?? [], value, fieldPath, issues);
      }
      continue;
    }

    if (field.type === "table") {
      if (!Array.isArray(value)) {
        issues.push({ path: fieldPath, message: "Expected an array of table rows." });
        continue;
      }
      const columns = field.columns ?? [];
      const columnIds = new Set(columns.map((column) => column.id));
      value.forEach((row, rowIndex) => {
        const rowPath = `${fieldPath}/${rowIndex}`;
        if (!isObject(row)) {
          issues.push({ path: rowPath, message: "Expected a table row object." });
          return;
        }
        for (const key of Object.keys(row)) {
          if (!columnIds.has(key)) issues.push({ path: `${rowPath}/${key}`, message: "Unknown table column ID." });
        }
        for (const column of columns) {
          const cell = row[column.id];
          if (cell === undefined) {
            if (column.required) issues.push({ path: `${rowPath}/${column.id}`, message: "Required table cell is missing." });
          } else if (!validScalar(column.valueType, cell, { id: column.id, type: column.valueType, label: column.label })) {
            issues.push({ path: `${rowPath}/${column.id}`, message: `Invalid value for ${column.valueType} column.` });
          }
        }
      });
      continue;
    }

    if (!validScalar(field.type, value, field)) {
      issues.push({ path: fieldPath, message: `Invalid value for ${field.type} field.` });
    }
  }
}

export function validateRecordData(template: TemplateVersion, data: unknown): asserts data is RecordData {
  const issues: Issue[] = [];
  if (!isObject(data)) {
    throw new RecordDataValidationError([{ path: "/", message: "Record data must be a JSON object keyed by stable field IDs." }]);
  }
  if (!isJsonValue(data)) {
    throw new RecordDataValidationError([{ path: "/", message: "Record data must contain only finite, acyclic JSON values." }]);
  }
  validateFields(template.definition.fields, data, "", issues);
  if (issues.length > 0) throw new RecordDataValidationError(issues);
}
