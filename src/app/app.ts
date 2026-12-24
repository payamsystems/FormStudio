import { createRecord } from "../core/record/create-record.ts";
import { reviseRecord } from "../core/record/revise-record.ts";
import { createWorkspace } from "../core/workspace/create-workspace.ts";
import type { Workspace } from "../core/workspace/types.ts";
import { publishTemplateVersion } from "../core/template/publish-template-version.ts";
import type { TemplateVersion } from "../core/template/types.ts";
import type { StorageAdapter } from "../core/storage/types.ts";
import { IndexedDbStorageAdapterFactory } from "../platform/pwa/indexeddb-storage.ts";
import { DEFAULT_BACKUP_ZIP_LIMITS, ZipStoreBackupPackageCodec } from "../core/backup/zip-store-codec.ts";
import { EncryptedBackupEnvelopeCodec, isEncryptedBackupEnvelope } from "../core/backup/encrypted-envelope.ts";
import {
  commitPreparedWorkspaceBackupRestore,
  discardPreparedWorkspaceBackupRestore,
  exportWorkspaceBackup,
  prepareWorkspaceBackupRestore,
} from "../core/backup/workspace-backup-workflow.ts";
import type { BackupExportResult, PreparedWorkspaceBackupRestore } from "../core/backup/workspace-backup-workflow.ts";
import type { BackupUnlockCredential } from "../core/backup/encryption-types.ts";
import { WebCryptoBackupEncryptionProvider } from "../platform/crypto/webcrypto-backup-provider.ts";
import { createInvoiceTemplateDefinition, INVOICE_TEMPLATE_ID } from "./invoice-template.ts";
import { renderTemplateStudio } from "./template-studio.ts";

type Locale = "fa" | "en";
type InvoiceItem = { description: string; quantity: number; unitPrice: number };
type InvoiceData = {
  invoiceNumber: string;
  issueDate: string;
  customerName: string;
  customerIdentifier: string;
  currency: string;
  items: InvoiceItem[];
  taxRate: number;
  notes: string;
};

const copy = {
  fa: {
    app: "فرم‌استودیو", subtitle: "مدیریت و چاپ اسناد", workspace: "فضای کاری",
    invoices: "فاکتورها", templates: "قالب‌ها", newInvoice: "فاکتور جدید", newWorkspace: "فضای کاری جدید",
    savedInvoices: "فاکتورهای ذخیره‌شده", empty: "هنوز فاکتوری ثبت نشده است.",
    invoiceNumber: "شماره فاکتور", issueDate: "تاریخ صدور", customerName: "نام مشتری",
    customerIdentifier: "شناسه / کد مشتری", currency: "واحد پول", items: "اقلام فاکتور",
    description: "شرح کالا یا خدمات", quantity: "تعداد", unitPrice: "مبلغ واحد",
    addItem: "افزودن ردیف", taxRate: "مالیات (%)", notes: "توضیحات",
    save: "ذخیره فاکتور", update: "ثبت ویرایش جدید", print: "چاپ / ذخیره PDF",
    preview: "پیش‌نمایش سند", subtotal: "جمع جزء", tax: "مالیات", grand: "مبلغ قابل پرداخت",
    remove: "حذف", revision: "نسخه", createWorkspace: "ایجاد فضای کاری",
    workspaceName: "نام فضای کاری", noLogin: "بدون حساب کاربری یا رمز عبور",
    required: "این فیلد الزامی است.", saveSuccess: "فاکتور ذخیره شد.",
    updateSuccess: "نسخه جدید فاکتور ذخیره شد.", error: "ذخیره‌سازی انجام نشد.",
    draft: "پیش‌نویس", emptyCustomer: "نام مشتری", documentFooter: "ساخته‌شده با FormStudio",
    switch: "English", loading: "در حال آماده‌سازی فضای کاری…",
    currencyHelp: "واحد پول را برای این فاکتور انتخاب کنید.",
    backup: "پشتیبان‌گیری", backupAndRestore: "پشتیبان‌گیری و بازیابی", exportEncrypted: "ساخت پشتیبان رمزگذاری‌شده",
    passphrase: "گذرواژه (حداقل ۱۲ نویسه)", confirmPassphrase: "تکرار گذرواژه", saveRecoveryKey: "کلید بازیابی را جداگانه نگهداری کنید؛ بدون آن و گذرواژه، بازیابی ممکن نیست.",
    copyKey: "کپی کلید", downloadKey: "دریافت فایل کلید", recoverySaved: "کلید بازیابی را جداگانه ذخیره کرده‌ام.", downloadEncrypted: "دریافت پشتیبان رمزگذاری‌شده",
    exportPlaintext: "ساخت پشتیبان بدون رمزگذاری", plaintextWarning: "این فایل رمزگذاری نمی‌شود و هرکس به آن دسترسی داشته باشد می‌تواند داده‌ها را بخواند.",
    restoreFromFile: "بازیابی از فایل", selectBackupFile: "انتخاب فایل پشتیبان", prepareRestore: "بررسی فایل و نمایش پیش‌نمایش",
    restorePreview: "پیش‌نمایش بازیابی", restoreAsNewWorkspace: "بازیابی در فضای کاری جدید", cancel: "انصراف", close: "بستن",
    encryptedBackup: "رمزگذاری‌شده", unencryptedBackup: "بدون رمزگذاری", backupExportSuccess: "فایل پشتیبان آماده شد.",
    restoreSuccess: "فضای کاری با موفقیت بازیابی شد.", backupPassphraseMismatch: "گذرواژه‌ها یکسان نیستند.",
    backupSavedHint: "برای ادامه، تأیید کنید که کلید بازیابی را در محل جداگانه‌ای ذخیره کرده‌اید.",
  },
  en: {
    app: "FormStudio", subtitle: "Create and print documents", workspace: "Workspace",
    invoices: "Invoices", templates: "Templates", newInvoice: "New invoice", newWorkspace: "New workspace",
    savedInvoices: "Saved invoices", empty: "No invoices have been saved yet.",
    invoiceNumber: "Invoice number", issueDate: "Issue date", customerName: "Customer name",
    customerIdentifier: "Customer reference", currency: "Currency", items: "Invoice items",
    description: "Description", quantity: "Quantity", unitPrice: "Unit price",
    addItem: "Add row", taxRate: "Tax (%)", notes: "Notes",
    save: "Save invoice", update: "Save new revision", print: "Print / Save PDF",
    preview: "Document preview", subtotal: "Subtotal", tax: "Tax", grand: "Total due",
    remove: "Remove", revision: "Revision", createWorkspace: "Create workspace",
    workspaceName: "Workspace name", noLogin: "No account, username or password",
    required: "This field is required.", saveSuccess: "Invoice saved.",
    updateSuccess: "A new invoice revision was saved.", error: "The save operation failed.",
    draft: "Draft", emptyCustomer: "Customer name", documentFooter: "Created with FormStudio",
    switch: "فارسی", loading: "Preparing your workspace…",
    currencyHelp: "Choose the currency for this invoice.",
    backup: "Backup", backupAndRestore: "Backup and restore", exportEncrypted: "Create encrypted backup",
    passphrase: "Passphrase (at least 12 characters)", confirmPassphrase: "Confirm passphrase", saveRecoveryKey: "Store the recovery key separately. Without it and the passphrase, recovery is impossible.",
    copyKey: "Copy key", downloadKey: "Download key file", recoverySaved: "I have saved the recovery key separately.", downloadEncrypted: "Download encrypted backup",
    exportPlaintext: "Create unencrypted backup", plaintextWarning: "This file will not be encrypted. Anyone with access to it can read its contents.",
    restoreFromFile: "Restore from file", selectBackupFile: "Choose backup file", prepareRestore: "Validate file and preview",
    restorePreview: "Restore preview", restoreAsNewWorkspace: "Restore as a new workspace", cancel: "Cancel", close: "Close",
    encryptedBackup: "Encrypted", unencryptedBackup: "Unencrypted", backupExportSuccess: "Backup file is ready.",
    restoreSuccess: "Workspace restored successfully.", backupPassphraseMismatch: "The passphrases do not match.",
    backupSavedHint: "Confirm that you saved the recovery key in a separate location to continue.",
  },
} as const;

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("FormStudio application root is missing.");

