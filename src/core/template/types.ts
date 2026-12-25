import type { IdGenerator } from "../shared/ports.ts";

export type TemplateFieldType =
  | "text" | "textarea" | "integer" | "decimal" | "boolean"
  | "date" | "time" | "dateTime" | "select" | "multiSelect"
  | "signature" | "image" | "file" | "group" | "table";

export type ConditionExpression =
  | { readonly op: "equals" | "notEquals" | "contains" | "greaterThan" | "greaterThanOrEqual" | "lessThan" | "lessThanOrEqual"; readonly fieldId: string; readonly value: string | number | boolean }
  | { readonly op: "isEmpty" | "isNotEmpty"; readonly fieldId: string }
  | { readonly op: "and" | "or"; readonly conditions: readonly ConditionExpression[] }
  | { readonly op: "not"; readonly condition: ConditionExpression };

export type CalculationExpression =
  | { readonly op: "literal"; readonly value: number }
  | { readonly op: "field"; readonly fieldId: string }
  | { readonly op: "add" | "subtract" | "multiply" | "divide"; readonly left: CalculationExpression; readonly right: CalculationExpression }
  | { readonly op: "sumTableColumn"; readonly tableId: string; readonly columnId: string }
  | { readonly op: "countTableRows"; readonly tableId: string };

export interface TemplateField {
  readonly id: string;
  readonly type: TemplateFieldType;
  readonly label: Readonly<Record<string, string>>;
  readonly helpText?: Readonly<Record<string, string>>;
  readonly required?: boolean;
  readonly defaultValue?: unknown;
  readonly constraints?: Readonly<Record<string, unknown>>;
  readonly visibleWhen?: ConditionExpression;
  readonly requiredWhen?: ConditionExpression;
  readonly calculation?: CalculationExpression;
  readonly options?: readonly { readonly value: string; readonly label: Readonly<Record<string, string>> }[];
  readonly repeatable?: boolean;
  readonly fields?: readonly TemplateField[];
  readonly columns?: readonly {
    readonly id: string;
    readonly label: Readonly<Record<string, string>>;
    readonly valueType: "text" | "integer" | "decimal" | "date" | "boolean";
    readonly required?: boolean;
  }[];
}

export interface TemplateDefinition {
  readonly schemaVersion: "0.1.0" | "0.2.0";
  readonly templateId: string;
  readonly version: string;
  readonly defaultLocale: string;
  readonly supportedLocales: readonly string[];
  readonly metadata?: {
    readonly name?: Readonly<Record<string, string>>;
    readonly description?: Readonly<Record<string, string>>;
    readonly category?: string;
  };
  readonly fields: readonly TemplateField[];
}

export interface TemplateVersion {
  readonly id: string;
  readonly workspaceId: string;
  readonly templateId: string;
  readonly version: string;
  readonly status: "published";
  readonly definition: TemplateDefinition;
  readonly contentSha256: string;
  readonly publishedAt: string;
}

export interface TemplateVersionRepository {
  getVersion(workspaceId: string, templateId: string, version: string): Promise<TemplateVersion | null>;
  getLatestVersion(workspaceId: string, templateId: string): Promise<TemplateVersion | null>;
  publish(version: TemplateVersion): Promise<void>;
}

export interface TemplateVersionFingerprint {
  sha256(definition: TemplateDefinition): Promise<string>;
}

export interface TemplateVersionDependencies {
  readonly clock: { now(): Date };
  readonly idGenerator: IdGenerator;
  readonly repository: TemplateVersionRepository;
  readonly fingerprint: TemplateVersionFingerprint;
}

/** Mutable workspace-local editing state. Published TemplateVersion records remain immutable. */
export interface TemplateDraft {
  readonly id: string;
  readonly workspaceId: string;
  readonly templateId: string;
  readonly baseVersion?: string;
  readonly definition: TemplateDefinition;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TemplateDraftRepository {
  getById(draftId: string): Promise<TemplateDraft | null>;
  getByTemplateId(workspaceId: string, templateId: string): Promise<TemplateDraft | null>;
  listByWorkspace(workspaceId: string): Promise<readonly TemplateDraft[]>;
  save(draft: TemplateDraft): Promise<void>;
  delete(draftId: string): Promise<void>;
}
