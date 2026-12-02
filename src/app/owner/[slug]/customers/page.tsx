"use client";

import { useState } from "react";
import { Coins, History, Pencil, Plus, Star, Users, Wallet } from "lucide-react";
import { Badge, Button, Card, Empty, FeatureGate, Field, Input, Modal, PageHeader, Spinner, StatCard, Table, Td, toast, useCafe } from "@/components/ui";
import { api, dateTime, money, rapi, useApi } from "@/lib/client";

type Customer = { id: string; name: string; phone: string; points: number; credit: number; totalSpent: number; ordersCount: number; tier: string; favoriteDrink: string | null; notes: string | null };
type Log = { id: string; pointsChange: number; creditChange: number; reason: string; createdAt: string };

const TIER_TONE: Record<string, "slate" | "blue" | "amber"> = { "عادي": "slate", "فضي": "blue", VIP: "amber" };

export default function CustomersPage() {
  return (
    <FeatureGate feature="loyalty" title="العملاء والولاء">
      <Content />
    </FeatureGate>
  );
}

function Content() {
  const cafe = useCafe();
  const slug = cafe.slug;
  const { data, loading, reload } = useApi<{ rows: Customer[] }>(`/api/c/${slug}/r/customers`);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ id?: string; name: string; phone: string; favoriteDrink: string; notes: string } | null>(null);
  const [adj, setAdj] = useState<{ c: Customer; points: string; credit: string; reason: string } | null>(null);
  const [hist, setHist] = useState<{ c: Customer; logs: Log[] } | null>(null);

  if (loading) return <Spinner />;
  const rows = (data?.rows ?? []).filter((c) => !q.trim() || c.name.includes(q.trim()) || c.phone.includes(q.trim()));
  const all = data?.rows ?? [];

  async function save() {
    if (!form) return;
    try {
      const body = { name: form.name, phone: form.phone, favoriteDrink: form.favoriteDrink, notes: form.notes };
      if (form.id) await rapi(slug, "customers").update({ id: form.id, ...body });
      else await rapi(slug, "customers").create(body);
      setForm(null);
      void reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function submitAdj() {
    if (!adj) return;
    try {
      await api(`/api/c/${slug}/loyalty`, "POST", { customerId: adj.c.id, points: Number(adj.points) || 0, credit: Number(adj.credit) || 0, reason: adj.reason });
      toast("تم التعديل");
      setAdj(null);
      void reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function openHist(c: Customer) {
    const r = await rapi(slug, "loyalty-logs").list<Log>(`?customerId=${c.id}`);
    setHist({ c, logs: r.rows });
  }

  return (
    <div>
      <PageHeader title="العملاء والولاء" subtitle={`نقطة لكل ${cafe.slug ? "" : ""}عملية شراء — يمكن ضبط النسب من الإعدادات`} actions={<Button onClick={() => setForm({ name: "", phone: "", favoriteDrink: "", notes: "" })}><Plus size={16} /> عميل جديد</Button>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="عدد العملاء" value={all.length} icon={<Users size={20} />} />
        <StatCard label="عملاء VIP" value={all.filter((c) => c.tier === "VIP").length} icon={<Star size={20} />} tone="amber" />
        <StatCard label="إجمالي النقاط" value={all.reduce((a, c) => a + c.points, 0)} icon={<Coins size={20} />} tone="sky" />
        <StatCard label="أرصدة العملاء" value={`${money(all.reduce((a, c) => a + c.credit, 0))} ${cafe.currency}`} icon={<Wallet size={20} />} tone="emerald" />
      </div>
      <Card>
        <div className="border-b border-slate-100 p-4"><Input placeholder="بحث بالاسم أو الهاتف..." value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" /></div>
        <Table head={["العميل", "الفئة", "النقاط", "الرصيد", "الإنفاق", "الطلبات", "المفضّل", ""]}>
          {rows.map((c) => (
            <tr key={c.id} className="hover:bg-slate-50">
              <Td><p className="font-bold text-slate-900">{c.name}</p><p className="text-xs text-slate-400" dir="ltr">{c.phone}</p></Td>
              <Td><Badge tone={TIER_TONE[c.tier] ?? "slate"}>{c.tier}</Badge></Td>
              <Td className="font-bold text-indigo-600">{c.points}</Td>
              <Td>{money(c.credit)}</Td>
              <Td>{money(c.totalSpent)}</Td>
              <Td>{c.ordersCount}</Td>
              <Td className="text-xs">{c.favoriteDrink ?? "—"}</Td>
              <Td>
                <div className="flex gap-1">
                  <Button size="sm" variant="secondary" onClick={() => setAdj({ c, points: "", credit: "", reason: "" })}>نقاط/رصيد</Button>
                  <button onClick={() => void openHist(c)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="السجل"><History size={15} /></button>
                  <button onClick={() => setForm({ id: c.id, name: c.name, phone: c.phone, favoriteDrink: c.favoriteDrink ?? "", notes: c.notes ?? "" })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
        {rows.length === 0 && <Empty text="لا يوجد عملاء" />}
      </Card>

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "تعديل عميل" : "عميل جديد"} footer={<Button onClick={() => void save()}>حفظ</Button>}>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="الاسم"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="الهاتف"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" className="text-left" /></Field>
            <Field label="المشروب المفضّل"><Input value={form.favoriteDrink} onChange={(e) => setForm({ ...form, favoriteDrink: e.target.value })} /></Field>
            <Field label="ملاحظات"><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(adj)} onClose={() => setAdj(null)} title={`تعديل — ${adj?.c.name ?? ""}`} footer={<Button onClick={() => void submitAdj()}>تطبيق</Button>}>
        {adj && (
          <div className="space-y-3">
            <p className="rounded-lg bg-slate-50 p-3 text-sm">الحالي: <b>{adj.c.points}</b> نقطة • <b>{money(adj.c.credit)}</b> {cafe.currency}</p>
            <Field label="تغيير النقاط (+ إضافة / - خصم)"><Input type="number" value={adj.points} onChange={(e) => setAdj({ ...adj, points: e.target.value })} /></Field>
            <Field label={`شحن/خصم رصيد (${cafe.currency})`}><Input type="number" value={adj.credit} onChange={(e) => setAdj({ ...adj, credit: e.target.value })} /></Field>
            <Field label="السبب"><Input value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} placeholder="شحن رصيد / مكافأة..." /></Field>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(hist)} onClose={() => setHist(null)} title={`سجل — ${hist?.c.name ?? ""}`}>
        <div className="divide-y divide-slate-100">
          {hist?.logs.map((l) => (
            <div key={l.id} className="flex items-center justify-between py-2.5 text-sm">
              <div><p className="font-semibold">{l.reason}</p><p className="text-xs text-slate-400">{dateTime(l.createdAt)}</p></div>
              <div className="text-left text-xs font-bold">
                {l.pointsChange !== 0 && <p className={l.pointsChange > 0 ? "text-emerald-600" : "text-rose-600"}>{l.pointsChange > 0 ? "+" : ""}{l.pointsChange} نقطة</p>}
                {l.creditChange !== 0 && <p className={l.creditChange > 0 ? "text-emerald-600" : "text-rose-600"}>{l.creditChange > 0 ? "+" : ""}{money(l.creditChange)} {cafe.currency}</p>}
              </div>
            </div>
          ))}
          {hist?.logs.length === 0 && <Empty text="لا توجد حركات" />}
        </div>
      </Modal>
    </div>
  );
}
