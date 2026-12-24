import { BackupValidationError } from "./errors.ts";

export function canonicalJsonStringify(value: unknown): string {
  const issues: { path: string; message: string }[] = [];
  const active = new WeakSet<object>();
  const normalize = (input: unknown, path: string): unknown => {
    if (input === null || typeof input === "string" || typeof input === "boolean") return input;
    if (typeof input === "number") {
      if (!Number.isFinite(input)) issues.push({ path, message: "JSON numbers must be finite." });
      return input;
    }
    if (Array.isArray(input)) {
      if (active.has(input)) {
        issues.push({ path, message: "Circular references cannot be serialized as JSON." });
        return null;
      }
      active.add(input);
      const result = Array.from(input, (item, index) => normalize(item, `${path}/${index}`));
      active.delete(input);
      return result;
    }
    if (typeof input === "object") {
      if (active.has(input)) {
        issues.push({ path, message: "Circular references cannot be serialized as JSON." });
        return null;
      }
      const prototype = Object.getPrototypeOf(input);
      if (prototype !== Object.prototype && prototype !== null) {
        issues.push({ path, message: "Only plain JSON objects can be serialized." });
        return null;
      }
      active.add(input);
      const record = input as Record<string, unknown>;
      const result = Object.fromEntries(Object.keys(record).sort().map((key) => [key, normalize(record[key], `${path}/${key}`)]));
      active.delete(input);
      return result;
    }
    issues.push({ path, message: "Value is not representable in JSON." });
    return null;
  };
  const normalized = normalize(value, "");
  if (issues.length > 0) throw new BackupValidationError(issues);
  const serialized = JSON.stringify(normalized);
  if (typeof serialized !== "string") {
    throw new BackupValidationError([{ path: "", message: "Value could not be serialized as JSON." }]);
  }
  return serialized;
}
