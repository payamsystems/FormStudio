import { createRecord } from "../core/record/create-record.ts";
import { publishTemplateVersion } from "../core/template/publish-template-version.ts";
import { validateTemplateDefinition } from "../core/template/validate.ts";
import { evaluateTemplateRules } from "../core/template/rules.ts";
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
    date: "تاریخ", boolean: "بله / خیر", group: "گروه فیلدها", table: "جدول تکرارشونده", addNested: "افزودن فیلد داخلی", columns: "ستون‌ها (شناسه|فارسی|English|نوع|اختیاری: required)", repeatable: "تکرارشونده", addEntry: "افزودن ردیف", removeEntry: "حذف ردیف", select: "انتخاب تکی", multiSelect: "انتخاب چندگانه", choiceOptions: "گزینه‌ها (value|فارسی|English، هر خط یک گزینه)", visibleWhen: "شرط نمایش (JSON)", requiredWhen: "شرط الزامی بودن (JSON)", calculation: "فرمول محاسبه (JSON)", saved: "پیش‌نویس ذخیره شد.",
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
    date: "Date", boolean: "Yes / No", group: "Field group", table: "Repeating table", addNested: "Add nested field", columns: "Columns (id|Persian|English|type|optional: required)", repeatable: "Repeatable", addEntry: "Add row", removeEntry: "Remove row", select: "Single choice", multiSelect: "Multiple choice", choiceOptions: "Options (value|Persian|English, one per line)", visibleWhen: "Visibility condition (JSON)", requiredWhen: "Conditional required (JSON)", calculation: "Calculation formula (JSON)", saved: "Draft saved.",
    published: "Template version published.", fillTitle: "Fill form", submit: "Save document",
    recordSaved: "Document saved successfully.", noFields: "At least one field is required.",
    noPublished: "Not published", publishedVersion: "Latest published version",
    version: "Version", templateName: "Template", createFirst: "Create a template to get started.",
  },
} as const;

const fieldTypes = ["text", "textarea", "integer", "decimal", "date", "boolean", "select", "multiSelect", "group", "table"] as const;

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
    schemaVersion: "0.2.0",
    templateId,
    version: "1.0.0",
    defaultLocale: "fa-IR",
    supportedLocales: ["fa-IR", "en-US"],
    metadata: { name: { "fa-IR": "فرم جدید", "en-US": "New form" } },
    fields: [{ id: "field_1", type: "text", label: { "fa-IR": "عنوان", "en-US": "Label" }, required: true }],
  };
}

type StudioLabels = typeof text.fa | typeof text.en;

