import type { Clock, IdGenerator } from "../shared/ports";
import { WorkspaceClockError, WorkspaceNameValidationError } from "./errors";
import type { Workspace, WorkspaceRepository } from "./types";
import { asWorkspaceId } from "./workspace-id";

export interface CreateWorkspaceInput {
  name: string;
}

export interface CreateWorkspaceDependencies {
  clock: Clock;
  idGenerator: IdGenerator;
  repository: WorkspaceRepository;
}

/**
 * Creates a local workspace without accounts, network access, or storage-specific APIs.
 * The caller supplies time, IDs, and persistence through explicit ports.
 */
export async function createWorkspace(
  input: CreateWorkspaceInput,
  dependencies: CreateWorkspaceDependencies,
): Promise<Workspace> {
  const name = input.name.trim();
  const length = [...name].length;

  if (length === 0) {
    throw new WorkspaceNameValidationError("Workspace name cannot be empty.");
  }
  if (length > 120) {
    throw new WorkspaceNameValidationError("Workspace name cannot exceed 120 characters.");
  }
  if (/[\u0000-\u001F\u007F]/u.test(name)) {
    throw new WorkspaceNameValidationError("Workspace name cannot contain control characters.");
  }

  const now = dependencies.clock.now();
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new WorkspaceClockError();
  }

  const timestamp = now.toISOString();
  const workspace: Workspace = {
    id: asWorkspaceId(dependencies.idGenerator.next()),
    name,
    status: "active",
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  await dependencies.repository.create(workspace);
  return workspace;
}
