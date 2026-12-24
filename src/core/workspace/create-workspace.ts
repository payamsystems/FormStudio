import type { Clock, IdGenerator } from "../shared/ports.ts";
import { WorkspaceClockError, WorkspaceNameValidationError } from "./errors.ts";
import type { Workspace, WorkspaceRepository } from "./types.ts";
import { asWorkspaceId } from "./workspace-id.ts";

export interface CreateWorkspaceInput {
  name: string;
}

export interface CreateWorkspaceDependencies {
  clock: Clock;
  idGenerator: IdGenerator;
  repository: WorkspaceRepository;
}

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
