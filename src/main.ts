import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/600.css";
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "./style.css";

// Keep the Worker-only KDF dependency in Vite's initial dev dependency scan.
// This prevents a first-use optimizer reload from interrupting other browser tabs/tests.
if (import.meta.env.DEV) {
  await import("hash-wasm");
  await import("ajv/dist/2020.js");
}

type Locale = "fa" | "en";
type LineItem = { description: string; detail: string; quantity: number; unitPrice: number };

const baseItems: LineItem[] = [
  { description: "طراحی و پیاده‌سازی فرم اختصاصی", detail: "Custom form design & implementation", quantity: 2, unitPrice: 18500000 },
  { description: "خدمات پشتیبانی و نگهداری", detail: "Support & maintenance — annual", quantity: 1, unitPrice: 7200000 },
  { description: "چاپ و آماده‌سازی مستندات", detail: "Document preparation / چاپ اسناد", quantity: 4, unitPrice: 850000 }
];

function getItems(): LineItem[] {
  const requested = Number(new URLSearchParams(location.search).get("rows") ?? "3");
  const count = Number.isFinite(requested) ? Math.min(120, Math.max(3, Math.floor(requested))) : 3;
  return Array.from({ length: count }, (_, index) => {
    if (index < baseItems.length) return baseItems[index];
    const serial = String(index + 1).padStart(3, "0");
    return {
      description: `ردیف آزمایشی شماره ${index + 1} — خدمات و مستندات`,
      detail: `Sample line item ${serial} · mixed RTL/LTR content`,
      quantity: (index % 4) + 1,
      unitPrice: 125000 + (index % 9) * 17500
    };
  });
}

const copy = {
  fa: {
    title: "پیش‌فاکتور", subtitle: "نمونه آزمایشی موتور سند FormStudio",
    invoice: "شماره پیش‌فاکتور", date: "تاریخ", customer: "مشخصات خریدار",
    customerName: "شرکت نمونه فناوری آفتاب", customerId: "شناسه: FS-2026-0042",
    seller: "صادرکننده", sellerName: "پیام سیستم | Payam System",
    description: "شرح کالا یا خدمات", quantity: "تعداد", unit: "مبلغ واحد", total: "مبلغ کل",
    subtotal: "جمع جزء", tax: "مالیات و عوارض (۱۰٪)", grand: "مبلغ قابل پرداخت",
    note: "توضیحات", noteText: "این سند صرفاً برای ارزیابی نمایش فارسی، متن ترکیبی، جدول و خروجی چاپ تهیه شده است.",
    switch: "English", print: "چاپ / ذخیره PDF", workspace: "فضای کاری"
  },
  en: {
    title: "Pro Forma Invoice", subtitle: "FormStudio document engine proof of concept",
    invoice: "Pro forma invoice no.", date: "Date", customer: "Bill to",
    customerName: "Aftab Sample Technology Co.", customerId: "Reference: FS-2026-0042",
    seller: "Issued by", sellerName: "Payam System | پیام سیستم",
    description: "Description", quantity: "Qty", unit: "Unit price", total: "Line total",
    subtotal: "Subtotal", tax: "Tax (10%)", grand: "Amount due",
    note: "Notes", noteText: "This sample validates English LTR, Persian/Latin mixed text, table layout and print output.",
    switch: "فارسی", print: "Print / Save PDF", workspace: "Workspace"
  }
} as const;

const number = (value: number, locale: Locale) =>
  new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", { maximumFractionDigits: 0 }).format(value);
const money = (value: number, locale: Locale) =>
  new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", { style: "decimal", maximumFractionDigits: 0 }).format(value) + (locale === "fa" ? " ریال" : " IRR");

