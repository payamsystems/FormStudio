import type { CalculationExpression, ConditionExpression, TemplateDefinition, TemplateField } from "./types.ts";

export interface RuleValidationIssue {
  readonly path: string;
  readonly message: string;
}

export interface TemplateRuleEvaluation {
  readonly visibleFieldIds: ReadonlySet<string>;
  readonly requiredFieldIds: ReadonlySet<string>;
  readonly computedValues: Readonly<Record<string, number | null>>;
  readonly issues: readonly RuleValidationIssue[];
}

const MAX_EXPRESSION_DEPTH = 12;
const MAX_EXPRESSION_NODES = 100;

type JsonValue = string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

function collectFields(fields: readonly TemplateField[], output = new Map<string, TemplateField>()): Map<string, TemplateField> {
  for (const field of fields) {
    output.set(field.id, field);
    if (field.type === "group") collectFields(field.fields ?? [], output);
  }
  return output;
}

function walkCondition(expression: ConditionExpression, visit: (expression: Exclude<ConditionExpression, { op: "and" | "or" | "not" }>) => void, depth = 1, count = { value: 0 }): void {
  count.value += 1;
  if (depth > MAX_EXPRESSION_DEPTH || count.value > MAX_EXPRESSION_NODES) throw new Error("Condition expression exceeds complexity limits.");
  switch (expression.op) {
    case "and":
    case "or":
      expression.conditions.forEach((child) => walkCondition(child, visit, depth + 1, count));
      return;
    case "not":
      walkCondition(expression.condition, visit, depth + 1, count);
      return;
    default:
      visit(expression);
  }
}

function walkCalculation(expression: CalculationExpression, visit: (fieldId: string) => void, depth = 1, count = { value: 0 }): void {
  count.value += 1;
  if (depth > MAX_EXPRESSION_DEPTH || count.value > MAX_EXPRESSION_NODES) throw new Error("Calculation expression exceeds complexity limits.");
  switch (expression.op) {
    case "field": visit(expression.fieldId); return;
    case "literal":
    case "countTableRows":
      return;
    case "sumTableColumn":
      return;
    case "add":
    case "subtract":
    case "multiply":
    case "divide":
      walkCalculation(expression.left, visit, depth + 1, count);
      walkCalculation(expression.right, visit, depth + 1, count);
      return;
  }
}