const clock = { now: () => new Date() };
const idGenerator = { next: () => crypto.randomUUID() };
const fingerprint = {
  async sha256(value: unknown): Promise<string> {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  },
};

let storage: StorageAdapter;
let currentWorkspaceId = localStorage.getItem("formstudio.workspaceId") ?? "";
let currentRecordId = "";
let locale: Locale = localStorage.getItem("formstudio.locale") === "en" ? "en" : "fa";
let notice = "";
let zipCodec: ZipStoreBackupPackageCodec | undefined;
let encryptedEnvelope: EncryptedBackupEnvelopeCodec | undefined;
let pendingBackupExport: BackupExportResult | undefined;
let pendingRestoreBytes: Uint8Array | undefined;
let preparedRestore: PreparedWorkspaceBackupRestore | undefined;

function t(key: keyof typeof copy.fa): string {
  return copy[locale][key];
}

function safe(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}

function localDate(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function defaultInvoice(recordCount: number): InvoiceData {
  const year = new Date().getFullYear();
  return {
    invoiceNumber: `FS-${year}-${String(recordCount + 1).padStart(4, "0")}`,
    issueDate: localDate(),
    customerName: "",
    customerIdentifier: "",
    currency: "USD",
    items: [{ description: "", quantity: 1, unitPrice: 0 }],
    taxRate: 10,
    notes: "",
  };
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", { maximumFractionDigits: 2 }).format(value);
}

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", {
      style: "currency", currency, maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${formatNumber(value)} ${currency}`;
  }
}

async function ensureInvoiceTemplate(workspaceId: string): Promise<TemplateVersion> {
  const latest = await storage.templateVersions.getLatestVersion(workspaceId, INVOICE_TEMPLATE_ID);
  if (latest) return latest;
  return publishTemplateVersion({
    workspaceId,
    definition: createInvoiceTemplateDefinition(),
  }, {
    clock,
    idGenerator,
    repository: storage.templateVersions,
    fingerprint,
  });
}

const backupFingerprint = {
  async sha256(content: Uint8Array): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(content));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  },
};

function backupDependencies() {
  if (!storage.backupSnapshots || !storage.backupRestoreTarget || !zipCodec || !encryptedEnvelope) {
    throw new Error(locale === "fa" ? "قابلیت پشتیبان‌گیری در این فضای ذخیره‌سازی در دسترس نیست." : "Backup is unavailable for this storage adapter.");
  }
  return {
    snapshotSource: storage.backupSnapshots,
    restoreTarget: storage.backupRestoreTarget,
    fingerprint: backupFingerprint,
    packageCodec: zipCodec,
    encryptedEnvelope,
    packageLimits: DEFAULT_BACKUP_ZIP_LIMITS,
  };
}

function downloadBytes(bytes: Uint8Array, fileName: string, mediaType: string): void {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: mediaType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function backupFileName(workspaceName: string, extension: string): string {
  const base = workspaceName.normalize("NFC").replace(/[^A-Za-z0-9_-]+/gu, "-").replace(/^-+|-+$/gu, "").slice(0, 48) || "workspace";
  return `formstudio-${base}-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

function setBackupStatus(message: string, isError = false): void {
  const element = root!.querySelector<HTMLDivElement>("#backup-status");
  if (!element) return;
  element.textContent = message;
  element.dataset.state = isError ? "error" : "success";
  element.hidden = false;
}

function discardBackupDialogState(): void {
  if (pendingBackupExport) {
    pendingBackupExport.bytes.fill(0);
    pendingBackupExport = undefined;
  }
  if (preparedRestore) {
    discardPreparedWorkspaceBackupRestore(preparedRestore);
    preparedRestore = undefined;
  }
  pendingRestoreBytes?.fill(0);
  pendingRestoreBytes = undefined;
}

function renderLineItem(item: InvoiceItem, index: number): string {
  return `
    <div class="line-item-row" data-line-index="${index}">
      <label class="line-description"><span>${t("description")}</span>
        <input data-field="description" value="${safe(item.description)}" maxlength="500" required />
      </label>
      <label><span>${t("quantity")}</span>
        <input data-field="quantity" type="number" min="1" step="1" value="${safe(item.quantity)}" required />
      </label>
      <label><span>${t("unitPrice")}</span>
        <input data-field="unitPrice" type="number" min="0" step="0.01" value="${safe(item.unitPrice)}" required />
      </label>
      <button class="icon-button remove-line" type="button" aria-label="${t("remove")}" title="${t("remove")}">×</button>
    </div>`;
}

function renderPreview(data: InvoiceData, workspace: Workspace, revisionNumber?: number): string {
  const items = data.items ?? [];
  const subtotal = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0);
  const tax = subtotal * (Number(data.taxRate) || 0) / 100;
  const rows = items.map((item, index) => `
    <tr>
      <td>${formatNumber(index + 1)}</td>
      <td>${safe(item.description || "—")}</td>
      <td>${formatNumber(Number(item.quantity) || 0)}</td>
      <td>${formatMoney(Number(item.unitPrice) || 0, data.currency || "USD")}</td>
      <td>${formatMoney((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), data.currency || "USD")}</td>
    </tr>`).join("");

  return `
    <article class="invoice-paper" data-testid="invoice-preview" lang="${locale === "fa" ? "fa-IR" : "en-US"}" dir="${locale === "fa" ? "rtl" : "ltr"}">
      <header class="paper-header">
        <div class="paper-brand"><div class="paper-mark">FS</div><div><strong>FormStudio</strong><small>PAYAM SYSTEM</small></div></div>
        <div class="paper-title"><h2>${locale === "fa" ? "فاکتور" : "Invoice"}</h2><p>${t("draft")}</p></div>
      </header>
      <div class="paper-meta">
        <div><span>${t("invoiceNumber")}</span><strong dir="ltr">${safe(data.invoiceNumber || "—")}</strong></div>
        <div><span>${t("issueDate")}</span><strong dir="ltr">${safe(data.issueDate || "—")}</strong></div>
      </div>
      <div class="paper-customer">
        <span>${t("customerName")}</span><strong>${safe(data.customerName || t("emptyCustomer"))}</strong>
        <small>${safe(data.customerIdentifier || "")}</small>
      </div>
      <table class="paper-table">
        <thead><tr><th>#</th><th>${t("description")}</th><th>${t("quantity")}</th><th>${t("unitPrice")}</th><th>${locale === "fa" ? "جمع" : "Line total"}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="paper-totals">
        <div><span>${t("subtotal")}</span><strong>${formatMoney(subtotal, data.currency || "USD")}</strong></div>
        <div><span>${t("tax")} (${formatNumber(Number(data.taxRate) || 0)}%)</span><strong>${formatMoney(tax, data.currency || "USD")}</strong></div>
        <div class="paper-grand"><span>${t("grand")}</span><strong data-testid="invoice-total" data-total-value="${(subtotal + tax).toFixed(2)}">${formatMoney(subtotal + tax, data.currency || "USD")}</strong></div>
      </div>
      ${data.notes ? `<div class="paper-notes"><span>${t("notes")}</span><p>${safe(data.notes)}</p></div>` : ""}
      <footer class="paper-footer"><span>${safe(workspace.name)} · ${t("documentFooter")}</span><strong>${revisionNumber ? `${t("revision")} ${revisionNumber}` : "FormStudio"}</strong></footer>
    </article>`;
}