function safe(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

function renderInvoice(locale: Locale, workspace: string, items: LineItem[]): string {
  const t = copy[locale];
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const tax = Math.round(subtotal * 0.1);
  const direction = locale === "fa" ? "rtl" : "ltr";
  const rows = items.map((item, index) => `
    <tr data-row-id="${index + 1}">
      <td class="row-number">${number(index + 1, locale)}</td>
      <td><strong>${safe(item.description)}</strong><small lang="en" dir="auto">${safe(item.detail)}</small></td>
      <td class="numeric">${number(item.quantity, locale)}</td>
      <td class="numeric">${money(item.unitPrice, locale)}</td>
      <td class="numeric">${money(item.quantity * item.unitPrice, locale)}</td>
    </tr>`).join("");

  return `
    <div class="app-toolbar no-print">
      <div><span class="workspace-label">${safe(t.workspace)}:</span> <strong data-testid="workspace-name">${safe(workspace)}</strong></div>
      <div class="toolbar-actions">
        <button id="locale-toggle" class="button button-quiet" type="button">${t.switch}</button>
        <button id="print-button" class="button button-primary" type="button">${t.print}</button>
      </div>
    </div>
    <main class="page-wrap">
      <article class="invoice-sheet" data-testid="invoice" lang="${locale === "fa" ? "fa-IR" : "en-US"}" dir="${direction}">
        <header class="invoice-header">
          <div class="brand-block"><div class="brand-mark">FS</div><div><strong>FormStudio</strong><span>PAYAM SYSTEM</span></div></div>
          <div class="document-heading"><h1>${t.title}</h1><p>${t.subtitle}</p></div>
        </header>
        <section class="meta-grid">
          <div class="meta-card"><span>${t.invoice}</span><strong dir="ltr">FS-2026-0042</strong></div>
          <div class="meta-card"><span>${t.date}</span><strong>${locale === "fa" ? "۱۴۰۵/۱۰/۰۱" : "December 22, 2026"}</strong></div>
        </section>
        <section class="parties-grid">
          <div class="party-card"><span class="section-kicker">${t.customer}</span><strong>${t.customerName}</strong><small dir="ltr">${t.customerId}</small></div>
          <div class="party-card"><span class="section-kicker">${t.seller}</span><strong>${t.sellerName}</strong><small dir="ltr">hello@psqh.ir · psqh.ir</small></div>
        </section>
        <table class="items-table" data-testid="items-table">
          <thead><tr><th>#</th><th>${t.description}</th><th>${t.quantity}</th><th>${t.unit}</th><th>${t.total}</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <section class="summary-row" data-testid="document-summary">
          <div class="note-block"><span class="section-kicker">${t.note}</span><p>${t.noteText}</p></div>
          <div class="totals">
            <div><span>${t.subtotal}</span><strong>${money(subtotal, locale)}</strong></div>
            <div><span>${t.tax}</span><strong>${money(tax, locale)}</strong></div>
            <div class="grand-total"><span>${t.grand}</span><strong data-testid="grand-total">${money(subtotal + tax, locale)}</strong></div>
          </div>
        </section>
        <footer class="invoice-footer"><span>${locale === "fa" ? "ساخته‌شده با FormStudio — سند آزمایشی و فاقد اعتبار مالی" : "Generated with FormStudio — sample document, not a valid invoice"}</span><strong>FormStudio / POC-01</strong></footer>
      </article>
    </main>`;
}

function start(): void {
  const root = document.querySelector<HTMLDivElement>("#app")!;
  const savedWorkspace = localStorage.getItem("formstudio.poc.workspace");
  let locale: Locale = new URLSearchParams(location.search).get("locale") === "en" ? "en" : "fa";
  const items = getItems();

  const showWelcome = () => {
    root.innerHTML = `
      <main class="welcome-screen" dir="rtl">
        <section class="welcome-card">
          <div class="brand-mark large">FS</div>
          <p class="eyebrow">PAYAM SYSTEM</p>
          <h1>به FormStudio خوش آمدید</h1>
          <p class="welcome-copy">برای شروع، فضای کاری خود را ایجاد کنید. اطلاعات این نمونه روی همین مرورگر ذخیره می‌شود.</p>
          <form id="workspace-form">
            <label for="workspace-input">نام فضای کاری</label>
            <input id="workspace-input" name="workspace" value="دفتر شخصی من" maxlength="60" required />
            <button class="button button-primary full-width" type="submit">ایجاد فضای کاری و شروع</button>
          </form>
          <small>بدون حساب کاربری، نام کاربری یا رمز عبور</small>
        </section>
      </main>`;
    root.querySelector<HTMLFormElement>("#workspace-form")!.addEventListener("submit", event => {
      event.preventDefault();
      const name = root.querySelector<HTMLInputElement>("#workspace-input")!.value.trim();
      if (!name) return;
      localStorage.setItem("formstudio.poc.workspace", name);
      render(name);
    });
  };

  const render = (workspace: string) => {
    root.innerHTML = renderInvoice(locale, workspace, items);
    root.querySelector("#locale-toggle")!.addEventListener("click", () => {
      locale = locale === "fa" ? "en" : "fa";
      render(workspace);
    });
    root.querySelector("#print-button")!.addEventListener("click", () => window.print());
  };

  if (savedWorkspace) render(savedWorkspace);
  else showWelcome();
}

start();