export function validateTemplateRules(definition: TemplateDefinition): readonly RuleValidationIssue[] {
  const issues: RuleValidationIssue[] = [];
  const fields = new Map(definition.fields.map((field) => [field.id, field]));
  const calculations = new Map<string, CalculationExpression>();

  const validateCondition = (expression: ConditionExpression | undefined, path: string): void => {
    if (!expression) return;
    try {
      walkCondition(expression, (condition) => {
        const field = fields.get(condition.fieldId);
        if (!field) {
          issues.push({ path, message: `Condition references unknown field: ${condition.fieldId}` });
          return;
        }
        if (condition.op === "greaterThan" || condition.op === "greaterThanOrEqual" || condition.op === "lessThan" || condition.op === "lessThanOrEqual") {
          if ((field.type !== "integer" && field.type !== "decimal") || typeof condition.value !== "number" || !Number.isFinite(condition.value)) {
            issues.push({ path, message: "Numeric comparison conditions accept only numeric fields and finite numeric values." });
          }
        } else if (condition.op === "contains") {
          if (!["text", "textarea", "multiSelect"].includes(field.type) || typeof condition.value !== "string") {
            issues.push({ path, message: "Contains conditions accept text or multi-select fields with string values." });
          }
        } else if (condition.op === "equals" || condition.op === "notEquals") {
          const expectedType = field.type === "integer" || field.type === "decimal" ? "number"
            : field.type === "boolean" ? "boolean"
            : ["text", "textarea", "date", "time", "dateTime", "select", "multiSelect"].includes(field.type) ? "string" : "unsupported";
          if (expectedType === "unsupported" || typeof condition.value !== expectedType) {
            issues.push({ path, message: "Equality conditions must use a value compatible with the referenced field type." });
          }
        }
      });
    } catch (error) {
      issues.push({ path, message: error instanceof Error ? error.message : "Invalid condition expression." });
    }
  };

  const validateCalculation = (field: TemplateField, path: string): void => {
    const expression = field.calculation;
    if (!expression) return;
    if (field.type !== "integer" && field.type !== "decimal") {
      issues.push({ path, message: "Calculated fields must use integer or decimal data types." });
    }
    try {
      walkCalculation(expression, (fieldId) => {
        const referencedField = fields.get(fieldId);
        if (!referencedField) issues.push({ path, message: `Calculation references unknown field: ${fieldId}` });
        else if (referencedField.type !== "integer" && referencedField.type !== "decimal") {
          issues.push({ path, message: `Calculation field reference must be numeric: ${fieldId}` });
        }
        if (fieldId === field.id) issues.push({ path, message: "A calculation cannot reference itself." });
      });
      const visitTables = (node: CalculationExpression): void => {
        if (node.op === "sumTableColumn" || node.op === "countTableRows") {
          const table = fields.get(node.tableId);
          if (!table || table.type !== "table") {
            issues.push({ path, message: `Calculation references unknown table: ${node.tableId}` });
          } else if (node.op === "sumTableColumn" && !(table.columns ?? []).some((column) => column.id === node.columnId && (column.valueType === "integer" || column.valueType === "decimal"))) {
            issues.push({ path, message: `Sum requires a numeric table column: ${node.columnId}` });
          }
        }
        if (node.op === "add" || node.op === "subtract" || node.op === "multiply" || node.op === "divide") {
          visitTables(node.left); visitTables(node.right);
        }
      };
      visitTables(expression);
      calculations.set(field.id, expression);
    } catch (error) {
      issues.push({ path, message: error instanceof Error ? error.message : "Invalid calculation expression." });
    }
  };

  const visit = (items: readonly TemplateField[], path: string): void => {
    items.forEach((field, index) => {
      const fieldPath = `${path}/${index}`;
      if (path !== "/fields" && (field.visibleWhen || field.requiredWhen || field.calculation)) {
        issues.push({ path: fieldPath, message: "Schema 0.1.0 rules and calculations currently target top-level fields only." });
      } else {
        validateCondition(field.visibleWhen, fieldPath + "/visibleWhen");
        validateCondition(field.requiredWhen, fieldPath + "/requiredWhen");
        validateCalculation(field, fieldPath + "/calculation");
      }
      if (field.type === "group") visit(field.fields ?? [], fieldPath + "/fields");
    });
  };
  visit(definition.fields, "/fields");

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const hasCycle = (fieldId: string): boolean => {
    if (visiting.has(fieldId)) return true;
    if (visited.has(fieldId)) return false;
    visiting.add(fieldId);
    const expression = calculations.get(fieldId);
    let cycle = false;
    if (expression) walkCalculation(expression, (dependency) => {
      if (calculations.has(dependency) && hasCycle(dependency)) cycle = true;
    });
    visiting.delete(fieldId);
    visited.add(fieldId);
    return cycle;
  };
  for (const fieldId of calculations.keys()) {
    if (hasCycle(fieldId)) {
      issues.push({ path: `/fields/${fieldId}/calculation`, message: "Calculated fields cannot contain circular dependencies." });
      break;
    }
  }
  return issues;
}

function getFieldValue(data: Readonly<Record<string, unknown>>, fieldId: string): unknown {
  return data[fieldId];
}

