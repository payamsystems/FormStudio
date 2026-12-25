import { createRecord } from "../core/record/create-record.ts";
import { publishTemplateVersion } from "../core/template/publish-template-version.ts";
import { validateTemplateDefinition } from "../core/template/validate.ts";
import type { TemplateDefinition, TemplateDraft, TemplateField, TemplateVersion } from "../core/template/types.ts";
import type { StorageAdapter } from "../core/storage/types.ts";
import type { Workspace } from "../core/workspace/types.ts";
import type { IdGenerator } from "../core/shared/ports.ts";

export type StudioLocale = "fa" | "en";
export interface TemplateStudioOptions {
  readonly locale: StudioLocale;
  readonly clock: { now(): Date };
  readonly idGenerator: IdGenerator;
  readonly fingerprint: { sha256(value: unknown): Promise<string> };
  readonly onBack: () => Promise<void>;
}

const text = {
  fa: {
    title: "طراحی فرم", back: "بازگشت", newTemplate: "قالب جدید", empty: "هنوز قالبی نساخته‌اید.",
    draft: "پیش‌نویس", edit: "ویرایش", fill: "تکمیل فرم", nameFa: "نام فارسی", nameEn: "نام انگلیسی",
    descriptionFa: "توضیحات فارسی", descriptionEn: "توضیحات انگلیسی", fields: "فیلدهای فرم",
    addField: "افزودن فیلد", fieldLabelFa: "عنوان فارسی", fieldLabelEn: "عنوان انگلیسی",
    fieldType: "نوع داده", required: "الزامی", remove: "حذف", up: "بالا", down: "پایین",
    save: "ذخیره پیش‌نویس", publish: "انتشار نسخه", fillNow: "ذخیره و تکمیل فرم",
    text: "متن کوتاه", textarea: "متن بلند", integer: "عدد صحیح", decimal: "عدد اعشاری",
    date: "تاریخ", boolean: "بله / خیر", select: "انتخاب تکی", multiSelect: "انتخاب چندگانه", choiceOptions: "گزینه‌ها (value|فارسی|English، هر خط یک گزینه)", saved: "پیش‌نویس ذخیره شد.",
    published: "نسخه قالب منتشر شد.", fillTitle: "تکمیل فرم", submit: "ذخیره سند",
    recordSaved: "سند با موفقیت ذخیره شد.", noFields: "حداقل یک فیلد لازم است.",
    noPublished: "هنوز منتشر نشده", publishedVersion: "آخرین نسخه منتشرشده",
    version: "نسخه", templateName: "قالب", createFirst: "برای شروع یک قالب بسازید.",
  },
  en: {
    title: "Form designer", back: "Back", newTemplate: "New template", empty: "No templates have been created yet.",
    draft: "Draft", edit: "Edit", fill: "Fill form", nameFa: "Persian name", nameEn: "English name",
    descriptionFa: "Persian description", descriptionEn: "English description", fields: "Form fields",
    addField: "Add field", fieldLabelFa: "Persian label", fieldLabelEn: "English label",
    fieldType: "Data type", required: "Required", remove: "Remove", up: "Move up", down: "Move down",
    save: "Save draft", publish: "Publish version", fillNow: "Save and fill form",
    text: "Short text", textarea: "Long text", integer: "Integer", decimal: "Decimal",
    date: "Date", boolean: "Yes / No", select: "Single choice", multiSelect: "Multiple choice", choiceOptions: "Options (value|Persian|English, one per line)", saved: "Draft saved.",
    published: "Template version published.", fillTitle: "Fill form", submit: "Save document",
    recordSaved: "Document saved successfully.", noFields: "At least one field is required.",
    noPublished: "Not published", publishedVersion: "Latest published version",
    version: "Version", templateName: "Template", createFirst: "Create a template to get started.",
  },
} as const;

const fieldTypes = ["text", "textarea", "integer", "decimal", "date", "boolean", "select", "multiSelect"] as const;
type SimpleFieldType = typeof fieldTypes[number];