function renderEditor(data: InvoiceData, workspace: Workspace, revisionNumber?: number): string {
  const itemRows = Array.isArray(data.items) ? data.items : [];
  const rows = (itemRows.length ? itemRows : [{ description: "", quantity: 1, unitPrice: 0 }])
    .map(renderLineItem).join("");
  return `
    <section class="editor-layout">
      <div class="editor-card">
        <div class="section-heading"><div><p class="eyebrow">${t("invoices")}</p><h2>${currentRecordId ? t("update") : t("newInvoice")}</h2></div>
          ${revisionNumber ? `<span class="revision-pill">${t("revision")} ${revisionNumber}</span>` : ""}
        </div>
        <form id="invoice-form" data-testid="invoice-form">
          <div class="form-grid">
            <label><span>${t("invoiceNumber")}</span><input name="invoiceNumber" value="${safe(data.invoiceNumber)}" maxlength="64" required /></label>
            <label><span>${t("issueDate")}</span><input name="issueDate" type="date" value="${safe(data.issueDate)}" required /></label>
            <label><span>${t("customerName")}</span><input name="customerName" value="${safe(data.customerName)}" maxlength="160" required /></label>
            <label><span>${t("customerIdentifier")}</span><input name="customerIdentifier" value="${safe(data.customerIdentifier)}" maxlength="100" /></label>
            <label><span>${t("currency")}</span><select name="currency">
              <option value="USD" ${data.currency === "USD" ? "selected" : ""}>USD — US Dollar</option>
              <option value="EUR" ${data.currency === "EUR" ? "selected" : ""}>EUR — Euro</option>
              <option value="GBP" ${data.currency === "GBP" ? "selected" : ""}>GBP — British Pound</option>
            </select></label>
            <label><span>${t("taxRate")}</span><input name="taxRate" type="number" min="0" max="100" step="0.01" value="${safe(data.taxRate)}" required /></label>
          </div>
          <div class="line-items-heading"><h3>${t("items")}</h3><button id="add-line-item" class="button button-secondary" type="button">＋ ${t("addItem")}</button></div>
          <div id="line-items">${rows}</div>
          <label class="notes-field"><span>${t("notes")}</span><textarea name="notes" rows="3" maxlength="2000">${safe(data.notes)}</textarea></label>
          <div class="editor-actions">
            <button class="button button-primary" type="submit" data-testid="save-invoice">${currentRecordId ? t("update") : t("save")}</button>
            <button id="print-button" class="button button-quiet" type="button">${t("print")}</button>
          </div>
        </form>
      </div>
      <div class="preview-card"><div class="section-heading"><div><p class="eyebrow">FormStudio</p><h2>${t("preview")}</h2></div></div>
        <div id="invoice-preview-wrap">${renderPreview(data, workspace, revisionNumber)}</div>
      </div>
    </section>`;
}

