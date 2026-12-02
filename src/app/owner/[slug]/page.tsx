"use client";

import Link from "next/link";
import { AlertTriangle, CreditCard, DollarSign, Receipt, ShoppingBag, TrendingUp } from "lucide-react";
import { BarChart, Badge, Card, CardHeader, Empty, ErrorBox, PageHeader, Progress, Spinner, StatCard, useCafe } from "@/components/ui";
import { cairoDate, money, num, PAY_LABEL, useApi } from "@/lib/client";

type Report = {
  summary: { orders: number; netSales: number; avgTicket: number; cancelledCount: number; unpaidCount: number; unpaidValue: number };
  pnl: { grossProfit: number; netProfit: number; grossMargin: number } | null;
  byDay: { day: string; sales: number; cogs: number; orders: number }[];
  byPayment: { method: string; orders: number; total: number }[];
  topItems: { name: string; qty: number; revenue: number }[];
  lowStock: { name: string; unit: string; stock: number; min: number }[];
};

export default function Dashboard() {
  const cafe = useCafe();
  const today = cairoDate(0);
  const week = useApi<Report>(`/api/c/${cafe.slug}/reports?from=${cairoDate(-6)}&to=${today}`);
  const day = useApi<Report>(`/api/c/${cafe.slug}/reports?from=${today}&to=${today}`);
  const cur = cafe.currency;

  if (week.loading || day.loading) return <Spinner />;
  if (week.error || !week.data || !day.data) return <ErrorBox text={week.error ?? "تعذر تحميل البيانات"} />;
  const w = week.data;
  const d = day.data;
  const weekTotal = w.byDay.reduce((a, x) => a + x.sales, 0);
  const maxPay = Math.max(1, ...w.byPayment.map((p) => p.total));

  return (
    <div>
      <PageHeader title={`مرحبًا 👋 ${cafe.name}`} subtitle="نظرة سريعة على أداء مقهاك اليوم" actions={<Link href={`/cashier/${cafe.slug}`} target="_blank" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700"><CreditCard size={16} /> فتح الكاشير</Link>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="مبيعات اليوم" value={`${money(d.summary.netSales)} ${cur}`} hint={`${week.data.byDay.length ? "أسبوع: " + money(weekTotal) : ""}`} icon={<DollarSign size={20} />} />
        <StatCard label="عدد الطلبات" value={d.summary.orders} hint={`ملغي: ${d.summary.cancelledCount}`} icon={<ShoppingBag size={20} />} tone="sky" />
        <StatCard label="متوسط الفاتورة" value={`${money(d.summary.avgTicket)} ${cur}`} icon={<Receipt size={20} />} tone="amber" />
        <StatCard
          label={d.pnl ? "صافي ربح اليوم" : "مبيعات غير محصّلة"}
          value={d.pnl ? `${money(d.pnl.netProfit)} ${cur}` : `${money(d.summary.unpaidValue)} ${cur}`}
          hint={d.pnl ? `هامش إجمالي ${num(d.pnl.grossMargin, 0)}%` : `${d.summary.unpaidCount} طلب بانتظار الدفع`}
          icon={<TrendingUp size={20} />}
          tone={d.pnl && d.pnl.netProfit < 0 ? "rose" : "emerald"}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="المبيعات — آخر 7 أيام" subtitle={`الإجمالي ${money(weekTotal)} ${cur}`} />
          <div className="p-5">
            <BarChart data={w.byDay.map((x) => ({ label: x.day.slice(5), value: x.sales }))} format={(n) => money(Math.round(n))} />
          </div>
        </Card>

        <Card>
          <CardHeader title="طرق الدفع (7 أيام)" />
          <div className="space-y-4 p-5">
            {w.byPayment.length === 0 && <Empty text="لا توجد مبيعات" />}
            {w.byPayment.map((p) => (
              <div key={p.method}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-semibold text-slate-700">{PAY_LABEL[p.method] ?? p.method}</span>
                  <span className="font-bold">{money(p.total)}</span>
                </div>
                <Progress value={p.total} max={maxPay} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="الأصناف الأكثر مبيعًا (7 أيام)" />
          <div className="divide-y divide-slate-100">
            {w.topItems.length === 0 && <Empty text="لا توجد بيانات" />}
            {w.topItems.slice(0, 6).map((t, i) => (
              <div key={t.name} className="flex items-center gap-4 px-5 py-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-sm font-extrabold text-indigo-600">{i + 1}</span>
                <span className="flex-1 font-semibold text-slate-800">{t.name}</span>
                <Badge tone="slate">{num(t.qty, 0)} قطعة</Badge>
                <b className="w-24 text-left text-slate-900">{money(t.revenue)}</b>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="تنبيهات المخزون" actions={w.lowStock.length ? <Badge tone="red">{w.lowStock.length}</Badge> : undefined} />
          <div className="divide-y divide-slate-100">
            {w.lowStock.length === 0 && <Empty text="كل المكوّنات فوق الحد الأدنى ✓" />}
            {w.lowStock.slice(0, 6).map((l) => (
              <div key={l.name} className="flex items-center gap-3 px-5 py-3">
                <AlertTriangle size={16} className="text-rose-500" />
                <span className="flex-1 text-sm font-semibold text-slate-800">{l.name}</span>
                <span className="text-xs font-bold text-rose-600">{num(l.stock, 0)} / {num(l.min, 0)} {l.unit}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