function safe(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}

function localized(value: Readonly<Record<string, string>> | undefined, locale: StudioLocale): string {
  return value?.[locale === "fa" ? "fa-IR" : "en-US"] ?? "";
}

function nextPatchVersion(version: string | undefined): string {
  if (!version) return "1.0.0";
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u.exec(version);
  if (!match) throw new Error("Published template version must be numeric major.minor.patch.");
  const patch = Number(match[3]) + 1;
  if (!Number.isSafeInteger(patch)) throw new Error("Template patch version exceeded the safe integer range.");
  return match[1] + "." + match[2] + "." + patch;
}

function createDefinition(templateId: string): TemplateDefinition {
  return {
    schemaVersion: "0.1.0",
    templateId,
    version: "1.0.0",
    defaultLocale: "fa-IR",
    supportedLocales: ["fa-IR", "en-US"],
    metadata: { name: { "fa-IR": "فرم جدید", "en-US": "New form" } },
    fields: [{ id: "field_1", type: "text", label: { "fa-IR": "عنوان", "en-US": "Label" }, required: true }],
  };
}

type StudioLabels = typeof text.fa | typeof text.en;

function renderFieldRow(field: TemplateField, index: number, labels: StudioLabels): string {
  const options = fieldTypes.map((type) =>
    '<option value="' + type + '"' + (field.type === type ? " selected" : "") + ">" + labels[type] + "</option>").join("");
  return '<article class="template-field-row" data-field-id="' + safe(field.id) + '" data-testid="template-field">'
    + '<div class="template-field-index">' + (index + 1) + "</div>"
    + '<div class="template-field-config">'
    + '<label><span>' + labels.fieldLabelFa + '</span><input data-label="fa-IR" maxlength="120" value="' + safe(localized(field.label, "fa")) + '" required /></label>'
    + '<label><span>' + labels.fieldLabelEn + '</span><input data-label="en-US" maxlength="120" value="' + safe(localized(field.label, "en")) + '" required /></label>'
    + '<label><span>' + labels.fieldType + '</span><select data-field-type>' + options + "</select></label>"
    + ((field.type === "select" || field.type === "multiSelect") ? '<label class="template-choice-options"><span>' + labels.choiceOptions + '</span><textarea data-choice-options rows="3" maxlength="4000">' + safe((field.options ?? []).map((option) => option.value + "|" + (option.label["fa-IR"] ?? "") + "|" + (option.label["en-US"] ?? "")).join("\n")) + '</textarea></label>' : "")
    + '<label class="template-required"><input data-required type="checkbox"' + (field.required ? " checked" : "") + ' /><span>' + labels.required + "</span></label>"
    + "</div><div class=\"template-field-actions\">"
    + '<button type="button" class="button button-quiet" data-move="-1" aria-label="' + labels.up + '">↑</button>'
    + '<button type="button" class="button button-quiet" data-move="1" aria-label="' + labels.down + '">↓</button>'
    + '<button type="button" class="button button-quiet" data-remove-field>' + labels.remove + "</button>"
    + "</div></article>";
}