async function renderWelcome(): Promise<void> {
  root!.innerHTML = `
    <main class="welcome-screen" dir="${locale === "fa" ? "rtl" : "ltr"}">
      <section class="welcome-card">
        <div class="brand-mark large">FS</div><p class="eyebrow">PAYAM SYSTEM</p>
        <h1>${t("app")}</h1><p class="welcome-copy">${t("subtitle")}</p>
        <form id="first-workspace-form">
          <label for="first-workspace-name">${t("workspaceName")}</label>
          <input id="first-workspace-name" name="name" maxlength="120" required value="${locale === "fa" ? "دفتر شخصی من" : "My workspace"}" />
          <button class="button button-primary full-width" type="submit">${t("createWorkspace")}</button>
        </form>
        <small>${t("noLogin")}</small>
        <button id="welcome-locale" class="button button-quiet" type="button">${t("switch")}</button>
      </section>
    </main>`;
  root!.querySelector<HTMLFormElement>("#first-workspace-form")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = root!.querySelector<HTMLInputElement>("#first-workspace-name")!.value;
    try {
      const workspace = await createWorkspace({ name }, { clock, idGenerator, repository: storage.workspaces });
      currentWorkspaceId = workspace.id;
      localStorage.setItem("formstudio.workspaceId", workspace.id);
      await ensureInvoiceTemplate(workspace.id);
      await renderDashboard();
    } catch (error) {
      notice = error instanceof Error ? error.message : t("error");
      await renderWelcome();
      showNotice();
    }
  });
  root!.querySelector("#welcome-locale")!.addEventListener("click", async () => {
    locale = locale === "fa" ? "en" : "fa";
    localStorage.setItem("formstudio.locale", locale);
    await renderWelcome();
  });
}

function showNotice(): void {
  const element = root!.querySelector<HTMLDivElement>("#app-notice");
  if (element && notice) {
    element.textContent = notice;
    element.hidden = false;
    notice = "";
  }
}

