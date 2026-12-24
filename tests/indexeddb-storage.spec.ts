import { test, expect } from "@playwright/test";

async function openAdapter(page, databaseName) {
  return page.evaluate(async ({ databaseName }) => {
    const { IndexedDbStorageAdapterFactory } = await import("/src/platform/pwa/indexeddb-storage.ts");
    const factory = new IndexedDbStorageAdapterFactory({ factory: indexedDB, databaseName });
    return factory.open();
  }, { databaseName });
}

test("real Chromium IndexedDB data survives page reload and connection close", async ({ page }, testInfo) => {
  const databaseName = `formstudio-browser-reload-${testInfo.testId.replace(/[^A-Za-z0-9_-]/gu, "-")}`;
  await page.goto("/");

  await page.evaluate(async ({ databaseName }) => {
    const { IndexedDbStorageAdapterFactory } = await import("/src/platform/pwa/indexeddb-storage.ts");
    const adapter = await new IndexedDbStorageAdapterFactory({ factory: indexedDB, databaseName }).open();
    await adapter.workspaces.create({
      id: "workspace-browser-persist",
      name: "Browser persistence",
      status: "active",
      createdAt: "2026-12-24T00:00:00.000Z",
      updatedAt: "2026-12-24T00:00:00.000Z",
    });
    await adapter.close();
  }, { databaseName });

  await page.reload();
  const result = await page.evaluate(async ({ databaseName }) => {
    const { IndexedDbStorageAdapterFactory } = await import("/src/platform/pwa/indexeddb-storage.ts");
    const adapter = await new IndexedDbStorageAdapterFactory({ factory: indexedDB, databaseName }).open();
    try {
      const workspace = await adapter.workspaces.getById("workspace-browser-persist");
      const health = await adapter.health();
      return { workspace, health, descriptor: adapter.descriptor };
    } finally {
      await adapter.close();
      await new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(databaseName);
        request.addEventListener("success", resolve, { once: true });
        request.addEventListener("error", () => reject(request.error), { once: true });
      });
    }
  }, { databaseName });

  expect(result.workspace).toMatchObject({
    id: "workspace-browser-persist",
    name: "Browser persistence",
    status: "active",
  });
  expect(result.health.status).toBe("available");
  expect(result.descriptor.engine).toBe("indexeddb");
});

test("real Chromium enforces atomic rollback and concurrent revision compare-and-swap", async ({ page }, testInfo) => {
  const databaseName = `formstudio-browser-transactions-${testInfo.testId.replace(/[^A-Za-z0-9_-]/gu, "-")}`;
  await page.goto("/");

  const result = await page.evaluate(async ({ databaseName }) => {
    const { IndexedDbStorageAdapterFactory } = await import("/src/platform/pwa/indexeddb-storage.ts");
    const adapter = await new IndexedDbStorageAdapterFactory({ factory: indexedDB, databaseName }).open();
    try {
      const record = {
        id: "record-existing",
        workspaceId: "workspace-1",
        templateId: "contract.template",
        templateVersionId: "template-version-1.0.0",
        templateVersion: "1.0.0",
        currentRevisionId: "revision-shared",
        status: "active",
        createdAt: "2026-12-24T00:00:00.000Z",
        updatedAt: "2026-12-24T00:00:00.000Z",
      };
      const revision = {
        id: "revision-shared",
        recordId: record.id,
        revisionNumber: 1,
        templateId: record.templateId,
        templateVersionId: record.templateVersionId,
        templateVersion: record.templateVersion,
        templateContentSha256: "a".repeat(64),
        data: { name: "Existing" },
        createdAt: record.createdAt,
      };
      await adapter.records.createWithInitialRevision(record, revision);

      let conflictName = "";
      try {
        await adapter.records.createWithInitialRevision(
          { ...record, id: "record-must-rollback" },
          { ...revision, recordId: "record-must-rollback" },
        );
      } catch (error) {
        conflictName = error.name;
      }
      const rolledBackRecord = await adapter.records.getById("record-must-rollback");

      const raceRecord = {
        ...record,
        id: "record-race",
        currentRevisionId: "revision-race-1",
      };
      const firstRevision = {
        ...revision,
        id: "revision-race-1",
        recordId: raceRecord.id,
        data: { name: "First" },
      };
      await adapter.records.createWithInitialRevision(raceRecord, firstRevision);

      const timestamp = "2026-12-24T00:01:00.000Z";
      const revisionA = { ...firstRevision, id: "revision-race-a", revisionNumber: 2, data: { name: "A" }, createdAt: timestamp };
      const revisionB = { ...firstRevision, id: "revision-race-b", revisionNumber: 2, data: { name: "B" }, createdAt: timestamp };
      const recordA = { ...raceRecord, currentRevisionId: revisionA.id, updatedAt: timestamp };
      const recordB = { ...raceRecord, currentRevisionId: revisionB.id, updatedAt: timestamp };
      const outcomes = await Promise.allSettled([
        adapter.records.appendRevision(recordA, revisionA, firstRevision.id),
        adapter.records.appendRevision(recordB, revisionB, firstRevision.id),
      ]);
      const history = await adapter.records.listRevisions(raceRecord.id);
      const current = await adapter.records.getById(raceRecord.id);

      return {
        conflictName,
        rollbackOccurred: rolledBackRecord === null,
        concurrentSuccesses: outcomes.filter((item) => item.status === "fulfilled").length,
        concurrentFailures: outcomes.filter((item) => item.status === "rejected").length,
        revisionCount: history.length,
        currentRevisionId: current.currentRevisionId,
        candidateRevisionIds: [revisionA.id, revisionB.id],
      };
    } finally {
      await adapter.close();
      await new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(databaseName);
        request.addEventListener("success", resolve, { once: true });
        request.addEventListener("error", () => reject(request.error), { once: true });
      });
    }
  }, { databaseName });

  expect(result.conflictName).toBe("StorageConflictError");
  expect(result.rollbackOccurred).toBe(true);
  expect(result.concurrentSuccesses).toBe(1);
  expect(result.concurrentFailures).toBe(1);
  expect(result.revisionCount).toBe(2);
  expect(result.candidateRevisionIds).toContain(result.currentRevisionId);
});
