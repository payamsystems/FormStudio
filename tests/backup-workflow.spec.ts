import { expect, test } from "@playwright/test";

test("real Chromium exports an encrypted IndexedDB workspace and atomically restores all entities", async ({ page }, testInfo) => {
  const databaseName = `formstudio-encrypted-workflow-${testInfo.testId.replace(/[^A-Za-z0-9_-]/gu, "-")}`;
  const targetDatabaseName = `${databaseName}-restore`;
  await page.goto("/");

  const result = await page.evaluate(async ({ databaseName, targetDatabaseName }) => {
    const module = async (path: string) => import(new URL(path, location.origin).href);
    const { IndexedDbStorageAdapterFactory } = await module("/src/platform/pwa/indexeddb-storage.ts");
    const { DEFAULT_BACKUP_ZIP_LIMITS, ZipStoreBackupPackageCodec } = await module("/src/core/backup/zip-store-codec.ts");
    const { EncryptedBackupEnvelopeCodec } = await module("/src/core/backup/encrypted-envelope.ts");
    const { WebCryptoBackupEncryptionProvider } = await module("/src/platform/crypto/webcrypto-backup-provider.ts");
    const { exportWorkspaceBackup, restoreWorkspaceBackup } = await module("/src/core/backup/workspace-backup-workflow.ts");

    const fingerprint = {
      sha256: async (content: Uint8Array) => {
        const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(content));
        return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      },
    };
    const createdAt = "2026-12-24T00:00:00.000Z";
    const source = await new IndexedDbStorageAdapterFactory({
      factory: indexedDB,
      databaseName,
      fingerprint,
    }).open();
    let targetForCleanup: { close(): Promise<void> } | undefined;

    try {
      const workspace = { id: "workspace-backup", name: "Backup workspace", status: "active", createdAt, updatedAt: createdAt };
      const otherWorkspace = { id: "workspace-private", name: "Private workspace", status: "active", createdAt, updatedAt: createdAt };
      await source.workspaces.create(workspace);
      await source.workspaces.create(otherWorkspace);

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
      await source.templateVersions.publish(template);
      await source.templateVersions.publish({ ...template, id: "template-version-private", workspaceId: otherWorkspace.id });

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
        data: {
          name: "Encrypted backup record",
          attachment: { assetId: "asset-backup", mediaType: "application/pdf" },
          attachments: [{ document: { assetId: "asset-backup", mediaType: "application/pdf" } }],
        },
        createdAt,
      };
      await source.records.createWithInitialRevision(record, revision);
      const assetBytes = new Uint8Array([0, 1, 127, 255]);
      const assetDigest = await fingerprint.sha256(assetBytes);
      await source.assets.put({
        id: "asset-backup",
        workspaceId: workspace.id,
        mediaType: "application/pdf",
        fileName: "invoice-final.pdf",
        sizeBytes: assetBytes.byteLength,
        contentSha256: assetDigest,
        createdAt,
        content: assetBytes,
      });
      await source.assets.put({
        id: "asset-private",
        workspaceId: otherWorkspace.id,
        mediaType: "application/pdf",
        fileName: "private.pdf",
        sizeBytes: 1,
        contentSha256: await fingerprint.sha256(new Uint8Array([9])),
        createdAt,
        content: new Uint8Array([9]),
      });

      const packageCodec = new ZipStoreBackupPackageCodec(fingerprint, DEFAULT_BACKUP_ZIP_LIMITS);
      const encryptedEnvelope = new EncryptedBackupEnvelopeCodec(new WebCryptoBackupEncryptionProvider());
      const metadata = { backupId: "browser-encrypted-backup-1", createdAt, sourceAppVersion: "0.1.0" };
      const exported = await exportWorkspaceBackup({
        workspaceId: workspace.id,
        metadata,
        protection: { type: "encrypted", passphrase: "browser workflow passphrase 2026" },
      }, {
        snapshotSource: source.backupSnapshots,
        restoreTarget: source.backupRestoreTarget,
        fingerprint,
        packageCodec,
        encryptedEnvelope,
        packageLimits: DEFAULT_BACKUP_ZIP_LIMITS,
      });

      let restoreSequence = 0;
      const target = await new IndexedDbStorageAdapterFactory({
        factory: indexedDB,
        databaseName: targetDatabaseName,
        fingerprint,
        idGenerator: { next: () => `browser-restored-${++restoreSequence}` },
      }).open();
      targetForCleanup = target;
      const targetDependencies = {
        snapshotSource: target.backupSnapshots,
        restoreTarget: target.backupRestoreTarget,
        fingerprint,
        packageCodec,
        encryptedEnvelope,
        packageLimits: DEFAULT_BACKUP_ZIP_LIMITS,
      };

      let wrongPassphraseRejected = false;
      try {
        await restoreWorkspaceBackup({
          bytes: exported.bytes,
          mode: "new-workspace",
          credential: { type: "passphrase", value: "incorrect browser passphrase 2026" },
        }, targetDependencies);
      } catch {
        wrongPassphraseRejected = true;
      }
      const beforeValidRestore = await target.workspaces.list();

      const restored = await restoreWorkspaceBackup({
        bytes: exported.bytes,
        mode: "new-workspace",
        credential: { type: "recovery-key", value: exported.recoveryKey },
      }, targetDependencies);
      const restoredWorkspace = await target.workspaces.getById(restored.workspaceId);
      const restoredTemplate = await target.templateVersions.getVersion(restored.workspaceId, "invoice.standard", "1.0.0");
      const restoredRecord = await target.records.getById("browser-restored-3");
      const restoredRevision = await target.records.getRevisionById("browser-restored-4");
      const restoredAsset = await target.assets.getById("browser-restored-5");
      const restoredSnapshot = await target.backupSnapshots.createSnapshot(restored.workspaceId);

      return {
        protection: exported.protection,
        hasRecoveryKey: exported.recoveryKey?.startsWith("FSR1-") === true,
        exportedEntryCount: exported.summary.entryCount,
        wrongPassphraseRejected,
        workspaceCountBeforeValidRestore: beforeValidRestore.length,
        restoredWorkspaceId: restored.workspaceId,
        restoredWorkspaceName: restoredWorkspace.name,
        restoredTemplateId: restoredTemplate.id,
        restoredRecordId: restoredRecord.id,
        restoredRevisionId: restoredRevision.id,
        restoredRevisionRecordId: restoredRevision.recordId,
        restoredRevisionTemplateVersionId: restoredRevision.templateVersionId,
        restoredDataAssetId: restoredRevision.data.attachment.assetId,
        restoredNestedDataAssetId: restoredRevision.data.attachments[0].document.assetId,
        restoredAssetId: restoredAsset.id,
        restoredAssetBytes: [...restoredAsset.content],
        restoredSnapshotEntryCount: restoredSnapshot.entries.length,
        restoredSnapshotIncludesPrivate: restoredSnapshot.entries.some((entry: { fileName?: string }) => entry.fileName === "private.pdf"),
      };
    } finally {
      await targetForCleanup?.close();
      await source.close();
      for (const name of [databaseName, targetDatabaseName]) {
        await new Promise<void>((resolve, reject) => {
          const request = indexedDB.deleteDatabase(name);
          request.addEventListener("success", () => resolve(), { once: true });
          request.addEventListener("error", () => reject(request.error), { once: true });
        });
      }
    }
  }, { databaseName, targetDatabaseName });

  expect(result.protection).toBe("encrypted");
  expect(result.hasRecoveryKey).toBe(true);
  expect(result.exportedEntryCount).toBe(5);
  expect(result.wrongPassphraseRejected).toBe(true);
  expect(result.workspaceCountBeforeValidRestore).toBe(0);
  expect(result.restoredWorkspaceId).toBe("browser-restored-1");
  expect(result.restoredWorkspaceName).toBe("Backup workspace");
  expect(result.restoredTemplateId).toBe("browser-restored-2");
  expect(result.restoredRecordId).toBe("browser-restored-3");
  expect(result.restoredRevisionId).toBe("browser-restored-4");
  expect(result.restoredRevisionRecordId).toBe(result.restoredRecordId);
  expect(result.restoredRevisionTemplateVersionId).toBe(result.restoredTemplateId);
  expect(result.restoredDataAssetId).toBe(result.restoredAssetId);
  expect(result.restoredNestedDataAssetId).toBe(result.restoredAssetId);
  expect(result.restoredAssetId).toBe("browser-restored-5");
  expect(result.restoredAssetBytes).toEqual([0, 1, 127, 255]);
  expect(result.restoredSnapshotEntryCount).toBe(5);
  expect(result.restoredSnapshotIncludesPrivate).toBe(false);
});