function renderFieldRow(field: TemplateField, index: number, labels: StudioLabels, depth = 0): string {
  const options = fieldTypes.map((type) =>
    '<option value="' + type + '"' + (field.type === type ? " selected" : "") + ">" + labels[type] + "</option>").join("");
  const nestedFields = field.type === "group"
    ? (field.fields?.length ? field.fields : [{
      id: field.id + ".field_1", type: "text" as const,
      label: { "fa-IR": "فیلد داخلی", "en-US": "Nested field" },
    }])
    : [];
  const nested = field.type === "group"
    ? '<div class="template-nested-fields" data-nested-fields>' + nestedFields.map((child, childIndex) => renderFieldRow(child, childIndex, labels, depth + 1)).join("")
      + '</div><button type="button" class="button button-secondary" data-add-nested-field>' + labels.addNested + '</button>'
    : "";
  const defaultColumns: NonNullable<TemplateField["columns"]> = [{ id: field.id + ".column_1", label: { "fa-IR": "شرح", "en-US": "Description" }, valueType: "text" }];
  const columns = field.type === "table"
    ? '<label class="template-choice-options"><span>' + labels.columns + '</span><textarea data-table-columns rows="3" maxlength="4000">'
      + safe((field.columns?.length ? field.columns : defaultColumns).map((column) =>
        column.id + "|" + (column.label["fa-IR"] ?? "") + "|" + (column.label["en-US"] ?? "") + "|" + column.valueType + (column.required ? "|required" : "")
      ).join("\n")) + '</textarea></label>'
    : "";
  const ruleConfig = depth === 0
    ? '<label class="template-choice-options"><span>' + labels.visibleWhen + '</span><textarea data-visible-when rows="2" maxlength="4000">' + safe(field.visibleWhen ? JSON.stringify(field.visibleWhen) : "") + '</textarea></label>'
      + '<label class="template-choice-options"><span>' + labels.requiredWhen + '</span><textarea data-required-when rows="2" maxlength="4000">' + safe(field.requiredWhen ? JSON.stringify(field.requiredWhen) : "") + '</textarea></label>'
      + '<label class="template-choice-options"><span>' + labels.calculation + '</span><textarea data-calculation rows="2" maxlength="4000">' + safe(field.calculation ? JSON.stringify(field.calculation) : "") + '</textarea></label>'
    : "";
  const repeatable = field.type === "group" || field.type === "table"
    ? '<label class="template-required"><input data-repeatable type="checkbox"' + ((field.type === "table" || field.repeatable) ? " checked" : "")
      + (field.type === "table" ? " disabled" : "") + ' /><span>' + labels.repeatable + '</span></label>'
    : "";
  return '<article class="template-field-row" data-field-id="' + safe(field.id) + '" data-testid="template-field">'
    + '<div class="template-field-index">' + (index + 1) + "</div>"
    + '<div class="template-field-config">'
    + '<label><span>' + labels.fieldLabelFa + '</span><input data-label="fa-IR" maxlength="120" value="' + safe(localized(field.label, "fa")) + '" required /></label>'
    + '<label><span>' + labels.fieldLabelEn + '</span><input data-label="en-US" maxlength="120" value="' + safe(localized(field.label, "en")) + '" required /></label>'
    + '<label><span>' + labels.fieldType + '</span><select data-field-type>' + options + "</select></label>"
    + ((field.type === "select" || field.type === "multiSelect") ? '<label class="template-choice-options"><span>' + labels.choiceOptions + '</span><textarea data-choice-options rows="3" maxlength="4000">' + safe((field.options ?? []).map((option) => option.value + "|" + (option.label["fa-IR"] ?? "") + "|" + (option.label["en-US"] ?? "")).join("\n")) + '</textarea></label>' : "")
    + columns + repeatable + ruleConfig + nested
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

    const readFields = (container: ParentNode): TemplateField[] =>
      [...container.querySelectorAll<HTMLElement>(":scope > .template-field-row")].map((row): TemplateField => {
        const id = row.dataset.fieldId!;
        const type = row.querySelector<HTMLSelectElement>(":scope > .template-field-config [data-field-type]")!.value as TemplateField["type"];
        const config = row.querySelector<HTMLElement>(":scope > .template-field-config")!;
        const fa = config.querySelector<HTMLInputElement>(':scope > label > [data-label="fa-IR"]')!.value.trim();
        const en = config.querySelector<HTMLInputElement>(':scope > label > [data-label="en-US"]')!.value.trim();
        const required = config.querySelector<HTMLInputElement>(":scope > label > [data-required]")!.checked;
        const readExpression = <T>(selector: string): T | undefined => {
          const raw = config.querySelector<HTMLTextAreaElement>(selector)?.value.trim();
          if (!raw) return undefined;
          try { return JSON.parse(raw) as T; }
          catch { throw new Error(options.locale === "fa" ? "ساختار JSON قوانین یا فرمول معتبر نیست." : "A rule or calculation is not valid JSON."); }
        };
        const visibleWhen = readExpression<NonNullable<TemplateField["visibleWhen"]>>(":scope > label > [data-visible-when]");
        const requiredWhen = readExpression<NonNullable<TemplateField["requiredWhen"]>>(":scope > label > [data-required-when]");
        const calculation = readExpression<NonNullable<TemplateField["calculation"]>>(":scope > label > [data-calculation]");
        const base = { id, type, label: { "fa-IR": fa, "en-US": en }, ...(required ? { required: true } : {}),
          ...(visibleWhen ? { visibleWhen } : {}), ...(requiredWhen ? { requiredWhen } : {}), ...(calculation ? { calculation } : {}) };

        if (type === "group") {
          const nestedContainer = config.querySelector<HTMLElement>(":scope > [data-nested-fields]");
          const fields = nestedContainer ? readFields(nestedContainer) : [{
            id: id + ".field_1", type: "text" as const,
            label: { "fa-IR": "فیلد داخلی", "en-US": "Nested field" },
          }];
          if (!fields.length) throw new Error(options.locale === "fa" ? "هر گروه باید دست‌کم یک فیلد داشته باشد." : "Every group must contain at least one field.");
          return { ...base, type, fields, repeatable: config.querySelector<HTMLInputElement>(":scope > label > [data-repeatable]")?.checked ?? false };
        }
        if (type === "table") {
          const raw = config.querySelector<HTMLTextAreaElement>(":scope > label > [data-table-columns]")?.value.trim() || (id + ".column_1|شرح|Description|text");
          const columns = raw.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean).map((line) => {
            const [columnId, faLabel, enLabel, valueType, requiredFlag] = line.split("|").map((part) => part.trim());
            if (!columnId || !faLabel || !enLabel || !valueType || !["text", "integer", "decimal", "date", "boolean"].includes(valueType)) {
              throw new Error(options.locale === "fa" ? "هر ستون به شناسه، عنوان فارسی و انگلیسی و نوع معتبر نیاز دارد." : "Each column needs an ID, both labels and a supported type.");
            }
            return { id: columnId, label: { "fa-IR": faLabel, "en-US": enLabel }, valueType: valueType as "text" | "integer" | "decimal" | "date" | "boolean", ...(requiredFlag === "required" ? { required: true } : {}) };
          });
          if (!columns.length) throw new Error(options.locale === "fa" ? "جدول باید دست‌کم یک ستون داشته باشد." : "A table must contain at least one column.");
          return { ...base, type, columns, repeatable: true };
        }
        if (type === "select" || type === "multiSelect") {
          const optionText = config.querySelector<HTMLTextAreaElement>(":scope > label > [data-choice-options]")?.value ?? "";
          const parsedOptions = (optionText || "option_1|گزینه ۱|Option 1").split(/\r?\n/u).map((line) => line.trim()).filter(Boolean).map((line) => {
            const [value, faLabel, enLabel] = line.split("|").map((part) => part.trim());
            if (!value || !faLabel || !enLabel) throw new Error(options.locale === "fa" ? "هر گزینه باید value و عنوان فارسی و انگلیسی داشته باشد." : "Each option needs a value and both Persian and English labels.");
            return { value, label: { "fa-IR": faLabel, "en-US": enLabel } };
          });
          return { ...base, type, options: parsedOptions };
        }
        return base;
      });

    const list = root.querySelector<HTMLElement>("#template-field-list")!;
    const definition: TemplateDefinition = {
      ...selectedDraft.definition,
      metadata: { name: { "fa-IR": nameFa, "en-US": nameEn }, description: { "fa-IR": descriptionFa, "en-US": descriptionEn } },
      fields: readFields(list),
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
      const targetId = row.dataset.fieldId!;
      const action = target.closest("[data-add-nested-field]") ? "add"
        : target.closest("[data-remove-field]") ? "remove"
        : target.closest("[data-move]") ? "move" : "";
      if (!action) return;
      let blocked = false;
      const update = (fields: readonly TemplateField[]): TemplateField[] => {
        const nextFields = [...fields];
        const index = nextFields.findIndex((field) => field.id === targetId);
        if (index >= 0) {
          const field = nextFields[index];
          if (action === "add") {
            if (field.type !== "group") return nextFields;
            const childId = field.id + ".field_" + options.idGenerator.next().replace(/-/gu, "");
            nextFields[index] = { ...field, fields: [...(field.fields ?? []), {
              id: childId, type: "text", label: { "fa-IR": "فیلد داخلی", "en-US": "Nested field" },
            }] };
            return nextFields;
          }
          if (action === "remove") {
            if (nextFields.length <= 1) { blocked = true; return nextFields; }
            nextFields.splice(index, 1);
            return nextFields;
          }
          const move = Number(target.closest<HTMLButtonElement>("[data-move]")?.dataset.move ?? 0);
          const destination = index + move;
          if (destination >= 0 && destination < nextFields.length) {
            [nextFields[index], nextFields[destination]] = [nextFields[destination], nextFields[index]];
          }
          return nextFields;
        }
        return nextFields.map((field) => field.type === "group" && field.fields
          ? { ...field, fields: update(field.fields) } : field);
      };
      const fields = update(draft.definition.fields);
      if (blocked) {
        notice = labels.noFields;
        await renderEditor();
        return;
      }
      selectedDraft = { ...draft, definition: { ...draft.definition, fields } };
      await renderEditor();
    });;
  };

  const renderFill = async (): Promise<void> => {
    if (!activeVersion) return renderList();
    const definition = activeVersion.definition;

    function renderGroupEntry(field: TemplateField): string {
      return '<fieldset class="template-runtime-group-entry" data-group-entry><legend>'
        + safe(localized(field.label, options.locale) || field.id) + '</legend>'
        + '<div data-runtime-children>' + renderRuntimeFields(field.fields ?? []) + '</div>'
        + '<button type="button" class="button button-quiet" data-remove-group-entry>' + labels.removeEntry + '</button></fieldset>';
    }

    function renderTableRow(field: TemplateField): string {
      const cells = (field.columns ?? []).map((column) => {
        const inputType = column.valueType === "date" ? "date" : column.valueType === "integer" || column.valueType === "decimal" ? "number" : column.valueType === "boolean" ? "checkbox" : "text";
        const step = column.valueType === "integer" ? ' step="1"' : column.valueType === "decimal" ? ' step="any"' : "";
        const input = '<input data-runtime-column="' + safe(column.id) + '" type="' + inputType + '"' + step + (column.required && column.valueType !== "boolean" ? " required" : "") + ' />';
        return '<td>' + input + '</td>';
      }).join("");
      return '<tr data-table-row>' + cells + '<td><button type="button" class="button button-quiet" data-remove-table-row aria-label="' + labels.removeEntry + '">×</button></td></tr>';
    }

    function renderRuntimeFields(fields: readonly TemplateField[]): string {
      return fields.map((field) => {
        const label = localized(field.label, options.locale) || field.id;
        if (field.type === "group") {
          if (field.repeatable) {
            return '<section class="template-runtime-group" data-runtime-repeatable="' + safe(field.id) + '"><h3>' + safe(label) + '</h3>'
              + '<div data-group-entries>' + renderGroupEntry(field) + '</div>'
              + '<button type="button" class="button button-secondary" data-add-group="' + safe(field.id) + '">' + labels.addEntry + '</button></section>';
          }
          return '<fieldset class="template-runtime-group" data-runtime-group="' + safe(field.id) + '"><legend>' + safe(label) + '</legend>'
            + '<div data-runtime-children>' + renderRuntimeFields(field.fields ?? []) + '</div></fieldset>';
        }
        if (field.type === "table") {
          const headings = (field.columns ?? []).map((column) => '<th>' + safe(localized(column.label, options.locale) || column.id) + '</th>').join("");
          return '<section class="template-runtime-table" data-runtime-table="' + safe(field.id) + '"><h3>' + safe(label) + '</h3>'
            + '<div class="template-table-scroll"><table><thead><tr>' + headings + '<th></th></tr></thead>'
            + '<tbody data-table-rows>' + renderTableRow(field) + '</tbody></table></div>'
            + '<button type="button" class="button button-secondary" data-add-table-row="' + safe(field.id) + '">' + labels.addEntry + '</button></section>';
        }
        if (field.type === "boolean") {
          return '<label class="template-runtime-checkbox" data-runtime-scalar="' + safe(field.id) + '"><input type="checkbox" data-runtime-field="' + safe(field.id) + '" /><span>' + safe(label) + '</span></label>';
        }
        if (field.type === "select" || field.type === "multiSelect") {
          const choices = (field.options ?? []).map((option) => '<option value="' + safe(option.value) + '">' + safe(localized(option.label, options.locale)) + '</option>').join("");
          return '<label data-runtime-scalar="' + safe(field.id) + '"><span>' + safe(label) + '</span><select data-runtime-field="' + safe(field.id) + '" '
            + (field.type === "multiSelect" ? "multiple " : "") + (field.required ? "required" : "") + '>' + choices + '</select></label>';
        }
        if (field.type === "textarea") {
          return '<label data-runtime-scalar="' + safe(field.id) + '"><span>' + safe(label) + '</span><textarea data-runtime-field="' + safe(field.id) + '" maxlength="5000" '
            + (field.required ? "required" : "") + '></textarea></label>';
        }
        const type = field.type === "date" ? "date" : field.type === "time" ? "time" : field.type === "dateTime" ? "datetime-local"
          : field.type === "integer" || field.type === "decimal" ? "number" : "text";
        const step = field.type === "integer" ? ' step="1"' : field.type === "decimal" ? ' step="any"' : "";
        const min = field.constraints?.minimum === undefined ? "" : ' min="' + safe(field.constraints.minimum) + '"';
        const max = field.constraints?.maximum === undefined ? "" : ' max="' + safe(field.constraints.maximum) + '"';
        const minLength = field.constraints?.minLength === undefined ? "" : ' minlength="' + safe(field.constraints.minLength) + '"';
        const maxLength = field.constraints?.maxLength === undefined ? "" : ' maxlength="' + safe(field.constraints.maxLength) + '"';
        return '<label data-runtime-scalar="' + safe(field.id) + '"><span>' + safe(label) + '</span><input data-runtime-field="' + safe(field.id) + '" type="' + type + '"'
          + step + min + max + minLength + maxLength + (field.required ? " required" : "") + (field.calculation ? " readonly" : "") + ' /></label>';
      }).join("");
    }

    function findField(fields: readonly TemplateField[], id: string): TemplateField | undefined {
      for (const field of fields) {
        if (field.id === id) return field;
        if (field.type === "group") {
          const nested = findField(field.fields ?? [], id);
          if (nested) return nested;
        }
      }
      return undefined;
    }

    const collectRuntimeFields = (fields: readonly TemplateField[], container: ParentNode): Record<string, unknown> => {
      const data: Record<string, unknown> = {};
      for (const field of fields) {
        if (field.type === "group") {
          if (field.repeatable) {
            const wrapper = container.querySelector<HTMLElement>(':scope > [data-runtime-repeatable="' + CSS.escape(field.id) + '"]');
            const entries = wrapper?.querySelectorAll<HTMLElement>(":scope > [data-group-entries] > [data-group-entry]") ?? [];
            data[field.id] = [...entries].map((entry) => collectRuntimeFields(field.fields ?? [], entry.querySelector<HTMLElement>(":scope > [data-runtime-children]")!));
          } else {
            const wrapper = container.querySelector<HTMLElement>(':scope > [data-runtime-group="' + CSS.escape(field.id) + '"]');
            if (wrapper) data[field.id] = collectRuntimeFields(field.fields ?? [], wrapper.querySelector<HTMLElement>(":scope > [data-runtime-children]")!);
          }
          continue;
        }
        if (field.type === "table") {
          const wrapper = container.querySelector<HTMLElement>(':scope > [data-runtime-table="' + CSS.escape(field.id) + '"]');
          const rows = wrapper?.querySelectorAll<HTMLElement>(":scope > .template-table-scroll > table > tbody > [data-table-row]") ?? [];
          data[field.id] = [...rows].map((row) => {
            const cells: Record<string, unknown> = {};
            for (const column of field.columns ?? []) {
              const input = row.querySelector<HTMLInputElement>(':scope > td > [data-runtime-column="' + CSS.escape(column.id) + '"]');
              if (!input) continue;
              if (column.valueType === "boolean") cells[column.id] = input.checked;
              else if (input.value !== "") cells[column.id] = column.valueType === "integer" ? Number.parseInt(input.value, 10)
                : column.valueType === "decimal" ? Number(input.value) : input.value;
            }
            return cells;
          });
          continue;
        }
        const wrapper = container.querySelector<HTMLElement>(':scope > [data-runtime-scalar="' + CSS.escape(field.id) + '"]');
        const input = wrapper?.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(":scope > input, :scope > textarea, :scope > select");
        if (!input) continue;
        if (field.type === "boolean") data[field.id] = (input as HTMLInputElement).checked;
        else if (field.type === "select") { if (input.value !== "") data[field.id] = input.value; }
        else if (field.type === "multiSelect") data[field.id] = [...(input as HTMLSelectElement).selectedOptions].map((option) => option.value);
        else if (input.value !== "") data[field.id] = field.type === "integer" ? Number.parseInt(input.value, 10)
          : field.type === "decimal" ? Number(input.value) : input.value;
      }
      return data;
    };

    const applyRuntimeRules = (): void => {
      const container = form.querySelector<HTMLElement>(".template-runtime-fields");
      if (!container) return;
      const data = collectRuntimeFields(definition.fields, container);
      const evaluation = evaluateTemplateRules(definition, data);
      for (const field of definition.fields) {
        const selector = field.type === "group" ? (field.repeatable ? "[data-runtime-repeatable]" : "[data-runtime-group]")
          : field.type === "table" ? "[data-runtime-table]" : "[data-runtime-scalar]";
        const wrapper = [...form.querySelectorAll<HTMLElement>(selector)].find((item) =>
          item.dataset.runtimeScalar === field.id || item.dataset.runtimeGroup === field.id
          || item.dataset.runtimeRepeatable === field.id || item.dataset.runtimeTable === field.id);
        if (!wrapper) continue;
        const visible = evaluation.visibleFieldIds.has(field.id);
        wrapper.hidden = !visible;
        wrapper.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select").forEach((input) => {
          input.disabled = !visible;
          input.required = visible && evaluation.requiredFieldIds.has(field.id) && input.type !== "checkbox";
        });
        if (field.calculation) {
          const calculated = evaluation.computedValues[field.id];
          const input = wrapper.querySelector<HTMLInputElement>("[data-runtime-field]");
          if (input) input.value = calculated === null || calculated === undefined ? "" : String(calculated);
        }
      }
    };

    renderShell('<section class="template-runtime-card"><p class="eyebrow">' + labels.fillTitle + '</p><h1>'
      + safe(localized(definition.metadata?.name, options.locale) || definition.templateId) + "</h1>"
      + '<p class="template-runtime-version">' + labels.version + " " + safe(activeVersion.version) + "</p>"
      + '<form id="template-fill-form" data-testid="template-fill-form"><div class="template-runtime-fields">' + renderRuntimeFields(definition.fields) + "</div>"
      + '<div class="template-editor-actions"><button class="button button-primary" type="submit">' + labels.submit + "</button>"
      + '<button id="template-fill-cancel" class="button button-quiet" type="button">' + labels.back + "</button></div></form></section>");

    const form = root.querySelector<HTMLFormElement>("#template-fill-form")!;
    form.addEventListener("input", applyRuntimeRules);
    form.addEventListener("change", applyRuntimeRules);
    applyRuntimeRules();
    form.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const addGroup = target.closest<HTMLButtonElement>("[data-add-group]");
      if (addGroup) {
        const field = findField(definition.fields, addGroup.dataset.addGroup!);
        const entries = addGroup.parentElement?.querySelector<HTMLElement>(":scope > [data-group-entries]");
        if (field?.type === "group" && entries) entries.insertAdjacentHTML("beforeend", renderGroupEntry(field));
        return;
      }
      const addTable = target.closest<HTMLButtonElement>("[data-add-table-row]");
      if (addTable) {
        const field = findField(definition.fields, addTable.dataset.addTableRow!);
        const rows = addTable.parentElement?.querySelector<HTMLElement>(":scope > .template-table-scroll > table > tbody");
        if (field?.type === "table" && rows) rows.insertAdjacentHTML("beforeend", renderTableRow(field));
        return;
      }
      const removeGroup = target.closest("[data-remove-group-entry]");
      if (removeGroup) {
        const entry = removeGroup.closest<HTMLElement>("[data-group-entry]");
        const wrapper = entry?.closest<HTMLElement>("[data-runtime-repeatable]");
        const group = wrapper ? findField(definition.fields, wrapper.dataset.runtimeRepeatable!) : undefined;
        const entries = wrapper?.querySelectorAll(":scope > [data-group-entries] > [data-group-entry]");
        if (entry && entries && (entries.length > 1 || !group?.required)) entry.remove();
        return;
      }
      const removeRow = target.closest("[data-remove-table-row]");
      if (removeRow) {
        const row = removeRow.closest("tr[data-table-row]");
        const table = row?.closest("[data-runtime-table]");
        const field = table ? findField(definition.fields, (table as HTMLElement).dataset.runtimeTable!) : undefined;
        const tbody = row?.parentElement;
        if (row && tbody && (tbody.children.length > 1 || !field?.required)) row.remove();
      }
    });

    root.querySelector("#template-fill-cancel")!.addEventListener("click", () => { void renderList(); });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      applyRuntimeRules();
      if (!form.reportValidity()) return;
      const data = collectRuntimeFields(definition.fields, form.querySelector<HTMLElement>(".template-runtime-fields")!);
      const evaluation = evaluateTemplateRules(definition, data);
      for (const field of definition.fields) {
        if (!evaluation.visibleFieldIds.has(field.id)) delete data[field.id];
        if (Object.prototype.hasOwnProperty.call(evaluation.computedValues, field.id)) {
          const value = evaluation.computedValues[field.id];
          if (value !== null) data[field.id] = value;
        }
      }
      try {
        await createRecord({ workspaceId: workspace.id, templateVersion: activeVersion!, data }, {
          clock: options.clock, idGenerator: options.idGenerator, repository: storage.records,
        });
        notice = labels.recordSaved;
        renderShell('<section class="template-runtime-card"><h1>' + labels.recordSaved + '</h1><p>'
          + safe(localized(definition.metadata?.name, options.locale)) + '</p><button id="template-return" class="button button-primary" type="button">'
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
