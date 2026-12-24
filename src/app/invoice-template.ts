import type { TemplateDefinition } from "../core/template/types.ts";

export const INVOICE_TEMPLATE_ID = "invoice.standard";

export function createInvoiceTemplateDefinition(): TemplateDefinition {
  return {
    schemaVersion: "0.1.0",
    templateId: INVOICE_TEMPLATE_ID,
    version: "1.0.0",
    defaultLocale: "fa-IR",
    supportedLocales: ["fa-IR", "en-US"],
    metadata: {
      name: { "fa-IR": "فاکتور ساده", "en-US": "Simple invoice" },
      description: { "fa-IR": "قالب پایه برای ثبت و چاپ فاکتور", "en-US": "Basic template for creating and printing invoices" },
      category: "invoice",
    },
    fields: [
      { id: "invoiceNumber", type: "text", required: true, label: { "fa-IR": "شماره فاکتور", "en-US": "Invoice number" }, constraints: { minLength: 1, maxLength: 64 } },
      { id: "issueDate", type: "date", required: true, label: { "fa-IR": "تاریخ صدور", "en-US": "Issue date" } },
      { id: "customerName", type: "text", required: true, label: { "fa-IR": "نام مشتری", "en-US": "Customer name" }, constraints: { minLength: 1, maxLength: 160 } },
      { id: "customerIdentifier", type: "text", label: { "fa-IR": "شناسه / کد مشتری", "en-US": "Customer reference" }, constraints: { maxLength: 100 } },
      { id: "currency", type: "select", required: true, defaultValue: "USD", label: { "fa-IR": "واحد پول", "en-US": "Currency" }, options: [
        { value: "USD", label: { "fa-IR": "دلار آمریکا", "en-US": "US Dollar" } },
        { value: "EUR", label: { "fa-IR": "یورو", "en-US": "Euro" } },
        { value: "GBP", label: { "fa-IR": "پوند بریتانیا", "en-US": "British Pound" } },
      ] },
      {
        id: "items",
        type: "table",
        required: true,
        label: { "fa-IR": "اقلام فاکتور", "en-US": "Invoice items" },
        columns: [
          { id: "description", label: { "fa-IR": "شرح کالا یا خدمات", "en-US": "Description" }, valueType: "text", required: true },
          { id: "quantity", label: { "fa-IR": "تعداد", "en-US": "Quantity" }, valueType: "integer", required: true },
          { id: "unitPrice", label: { "fa-IR": "مبلغ واحد", "en-US": "Unit price" }, valueType: "decimal", required: true },
        ],
      },
      { id: "taxRate", type: "decimal", required: true, defaultValue: 10, label: { "fa-IR": "درصد مالیات", "en-US": "Tax rate (%)" }, constraints: { minimum: 0, maximum: 100 } },
      { id: "notes", type: "textarea", label: { "fa-IR": "توضیحات", "en-US": "Notes" }, constraints: { maxLength: 2000 } },
    ],
  };
}
