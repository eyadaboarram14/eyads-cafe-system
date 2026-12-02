"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Spinner, toast, useCafe } from "@/components/ui";
import { api, useApi } from "@/lib/client";
import { PLANS, planOf, type PlanKey } from "@/lib/plans";

type C = { name: string; currency: string; taxRate: number; earnEvery: number; pointValue: number; minRedeemPoints: number; phone: string | null; address: string | null; receiptFooter: string | null; subscriptionStatus: string; plan: string };

export default function SettingsPage() {
  const cafe = useCafe();
  const { data, loading } = useApi<{ cafe: C }>(`/api/c/${cafe.slug}/cafe`);
  const [f, setF] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [pins, setPins] = useState({ ownerPin: "", cashierPin: "" });

  useEffect(() => {
    if (!data) return;
    const c = data.cafe;
    setF({ name: c.name, currency: c.currency, taxRate: String(c.taxRate), earnEvery: String(c.earnEvery), pointValue: String(c.pointValue), minRedeemPoints: String(c.minRedeemPoints), phone: c.phone ?? "", address: c.address ?? "", receiptFooter: c.receiptFooter ?? "" });
  }, [data]);

  async function save(body: Record<string, unknown>, msg = "تم حفظ الإعدادات") {
    setBusy(true);
    try {
      await api(`/api/c/${cafe.slug}/cafe`, "PATCH", body);
      toast(msg);
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    } finally {
      setBusy(false);
    }
  }
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  if (loading || !data) return <Spinner />;
  const plan = planOf(data.cafe.plan);

  return (
    <div className="space-y-6">
      <PageHeader title="الإعدادات" subtitle="بيانات المقهى والضريبة والولاء والإيصالات" />

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-semibold text-slate-500">باقتك الحالية</p><p className="mt-1 text-lg font-extrabold">{plan.name} <Badge tone={data.cafe.subscriptionStatus === "active" ? "green" : "amber"}>{data.cafe.subscriptionStatus === "active" ? "نشط" : data.cafe.subscriptionStatus === "trial" ? "تجريبي" : "منتهي"}</Badge></p></div>
          <p className="text-sm text-slate-500">{plan.priceMonthly} ج.م / شهريًا — للترقية تواصل مع الدعم ({Object.values(PLANS).map((p) => p.key as PlanKey).length} باقات)</p>
        </div>
      </Card>

      <Card>
        <CardHeader title="بيانات المقهى والإيصال" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="اسم المقهى"><Input value={f.name ?? ""} onChange={set("name")} /></Field>
          <Field label="العملة"><Input value={f.currency ?? ""} onChange={set("currency")} /></Field>
          <Field label="الهاتف"><Input value={f.phone ?? ""} onChange={set("phone")} dir="ltr" className="text-left" /></Field>
          <Field label="العنوان"><Input value={f.address ?? ""} onChange={set("address")} /></Field>
          <Field label="نص أسفل الإيصال" className="sm:col-span-2"><Input value={f.receiptFooter ?? ""} onChange={set("receiptFooter")} /></Field>
          <Field label="نسبة الضريبة (%)" hint="0 = بدون ضريبة"><Input type="number" min={0} max={50} value={f.taxRate ?? ""} onChange={set("taxRate")} /></Field>
        </div>
        <div className="border-t border-slate-100 px-5 py-4"><Button disabled={busy} onClick={() => void save({ name: f.name, currency: f.currency, phone: f.phone, address: f.address, receiptFooter: f.receiptFooter, taxRate: Number(f.taxRate) })}>حفظ</Button></div>
      </Card>

      <Card>
        <CardHeader title="برنامج الولاء" subtitle="يعمل في الباقة المتكاملة" />
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <Field label="نقطة لكل ... من المشتريات" hint="مثال: 10 = نقطة لكل 10 ج.م"><Input type="number" min={0} value={f.earnEvery ?? ""} onChange={set("earnEvery")} /></Field>
          <Field label="قيمة النقطة عند الاستبدال" hint="مثال: 0.5 = النقطة بنصف جنيه"><Input type="number" min={0} step="0.1" value={f.pointValue ?? ""} onChange={set("pointValue")} /></Field>
          <Field label="الحد الأدنى للاستبدال (نقاط)"><Input type="number" min={0} value={f.minRedeemPoints ?? ""} onChange={set("minRedeemPoints")} /></Field>
        </div>
        <div className="border-t border-slate-100 px-5 py-4"><Button disabled={busy} onClick={() => void save({ earnEvery: Number(f.earnEvery), pointValue: Number(f.pointValue), minRedeemPoints: Number(f.minRedeemPoints) })}>حفظ</Button></div>
      </Card>

      <Card>
        <CardHeader title="رموز الدخول (PIN)" subtitle="اتركها فارغة لعدم التغيير — 4 إلى 8 أرقام" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="PIN المالك الجديد"><Input inputMode="numeric" value={pins.ownerPin} onChange={(e) => setPins({ ...pins, ownerPin: e.target.value })} /></Field>
          <Field label="PIN الكاشير الجديد"><Input inputMode="numeric" value={pins.cashierPin} onChange={(e) => setPins({ ...pins, cashierPin: e.target.value })} /></Field>
        </div>
        <div className="border-t border-slate-100 px-5 py-4"><Button disabled={busy || (!pins.ownerPin && !pins.cashierPin)} onClick={() => void save({ ownerPin: pins.ownerPin, cashierPin: pins.cashierPin }, "تم تغيير الـ PIN").then(() => setPins({ ownerPin: "", cashierPin: "" }))}>تغيير الـ PIN</Button></div>
      </Card>
    </div>
  );
}
