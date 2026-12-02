"use client";

import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, toast, useCafe } from "@/components/ui";
import { api, cairoDate, csvDownload, dateTime, money, PAY_LABEL, SOURCE_LABEL, STATUS_LABEL, useApi } from "@/lib/client";
import { printOrderReceipt } from "@/lib/print";

type Order = {
  id: string; orderNumber: number; source: string; tableNumber: string | null; status: string; paymentStatus: string; paymentMethod: string | null;
  items: { name: string; qty: number; price: number; notes?: string }[]; subtotal: number; discount: number; tax: number; total: number; cogs: number;
  customerName: string | null; cashierName: string | null; createdAt: string; pointsEarned: number; notes: string | null;
};
const TONE: Record<string, "amber" | "blue" | "green" | "slate" | "red"> = { pending: "amber", preparing: "blue", ready: "green", served: "slate", cancelled: "red" };

export default function OrdersPage() {
  const cafe = useCafe();
  const [from, setFrom] = useState(cairoDate(0));
  const [to, setTo] = useState(cairoDate(0));
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Order | null>(null);
  const { data, loading, reload } = useApi<{ orders: Order[] }>(`/api/c/${cafe.slug}/orders?scope=range&from=${from}&to=${to}`);

  const list = (data?.orders ?? []).filter(
    (o) => (status === "all" || o.status === status) && (!q.trim() || String(o.orderNumber).includes(q.trim()) || (o.customerName ?? "").includes(q.trim()))
  );
  const total = list.filter((o) => o.status !== "cancelled" && o.paymentStatus === "paid").reduce((a, o) => a + o.total, 0);

  async function cancel(o: Order) {
    if (!confirm(`إلغاء الطلب #${o.orderNumber}؟ سيتم إرجاع المخزون والنقاط.`)) return;
    try {
      await api(`/api/c/${cafe.slug}/orders`, "PATCH", { id: o.id, action: "cancel" });
      toast("تم إلغاء الطلب");
      setSel(null);
      void reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }

  return (
    <div>
      <PageHeader
        title="الطلبات"
        subtitle="سجل كل الطلبات من الكاشير وQR الطاولات"
        actions={
          <Button variant="secondary" onClick={() => csvDownload("orders.csv", [["رقم", "التاريخ", "المصدر", "الطاولة", "الحالة", "الدفع", "الإجمالي", "التكلفة"], ...list.map((o) => [o.orderNumber, o.createdAt, SOURCE_LABEL[o.source] ?? o.source, o.tableNumber ?? "", STATUS_LABEL[o.status], o.paymentMethod ? PAY_LABEL[o.paymentMethod] : "غير مدفوع", o.total, o.cogs])])}>
            <Download size={16} /> تصدير CSV
          </Button>
        }
      />
      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="من"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="إلى"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="الحالة">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">الكل</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="بحث" className="lg:col-span-2"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="رقم الطلب أو اسم العميل" /></Field>
        </div>
      </Card>

      <Card>
        {loading ? <Spinner /> : (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 text-sm">
              <span className="text-slate-500">{list.length} طلب</span>
              <span className="font-bold">إجمالي المحصّل: {money(total)} {cafe.currency}</span>
            </div>
            <Table head={["#", "الوقت", "المصدر", "الأصناف", "الحالة", "الدفع", "الإجمالي", ""]}>
              {list.map((o) => (
                <tr key={o.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setSel(o)}>
                  <Td className="font-extrabold">#{o.orderNumber}</Td>
                  <Td className="whitespace-nowrap text-xs">{dateTime(o.createdAt)}</Td>
                  <Td>{SOURCE_LABEL[o.source] ?? o.source}{o.tableNumber ? ` • ط${o.tableNumber}` : ""}</Td>
                  <Td className="max-w-[260px] truncate text-xs text-slate-500">{o.items.map((i) => `${i.name}×${i.qty}`).join("، ")}</Td>
                  <Td><Badge tone={TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge></Td>
                  <Td>{o.paymentStatus === "paid" ? PAY_LABEL[o.paymentMethod ?? ""] : <Badge tone="red">غير مدفوع</Badge>}</Td>
                  <Td className="font-bold">{money(o.total)}</Td>
                  <Td className="text-xs text-indigo-600">تفاصيل</Td>
                </tr>
              ))}
            </Table>
            {list.length === 0 && <Empty text="لا توجد طلبات في هذه الفترة" />}
          </>
        )}
      </Card>

      <Modal
        open={Boolean(sel)}
        onClose={() => setSel(null)}
        title={`الطلب #${sel?.orderNumber ?? ""}`}
        footer={sel && (
          <>
            {sel.status !== "cancelled" && <Button variant="danger" onClick={() => void cancel(sel)}>إلغاء الطلب</Button>}
            <Button variant="secondary" onClick={() => printOrderReceipt({ ...cafe, name: cafe.name }, { number: sel.orderNumber, createdAt: sel.createdAt, table: sel.tableNumber, cashier: sel.cashierName, items: sel.items, subtotal: sel.subtotal, discount: sel.discount, tax: sel.tax, total: sel.total, paymentMethod: sel.paymentMethod, paid: sel.paymentStatus === "paid", customer: sel.customerName ? { name: sel.customerName } : null, pointsEarned: sel.pointsEarned })}>
              <Printer size={16} /> طباعة
            </Button>
          </>
        )}
      >
        {sel && (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge tone={TONE[sel.status]}>{STATUS_LABEL[sel.status]}</Badge>
              <Badge tone="indigo">{SOURCE_LABEL[sel.source] ?? sel.source}</Badge>
              {sel.tableNumber && <Badge>طاولة {sel.tableNumber}</Badge>}
            </div>
            <p className="text-xs text-slate-500">{dateTime(sel.createdAt)} {sel.cashierName && `• الكاشير: ${sel.cashierName}`} {sel.customerName && `• العميل: ${sel.customerName}`}</p>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {sel.items.map((i, k) => (
                <div key={k} className="flex justify-between px-4 py-2.5">
                  <span>{i.name} × {i.qty}{i.notes && <span className="block text-xs text-amber-700">↳ {i.notes}</span>}</span>
                  <b>{money(i.price * i.qty)}</b>
                </div>
              ))}
            </div>
            <div className="space-y-1 rounded-xl bg-slate-50 p-4">
              <div className="flex justify-between"><span>المجموع</span><span>{money(sel.subtotal)}</span></div>
              {sel.discount > 0 && <div className="flex justify-between"><span>الخصم</span><span>- {money(sel.discount)}</span></div>}
              {sel.tax > 0 && <div className="flex justify-between"><span>الضريبة</span><span>{money(sel.tax)}</span></div>}
              <div className="flex justify-between text-base font-extrabold"><span>الإجمالي</span><span>{money(sel.total)} {cafe.currency}</span></div>
              <div className="flex justify-between text-xs text-slate-500"><span>تكلفة البضاعة</span><span>{money(sel.cogs)}</span></div>
            </div>
            {sel.notes && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">📝 {sel.notes}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
