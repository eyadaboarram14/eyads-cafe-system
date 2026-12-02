"use client";

/** طباعة على طابعات الإيصالات الحرارية (80mm) عبر نافذة الطباعة بالمتصفح */

export type ReceiptCafe = {
  name: string;
  currency: string;
  phone?: string | null;
  address?: string | null;
  receiptFooter?: string | null;
};

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const m = (n: number) => (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const dt = (d: string | Date) =>
  new Date(d).toLocaleString("ar-EG-u-nu-latn", { timeZone: "Africa/Cairo", dateStyle: "short", timeStyle: "short" });

const CSS = `
@page{size:80mm auto;margin:0}
*{box-sizing:border-box}
body{margin:0;width:72mm;padding:3mm 3mm 6mm;font-family:Tahoma,Arial,sans-serif;font-size:12px;color:#000;direction:rtl}
h1{font-size:18px;text-align:center;margin:0 0 2px}
.c{text-align:center}.sm{font-size:10px;color:#333}
hr{border:0;border-top:1px dashed #000;margin:6px 0}
table{width:100%;border-collapse:collapse}
td{padding:2px 0;vertical-align:top}
.n{text-align:left;white-space:nowrap}
.row{display:flex;justify-content:space-between;padding:1px 0}
.tot{font-size:16px;font-weight:bold}
.big{font-size:22px;font-weight:bold;text-align:center;margin:4px 0}
`;

export function printHtml(body: string) {
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html dir="rtl"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`);
  doc.close();
  const go = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 3000);
  };
  setTimeout(go, 250);
}

function header(cafe: ReceiptCafe) {
  return `<h1>${esc(cafe.name)}</h1>
  ${cafe.address ? `<div class="c sm">${esc(cafe.address)}</div>` : ""}
  ${cafe.phone ? `<div class="c sm">هاتف: ${esc(cafe.phone)}</div>` : ""}<hr>`;
}

export type ReceiptOrder = {
  number: string | number;
  provisional?: boolean;
  createdAt: string | Date;
  table?: string | null;
  cashier?: string | null;
  items: { name: string; qty: number; price: number; notes?: string }[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod?: string | null;
  paid: boolean;
  received?: number;
  customer?: { name: string; points?: number } | null;
  pointsEarned?: number;
};

const PAY: Record<string, string> = { cash: "نقدًا", card: "بطاقة", credit: "رصيد العميل" };

export function printOrderReceipt(cafe: ReceiptCafe, o: ReceiptOrder) {
  const cur = esc(cafe.currency);
  const rows = o.items
    .map(
      (i) => `<tr><td>${esc(i.name)} × ${i.qty}${i.notes ? `<div class="sm">↳ ${esc(i.notes)}</div>` : ""}</td><td class="n">${m(i.price * i.qty)}</td></tr>`
    )
    .join("");
  const change = o.received && o.received > o.total ? o.received - o.total : 0;
  printHtml(`${header(cafe)}
  <div class="big">${o.provisional ? "رقم مؤقت" : "طلب"} #${esc(o.number)}</div>
  ${o.provisional ? `<div class="c sm">سيتم تحديث الرقم الرسمي عند عودة الاتصال</div>` : ""}
  <div class="row"><span>التاريخ</span><span>${dt(o.createdAt)}</span></div>
  ${o.table ? `<div class="row"><span>الطاولة</span><span>${esc(o.table)}</span></div>` : ""}
  ${o.cashier ? `<div class="row"><span>الكاشير</span><span>${esc(o.cashier)}</span></div>` : ""}
  ${o.customer ? `<div class="row"><span>العميل</span><span>${esc(o.customer.name)}</span></div>` : ""}
  <hr><table>${rows}</table><hr>
  <div class="row"><span>المجموع</span><span>${m(o.subtotal)} ${cur}</span></div>
  ${o.discount > 0 ? `<div class="row"><span>الخصم</span><span>- ${m(o.discount)} ${cur}</span></div>` : ""}
  ${o.tax > 0 ? `<div class="row"><span>الضريبة</span><span>${m(o.tax)} ${cur}</span></div>` : ""}
  <div class="row tot"><span>الإجمالي</span><span>${m(o.total)} ${cur}</span></div>
  <div class="row"><span>الدفع</span><span>${o.paid ? PAY[o.paymentMethod ?? ""] ?? "" : "غير مدفوع"}</span></div>
  ${o.received ? `<div class="row"><span>المدفوع</span><span>${m(o.received)} ${cur}</span></div>` : ""}
  ${change ? `<div class="row"><span>الباقي</span><span>${m(change)} ${cur}</span></div>` : ""}
  ${o.customer && o.pointsEarned ? `<hr><div class="c">نقاط مكتسبة: ${o.pointsEarned}${o.customer.points !== undefined ? ` — رصيدك ${o.customer.points} نقطة` : ""}</div>` : ""}
  <hr><div class="c">${esc(cafe.receiptFooter ?? "")}</div>`);
}

export function printPurchaseReceipt(
  cafe: ReceiptCafe,
  p: {
    invoiceNo?: string | null;
    supplierName?: string | null;
    createdAt: string | Date;
    items: { name: string; unit: string; quantity: number; unitCost: number }[];
    total: number;
    paid: number;
    notes?: string | null;
  }
) {
  const cur = esc(cafe.currency);
  const rows = p.items
    .map(
      (i) => `<tr><td>${esc(i.name)}<div class="sm">${m(i.quantity)} ${esc(i.unit)} × ${m(i.unitCost)}</div></td><td class="n">${m(i.quantity * i.unitCost)}</td></tr>`
    )
    .join("");
  printHtml(`${header(cafe)}
  <div class="big">إيصال شراء</div>
  ${p.invoiceNo ? `<div class="row"><span>رقم الفاتورة</span><span>${esc(p.invoiceNo)}</span></div>` : ""}
  <div class="row"><span>المورد</span><span>${esc(p.supplierName ?? "—")}</span></div>
  <div class="row"><span>التاريخ</span><span>${dt(p.createdAt)}</span></div>
  <hr><table>${rows}</table><hr>
  <div class="row tot"><span>الإجمالي</span><span>${m(p.total)} ${cur}</span></div>
  <div class="row"><span>المدفوع</span><span>${m(p.paid)} ${cur}</span></div>
  <div class="row"><span>المتبقي</span><span>${m(p.total - p.paid)} ${cur}</span></div>
  ${p.notes ? `<hr><div class="sm">${esc(p.notes)}</div>` : ""}
  <hr><div class="c sm">توقيع المستلم: ____________</div>`);
}

export function printShiftReport(
  cafe: ReceiptCafe,
  sh: {
    cashierName: string;
    openedAt: string | Date;
    closedAt: string | Date;
    openingCash: number;
    cashSales: number;
    cardSales: number;
    creditSales: number;
    ordersCount: number;
    expectedCash: number;
    closingCash: number;
    notes?: string | null;
  }
) {
  const cur = esc(cafe.currency);
  const diff = sh.closingCash - sh.expectedCash;
  printHtml(`${header(cafe)}
  <div class="big">تقرير إغلاق الوردية</div>
  <div class="row"><span>الكاشير</span><span>${esc(sh.cashierName)}</span></div>
  <div class="row"><span>الفتح</span><span>${dt(sh.openedAt)}</span></div>
  <div class="row"><span>الإغلاق</span><span>${dt(sh.closedAt)}</span></div>
  <hr>
  <div class="row"><span>عدد الطلبات</span><span>${sh.ordersCount}</span></div>
  <div class="row"><span>مبيعات نقدية</span><span>${m(sh.cashSales)} ${cur}</span></div>
  <div class="row"><span>مبيعات بطاقة</span><span>${m(sh.cardSales)} ${cur}</span></div>
  <div class="row"><span>مبيعات بالرصيد</span><span>${m(sh.creditSales)} ${cur}</span></div>
  <hr>
  <div class="row"><span>عهدة الافتتاح</span><span>${m(sh.openingCash)} ${cur}</span></div>
  <div class="row"><span>النقد المتوقع</span><span>${m(sh.expectedCash)} ${cur}</span></div>
  <div class="row"><span>النقد الفعلي</span><span>${m(sh.closingCash)} ${cur}</span></div>
  <div class="row tot"><span>${diff < 0 ? "عجز" : diff > 0 ? "زيادة" : "مطابق"}</span><span>${m(Math.abs(diff))} ${cur}</span></div>
  ${sh.notes ? `<hr><div class="sm">${esc(sh.notes)}</div>` : ""}
  <hr><div class="c sm">توقيع الكاشير: ____________</div>`);
}
