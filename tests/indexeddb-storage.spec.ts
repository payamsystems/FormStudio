import { test, expect } from "@playwright/test";

test("real Chromium IndexedDB data survives page reload and connection close", async ({ page }, testInfo) => {
  const databaseName = `formstudio-browser-reload-${testInfo.testId.replace(/[^A-Za-z0-9_-]/gu, "-")}`;
  await page.goto("/");

  await page.evaluate(async ({ databaseName }) => {
    const moduleUrl = new URL("/src/platform/pwa/indexeddb-storage.ts", location.origin).href;
    const { IndexedDbStorageAdapterFactory } = await import(moduleUrl);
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
    const moduleUrl = new URL("/src/platform/pwa/indexeddb-storage.ts", location.origin).href;
    const { IndexedDbStorageAdapterFactory } = await import(moduleUrl);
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
    const moduleUrl = new URL("/src/platform/pwa/indexeddb-storage.ts", location.origin).href;
    const { IndexedDbStorageAdapterFactory } = await import(moduleUrl);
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
        workspaceId: "workspace-1",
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
        conflictName = error instanceof Error ? error.name : "UnknownError";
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
        workspaceId: "workspace-1",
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

test("real Chromium creates a workspace-only backup snapshot and ZIP", async ({ page }, testInfo) => {
  const databaseName = `formstudio-browser-backup-${testInfo.testId.replace(/[^A-Za-z0-9_-]/gu, "-")}`;
  const targetDatabaseName = `${databaseName}-restore`;
  await page.goto("/");
  const result = await page.evaluate(async ({ databaseName, targetDatabaseName }) => {
    const adapterUrl = new URL("/src/platform/pwa/indexeddb-storage.ts", location.origin).href;
    const packageUrl = new URL("/src/core/backup/create-backup-package.ts", location.origin).href;
    const zipUrl = new URL("/src/core/backup/zip-store-codec.ts", location.origin).href;
    const { IndexedDbStorageAdapterFactory } = await import(adapterUrl);
    const { createBackupPackage } = await import(packageUrl);
    const { DEFAULT_BACKUP_ZIP_LIMITS, ZipStoreBackupPackageCodec } = await import(zipUrl);
    const adapter = await new IndexedDbStorageAdapterFactory({ factory: indexedDB, databaseName }).open();
    try {
      const createdAt = "2026-12-24T00:00:00.000Z";
      const workspace = { id: "workspace-backup", name: "Backup workspace", status: "active", createdAt, updatedAt: createdAt };
      const otherWorkspace = { id: "workspace-private", name: "Private workspace", status: "active", createdAt, updatedAt: createdAt };
      await adapter.workspaces.create(workspace);
      await adapter.workspaces.create(otherWorkspace);

      const template = {
        id: "template-version-backup",
        workspaceId: workspace.id,
        templateId: "invoice.standard",
        version: "1.0.0",
        status: "published",
        contentSha256: "a".repeat(64),
        publishedAt: createdAt,
        definition: {
          schemaVersion: "0.1.0",
          templateId: "invoice.standard",
          version: "1.0.0",
          defaultLocale: "en-US",
          supportedLocales: ["en-US"],
          fields: [
            { id: "name", type: "text", label: { "en-US": "Name" } },
            { id: "attachment", type: "file", label: { "en-US": "Attachment" } },
            { id: "attachments", type: "group", repeatable: true, label: { "en-US": "Attachments" }, fields: [{ id: "document", type: "file", label: { "en-US": "Document" } }] },
          ],
        },
      };
      await adapter.templateVersions.publish(template);
      await adapter.templateVersions.publish({ ...template, id: "template-version-private", workspaceId: otherWorkspace.id });

      const record = {
        id: "record-backup",
        workspaceId: workspace.id,
        templateId: template.templateId,
        templateVersionId: template.id,
        templateVersion: template.version,
        currentRevisionId: "revision-backup-1",
        status: "active",
        createdAt,
        updatedAt: createdAt,
      };
      const revision = {
        id: "revision-backup-1",
        workspaceId: workspace.id,
        recordId: record.id,
        revisionNumber: 1,
        templateId: template.templateId,
        templateVersionId: template.id,
        templateVersion: template.version,
        templateContentSha256: template.contentSha256,
        data: { name: "Backup record", attachment: { assetId: "asset-backup", mediaType: "application/pdf" }, attachments: [{ document: { assetId: "asset-backup", mediaType: "application/pdf" } }] },
        createdAt,
      };
      await adapter.records.createWithInitialRevision(record, revision);
      const assetBytes = new Uint8Array([0, 1, 127, 255]);
      const assetDigest = await crypto.subtle.digest("SHA-256", new Uint8Array(assetBytes));
      const assetContentSha256 = Array.from(new Uint8Array(assetDigest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      await adapter.assets.put({
        id: "asset-backup",
        workspaceId: workspace.id,
        mediaType: "application/pdf",
        fileName: "invoice-final.pdf",
        sizeBytes: assetBytes.byteLength,
        contentSha256: assetContentSha256,
        createdAt,
        content: assetBytes,
      });
      await adapter.assets.put({
        id: "asset-private",
        workspaceId: otherWorkspace.id,
        mediaType: "application/pdf",
        fileName: "private.pdf",
        sizeBytes: 1,
        contentSha256: "c".repeat(64),
        createdAt,
        content: new Uint8Array([9]),
      });

      const snapshot = await adapter.backupSnapshots.createSnapshot(workspace.id);
      const fingerprint = {
        sha256: async (content: Uint8Array) => {
          const input = new Uint8Array(content);
          const digest = await crypto.subtle.digest("SHA-256", input);
          return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
        },
      };
      const pkg = await createBackupPackage(snapshot, {
        backupId: "browser-backup-1",
        createdAt,
        sourceAppVersion: "0.1.0",
      }, fingerprint);
      const codec = new ZipStoreBackupPackageCodec(fingerprint, DEFAULT_BACKUP_ZIP_LIMITS);
      const decoded = await codec.decode(await codec.encode(pkg));
      const assetEntry = decoded.entries.find((entry: { kind: string; fileName?: string }) => entry.kind === "asset");
      let restoreId = 0;
      const target = await new IndexedDbStorageAdapterFactory({
        factory: indexedDB,
        databaseName: targetDatabaseName,
        idGenerator: { next: () => `browser-restored-${++restoreId}` },
      }).open();
      try {
        const restored = await target.backupRestoreTarget.restoreAtomically(decoded, "new-workspace");
        const restoredWorkspace = await target.workspaces.getById(restored.workspaceId);
        const restoredTemplate = await target.templateVersions.getVersion(restored.workspaceId, "invoice.standard", "1.0.0");
        const restoredRecord = await target.records.getById("browser-restored-3");
        const restoredRevision = await target.records.getRevisionById("browser-restored-4");
        const restoredAsset = await target.assets.getById("browser-restored-5");
        return {
          snapshotCount: snapshot.entries.length,
          manifestWorkspaceId: decoded.manifest.workspaceId,
          manifestEntryCount: decoded.manifest.entryCount,
          assetFileName: assetEntry.fileName,
          assetBytes: [...assetEntry.content],
          includesPrivateAsset: decoded.entries.some((entry: { fileName?: string }) => entry.fileName === "private.pdf"),
          restoredWorkspaceId: restored.workspaceId,
          restoredTemplateId: restoredTemplate.id,
          restoredRecordId: restoredRecord.id,
          restoredRevisionId: restoredRevision.id,
          restoredRevisionRecordId: restoredRevision.recordId,
          restoredRevisionTemplateVersionId: restoredRevision.templateVersionId,
          restoredDataAssetId: restoredRevision.data.attachment.assetId,
          restoredNestedDataAssetId: restoredRevision.data.attachments[0].document.assetId,
          restoredAssetId: restoredAsset.id,
          restoredWorkspaceName: restoredWorkspace.name,
          restoredTemplateWorkspaceId: restoredTemplate.workspaceId,
          restoredRecordWorkspaceId: restoredRecord.workspaceId,
          restoredAssetWorkspaceId: restoredAsset.workspaceId,
          restoredAssetFileName: restoredAsset.fileName,
          restoredAssetBytes: [...restoredAsset.content],
        };
      } finally {
        await target.close();
        await new Promise((resolve, reject) => {
          const request = indexedDB.deleteDatabase(targetDatabaseName);
          request.addEventListener("success", resolve, { once: true });
          request.addEventListener("error", () => reject(request.error), { once: true });
        });
      }
    } finally {
      await adapter.close();
      await new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(databaseName);
        request.addEventListener("success", resolve, { once: true });
        request.addEventListener("error", () => reject(request.error), { once: true });
      });
    }
  }, { databaseName, targetDatabaseName });

  expect(result.snapshotCount).toBe(5);
  expect(result.manifestWorkspaceId).toBe("workspace-backup");
  expect(result.manifestEntryCount).toBe(5);
  expect(result.assetFileName).toBe("invoice-final.pdf");
  expect(result.assetBytes).toEqual([0, 1, 127, 255]);
  expect(result.includesPrivateAsset).toBe(false);
  expect(result.restoredWorkspaceId).toBe("browser-restored-1");
  expect(result.restoredTemplateId).toBe("browser-restored-2");
  expect(result.restoredRecordId).toBe("browser-restored-3");
  expect(result.restoredRevisionId).toBe("browser-restored-4");
  expect(result.restoredRevisionRecordId).toBe(result.restoredRecordId);
  expect(result.restoredRevisionTemplateVersionId).toBe(result.restoredTemplateId);
  expect(result.restoredDataAssetId).toBe(result.restoredAssetId);
  expect(result.restoredNestedDataAssetId).toBe(result.restoredAssetId);
  expect(result.restoredAssetId).toBe("browser-restored-5");
  expect(result.restoredWorkspaceName).toBe("Backup workspace");
  expect(result.restoredTemplateWorkspaceId).toBe(result.restoredWorkspaceId);
  expect(result.restoredRecordWorkspaceId).toBe(result.restoredWorkspaceId);
  expect(result.restoredAssetWorkspaceId).toBe(result.restoredWorkspaceId);
  expect(result.restoredAssetFileName).toBe("invoice-final.pdf");
  expect(result.restoredAssetBytes).toEqual([0, 1, 127, 255]);
});
