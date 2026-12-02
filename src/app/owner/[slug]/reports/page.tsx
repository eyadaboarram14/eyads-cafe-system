"use client";

import { useState } from "react";
import { Download, Lock, Printer } from "lucide-react";
import { BarChart, Badge, Button, Card, CardHeader, Empty, ErrorBox, Input, PageHeader, Progress, Spinner, StatCard, Table, Tabs, Td, useCafe } from "@/components/ui";
import { cairoDate, csvDownload, money, num, PAY_LABEL, useApi } from "@/lib/client";

type Report = {
  range: { from: string; to: string };
  summary: { orders: number; grossSales: number; discounts: number; netSales: number; tax: number; total: number; avgTicket: number; cancelledCount: number; cancelledValue: number; unpaidCount: number; unpaidValue: number; purchases: number };
  pnl: { netSales: number; cogs: number; grossProfit: number; grossMargin: number; waste: number; expenses: number; payroll: number; netProfit: number; netMargin: number; expensesBy: { category: string; total: number }[] } | null;
  byDay: { day: string; orders: number; sales: number; cogs: number }[];
  byPayment: { method: string; orders: number; total: number }[];
  byHour: { hour: number; orders: number; total: number }[];
  topItems: { name: string; qty: number; revenue: number; cost: number }[];
  waste: { cost: number; events: number; by: { name: string; unit: string; qty: number; cost: number }[] };
  lowStock: { name: string; unit: string; stock: number; min: number }[];
};

