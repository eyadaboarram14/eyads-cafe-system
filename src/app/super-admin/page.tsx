"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, ExternalLink, KeyRound, LogOut, Plus, ShieldCheck, TrendingUp } from "lucide-react";
import { Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Select, Spinner, StatCard, Table, Td, toast } from "@/components/ui";
import { api, dateTime, money, useApi } from "@/lib/client";
import { PLANS, PLATFORM_NAME, type PlanKey } from "@/lib/plans";

type CafeRow = { id: string; name: string; slug: string; plan: PlanKey; status: string; createdAt: string; orders: number; revenue: number };

export default function SuperAdminPage() {
  const router = useRouter();
  const { data, loading, reload } = useApi<{ cafes: CafeRow[] }>("/api/super/cafes");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", slug: "", plan: "pro", ownerPin: "", cashierPin: "", status: "trial" });
  const [pinFor, setPinFor] = useState<CafeRow | null>(null);
  const [pins, setPins] = useState({ ownerPin: "", cashierPin: "" });
  const cafes = data?.cafes ?? [];

  const mrr = cafes.filter((c) => c.status === "active").reduce((a, c) => a + PLANS[c.plan].priceMonthly, 0);

  async function create() {
    try {
      await api("/api/super/cafes", "POST", form);
      toast("تم إنشاء المقهى");
      setOpen(false);
      setForm({ name: "", slug: "", plan: "pro", ownerPin: "", cashierPin: "", status: "trial" });
      void reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function patch(id: string, body: Record<string, string>) {
    try {
      await api("/api/super/cafes", "PATCH", { id, ...body });
      toast("تم الحفظ");
      void reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function logout() {
    await api("/api/auth", "DELETE");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <PageHeader
        title="إدارة المنصة"
        subtitle={`${PLATFORM_NAME} — المقاهي والاشتراكات`}
        actions={
          <>
            <Button onClick={() => setOpen(true)}><Plus size={16} /> مقهى جديد</Button>
            <Button variant="secondary" onClick={() => void logout()}><LogOut size={16} /> خروج</Button>
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="عدد المقاهي" value={cafes.length} icon={<Building2 size={20} />} />
        <StatCard label="اشتراكات نشطة" value={cafes.filter((c) => c.status === "active").length} icon={<ShieldCheck size={20} />} tone="emerald" />
        <StatCard label="الإيراد الشهري المتكرر" value={`${money(mrr)} ج.م`} icon={<TrendingUp size={20} />} tone="amber" />
      </div>

      <Card>
        <CardHeader title="المقاهي المشتركة" />
        {loading ? (
          <Spinner />
        ) : (
          <Table head={["المقهى", "الباقة", "الحالة", "الطلبات", "المبيعات", "التسجيل", ""]}>
            {cafes.map((c) => (
              <tr key={c.id}>
                <Td>
                  <p className="font-bold text-slate-900">{c.name}</p>
                  <p className="text-xs text-slate-400" dir="ltr">{c.slug}</p>
                </Td>
                <Td>
                  <Select value={c.plan} onChange={(e) => void patch(c.id, { plan: e.target.value })} className="py-1.5">
                    {Object.values(PLANS).map((p) => (
                      <option key={p.key} value={p.key}>{p.name.replace(" (الأكثر مبيعًا)", "")}</option>
                    ))}
                  </Select>
                </Td>
                <Td>
                  <Select value={c.status} onChange={(e) => void patch(c.id, { status: e.target.value })} className="py-1.5">
                    <option value="trial">تجريبي</option>
                    <option value="active">نشط</option>
                    <option value="expired">منتهي</option>
                  </Select>
                </Td>
                <Td>{c.orders}</Td>
                <Td>{money(c.revenue)}</Td>
                <Td className="text-xs">{dateTime(c.createdAt)}</Td>
                <Td>
                  <div className="flex gap-2">
                    <Link href={`/owner/${c.slug}`} target="_blank" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="لوحة المالك"><ExternalLink size={16} /></Link>
                    <button onClick={() => { setPinFor(c); setPins({ ownerPin: "", cashierPin: "" }); }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="تغيير PIN"><KeyRound size={16} /></button>
                  </div>
                </Td>
              </tr>
            ))}
            {cafes.length === 0 && (
              <tr><Td className="py-10 text-center text-slate-400">لا توجد مقاهي بعد — أنشئ أول مقهى.</Td></tr>
            )}
          </Table>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="إنشاء مقهى جديد" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>إلغاء</Button><Button onClick={() => void create()}>إنشاء</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="اسم المقهى"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="المعرّف (slug)" hint="إنجليزي صغير وأرقام"><Input dir="ltr" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} className="text-left" /></Field>
          <Field label="الباقة">
            <Select value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
              {Object.values(PLANS).map((p) => <option key={p.key} value={p.key}>{p.name.replace(" (الأكثر مبيعًا)", "")} — {p.priceMonthly}</option>)}
            </Select>
          </Field>
          <Field label="الحالة">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="trial">تجريبي</option>
              <option value="active">نشط</option>
            </Select>
          </Field>
          <Field label="PIN المالك (4-8 أرقام)"><Input inputMode="numeric" value={form.ownerPin} onChange={(e) => setForm({ ...form, ownerPin: e.target.value })} /></Field>
          <Field label="PIN الكاشير (4-8 أرقام)"><Input inputMode="numeric" value={form.cashierPin} onChange={(e) => setForm({ ...form, cashierPin: e.target.value })} /></Field>
        </div>
      </Modal>

      <Modal open={Boolean(pinFor)} onClose={() => setPinFor(null)} title={`تغيير PIN — ${pinFor?.name ?? ""}`} footer={<Button onClick={async () => { if (pinFor) { const b: Record<string, string> = {}; if (pins.ownerPin) b.ownerPin = pins.ownerPin; if (pins.cashierPin) b.cashierPin = pins.cashierPin; await patch(pinFor.id, b); setPinFor(null); } }}>حفظ</Button>}>
        <div className="space-y-3">
          <Field label="PIN المالك الجديد (اتركه فارغًا لعدم التغيير)"><Input inputMode="numeric" value={pins.ownerPin} onChange={(e) => setPins({ ...pins, ownerPin: e.target.value })} /></Field>
          <Field label="PIN الكاشير الجديد"><Input inputMode="numeric" value={pins.cashierPin} onChange={(e) => setPins({ ...pins, cashierPin: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
