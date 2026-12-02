"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Spinner, StatCard, Table, Td, toast, useCafe } from "@/components/ui";
import { dateTime, money, rapi, useApi } from "@/lib/client";

type Exp = { id: string; category: string; amount: number; notes: string | null; createdAt: string };
const CATS = ["إيجار", "كهرباء ومياه", "صيانة", "تسويق", "موردون", "نظافة", "مواصلات", "أخرى"];

export default function ExpensesPage() {
  const cafe = useCafe();
  const { data, loading, reload } = useApi<{ rows: Exp[] }>(`/api/c/${cafe.slug}/r/expenses`);
  const [form, setForm] = useState<{ category: string; amount: string; notes: string } | null>(null);
  if (loading) return <Spinner />;
  const rows = data?.rows ?? [];
  const monthKey = new Date().toISOString().slice(0, 7);
  const month = rows.filter((r) => r.createdAt.startsWith(monthKey));
  const total = month.reduce((a, r) => a + r.amount, 0);
  const by = CATS.map((c) => ({ c, v: month.filter((r) => r.category === c).reduce((a, r) => a + r.amount, 0) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);

  async function save() {
    if (!form) return;
    try {
      await rapi(cafe.slug, "expenses").create({ category: form.category, amount: Number(form.amount), notes: form.notes });
      setForm(null);
      toast("تم تسجيل المصروف");
      void reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function del(e: Exp) {
    if (!confirm("حذف هذا المصروف؟")) return;
    await rapi(cafe.slug, "expenses").remove(e.id).catch(() => undefined);
    void reload();
  }

  return (
    <div>
      <PageHeader title="المصروفات" subtitle="تدخل المصروفات في حساب الأرباح والخسائر" actions={<Button onClick={() => setForm({ category: CATS[0], amount: "", notes: "" })}><Plus size={16} /> مصروف جديد</Button>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="مصروفات هذا الشهر" value={`${money(total)} ${cafe.currency}`} tone="rose" />
        <StatCard label="عدد البنود" value={month.length} tone="slate" />
        <StatCard label="أكبر بند" value={by[0]?.c ?? "—"} hint={by[0] ? `${money(by[0].v)} ${cafe.currency}` : undefined} tone="amber" />
      </div>
      <Card>
        <Table head={["التاريخ", "البند", "المبلغ", "ملاحظات", ""]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap text-xs">{dateTime(r.createdAt)}</Td>
              <Td><Badge tone="indigo">{r.category}</Badge></Td>
              <Td className="font-bold">{money(r.amount)}</Td>
              <Td className="text-xs text-slate-500">{r.notes}</Td>
              <Td><button onClick={() => void del(r)} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15} /></button></Td>
            </tr>
          ))}
        </Table>
        {rows.length === 0 && <Empty text="لا توجد مصروفات مسجّلة" />}
      </Card>
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title="مصروف جديد" footer={<Button onClick={() => void save()}>حفظ</Button>}>
        {form && (
          <div className="space-y-3">
            <Field label="البند"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label={`المبلغ (${cafe.currency})`}><Input type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} autoFocus /></Field>
            <Field label="ملاحظات"><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
