import assert from "node:assert/strict";
import test from "node:test";
import { createWorkspace } from "../src/core/workspace/create-workspace.ts";
import { asWorkspaceId } from "../src/core/workspace/workspace-id.ts";
import { WorkspaceNameValidationError, WorkspaceClockError } from "../src/core/workspace/errors.ts";

const fixedTime = new Date("2026-12-24T10:00:00.000Z");

function dependencies(overrides = {}) {
  const state = { created: [] };
  return {
    state,
    clock: { now: () => new Date(fixedTime) },
    idGenerator: { next: () => "workspace:local-001" },
    repository: {
      create: async (workspace) => { state.created.push(workspace); },
      getById: async () => null,
      list: async () => state.created,
    },
    ...overrides,
  };
}

test("creates a local workspace with normalized name and injected identity/time", async () => {
  const deps = dependencies();
  const workspace = await createWorkspace({ name: "  Personal workspace  " }, deps);

  assert.equal(workspace.id, "workspace:local-001");
  assert.equal(workspace.name, "Personal workspace");
  assert.equal(workspace.status, "active");
  assert.equal(workspace.createdAt, "2026-12-24T10:00:00.000Z");
  assert.equal(workspace.updatedAt, workspace.createdAt);
  assert.equal(deps.state.created.length, 1);
});

test("rejects an empty workspace name before persistence", async () => {
  const deps = dependencies();
  await assert.rejects(
    createWorkspace({ name: "   " }, deps),
    WorkspaceNameValidationError,
  );
  assert.equal(deps.state.created.length, 0);
});

test("rejects control characters in a workspace name", async () => {
  const deps = dependencies();
  await assert.rejects(
    createWorkspace({ name: "Personal\nWorkspace" }, deps),
    WorkspaceNameValidationError,
  );
  assert.equal(deps.state.created.length, 0);
});

test("rejects names longer than 120 Unicode code points", async () => {
  const deps = dependencies();
  await assert.rejects(
    createWorkspace({ name: "ا".repeat(121) }, deps),
    WorkspaceNameValidationError,
  );
  assert.equal(deps.state.created.length, 0);
});

test("rejects an invalid clock value", async () => {
  const deps = dependencies({ clock: { now: () => new Date(Number.NaN) } });
  await assert.rejects(
    createWorkspace({ name: "Personal" }, deps),
    WorkspaceClockError,
  );
  assert.equal(deps.state.created.length, 0);
});

test("validates workspace IDs without binding the core to a UUID implementation", () => {
  assert.equal(asWorkspaceId("workspace:local-001"), "workspace:local-001");
  assert.throws(() => asWorkspaceId("../outside"), TypeError);
});

test("propagates repository failures without reporting a successful workspace creation", async () => {
  const deps = dependencies({
    repository: {
      create: async () => { throw new Error("storage unavailable"); },
      getById: async () => null,
      list: async () => [],
    },
  });
  await assert.rejects(
    createWorkspace({ name: "Personal" }, deps),
    /storage unavailable/u,
  );
});