async function renderDashboard(overrideData?: InvoiceData): Promise<void> {
  const workspaces = await storage.workspaces.list();
  if (workspaces.length === 0) {
    currentWorkspaceId = "";
    await renderWelcome();
    return;
  }
  let workspace = workspaces.find((item) => item.id === currentWorkspaceId);
  if (!workspace) {
    workspace = workspaces[0];
    currentWorkspaceId = workspace.id;
    localStorage.setItem("formstudio.workspaceId", workspace.id);
  }

  await ensureInvoiceTemplate(workspace.id);
  const records = await storage.records.listByWorkspace(workspace.id);
  const summaries = await Promise.all(records.map(async (record) => ({
    record,
    revision: await storage.records.getRevisionById(record.currentRevisionId),
  })));
  const selected = currentRecordId ? summaries.find((item) => item.record.id === currentRecordId) : undefined;
  if (currentRecordId && !selected) currentRecordId = "";
  const data = overrideData
    ?? (selected?.revision ? selected.revision.data as InvoiceData : defaultInvoice(records.length));
  const revisionNumber = selected?.revision?.revisionNumber;

  document.documentElement.lang = locale === "fa" ? "fa-IR" : "en-US";
  document.documentElement.dir = locale === "fa" ? "rtl" : "ltr";
  root!.innerHTML = `
    <div class="app-shell" dir="${locale === "fa" ? "rtl" : "ltr"}">
      <header class="topbar">
        <div class="topbar-brand"><div class="brand-mark">FS</div><div><strong>FormStudio</strong><small>PAYAM SYSTEM</small></div></div>
        <div class="topbar-workspace"><label for="workspace-select">${t("workspace")}</label>
          <select id="workspace-select">${workspaces.map((item) => `<option value="${safe(item.id)}" ${item.id === workspace!.id ? "selected" : ""}>${safe(item.name)}</option>`).join("")}</select>
          <button id="new-workspace" class="button button-quiet" type="button">＋</button>
        </div>
        <div class="topbar-actions"><button id="backup-button" class="button button-secondary" type="button">▣ ${t("backup")}</button><button id="templates-button" class="button button-quiet" type="button">${t("templates")}</button><button id="locale-toggle" class="button button-quiet" type="button">${t("switch")}</button><button id="new-invoice" class="button button-primary" type="button">＋ ${t("newInvoice")}</button></div>
      </header>
      <div id="app-notice" class="app-notice" hidden></div>
      <main class="dashboard">
        <aside class="record-sidebar">
          <div class="sidebar-heading"><h2>${t("savedInvoices")}</h2><span>${records.length}</span></div>
          <div id="record-list" class="record-list" data-testid="record-list">
            ${summaries.length ? summaries.map(({ record, revision }) => `
              <button class="record-list-item ${record.id === currentRecordId ? "selected" : ""}" type="button" data-record-id="${safe(record.id)}">
                <strong>${safe((revision?.data as InvoiceData | undefined)?.invoiceNumber || "—")}</strong>
                <span>${safe((revision?.data as InvoiceData | undefined)?.customerName || "—")}</span>
                <small>${safe(record.updatedAt.slice(0, 10))} · ${t("revision")} ${revision?.revisionNumber ?? 1}</small>
              </button>`).join("") : `<p class="empty-state">${t("empty")}</p>`}
          </div>
        </aside>
        <section class="workspace-content">${renderEditor(data, workspace, revisionNumber)}</section>
      </main>
      <dialog id="workspace-dialog" class="workspace-dialog">
        <form id="workspace-form" method="dialog">
          <h2>${t("newWorkspace")}</h2>
          <label><span>${t("workspaceName")}</span><input name="name" maxlength="120" required /></label>
          <div class="dialog-actions"><button class="button button-quiet" value="cancel" type="button" id="cancel-workspace">${locale === "fa" ? "انصراف" : "Cancel"}</button><button class="button button-primary" type="submit">${t("createWorkspace")}</button></div>
        </form>
      </dialog>
      <dialog id="backup-dialog" class="backup-dialog">
        <header class="backup-dialog-header"><div><p class="eyebrow">FormStudio</p><h2>${t("backupAndRestore")}</h2></div><button id="backup-dialog-close" class="icon-button" type="button" aria-label="${t("close")}">×</button></header>
        <div id="backup-status" class="backup-status" hidden></div>
        <div class="backup-dialog-grid">
          <section class="backup-section">
            <h3>${t("exportEncrypted")}</h3>
            <label><span>${t("passphrase")}</span><input id="backup-passphrase" type="password" minlength="12" maxlength="1024" autocomplete="new-password" required /></label>
            <label><span>${t("confirmPassphrase")}</span><input id="backup-passphrase-confirm" type="password" minlength="12" maxlength="1024" autocomplete="new-password" required /></label>
            <button id="export-encrypted" class="button button-primary" type="button">${t("exportEncrypted")}</button>
            <div id="recovery-key-panel" class="recovery-key-panel" hidden>
              <strong>${locale === "fa" ? "کلید بازیابی — فقط همین یک‌بار نمایش داده می‌شود" : "Recovery key — shown only once"}</strong>
              <p>${t("saveRecoveryKey")}</p>
              <code id="recovery-key-value" dir="ltr"></code>
              <div class="backup-inline-actions"><button id="copy-recovery-key" class="button button-secondary" type="button">${t("copyKey")}</button><button id="download-recovery-key" class="button button-quiet" type="button">${t("downloadKey")}</button></div>
              <label class="backup-check"><input id="recovery-key-saved" type="checkbox" /><span>${t("recoverySaved")}</span></label>
              <button id="download-encrypted-backup" class="button button-primary full-width" type="button" disabled>${t("downloadEncrypted")}</button>
            </div>
            <div class="backup-divider"></div>
            <h3>${t("exportPlaintext")}</h3>
            <p class="backup-warning">${t("plaintextWarning")}</p>
            <label class="backup-check"><input id="plaintext-export-ack" type="checkbox" /><span>${locale === "fa" ? "خطر فایل بدون رمزگذاری را می‌پذیرم." : "I understand the risk of an unencrypted backup."}</span></label>
            <button id="export-plaintext" class="button button-quiet full-width" type="button" disabled>${t("exportPlaintext")}</button>
          </section>
          <section class="backup-section">
            <h3>${t("restoreFromFile")}</h3>
            <label><span>${t("selectBackupFile")}</span><input id="restore-file" type="file" accept=".fsb,.zip,application/zip,application/octet-stream" /></label>
            <div id="restore-credentials" hidden>
              <label><span>${locale === "fa" ? "روش بازگشایی" : "Unlock method"}</span><select id="restore-credential-type"><option value="passphrase">${t("passphrase")}</option><option value="recovery-key">${locale === "fa" ? "کلید بازیابی" : "Recovery key"}</option></select></label>
              <label><span>${locale === "fa" ? "گذرواژه یا کلید بازیابی" : "Passphrase or recovery key"}</span><input id="restore-credential-value" type="password" autocomplete="off" /></label>
            </div>
            <div id="restore-plaintext-warning" class="backup-warning" hidden>
              <p>${t("plaintextWarning")}</p>
              <label class="backup-check"><input id="restore-plaintext-ack" type="checkbox" /><span>${locale === "fa" ? "می‌دانم این فایل رمزگذاری نشده است." : "I understand this backup is not encrypted."}</span></label>
            </div>
            <button id="prepare-restore" class="button button-secondary full-width" type="button" disabled>${t("prepareRestore")}</button>
            <div id="restore-preview" class="restore-preview" hidden>
              <h4>${t("restorePreview")}</h4>
              <div id="restore-summary"></div>
              <p class="backup-warning">${locale === "fa" ? "بازیابی در یک فضای کاری جدید انجام می‌شود و داده‌های فعلی را جایگزین نمی‌کند." : "This creates a new workspace and does not replace existing data."}</p>
              <button id="restore-confirm" class="button button-primary full-width" type="button" disabled>${t("restoreAsNewWorkspace")}</button>
            </div>
            <button id="cancel-restore" class="button button-quiet full-width" type="button">${t("cancel")}</button>
          </section>
        </div>
      </dialog>
    </div>`;
  showNotice();

  root!.querySelector<HTMLSelectElement>("#workspace-select")!.addEventListener("change", async (event) => {
    currentWorkspaceId = (event.currentTarget as HTMLSelectElement).value;
    currentRecordId = "";
    localStorage.setItem("formstudio.workspaceId", currentWorkspaceId);
    await renderDashboard();
  });
  root!.querySelector("#new-workspace")!.addEventListener("click", () => root!.querySelector<HTMLDialogElement>("#workspace-dialog")!.showModal());
  root!.querySelector("#cancel-workspace")!.addEventListener("click", () => root!.querySelector<HTMLDialogElement>("#workspace-dialog")!.close());
  root!.querySelector<HTMLFormElement>("#workspace-form")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const name = new FormData(form).get("name")?.toString() ?? "";
    try {
      const workspace = await createWorkspace({ name }, { clock, idGenerator, repository: storage.workspaces });
      currentWorkspaceId = workspace.id;
      currentRecordId = "";
      localStorage.setItem("formstudio.workspaceId", workspace.id);
      await ensureInvoiceTemplate(workspace.id);
      await renderDashboard();
    } catch (error) {
      notice = error instanceof Error ? error.message : t("error");
      showNotice();
    }
  });
  root!.querySelector("#locale-toggle")!.addEventListener("click", async () => {
    const currentData = readInvoiceForm();
    locale = locale === "fa" ? "en" : "fa";
    localStorage.setItem("formstudio.locale", locale);
    await renderDashboard(currentData);
  });
  root!.querySelector("#templates-button")!.addEventListener("click", async () => {
    await renderTemplateStudio(root!, storage, workspace!, {
      locale, clock, idGenerator, fingerprint,
      onBack: async () => { await renderDashboard(); },
    });
  });
  root!.querySelector("#new-invoice")!.addEventListener("click", async () => {
    currentRecordId = "";
    await renderDashboard();
  });
  root!.querySelector("#record-list")!.addEventListener("click", async (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-record-id]");
    if (!button) return;
    currentRecordId = button.dataset.recordId ?? "";
    await renderDashboard();
  });
  root!.querySelector<HTMLFormElement>("#invoice-form")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!form.reportValidity()) return;
    const invoiceData = readInvoiceForm();
    if (invoiceData.items.length === 0) {
      notice = locale === "fa" ? "حداقل یک ردیف کالا یا خدمت اضافه کنید." : "Add at least one invoice item.";
      showNotice();
      return;
    }
    try {
      const existingRecords = await storage.records.listByWorkspace(workspace!.id);
      for (const existingRecord of existingRecords) {
        if (existingRecord.id === currentRecordId) continue;
        const existingRevision = await storage.records.getRevisionById(existingRecord.currentRevisionId);
        const existingData = existingRevision?.data as InvoiceData | undefined;
        if (existingData?.invoiceNumber === invoiceData.invoiceNumber) {
          throw new Error(locale === "fa" ? "این شماره فاکتور قبلاً استفاده شده است." : "This invoice number is already in use.");
        }
      }
      if (currentRecordId) {
        const record = await storage.records.getById(currentRecordId);
        if (!record) throw new Error("The selected invoice no longer exists.");
        const currentRevision = await storage.records.getRevisionById(record.currentRevisionId);
        const template = await storage.templateVersions.getVersion(record.workspaceId, record.templateId, record.templateVersion);
        if (!currentRevision || !template) throw new Error("The invoice history or published template is unavailable.");
        const result = await reviseRecord({ record, currentRevision, templateVersion: template, data: invoiceData }, {
          clock, idGenerator, repository: storage.records,
        });
        currentRecordId = result.record.id;
        notice = t("updateSuccess");
      } else {
        const template = await ensureInvoiceTemplate(workspace!.id);
        const result = await createRecord({ workspaceId: workspace!.id, templateVersion: template, data: invoiceData }, {
          clock, idGenerator, repository: storage.records,
        });
        currentRecordId = result.record.id;
        notice = t("saveSuccess");
      }
      await renderDashboard();
    } catch (error) {
      notice = error instanceof Error ? error.message : t("error");
      await renderDashboard(invoiceData);
    }
  });
  root!.querySelector("#add-line-item")!.addEventListener("click", () => {
    const container = root!.querySelector<HTMLDivElement>("#line-items")!;
    const index = container.querySelectorAll(".line-item-row").length;
    container.insertAdjacentHTML("beforeend", renderLineItem({ description: "", quantity: 1, unitPrice: 0 }, index));
  });
  root!.querySelector("#line-items")!.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>(".remove-line");
    if (!button) return;
    const rows = root!.querySelectorAll(".line-item-row");
    if (rows.length <= 1) return;
    button.closest(".line-item-row")?.remove();
    refreshPreview();
  });
  root!.querySelector("#invoice-form")!.addEventListener("input", refreshPreview);
  root!.querySelector("#invoice-form")!.addEventListener("change", refreshPreview);
  root!.querySelector("#print-button")!.addEventListener("click", () => window.print());

  const backupDialog = root!.querySelector<HTMLDialogElement>("#backup-dialog")!;
  const encryptedSaved = root!.querySelector<HTMLInputElement>("#recovery-key-saved")!;
  const downloadEncryptedButton = root!.querySelector<HTMLButtonElement>("#download-encrypted-backup")!;
  const plaintextExportAck = root!.querySelector<HTMLInputElement>("#plaintext-export-ack")!;
  const plaintextExportButton = root!.querySelector<HTMLButtonElement>("#export-plaintext")!;
  const restoreFile = root!.querySelector<HTMLInputElement>("#restore-file")!;
  const restoreCredentials = root!.querySelector<HTMLDivElement>("#restore-credentials")!;
  const restorePlaintextWarning = root!.querySelector<HTMLDivElement>("#restore-plaintext-warning")!;
  const restorePlaintextAck = root!.querySelector<HTMLInputElement>("#restore-plaintext-ack")!;
  const prepareRestoreButton = root!.querySelector<HTMLButtonElement>("#prepare-restore")!;
  const restorePreview = root!.querySelector<HTMLDivElement>("#restore-preview")!;
  const restoreConfirmButton = root!.querySelector<HTMLButtonElement>("#restore-confirm")!;

  backupDialog.addEventListener("close", () => {
    discardBackupDialogState();
    root!.querySelector<HTMLInputElement>("#backup-passphrase")!.value = "";
    root!.querySelector<HTMLInputElement>("#backup-passphrase-confirm")!.value = "";
    root!.querySelector<HTMLElement>("#recovery-key-value")!.textContent = "";
    root!.querySelector<HTMLDivElement>("#recovery-key-panel")!.hidden = true;
    encryptedSaved.checked = false;
    downloadEncryptedButton.disabled = true;
    plaintextExportAck.checked = false;
    plaintextExportButton.disabled = true;
    restoreFile.value = "";
    root!.querySelector<HTMLInputElement>("#restore-credential-value")!.value = "";
    root!.querySelector<HTMLDivElement>("#restore-credentials")!.hidden = true;
    restorePlaintextWarning.hidden = true;
    restorePlaintextAck.checked = false;
    prepareRestoreButton.disabled = true;
    restorePreview.hidden = true;
    restoreConfirmButton.disabled = true;
    root!.querySelector<HTMLDivElement>("#backup-status")!.hidden = true;
  });
  root!.querySelector("#backup-button")!.addEventListener("click", () => backupDialog.showModal());
  root!.querySelector("#backup-dialog-close")!.addEventListener("click", () => backupDialog.close());

  encryptedSaved.addEventListener("change", () => {
    downloadEncryptedButton.disabled = !encryptedSaved.checked || !pendingBackupExport;
  });
  root!.querySelector("#export-encrypted")!.addEventListener("click", async () => {
    const passphrase = root!.querySelector<HTMLInputElement>("#backup-passphrase")!.value;
    const confirmation = root!.querySelector<HTMLInputElement>("#backup-passphrase-confirm")!.value;
    if ([...passphrase].length < 12) {
      setBackupStatus(locale === "fa" ? "گذرواژه باید حداقل ۱۲ نویسه داشته باشد." : "Passphrase must contain at least 12 characters.", true);
      return;
    }
    if (passphrase !== confirmation) {
      setBackupStatus(t("backupPassphraseMismatch"), true);
      return;
    }
    try {
      pendingBackupExport?.bytes.fill(0);
      pendingBackupExport = undefined;
      root!.querySelector<HTMLElement>("#recovery-key-value")!.textContent = "";
      root!.querySelector<HTMLDivElement>("#recovery-key-panel")!.hidden = true;
      encryptedSaved.checked = false;
      downloadEncryptedButton.disabled = true;
      pendingBackupExport = await exportWorkspaceBackup({
        workspaceId: workspace!.id,
        metadata: {
          backupId: crypto.randomUUID(),
          createdAt: clock.now().toISOString(),
          sourceAppVersion: "0.1.0",
        },
        protection: { type: "encrypted", passphrase, includeRecoveryKey: true },
      }, backupDependencies());
      if (!pendingBackupExport.recoveryKey) throw new Error("The encrypted backup did not produce a recovery key.");
      root!.querySelector<HTMLElement>("#recovery-key-value")!.textContent = pendingBackupExport.recoveryKey;
      root!.querySelector<HTMLInputElement>("#backup-passphrase")!.value = "";
      root!.querySelector<HTMLInputElement>("#backup-passphrase-confirm")!.value = "";
      root!.querySelector<HTMLDivElement>("#recovery-key-panel")!.hidden = false;
      encryptedSaved.checked = false;
      downloadEncryptedButton.disabled = true;
      setBackupStatus(t("backupSavedHint"));
    } catch (error) {
      setBackupStatus(error instanceof Error ? error.message : t("error"), true);
    }
  });

  root!.querySelector("#copy-recovery-key")!.addEventListener("click", async () => {
    const key = pendingBackupExport?.recoveryKey;
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      setBackupStatus(locale === "fa" ? "کلید بازیابی کپی شد." : "Recovery key copied.");
    } catch {
      setBackupStatus(locale === "fa" ? "کپی خودکار ممکن نیست؛ کلید را دستی انتخاب کنید." : "Clipboard access is unavailable; select and copy the key manually.", true);
    }
  });
  root!.querySelector("#download-recovery-key")!.addEventListener("click", () => {
    const key = pendingBackupExport?.recoveryKey;
    if (!key) return;
    const text = `FormStudio recovery key\nStore this key separately from the backup file.\n\n${key}\n`;
    downloadBytes(new TextEncoder().encode(text), backupFileName(workspace!.name, "recovery-key.txt"), "text/plain;charset=utf-8");
    setBackupStatus(locale === "fa" ? "فایل کلید بازیابی دریافت شد؛ آن را جدا از فایل پشتیبان نگهداری کنید." : "Recovery key file downloaded; keep it separate from the backup.");
  });
  downloadEncryptedButton.addEventListener("click", () => {
    if (!pendingBackupExport || !encryptedSaved.checked) return;
    downloadBytes(pendingBackupExport.bytes, backupFileName(workspace!.name, "fsb"), "application/octet-stream");
    pendingBackupExport.bytes.fill(0);
    pendingBackupExport = undefined;
    root!.querySelector<HTMLElement>("#recovery-key-value")!.textContent = "";
    root!.querySelector<HTMLDivElement>("#recovery-key-panel")!.hidden = true;
    root!.querySelector<HTMLInputElement>("#backup-passphrase")!.value = "";
    root!.querySelector<HTMLInputElement>("#backup-passphrase-confirm")!.value = "";
    encryptedSaved.checked = false;
    downloadEncryptedButton.disabled = true;
    setBackupStatus(t("backupExportSuccess"));
  });

  plaintextExportAck.addEventListener("change", () => {
    plaintextExportButton.disabled = !plaintextExportAck.checked;
  });
  plaintextExportButton.addEventListener("click", async () => {
    if (!plaintextExportAck.checked) return;
    try {
      pendingBackupExport?.bytes.fill(0);
      pendingBackupExport = undefined;
      root!.querySelector<HTMLElement>("#recovery-key-value")!.textContent = "";
      root!.querySelector<HTMLDivElement>("#recovery-key-panel")!.hidden = true;
      const result = await exportWorkspaceBackup({
        workspaceId: workspace!.id,
        metadata: {
          backupId: crypto.randomUUID(),
          createdAt: clock.now().toISOString(),
          sourceAppVersion: "0.1.0",
        },
        protection: { type: "plaintext" },
      }, backupDependencies());
      downloadBytes(result.bytes, backupFileName(workspace!.name, "zip"), "application/zip");
      result.bytes.fill(0);
      plaintextExportAck.checked = false;
      plaintextExportButton.disabled = true;
      setBackupStatus(t("backupExportSuccess"));
    } catch (error) {
      setBackupStatus(error instanceof Error ? error.message : t("error"), true);
    }
  });

  const updatePrepareEnabled = () => {
    const hasFile = pendingRestoreBytes !== undefined;
    const encrypted = hasFile && isEncryptedBackupEnvelope(pendingRestoreBytes!);
    const canUnlock = encrypted
      ? root!.querySelector<HTMLInputElement>("#restore-credential-value")!.value.trim().length > 0
      : restorePlaintextAck.checked;
    prepareRestoreButton.disabled = !hasFile || !canUnlock || preparedRestore !== undefined;
  };
  restoreFile.addEventListener("change", async () => {
    if (preparedRestore) {
      discardPreparedWorkspaceBackupRestore(preparedRestore);
      preparedRestore = undefined;
    }
    pendingRestoreBytes?.fill(0);
    pendingRestoreBytes = undefined;
    restorePreview.hidden = true;
    restoreConfirmButton.disabled = true;
    const file = restoreFile.files?.[0];
    if (!file) {
      restoreCredentials.hidden = true;
      restorePlaintextWarning.hidden = true;
      prepareRestoreButton.disabled = true;
      return;
    }
    try {
      pendingRestoreBytes = new Uint8Array(await file.arrayBuffer());
      const encrypted = isEncryptedBackupEnvelope(pendingRestoreBytes);
      restoreCredentials.hidden = !encrypted;
      restorePlaintextWarning.hidden = encrypted;
      root!.querySelector<HTMLInputElement>("#restore-credential-value")!.value = "";
      restorePlaintextAck.checked = false;
      updatePrepareEnabled();
      setBackupStatus(encrypted
        ? (locale === "fa" ? "فایل رمزگذاری‌شده شناسایی شد؛ گذرواژه یا کلید بازیابی را وارد کنید." : "Encrypted backup detected; enter a passphrase or recovery key.")
        : (locale === "fa" ? "فایل بدون رمزگذاری است؛ پیش از بررسی، هشدار را تأیید کنید." : "This backup is unencrypted; acknowledge the warning before inspection."));
    } catch (error) {
      setBackupStatus(error instanceof Error ? error.message : t("error"), true);
    }
  });
  root!.querySelector("#restore-credential-value")!.addEventListener("input", updatePrepareEnabled);
  root!.querySelector("#restore-credential-type")!.addEventListener("change", updatePrepareEnabled);
  restorePlaintextAck.addEventListener("change", updatePrepareEnabled);

  prepareRestoreButton.addEventListener("click", async () => {
    if (!pendingRestoreBytes) return;
    const encrypted = isEncryptedBackupEnvelope(pendingRestoreBytes);
    let credential: BackupUnlockCredential | undefined;
    if (encrypted) {
      credential = {
        type: root!.querySelector<HTMLSelectElement>("#restore-credential-type")!.value as "passphrase" | "recovery-key",
        value: root!.querySelector<HTMLInputElement>("#restore-credential-value")!.value,
      };
    }
    prepareRestoreButton.disabled = true;
    try {
      preparedRestore = await prepareWorkspaceBackupRestore({
        bytes: pendingRestoreBytes,
        credential,
      }, backupDependencies());
      const summary = preparedRestore.summary;
      const kinds = summary.entriesByKind;
      root!.querySelector<HTMLDivElement>("#restore-summary")!.innerHTML = `
        <div class="restore-summary-grid">
          <div><span>${locale === "fa" ? "نام فضای کاری" : "Workspace"}</span><strong>${safe(summary.workspaceName)}</strong></div>
          <div><span>${locale === "fa" ? "تاریخ پشتیبان" : "Backup date"}</span><strong dir="ltr">${safe(summary.createdAt)}</strong></div>
          <div><span>${locale === "fa" ? "نسخه برنامه" : "Source app version"}</span><strong>${safe(summary.sourceAppVersion)}</strong></div>
          <div><span>${locale === "fa" ? "تعداد اجزا" : "Entries"}</span><strong>${summary.entryCount}</strong></div>
          <div><span>${locale === "fa" ? "حجم داده‌ها" : "Payload size"}</span><strong>${formatBytes(summary.totalSizeBytes)}</strong></div>
          <div><span>${locale === "fa" ? "قالب‌های منتشرشده" : "Published templates"}</span><strong>${kinds["template-version"]}</strong></div>
          <div><span>${locale === "fa" ? "پیش‌نویس قالب‌ها" : "Template drafts"}</span><strong>${kinds["template-draft"]}</strong></div>
          <div><span>${locale === "fa" ? "فاکتورها / اسناد" : "Records"}</span><strong>${kinds.record}</strong></div>
          <div><span>${locale === "fa" ? "نسخه‌های سوابق" : "Record revisions"}</span><strong>${kinds["record-revision"]}</strong></div>
          <div><span>${locale === "fa" ? "فایل‌های پیوست" : "Assets"}</span><strong>${kinds.asset}</strong></div>
          <div><span>${locale === "fa" ? "حفاظت فایل" : "File protection"}</span><strong>${preparedRestore.protection === "encrypted" ? t("encryptedBackup") : t("unencryptedBackup")}</strong></div>
        </div>`;
      restorePreview.hidden = false;
      restoreConfirmButton.disabled = false;
      setBackupStatus(locale === "fa" ? "فایل معتبر است؛ برای ایجاد فضای کاری جدید تأیید کنید." : "Backup validated. Confirm to restore it as a new workspace.");
    } catch (error) {
      setBackupStatus(error instanceof Error ? error.message : t("error"), true);
      updatePrepareEnabled();
    }
  });

  restoreConfirmButton.addEventListener("click", async () => {
    if (!preparedRestore) return;
    restoreConfirmButton.disabled = true;
    try {
      const result = await commitPreparedWorkspaceBackupRestore(preparedRestore, "new-workspace", backupDependencies());
      preparedRestore = undefined;
      pendingRestoreBytes?.fill(0);
      pendingRestoreBytes = undefined;
      currentWorkspaceId = result.workspaceId;
      currentRecordId = "";
      localStorage.setItem("formstudio.workspaceId", result.workspaceId);
      notice = t("restoreSuccess");
      backupDialog.close();
      await renderDashboard();
    } catch (error) {
      setBackupStatus(error instanceof Error ? error.message : t("error"), true);
      restoreConfirmButton.disabled = false;
    }
  });
  root!.querySelector("#cancel-restore")!.addEventListener("click", () => {
    if (preparedRestore) {
      discardPreparedWorkspaceBackupRestore(preparedRestore);
      preparedRestore = undefined;
    }
    pendingRestoreBytes?.fill(0);
    pendingRestoreBytes = undefined;
    restoreFile.value = "";
    restoreCredentials.hidden = true;
    restorePlaintextWarning.hidden = true;
    restorePreview.hidden = true;
    restoreConfirmButton.disabled = true;
    prepareRestoreButton.disabled = true;
    setBackupStatus(locale === "fa" ? "عملیات بازیابی لغو شد." : "Restore cancelled.");
  });
}

