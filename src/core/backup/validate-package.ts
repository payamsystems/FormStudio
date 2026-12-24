import Ajv2020 from "ajv/dist/2020.js";
import type { AnySchema } from "ajv";
import schema from "../../../schemas/backup-manifest/0.1.0.schema.json" with { type: "json" };
import type { BackupPackage, BackupPackageLimits } from "./types.ts";
import { BackupLimitExceededError, BackupValidationError } from "./errors.ts";

const ajv = new Ajv2020({ allErrors: true, strict: true });
const validateManifestSchema = ajv.compile(schema as AnySchema);

export async function validateBackupPackage(
  pkg: BackupPackage,
  fingerprint: { sha256(content: Uint8Array): Promise<string> },
  limits: BackupPackageLimits,
): Promise<void> {
  const issues: { path: string; message: string }[] = [];
  if (!validateManifestSchema(pkg.manifest)) {
    issues.push(...(validateManifestSchema.errors ?? []).map((error) => ({
      path: error.instancePath,
      message: error.message ?? "Manifest schema validation failed.",
    })));
  }
  if (issues.length > 0) throw new BackupValidationError(issues);

  const manifest = pkg.manifest;
  if (manifest.entryCount !== manifest.entries.length) {
    issues.push({ path: "/entryCount", message: "Entry count does not match the manifest entries." });
  }
  if (manifest.entries.length > limits.maxEntries) {
    throw new BackupLimitExceededError("Backup contains more entries than the configured limit.");
  }

  const descriptorPaths = new Set<string>();
  const descriptorIds = new Set<string>();
  const payloadPaths = new Set<string>();
  let totalSize = 0;

  for (const descriptor of manifest.entries) {
    const path = descriptor.path;
    if (path.includes("\\") || path.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) {
      issues.push({ path: `/entries/${descriptor.id}/path`, message: "Entry path is not a normalized relative path." });
    }
    if (descriptorPaths.has(path)) issues.push({ path: `/entries/${descriptor.id}/path`, message: "Duplicate entry path." });
    if (descriptorIds.has(descriptor.id)) issues.push({ path: `/entries/${descriptor.id}/id`, message: "Duplicate entry ID." });
    descriptorPaths.add(path);
    descriptorIds.add(descriptor.id);
    if (descriptor.kind === "asset" && descriptor.contentSha256 !== undefined && descriptor.contentSha256 !== descriptor.sha256) {
      issues.push({ path: `/entries/${descriptor.id}/contentSha256`, message: "Asset content digest metadata must match the manifest SHA-256." });
    }
    if (descriptor.sizeBytes > limits.maxEntryBytes) throw new BackupLimitExceededError(`Entry ${descriptor.id} exceeds the configured size limit.`);
    totalSize += descriptor.sizeBytes;
  }

  if (totalSize > limits.maxTotalBytes) throw new BackupLimitExceededError("Backup exceeds the configured total size limit.");
  if (manifest.totalSizeBytes !== totalSize) {
    issues.push({ path: "/totalSizeBytes", message: "Total size does not match the manifest entries." });
  }

  const payloadByPath = new Map<string, BackupPackage["entries"][number]>();
  for (const entry of pkg.entries) {
    if (payloadByPath.has(entry.path)) issues.push({ path: `/entries/${entry.id}/path`, message: "Duplicate payload path." });
    payloadByPath.set(entry.path, entry);
    payloadPaths.add(entry.path);
  }

  for (const descriptor of manifest.entries) {
    const payload = payloadByPath.get(descriptor.path);
    if (!payload) {
      issues.push({ path: `/entries/${descriptor.id}`, message: "Manifest entry payload is missing." });
      continue;
    }
    if (payload.id !== descriptor.id || payload.kind !== descriptor.kind || payload.mediaType !== descriptor.mediaType
      || payload.entityId !== descriptor.entityId || payload.fileName !== descriptor.fileName
      || payload.contentSha256 !== descriptor.contentSha256 || payload.createdAt !== descriptor.createdAt) {
      issues.push({ path: `/entries/${descriptor.id}`, message: "Payload metadata does not match the manifest." });
    }
    if (!(payload.content instanceof Uint8Array)) {
      issues.push({ path: `/entries/${descriptor.id}/content`, message: "Payload content must be bytes." });
      continue;
    }
    if (payload.content.byteLength !== descriptor.sizeBytes) {
      issues.push({ path: `/entries/${descriptor.id}/sizeBytes`, message: "Payload size does not match the manifest." });
    }
    const digest = await fingerprint.sha256(payload.content);
    if (digest !== descriptor.sha256) {
      issues.push({ path: `/entries/${descriptor.id}/sha256`, message: "Payload digest does not match the manifest." });
    }
  }

  for (const path of payloadPaths) {
    if (!descriptorPaths.has(path)) issues.push({ path: "/entries", message: `Undeclared payload entry: ${path}` });
  }
  if (issues.length > 0) throw new BackupValidationError(issues);
}
