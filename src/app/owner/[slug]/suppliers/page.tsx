"use client";

import { useState } from "react";
import { Pencil, Plus, Printer, Trash2, Wallet } from "lucide-react";
import { Badge, Button, Card, Empty, FeatureGate, Field, Input, Modal, PageHeader, Select, Spinner, Table, Tabs, Td, Textarea, toast, useCafe } from "@/components/ui";
import { api, dateTime, money, num, rapi, useApi } from "@/lib/client";
import { printPurchaseReceipt } from "@/lib/print";

type Sup = { id: string; name: string; phone: string | null; notes: string | null; balance: number };
type Ing = { id: string; name: string; unit: string; costPerUnit: number };
type PItem = { ingredientId: string; name: string; unit: string; quantity: number; unitCost: number };
type Purchase = { id: string; supplierName: string | null; invoiceNo: string | null; total: number; paid: number; notes: string | null; items: PItem[]; createdAt: string };
type Line = { ingredientId: string; quantity: string; unitCost: string };

export default function SuppliersPage() {
  return (
    <FeatureGate feature="suppliers" title="الموردون والمشتريات">
      <Content />
    </FeatureGate>
  );
}

function Content() {
  const cafe = useCafe();
  const slug = cafe.slug;
  const sups = useApi<{ rows: Sup[] }>(`/api/c/${slug}/r/suppliers`);
  const ings = useApi<{ rows: Ing[] }>(`/api/c/${slug}/r/ingredients`);
  const purchases = useApi<{ rows: Purchase[] }>(`/api/c/${slug}/r/purchases`);
  const [tab, setTab] = useState<"purchases" | "suppliers">("purchases");
  const [sForm, setSForm] = useState<{ id?: string; name: string; phone: string; notes: string } | null>(null);
  const [pay, setPay] = useState<{ sup: Sup; amount: string } | null>(null);
  const [pForm, setPForm] = useState<{ supplierId: string; invoiceNo: string; paid: string; notes: string; lines: Line[] } | null>(null);
  const [view, setView] = useState<Purchase | null>(null);

  if (sups.loading || ings.loading || purchases.loading) return <Spinner />;
  const supRows = sups.data?.rows ?? [];
  const ingRows = ings.data?.rows ?? [];
  const totalDebt = supRows.reduce((a, s) => a + s.balance, 0);
  const pTotal = pForm ? pForm.lines.reduce((a, l) => a + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0) : 0;

  async function saveSup() {
    if (!sForm) return;
    try {
      const body = { name: sForm.name, phone: sForm.phone, notes: sForm.notes };
      if (sForm.id) await rapi(slug, "suppliers").update({ id: sForm.id, ...body });
      else await rapi(slug, "suppliers").create(body);
      setSForm(null);
      void sups.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function delSup(s: Sup) {
    if (!confirm(`حذف المورد "${s.name}"؟`)) return;
    await rapi(slug, "suppliers").remove(s.id).catch((e: Error) => toast(e.message, "err"));
    void sups.reload();
  }
  async function settle() {
    if (!pay) return;
    const amt = Math.min(Number(pay.amount) || 0, pay.sup.balance);
    if (amt <= 0) return;
    await rapi(slug, "suppliers").update({ id: pay.sup.id, balance: pay.sup.balance - amt });
    await rapi(slug, "expenses").create({ category: "موردون", amount: amt, notes: `تسديد للمورد ${pay.sup.name}` });
    toast("تم تسجيل الدفعة وإضافتها للمصروفات");
    setPay(null);
    void sups.reload();
  }
  async function savePurchase() {
    if (!pForm) return;
    const items = pForm.lines.filter((l) => l.ingredientId && Number(l.quantity) > 0).map((l) => ({ ingredientId: l.ingredientId, quantity: Number(l.quantity), unitCost: Number(l.unitCost) || 0 }));
    if (!items.length) return toast("أضف صنفًا واحدًا على الأقل", "err");
    try {
      const r = await api<{ purchase: Purchase }>(`/api/c/${slug}/inventory`, "POST", { kind: "purchase", supplierId: pForm.supplierId || null, invoiceNo: pForm.invoiceNo, paid: pForm.paid === "" ? pTotal : Number(pForm.paid), notes: pForm.notes, items });
      toast("تم حفظ فاتورة الشراء وتحديث المخزون");
      setPForm(null);
      void purchases.reload();
      void sups.reload();
      if (confirm("طباعة إيصال الشراء؟")) printPurchaseReceipt(cafe, r.purchase);
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }

  return (
    <div>
      <PageHeader
        title="الموردون والمشتريات"
        subtitle={`مستحقات الموردين: ${money(totalDebt)} ${cafe.currency}`}
        actions={<><Button variant="secondary" onClick={() => setSForm({ name: "", phone: "", notes: "" })}><Plus size={16} /> مورد</Button><Button onClick={() => setPForm({ supplierId: "", invoiceNo: "", paid: "", notes: "", lines: [{ ingredientId: "", quantity: "", unitCost: "" }] })}><Plus size={16} /> فاتورة شراء</Button></>}
      />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={[{ key: "purchases", label: "فواتير الشراء", count: purchases.data?.rows.length }, { key: "suppliers", label: "الموردون", count: supRows.length }]} /></div>

      {tab === "purchases" ? (
        <Card>
          <Table head={["التاريخ", "الفاتورة", "المورد", "البنود", "الإجمالي", "المدفوع", "المتبقي", ""]}>
            {(purchases.data?.rows ?? []).map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <Td className="whitespace-nowrap text-xs">{dateTime(p.createdAt)}</Td>
                <Td>{p.invoiceNo ?? "—"}</Td>
                <Td className="font-semibold">{p.supplierName ?? "—"}</Td>
                <Td className="text-xs text-slate-500">{p.items.length} صنف</Td>
                <Td className="font-bold">{money(p.total)}</Td>
                <Td>{money(p.paid)}</Td>
                <Td>{p.total - p.paid > 0 ? <Badge tone="red">{money(p.total - p.paid)}</Badge> : <Badge tone="green">مسدّد</Badge>}</Td>
                <Td><Button size="sm" variant="secondary" onClick={() => setView(p)}>عرض</Button></Td>
              </tr>
            ))}
          </Table>
          {(purchases.data?.rows ?? []).length === 0 && <Empty text="لا توجد فواتير شراء بعد" />}
        </Card>
      ) : (
        <Card>
          <Table head={["المورد", "الهاتف", "الرصيد المستحق", "ملاحظات", ""]}>
            {supRows.map((s) => (
              <tr key={s.id}>
                <Td className="font-bold text-slate-900">{s.name}</Td>
                <Td dir="ltr" className="text-right">{s.phone ?? "—"}</Td>
                <Td>{s.balance > 0 ? <Badge tone="red">{money(s.balance)} {cafe.currency}</Badge> : <Badge tone="green">لا يوجد</Badge>}</Td>
                <Td className="max-w-xs truncate text-xs text-slate-500">{s.notes}</Td>
                <Td>
                  <div className="flex gap-1">
                    {s.balance > 0 && <Button size="sm" variant="success" onClick={() => setPay({ sup: s, amount: String(s.balance) })}><Wallet size={14} /> تسديد</Button>}
                    <button onClick={() => setSForm({ id: s.id, name: s.name, phone: s.phone ?? "", notes: s.notes ?? "" })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></button>
                    <button onClick={() => void delSup(s)} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15} /></button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
          {supRows.length === 0 && <Empty text="لا يوجد موردون" />}
        </Card>
      )}

      <Modal open={Boolean(sForm)} onClose={() => setSForm(null)} title={sForm?.id ? "تعديل مورد" : "مورد جديد"} footer={<Button onClick={() => void saveSup()}>حفظ</Button>}>
        {sForm && (
          <div className="space-y-3">
            <Field label="الاسم"><Input value={sForm.name} onChange={(e) => setSForm({ ...sForm, name: e.target.value })} /></Field>
            <Field label="الهاتف"><Input value={sForm.phone} onChange={(e) => setSForm({ ...sForm, phone: e.target.value })} dir="ltr" className="text-left" /></Field>
            <Field label="ملاحظات"><Textarea value={sForm.notes} onChange={(e) => setSForm({ ...sForm, notes: e.target.value })} /></Field>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(pay)} onClose={() => setPay(null)} title={`تسديد — ${pay?.sup.name ?? ""}`} footer={<Button onClick={() => void settle()}>تسجيل الدفعة</Button>}>
        {pay && <Field label={`المبلغ (المستحق ${money(pay.sup.balance)})`}><Input type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>}
      </Modal>

      <Modal open={Boolean(pForm)} onClose={() => setPForm(null)} wide title="فاتورة شراء جديدة" footer={<><span className="ml-auto self-center text-sm font-extrabold">الإجمالي: {money(pTotal)} {cafe.currency}</span><Button variant="ghost" onClick={() => setPForm(null)}>إلغاء</Button><Button onClick={() => void savePurchase()}>حفظ وتحديث المخزون</Button></>}>
        {pForm && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="المورد"><Select value={pForm.supplierId} onChange={(e) => setPForm({ ...pForm, supplierId: e.target.value })}><option value="">— بدون —</option>{supRows.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
              <Field label="رقم الفاتورة"><Input value={pForm.invoiceNo} onChange={(e) => setPForm({ ...pForm, invoiceNo: e.target.value })} /></Field>
              <Field label="المدفوع (فارغ = كامل المبلغ)"><Input type="number" value={pForm.paid} onChange={(e) => setPForm({ ...pForm, paid: e.target.value })} /></Field>
            </div>
            <div className="space-y-2">
              {pForm.lines.map((l, i) => {
                const ing = ingRows.find((x) => x.id === l.ingredientId);
                return (
                  <div key={i} className="grid grid-cols-[1fr_110px_110px_auto] items-end gap-2">
                    <Field label={i === 0 ? "المكوّن" : ""}>
                      <Select value={l.ingredientId} onChange={(e) => { const g = ingRows.find((x) => x.id === e.target.value); setPForm({ ...pForm, lines: pForm.lines.map((x, k) => (k === i ? { ...x, ingredientId: e.target.value, unitCost: g ? String(g.costPerUnit) : x.unitCost } : x)) }); }}>
                        <option value="">اختر...</option>
                        {ingRows.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}
                      </Select>
                    </Field>
                    <Field label={i === 0 ? `الكمية ${ing ? `(${ing.unit})` : ""}` : ""}><Input type="number" value={l.quantity} onChange={(e) => setPForm({ ...pForm, lines: pForm.lines.map((x, k) => (k === i ? { ...x, quantity: e.target.value } : x)) })} /></Field>
                    <Field label={i === 0 ? "سعر الوحدة" : ""}><Input type="number" step="0.001" value={l.unitCost} onChange={(e) => setPForm({ ...pForm, lines: pForm.lines.map((x, k) => (k === i ? { ...x, unitCost: e.target.value } : x)) })} /></Field>
                    <button onClick={() => setPForm({ ...pForm, lines: pForm.lines.filter((_, k) => k !== i) })} className="mb-1 rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={16} /></button>
                  </div>
                );
              })}
              <Button size="sm" variant="secondary" onClick={() => setPForm({ ...pForm, lines: [...pForm.lines, { ingredientId: "", quantity: "", unitCost: "" }] })}><Plus size={14} /> إضافة بند</Button>
            </div>
            <Field label="ملاحظات"><Input value={pForm.notes} onChange={(e) => setPForm({ ...pForm, notes: e.target.value })} /></Field>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(view)} onClose={() => setView(null)} title={`فاتورة ${view?.invoiceNo ?? ""}`} footer={view && <Button variant="secondary" onClick={() => printPurchaseReceipt(cafe, view)}><Printer size={16} /> طباعة إيصال حراري</Button>}>
        {view && (
          <div className="space-y-2 text-sm">
            <p className="text-slate-500">{view.supplierName ?? "بدون مورد"} • {dateTime(view.createdAt)}</p>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {view.items.map((i, k) => (
                <div key={k} className="flex justify-between px-4 py-2.5"><span>{i.name} <span className="text-xs text-slate-400">{num(i.quantity, 2)} {i.unit} × {num(i.unitCost, 3)}</span></span><b>{money(i.quantity * i.unitCost)}</b></div>
              ))}
            </div>
            <div className="flex justify-between font-extrabold"><span>الإجمالي</span><span>{money(view.total)} {cafe.currency}</span></div>
            <div className="flex justify-between text-slate-500"><span>المدفوع</span><span>{money(view.paid)}</span></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
