import type { WorkspaceId } from "./workspace-id";

export type WorkspaceStatus = "active" | "archived";

export interface Workspace {
  readonly id: WorkspaceId;
  readonly name: string;
  readonly status: WorkspaceStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Persistence port owned by the Workspace module.
 * Implementations must preserve IDs and timestamps and reject duplicate IDs.
 */
export interface WorkspaceRepository {
  create(workspace: Workspace): Promise<void>;
  getById(id: WorkspaceId): Promise<Workspace | null>;
  list(): Promise<readonly Workspace[]>;
}