function evaluateCondition(expression: ConditionExpression, data: Readonly<Record<string, unknown>>): boolean {
  switch (expression.op) {
    case "and": return expression.conditions.every((child) => evaluateCondition(child, data));
    case "or": return expression.conditions.some((child) => evaluateCondition(child, data));
    case "not": return !evaluateCondition(expression.condition, data);
    case "isEmpty": {
      const value = getFieldValue(data, expression.fieldId);
      return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
    }
    case "isNotEmpty": return !evaluateCondition({ op: "isEmpty", fieldId: expression.fieldId }, data);
    case "contains": {
      const value = getFieldValue(data, expression.fieldId);
      return typeof value === "string" ? value.includes(String(expression.value ?? ""))
        : Array.isArray(value) ? value.includes(expression.value) : false;
    }
    case "equals": return getFieldValue(data, expression.fieldId) === expression.value;
    case "notEquals": return getFieldValue(data, expression.fieldId) !== expression.value;
    case "greaterThan": { const value = getFieldValue(data, expression.fieldId); return typeof value === "number" && Number.isFinite(value) && typeof expression.value === "number" && value > expression.value; }
    case "greaterThanOrEqual": { const value = getFieldValue(data, expression.fieldId); return typeof value === "number" && Number.isFinite(value) && typeof expression.value === "number" && value >= expression.value; }
    case "lessThan": { const value = getFieldValue(data, expression.fieldId); return typeof value === "number" && Number.isFinite(value) && typeof expression.value === "number" && value < expression.value; }
    case "lessThanOrEqual": { const value = getFieldValue(data, expression.fieldId); return typeof value === "number" && Number.isFinite(value) && typeof expression.value === "number" && value <= expression.value; }
  }
}

export function evaluateTemplateRules(
  definition: TemplateDefinition,
  sourceData: Readonly<Record<string, unknown>>,
): TemplateRuleEvaluation {
  const issues: RuleValidationIssue[] = [];
  const fields = collectFields(definition.fields);
  const data: Record<string, unknown> = { ...sourceData };
  const computedValues: Record<string, number | null> = {};
  const evaluating = new Set<string>();
  const evaluated = new Set<string>();

  const evaluateCalculation = (expression: CalculationExpression): number | null => {
    switch (expression.op) {
      case "literal": return expression.value;
      case "field": {
        const field = fields.get(expression.fieldId);
        if (field?.calculation) return evaluateField(expression.fieldId);
        const value = data[expression.fieldId];
        return typeof value === "number" && Number.isFinite(value) ? value : null;
      }
      case "countTableRows": {
        const rows = data[expression.tableId];
        return Array.isArray(rows) ? rows.length : 0;
      }
      case "sumTableColumn": {
        const rows = data[expression.tableId];
        if (!Array.isArray(rows)) return 0;
        return rows.reduce<number>((sum, row) => {
          if (row === null || typeof row !== "object" || Array.isArray(row)) return sum;
          const value = (row as Record<string, unknown>)[expression.columnId];
          return typeof value === "number" && Number.isFinite(value) ? sum + value : sum;
        }, 0);
      }
      case "add":
      case "subtract":
      case "multiply":
      case "divide": {
        const left = evaluateCalculation(expression.left);
        const right = evaluateCalculation(expression.right);
        if (left === null || right === null) return null;
        if (expression.op === "add") return left + right;
        if (expression.op === "subtract") return left - right;
        if (expression.op === "multiply") return left * right;
        if (right === 0) return null;
        return left / right;
      }
    }
  };

  const evaluateField = (fieldId: string): number | null => {
    if (evaluated.has(fieldId)) return computedValues[fieldId] ?? null;
    if (evaluating.has(fieldId)) {
      issues.push({ path: `/fields/${fieldId}/calculation`, message: "Circular calculation dependency detected." });
      return null;
    }
    const field = fields.get(fieldId);
    if (!field?.calculation) return null;
    evaluating.add(fieldId);
    const value = evaluateCalculation(field.calculation);
    evaluating.delete(fieldId);
    evaluated.add(fieldId);
    const safeValue = value !== null && Number.isFinite(value) ? value : null;
    computedValues[fieldId] = safeValue;
    data[fieldId] = safeValue;
    if (safeValue === null) issues.push({ path: `/fields/${fieldId}/calculation`, message: "Calculation could not produce a finite number (check missing values or division by zero)." });
    return safeValue;
  };

  for (const field of fields.values()) if (field.calculation) evaluateField(field.id);

  const visibleFieldIds = new Set<string>();
  const requiredFieldIds = new Set<string>();
  for (const field of fields.values()) {
    if (!field.visibleWhen || evaluateCondition(field.visibleWhen, data)) visibleFieldIds.add(field.id);
    if (field.required || (field.requiredWhen && evaluateCondition(field.requiredWhen, data))) requiredFieldIds.add(field.id);
  }

  return { visibleFieldIds, requiredFieldIds, computedValues, issues };
}

export type { JsonValue };