export async function renderTemplateStudio(
  root: HTMLDivElement,
  storage: StorageAdapter,
  workspace: Workspace,
  options: TemplateStudioOptions,
): Promise<void> {
  const labels = text[options.locale];
  let selectedDraft: TemplateDraft | undefined;
  let activeVersion: TemplateVersion | undefined;
  let notice = "";

  const stamp = (): string => {
    const value = options.clock.now();
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) throw new Error("Clock returned an invalid date.");
    return value.toISOString();
  };

  const readEditorDraft = (): TemplateDraft => {
    if (!selectedDraft) throw new Error("No template draft is selected.");
    const nameFa = root.querySelector<HTMLInputElement>("#template-name-fa")!.value.trim();
    const nameEn = root.querySelector<HTMLInputElement>("#template-name-en")!.value.trim();
    const descriptionFa = root.querySelector<HTMLInputElement>("#template-description-fa")!.value.trim();
    const descriptionEn = root.querySelector<HTMLInputElement>("#template-description-en")!.value.trim();
    const fields = [...root.querySelectorAll<HTMLElement>(".template-field-row")].map((row): TemplateField => {
      const id = row.dataset.fieldId!;
      const type = row.querySelector<HTMLSelectElement>("[data-field-type]")!.value as SimpleFieldType;
      const fa = row.querySelector<HTMLInputElement>('[data-label="fa-IR"]')!.value.trim();
      const en = row.querySelector<HTMLInputElement>('[data-label="en-US"]')!.value.trim();
      const required = row.querySelector<HTMLInputElement>("[data-required]")!.checked;
      const optionText = row.querySelector<HTMLTextAreaElement>("[data-choice-options]")?.value ?? "";
      const parsedOptions = (type === "select" || type === "multiSelect") ? (optionText || "option_1|گزینه ۱|Option 1").split(/\r?\n/u).map((line) => line.trim()).filter(Boolean).map((line) => {
        const [value, faLabel, enLabel] = line.split("|").map((part) => part.trim());
        if (!value || !faLabel || !enLabel) throw new Error(options.locale === "fa" ? "هر گزینه باید value و عنوان فارسی و انگلیسی داشته باشد." : "Each option needs a value and both Persian and English labels.");
        return { value, label: { "fa-IR": faLabel, "en-US": enLabel } };
      }) : undefined;
      return { id, type, label: { "fa-IR": fa, "en-US": en }, ...(required ? { required: true } : {}), ...(parsedOptions ? { options: parsedOptions } : {}) };
    });
    const definition: TemplateDefinition = {
      ...selectedDraft.definition,
      metadata: { name: { "fa-IR": nameFa, "en-US": nameEn }, description: { "fa-IR": descriptionFa, "en-US": descriptionEn } },
      fields,
    };
    return { ...selectedDraft, definition, updatedAt: stamp() };
  };

  const saveDraft = async (source?: TemplateDraft): Promise<TemplateDraft> => {
    const draft = source ? { ...source, updatedAt: stamp() } : readEditorDraft();
    if (!draft.definition.metadata?.name?.["fa-IR"] || !draft.definition.metadata?.name?.["en-US"]) {
      throw new Error(options.locale === "fa" ? "نام قالب را به هر دو زبان وارد کنید." : "Enter the template name in both languages.");
    }
    if (draft.definition.fields.length === 0) throw new Error(labels.noFields);
    const validation = validateTemplateDefinition(draft.definition);
    if (!validation.valid) throw new Error(validation.issues.map((issue) => issue.message).join(" "));
    await storage.templateDrafts.save(draft);
    selectedDraft = draft;
    notice = labels.saved;
    return draft;
  };

  const publishDraft = async (source?: TemplateDraft): Promise<TemplateVersion> => {
    const draft = await saveDraft(source);
    const latest = await storage.templateVersions.getLatestVersion(workspace.id, draft.templateId);
    const currentFingerprint = await options.fingerprint.sha256(draft.definition);
    if (latest && latest.contentSha256 === currentFingerprint) return latest;
    const definition = { ...draft.definition, version: nextPatchVersion(latest?.version) };
    const published = await publishTemplateVersion({ workspaceId: workspace.id, definition }, {
      clock: options.clock, idGenerator: options.idGenerator,
      repository: storage.templateVersions, fingerprint: options.fingerprint,
    });
    selectedDraft = { ...draft, baseVersion: published.version, definition, updatedAt: stamp() };
    await storage.templateDrafts.save(selectedDraft);
    notice = labels.published + " " + published.version;
    return published;
  };

  const renderShell = (content: string): void => {
    root.innerHTML = '<div class="app-shell template-studio-shell" dir="' + (options.locale === "fa" ? "rtl" : "ltr") + '">'
      + '<header class="topbar"><div class="topbar-brand"><div class="brand-mark">FS</div><div><strong>FormStudio</strong><small>PAYAM SYSTEM</small></div></div>'
      + '<div class="template-studio-heading"><strong>' + labels.title + '</strong><small>' + safe(workspace.name) + "</small></div>"
      + '<div class="topbar-actions"><button id="template-studio-back" class="button button-quiet" type="button">' + labels.back + "</button></div></header>"
      + '<div id="template-studio-notice" class="app-notice"' + (notice ? "" : " hidden") + ">" + safe(notice) + "</div>"
      + '<main class="template-studio-content">' + content + "</main></div>";
    root.querySelector("#template-studio-back")!.addEventListener("click", () => { void options.onBack(); });
  };

  const renderList = async (): Promise<void> => {
    const drafts = await storage.templateDrafts.listByWorkspace(workspace.id);
    const cards = await Promise.all(drafts.map(async (draft) => {
      const latest = await storage.templateVersions.getLatestVersion(workspace.id, draft.templateId);
      const name = localized(draft.definition.metadata?.name, options.locale) || draft.templateId;
      return '<article class="template-card" data-testid="template-card"><div><p class="eyebrow">' + labels.draft + '</p><h3>'
        + safe(name) + '</h3><p>' + safe(draft.templateId) + "</p><small>"
        + (latest ? labels.publishedVersion + ": " + safe(latest.version) : labels.noPublished) + "</small></div>"
        + '<div class="template-card-actions"><button class="button button-secondary" type="button" data-edit-draft="' + safe(draft.id) + '">'
        + labels.edit + '</button><button class="button button-primary" type="button" data-fill-draft="' + safe(draft.id) + '">'
        + labels.fill + "</button></div></article>";
    }));
    renderShell('<div class="template-list-heading"><div><p class="eyebrow">FormStudio</p><h1>' + labels.title + '</h1></div>'
      + '<button id="template-new" class="button button-primary" type="button">＋ ' + labels.newTemplate + "</button></div>"
      + '<section class="template-card-list">' + (cards.length ? cards.join("") : '<p class="empty-state">' + labels.empty + " " + labels.createFirst + "</p>") + "</section>");
    root.querySelector("#template-new")!.addEventListener("click", async () => {
      const token = options.idGenerator.next();
      const templateId = "custom.form-" + token.replace(/-/gu, "");
      const now = stamp();
      selectedDraft = {
        id: options.idGenerator.next(), workspaceId: workspace.id, templateId,
        definition: createDefinition(templateId), createdAt: now, updatedAt: now,
      };
      await renderEditor();
    });
    root.querySelectorAll<HTMLButtonElement>("[data-edit-draft]").forEach((button) => {
      button.addEventListener("click", async () => {
        selectedDraft = await storage.templateDrafts.getById(button.dataset.editDraft!) ?? undefined;
        if (selectedDraft) await renderEditor();
      });
    });
    root.querySelectorAll<HTMLButtonElement>("[data-fill-draft]").forEach((button) => {
      button.addEventListener("click", async () => {
        selectedDraft = await storage.templateDrafts.getById(button.dataset.fillDraft!) ?? undefined;
        if (!selectedDraft) return;
        try { activeVersion = await publishDraft(selectedDraft); await renderFill(); }
        catch (error) { notice = error instanceof Error ? error.message : labels.noFields; await renderList(); }
      });
    });
  };

  const renderEditor = async (): Promise<void> => {
    if (!selectedDraft) return renderList();
    const definition = selectedDraft.definition;
    const fields = definition.fields.map((field, index) => renderFieldRow(field, index, labels)).join("");
    renderShell('<div class="template-editor-heading"><div><p class="eyebrow">' + labels.templateName + '</p><h1>'
      + safe(localized(definition.metadata?.name, options.locale) || selectedDraft.templateId) + "</h1></div>"
      + '<div class="template-editor-actions"><button id="template-save" class="button button-secondary" type="button">' + labels.save + "</button>"
      + '<button id="template-publish" class="button button-primary" type="button">' + labels.publish + "</button>"
      + '<button id="template-fill" class="button button-quiet" type="button">' + labels.fillNow + "</button>"
      + '<button id="template-list-return" class="button button-quiet" type="button">' + labels.back + "</button></div></div>"
      + '<section class="template-editor-card"><div class="template-meta-grid">'
      + '<label><span>' + labels.nameFa + '</span><input id="template-name-fa" maxlength="120" required value="' + safe(localized(definition.metadata?.name, "fa")) + '" /></label>'
      + '<label><span>' + labels.nameEn + '</span><input id="template-name-en" maxlength="120" required value="' + safe(localized(definition.metadata?.name, "en")) + '" /></label>'
      + '<label><span>' + labels.descriptionFa + '</span><input id="template-description-fa" maxlength="500" value="' + safe(localized(definition.metadata?.description, "fa")) + '" /></label>'
      + '<label><span>' + labels.descriptionEn + '</span><input id="template-description-en" maxlength="500" value="' + safe(localized(definition.metadata?.description, "en")) + '" /></label>'
      + '</div><div class="template-fields-heading"><h2>' + labels.fields + '</h2><button id="template-add-field" class="button button-secondary" type="button">＋ ' + labels.addField + "</button></div>"
      + '<div id="template-field-list" class="template-field-list">' + fields + "</div></section>");
    root.querySelector("#template-list-return")!.addEventListener("click", () => { void renderList(); });
    root.querySelector("#template-save")!.addEventListener("click", async () => {
      try { await saveDraft(); await renderEditor(); }
      catch (error) { notice = error instanceof Error ? error.message : labels.noFields; await renderEditor(); }
    });
    root.querySelector("#template-publish")!.addEventListener("click", async () => {
      try { await publishDraft(); await renderEditor(); }
      catch (error) { notice = error instanceof Error ? error.message : labels.noFields; await renderEditor(); }
    });
    root.querySelector("#template-fill")!.addEventListener("click", async () => {
      try { activeVersion = await publishDraft(); await renderFill(); }
      catch (error) { notice = error instanceof Error ? error.message : labels.noFields; await renderEditor(); }
    });
    root.querySelector("#template-add-field")!.addEventListener("click", async () => {
      const draft = readEditorDraft();
      const id = "field_" + options.idGenerator.next().replace(/-/gu, "");
      selectedDraft = { ...draft, definition: { ...draft.definition, fields: [...draft.definition.fields, {
        id, type: "text", label: { "fa-IR": "فیلد جدید", "en-US": "New field" },
      }] } };
      await renderEditor();
    });
    root.querySelector("#template-field-list")!.addEventListener("change", async (event) => {
      const target = event.target as HTMLElement;
      if (!target.matches("[data-field-type]")) return;
      const draft = readEditorDraft();
      selectedDraft = draft;
      await renderEditor();
    });
    root.querySelector("#template-field-list")!.addEventListener("click", async (event) => {
      const target = event.target as HTMLElement;
      const row = target.closest<HTMLElement>(".template-field-row");
      if (!row) return;
      const draft = readEditorDraft();
      const fields = [...draft.definition.fields];
      const index = fields.findIndex((field) => field.id === row.dataset.fieldId);
      if (target.closest("[data-remove-field]")) {
        if (fields.length <= 1) { notice = labels.noFields; await renderEditor(); return; }
        fields.splice(index, 1);
      } else {
        const move = Number(target.closest<HTMLButtonElement>("[data-move]")?.dataset.move ?? 0);
        const next = index + move;
        if (!move || next < 0 || next >= fields.length) return;
        [fields[index], fields[next]] = [fields[next], fields[index]];
      }
      selectedDraft = { ...draft, definition: { ...draft.definition, fields } };
      await renderEditor();
    });
  };

  const renderFill = async (): Promise<void> => {
    if (!activeVersion) return renderList();
    const fields = activeVersion.definition.fields.map((field) => {
      const label = localized(field.label, options.locale) || field.id;
      if (field.type === "boolean") {
        return '<label class="template-runtime-checkbox"><input type="checkbox" data-runtime-field="' + safe(field.id) + '" /><span>' + safe(label) + "</span></label>";
      }
      if (field.type === "select" || field.type === "multiSelect") {
        const choices = (field.options ?? []).map((option) => '<option value="' + safe(option.value) + '">' + safe(localized(option.label, options.locale)) + '</option>').join("");
        return '<label><span>' + safe(label) + '</span><select data-runtime-field="' + safe(field.id) + '" ' + (field.type === "multiSelect" ? "multiple" : "") + (field.required ? " required" : "") + ">" + choices + "</select></label>";
      }
      if (field.type === "textarea") {
        return '<label><span>' + safe(label) + '</span><textarea data-runtime-field="' + safe(field.id) + '" maxlength="5000" ' + (field.required ? "required" : "") + "></textarea></label>";
      }
      const type = field.type === "date" ? "date" : field.type === "integer" || field.type === "decimal" ? "number" : "text";
      const step = field.type === "integer" ? ' step="1"' : field.type === "decimal" ? ' step="0.01"' : "";
      return '<label><span>' + safe(label) + '</span><input data-runtime-field="' + safe(field.id) + '" type="' + type + '"' + step + (field.required ? " required" : "") + " /></label>";
    }).join("");
    renderShell('<section class="template-runtime-card"><p class="eyebrow">' + labels.fillTitle + '</p><h1>'
      + safe(localized(activeVersion.definition.metadata?.name, options.locale) || activeVersion.templateId) + "</h1>"
      + '<p class="template-runtime-version">' + labels.version + " " + safe(activeVersion.version) + "</p>"
      + '<form id="template-fill-form" data-testid="template-fill-form"><div class="template-runtime-fields">' + fields + "</div>"
      + '<div class="template-editor-actions"><button class="button button-primary" type="submit">' + labels.submit + "</button>"
      + '<button id="template-fill-cancel" class="button button-quiet" type="button">' + labels.back + "</button></div></form></section>");
    root.querySelector("#template-fill-cancel")!.addEventListener("click", () => { void renderList(); });
    root.querySelector<HTMLFormElement>("#template-fill-form")!.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget as HTMLFormElement;
      if (!form.reportValidity()) return;
      const data: Record<string, unknown> = {};
      for (const field of activeVersion!.definition.fields) {
        const input = form.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-runtime-field="' + CSS.escape(field.id) + '"]')!;
        if (field.type === "boolean") data[field.id] = (input as HTMLInputElement).checked;
        else if (field.type === "select") { const value = (input as HTMLSelectElement).value; if (value !== "") data[field.id] = value; }
        else if (field.type === "multiSelect") data[field.id] = [...(input as HTMLSelectElement).selectedOptions].map((option) => option.value);
        else if (input.value !== "") data[field.id] = field.type === "integer" ? Number.parseInt(input.value, 10)
          : field.type === "decimal" ? Number(input.value) : input.value;
      }
      try {
        await createRecord({ workspaceId: workspace.id, templateVersion: activeVersion!, data }, {
          clock: options.clock, idGenerator: options.idGenerator, repository: storage.records,
        });
        notice = labels.recordSaved;
        renderShell('<section class="template-runtime-card"><h1>' + labels.recordSaved + '</h1><p>'
          + safe(localized(activeVersion!.definition.metadata?.name, options.locale)) + '</p><button id="template-return" class="button button-primary" type="button">'
          + labels.back + "</button></section>");
        root.querySelector("#template-return")!.addEventListener("click", () => { void renderList(); });
      } catch (error) {
        notice = error instanceof Error ? error.message : labels.noFields;
        await renderFill();
      }
    });
  };

  await renderList();
}
