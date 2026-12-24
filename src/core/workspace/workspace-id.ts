/** A branded identifier prevents accidental mixing with unrelated strings. */
export type WorkspaceId = string & { readonly __brand: "WorkspaceId" };

const WORKSPACE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u;

export function asWorkspaceId(value: string): WorkspaceId {
  if (!WORKSPACE_ID_PATTERN.test(value)) {
    throw new TypeError("Workspace ID must be 1–128 safe identifier characters.");
  }
  return value as WorkspaceId;
}