export default function ReportsPage() {
  const cafe = useCafe();
  const [from, setFrom] = useState(cairoDate(0));
  const [to, setTo] = useState(cairoDate(0));
  const [tab, setTab] = useState<"daily" | "pnl" | "items" | "waste">("daily");
  const { data, loading, error } = useApi<Report>(`/api/c/${cafe.slug}/reports?from=${from}&to=${to}`);
  const cur = cafe.currency;

  const presets: [string, () => void][] = [
    ["اليوم", () => { setFrom(cairoDate(0)); setTo(cairoDate(0)); }],
    ["أمس", () => { setFrom(cairoDate(-1)); setTo(cairoDate(-1)); }],
    ["7 أيام", () => { setFrom(cairoDate(-6)); setTo(cairoDate(0)); }],
    ["30 يومًا", () => { setFrom(cairoDate(-29)); setTo(cairoDate(0)); }],
    ["هذا الشهر", () => { setFrom(cairoDate(0).slice(0, 8) + "01"); setTo(cairoDate(0)); }],
  ];

  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [["اليوم", "الطلبات", "المبيعات", "تكلفة البضاعة", "إجمالي الربح"]];
    data.byDay.forEach((d) => rows.push([d.day, d.orders, d.sales, d.cogs, d.sales - d.cogs]));
    csvDownload(`report-${from}_${to}.csv`, rows);
  }

  return (
    <div>
      <PageHeader title="التقارير والأرباح" subtitle="تقارير يومية، أرباح وخسائر، أداء الأصناف والهدر" actions={<><Button variant="secondary" onClick={exportCsv}><Download size={16} /> CSV</Button><Button variant="secondary" onClick={() => window.print()}><Printer size={16} /> طباعة</Button></>} />

      <Card className="mb-5 p-4 print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5">
            {presets.map(([l, fn]) => <button key={l} onClick={fn} className="rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700">{l}</button>)}
          </div>
          <div className="mr-auto flex items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
            <span className="text-slate-400">→</span>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </div>
        </div>
      </Card>

      <div className="mb-5 print:hidden"><Tabs value={tab} onChange={setTab} items={[{ key: "daily", label: "التقرير اليومي" }, { key: "pnl", label: "الأرباح والخسائر" }, { key: "items", label: "الأصناف" }, { key: "waste", label: "الهدر" }]} /></div>
      <p className="mb-4 hidden text-sm print:block">{cafe.name} — تقرير من {from} إلى {to}</p>

      {loading ? <Spinner /> : error || !data ? <ErrorBox text={error ?? "تعذر التحميل"} /> : (
        <>
          {tab === "daily" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="صافي المبيعات" value={`${money(data.summary.netSales)} ${cur}`} hint={`قبل الخصم ${money(data.summary.grossSales)}`} />
                <StatCard label="عدد الطلبات" value={data.summary.orders} tone="sky" hint={`متوسط ${money(data.summary.avgTicket)}`} />
                <StatCard label="الخصومات" value={`${money(data.summary.discounts)} ${cur}`} tone="amber" />
                <StatCard label="ملغي / غير مدفوع" value={`${data.summary.cancelledCount} / ${data.summary.unpaidCount}`} tone="rose" hint={`${money(data.summary.cancelledValue)} / ${money(data.summary.unpaidValue)}`} />
              </div>
              <div className="grid gap-6 xl:grid-cols-3">
                <Card className="xl:col-span-2">
                  <CardHeader title="المبيعات والتكلفة يوميًا" subtitle="الأزرق: المبيعات — الرمادي: تكلفة البضاعة" />
                  <div className="p-5"><BarChart data={data.byDay.map((d) => ({ label: d.day.slice(5), value: d.sales, value2: d.cogs }))} format={(n) => money(Math.round(n))} /></div>
                </Card>
                <Card>
                  <CardHeader title="طرق الدفع" />
                  <div className="space-y-4 p-5">
                    {data.byPayment.length === 0 && <Empty text="لا توجد بيانات" />}
                    {data.byPayment.map((p) => <div key={p.method}><div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">{PAY_LABEL[p.method] ?? p.method} <span className="text-xs text-slate-400">({p.orders})</span></span><b>{money(p.total)}</b></div><Progress value={p.total} max={Math.max(1, ...data.byPayment.map((x) => x.total))} /></div>)}
                  </div>
                </Card>
              </div>
              <Card>
                <CardHeader title="ساعات الذروة" />
                <div className="p-5"><BarChart height={120} color="bg-emerald-500" data={data.byHour.map((h) => ({ label: `${h.hour}`, value: h.orders }))} /></div>
              </Card>
              <Card>
                <CardHeader title="تفصيل الأيام" />
                <Table head={["اليوم", "الطلبات", "المبيعات", "التكلفة", "إجمالي الربح"]}>
                  {data.byDay.map((d) => <tr key={d.day}><Td>{d.day}</Td><Td>{d.orders}</Td><Td className="font-bold">{money(d.sales)}</Td><Td>{money(d.cogs)}</Td><Td className="font-bold text-emerald-600">{money(d.sales - d.cogs)}</Td></tr>)}
                </Table>
              </Card>
            </div>
          )}

          {tab === "pnl" && (
            data.pnl ? (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  <StatCard label="إجمالي الربح" value={`${money(data.pnl.grossProfit)} ${cur}`} hint={`هامش ${num(data.pnl.grossMargin, 1)}%`} tone="emerald" />
                  <StatCard label="صافي الربح" value={`${money(data.pnl.netProfit)} ${cur}`} hint={`هامش ${num(data.pnl.netMargin, 1)}%`} tone={data.pnl.netProfit >= 0 ? "emerald" : "rose"} />
                  <StatCard label="مشتريات الفترة (نقدية)" value={`${money(data.summary.purchases)} ${cur}`} hint="للاطلاع — لا تُخصم مرتين" tone="slate" />
                </div>
                <Card>
                  <CardHeader title="قائمة الأرباح والخسائر" subtitle={`${from} → ${to}`} />
                  <div className="divide-y divide-slate-100 text-sm">
                    {[
                      ["صافي المبيعات (بعد الخصم)", data.pnl.netSales, "text-slate-900", true],
                      ["− تكلفة البضاعة المباعة (حسب الوصفات)", -data.pnl.cogs, "text-rose-600", false],
                      ["= إجمالي الربح", data.pnl.grossProfit, "text-emerald-700", true],
                      ["− تكلفة الهدر", -data.pnl.waste, "text-rose-600", false],
                      ["− المصروفات التشغيلية", -data.pnl.expenses, "text-rose-600", false],
                      ["− الرواتب المصروفة", -data.pnl.payroll, "text-rose-600", false],
                    ].map(([l, v, c, b]) => (
                      <div key={String(l)} className="flex items-center justify-between px-5 py-3.5"><span className={b ? "font-extrabold" : "text-slate-600"}>{l}</span><span className={`${c} ${b ? "font-extrabold" : "font-bold"}`}>{money(Number(v))} {cur}</span></div>
                    ))}
                    <div className={`flex items-center justify-between px-5 py-4 text-lg font-extrabold ${data.pnl.netProfit >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                      <span>{data.pnl.netProfit >= 0 ? "= صافي الربح" : "= صافي الخسارة"}</span><span>{money(data.pnl.netProfit)} {cur}</span>
                    </div>
                  </div>
                </Card>
                {data.pnl.expensesBy.length > 0 && (
                  <Card>
                    <CardHeader title="المصروفات حسب البند" />
                    <div className="space-y-3 p-5">{data.pnl.expensesBy.map((e) => <div key={e.category}><div className="mb-1 flex justify-between text-sm"><span>{e.category}</span><b>{money(e.total)}</b></div><Progress value={e.total} max={data.pnl!.expenses} tone="rose" /></div>)}</div>
                  </Card>
                )}
              </div>
            ) : (
              <Card className="mx-auto max-w-lg p-10 text-center">
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600"><Lock size={26} /></div>
                <h2 className="text-xl font-extrabold">تقارير الأرباح والخسائر المتقدمة</h2>
                <p className="mt-2 text-sm text-slate-500">متاحة في الباقة المتكاملة (VIP).</p>
              </Card>
            )
          )}

          {tab === "items" && (
            <Card>
              <Table head={["الصنف", "الكمية", "الإيراد", "التكلفة", "الربح", "الهامش"]}>
                {data.topItems.map((t) => {
                  const m = t.revenue > 0 ? ((t.revenue - t.cost) / t.revenue) * 100 : 0;
                  return <tr key={t.name}><Td className="font-bold">{t.name}</Td><Td>{num(t.qty, 0)}</Td><Td>{money(t.revenue)}</Td><Td>{money(t.cost)}</Td><Td className="font-bold text-emerald-600">{money(t.revenue - t.cost)}</Td><Td><Badge tone={m >= 60 ? "green" : m >= 40 ? "amber" : "red"}>{num(m, 0)}%</Badge></Td></tr>;
                })}
              </Table>
              {data.topItems.length === 0 && <Empty text="لا توجد مبيعات" />}
            </Card>
          )}

          {tab === "waste" && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2"><StatCard label="تكلفة الهدر" value={`${money(data.waste.cost)} ${cur}`} tone="rose" /><StatCard label="عدد الحالات" value={data.waste.events} tone="amber" /></div>
              <Card>
                <CardHeader title="أكثر المكوّنات هدرًا" />
                <Table head={["المكوّن", "الكمية", "التكلفة"]}>{data.waste.by.map((w) => <tr key={w.name}><Td className="font-bold">{w.name}</Td><Td>{num(w.qty, 1)} {w.unit}</Td><Td className="text-rose-600">{money(w.cost)}</Td></tr>)}</Table>
                {data.waste.by.length === 0 && <Empty text="لا يوجد هدر مسجّل 🎉" />}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