function readInvoiceForm(): InvoiceData {
  const form = root!.querySelector<HTMLFormElement>("#invoice-form");
  if (!form) return defaultInvoice(0);
  const value = (name: string) => new FormData(form).get(name)?.toString() ?? "";
  const items = [...form.querySelectorAll<HTMLDivElement>(".line-item-row")].map((row) => ({
    description: row.querySelector<HTMLInputElement>('[data-field="description"]')!.value,
    quantity: Number(row.querySelector<HTMLInputElement>('[data-field="quantity"]')!.value),
    unitPrice: Number(row.querySelector<HTMLInputElement>('[data-field="unitPrice"]')!.value),
  }));
  return {
    invoiceNumber: value("invoiceNumber"),
    issueDate: value("issueDate"),
    customerName: value("customerName"),
    customerIdentifier: value("customerIdentifier"),
    currency: value("currency") || "USD",
    items,
    taxRate: Number(value("taxRate")),
    notes: value("notes"),
  };
}

function refreshPreview(): void {
  const wrap = root!.querySelector<HTMLDivElement>("#invoice-preview-wrap");
  if (!wrap) return;
  const data = readInvoiceForm();
  const workspaceName = root!.querySelector<HTMLSelectElement>("#workspace-select")
    ?.selectedOptions[0]?.textContent ?? "";
  const workspace = { id: currentWorkspaceId, name: workspaceName, status: "active", createdAt: "", updatedAt: "" } as Workspace;
  wrap.innerHTML = renderPreview(data, workspace);
}

export async function startApp(): Promise<void> {
  root!.innerHTML = `<main class="loading-screen">${t("loading")}</main>`;
  try {
    storage = await new IndexedDbStorageAdapterFactory({
      factory: indexedDB,
      databaseName: "formstudio-pwa-workspaces",
      now: clock.now,
      idGenerator,
    }).open();
    zipCodec = new ZipStoreBackupPackageCodec(backupFingerprint, DEFAULT_BACKUP_ZIP_LIMITS);
    encryptedEnvelope = new EncryptedBackupEnvelopeCodec(new WebCryptoBackupEncryptionProvider());
    window.addEventListener("pagehide", () => { void storage.close(); }, { once: true });
    await renderDashboard();
  } catch (error) {
    root!.innerHTML = `<main class="fatal-screen"><h1>FormStudio</h1><p>${safe(error instanceof Error ? error.message : "Storage is unavailable.")}</p><button class="button button-primary" onclick="location.reload()">${locale === "fa" ? "تلاش دوباره" : "Retry"}</button></main>`;
  }
}
