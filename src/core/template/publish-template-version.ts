import { TemplateDefinitionValidationError, TemplateVersionClockError, TemplateVersionConflictError } from "./errors.ts";
import { validateTemplateDefinition } from "./validate.ts";
import type { TemplateDefinition, TemplateVersion, TemplateVersionDependencies } from "./types.ts";

export interface PublishTemplateVersionInput {
  readonly workspaceId: string;
  readonly definition: TemplateDefinition;
}

function parseVersion(value: string): readonly [number, number, number] {
  const match = /^(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$/u.exec(value);
  if (!match) throw new TemplateVersionConflictError("Template version must use numeric major.minor.patch.");
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareVersions(left: string, right: string): number {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

export async function publishTemplateVersion(
  input: PublishTemplateVersionInput,
  dependencies: TemplateVersionDependencies,
): Promise<TemplateVersion> {
  const validation = validateTemplateDefinition(input.definition);
  if (!validation.valid) {
    throw new TemplateDefinitionValidationError(validation.issues.map((issue) => `${issue.path}: ${issue.message}`).join("; "));
  }

  const latest = await dependencies.repository.getLatestVersion(input.workspaceId, input.definition.templateId);
  if (latest && compareVersions(input.definition.version, latest.version) <= 0) {
    throw new TemplateVersionConflictError("A published template version must be newer than the latest published version.");
  }

  const now = dependencies.clock.now();
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new TemplateVersionClockError();

  const contentSha256 = await dependencies.fingerprint.sha256(input.definition);
  if (!/^[a-f0-9]{64}$/u.test(contentSha256)) {
    throw new TemplateVersionConflictError("Template fingerprint must be a lowercase SHA-256 hex digest.");
  }

  const version: TemplateVersion = deepFreeze({
    id: dependencies.idGenerator.next(),
    workspaceId: input.workspaceId,
    templateId: input.definition.templateId,
    version: input.definition.version,
    status: "published",
    definition: structuredClone(input.definition),
    contentSha256,
    publishedAt: now.toISOString(),
  });

  // The repository must enforce unique (workspaceId, templateId, version) and monotonic publication atomically.
  await dependencies.repository.publish(version);
  return version;
}
