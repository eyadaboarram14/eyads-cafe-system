"use client";

import { useState } from "react";
import { ArrowDownToLine, Pencil, Plus, Trash2, Trash } from "lucide-react";
import { Badge, Button, Card, Empty, FeatureGate, Field, Input, Modal, PageHeader, Progress, Select, Spinner, StatCard, Table, Tabs, Td, toast, useCafe } from "@/components/ui";
import { api, dateTime, money, num, rapi, useApi } from "@/lib/client";

type Ing = { id: string; name: string; unit: string; currentStock: number; minThreshold: number; costPerUnit: number; supplierId: string | null };
type Sup = { id: string; name: string };
type Log = { id: string; ingredientId: string; type: string; quantityChange: number; reason: string | null; estimatedCost: number; createdAt: string };

const UNITS = ["جرام", "كيلو", "مل", "لتر", "قطعة"];
const WASTE = ["انتهاء الصلاحية", "سكب أو كسر بالخطأ", "تحضير خاطئ", "تلف بسبب التخزين", "أخرى"];
const TYPE_LABEL: Record<string, string> = { restock: "توريد", usage: "استهلاك", waste: "هدر", adjust: "تسوية", return: "مرتجع" };
const TYPE_TONE: Record<string, "green" | "slate" | "red" | "amber" | "blue"> = { restock: "green", usage: "slate", waste: "red", adjust: "amber", return: "blue" };

export default function InventoryPage() {
  return (
    <FeatureGate feature="inventory" title="إدارة المخزون والهدر">
      <Content />
    </FeatureGate>
  );
}

function Content() {
  const cafe = useCafe();
  const slug = cafe.slug;
  const ings = useApi<{ rows: Ing[] }>(`/api/c/${slug}/r/ingredients`);
  const logs = useApi<{ rows: Log[] }>(`/api/c/${slug}/r/inventory-logs`);
  const sups = useApi<{ rows: Sup[] }>(`/api/c/${slug}/r/suppliers`);
  const [tab, setTab] = useState<"stock" | "logs" | "waste">("stock");
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [adj, setAdj] = useState<{ ing: Ing; type: "restock" | "waste" | "adjust"; qty: string; reason: string; cost: string } | null>(null);

  if (ings.loading || logs.loading) return <Spinner />;
  const rows = ings.data?.rows ?? [];
  const low = rows.filter((i) => i.currentStock <= i.minThreshold);
  const value = rows.reduce((a, i) => a + Math.max(0, i.currentStock) * i.costPerUnit, 0);
  const wasteLogs = (logs.data?.rows ?? []).filter((l) => l.type === "waste");
  const wasteCost = wasteLogs.reduce((a, l) => a + l.estimatedCost, 0);
  const nameOf = (id: string) => rows.find((i) => i.id === id);

  async function save() {
    if (!form) return;
    try {
      const body = { name: form.name, unit: form.unit, minThreshold: Number(form.minThreshold) || 0, costPerUnit: Number(form.costPerUnit) || 0, supplierId: form.supplierId || null, ...(form.id ? {} : { currentStock: Number(form.currentStock) || 0 }) };
      if (form.id) await rapi(slug, "ingredients").update({ id: form.id, ...body });
      else await rapi(slug, "ingredients").create(body);
      setForm(null);
      toast("تم الحفظ");
      void ings.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function del(i: Ing) {
    if (!confirm(`حذف "${i.name}"؟ سيُحذف من الوصفات أيضًا.`)) return;
    await rapi(slug, "ingredients").remove(i.id).catch((e: Error) => toast(e.message, "err"));
    void ings.reload();
  }
  async function submitAdj() {
    if (!adj) return;
    try {
      await api(`/api/c/${slug}/inventory`, "POST", { kind: "adjust", ingredientId: adj.ing.id, type: adj.type, quantity: Number(adj.qty), reason: adj.reason, unitCost: Number(adj.cost) || undefined });
      toast("تم تسجيل الحركة");
      setAdj(null);
      void ings.reload();
      void logs.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }

  return (
    <div>
      <PageHeader title="المخزون والهدر" subtitle="تتبع المكوّنات، التوريد، الهدر والتسويات" actions={<Button onClick={() => setForm({ name: "", unit: "جرام", currentStock: "0", minThreshold: "0", costPerUnit: "0", supplierId: "" })}><Plus size={16} /> مكوّن جديد</Button>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="قيمة المخزون" value={`${money(value)} ${cafe.currency}`} tone="indigo" />
        <StatCard label="مكوّنات ناقصة" value={low.length} tone={low.length ? "rose" : "emerald"} hint={low.length ? "تحتاج إعادة توريد" : "كل شيء جيد"} />
        <StatCard label="تكلفة الهدر المسجّل" value={`${money(wasteCost)} ${cafe.currency}`} tone="amber" hint={`${wasteLogs.length} حالة`} />
      </div>

      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={[{ key: "stock", label: "المخزون", count: rows.length }, { key: "logs", label: "سجل الحركة" }, { key: "waste", label: "الهدر", count: wasteLogs.length }]} /></div>

      {tab === "stock" && (
        <Card>
          <Table head={["المكوّن", "المخزون", "الحد الأدنى", "التكلفة/وحدة", "القيمة", "", ""]}>
            {rows.map((i) => {
              const isLow = i.currentStock <= i.minThreshold;
              return (
                <tr key={i.id} className={isLow ? "bg-rose-50/40" : ""}>
                  <Td className="font-bold text-slate-900">{i.name}</Td>
                  <Td className="min-w-[180px]">
                    <div className="flex justify-between text-xs"><b className={isLow ? "text-rose-600" : ""}>{num(i.currentStock, 1)} {i.unit}</b>{isLow && <Badge tone="red">ناقص</Badge>}</div>
                    <div className="mt-1"><Progress value={i.currentStock} max={Math.max(i.minThreshold * 3, 1)} tone={isLow ? "rose" : "emerald"} /></div>
                  </Td>
                  <Td>{num(i.minThreshold, 0)} {i.unit}</Td>
                  <Td>{num(i.costPerUnit, 3)}</Td>
                  <Td>{money(Math.max(0, i.currentStock) * i.costPerUnit)}</Td>
                  <Td>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="success" onClick={() => setAdj({ ing: i, type: "restock", qty: "", reason: "", cost: "" })}><ArrowDownToLine size={14} /> توريد</Button>
                      <Button size="sm" variant="secondary" onClick={() => setAdj({ ing: i, type: "waste", qty: "", reason: WASTE[0], cost: "" })}><Trash size={14} /> هدر</Button>
                      <Button size="sm" variant="ghost" onClick={() => setAdj({ ing: i, type: "adjust", qty: "", reason: "جرد", cost: "" })}>تسوية</Button>
                    </div>
                  </Td>
                  <Td>
                    <div className="flex gap-1">
                      <button onClick={() => setForm({ id: i.id, name: i.name, unit: i.unit, minThreshold: String(i.minThreshold), costPerUnit: String(i.costPerUnit), supplierId: i.supplierId ?? "" })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></button>
                      <button onClick={() => void del(i)} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15} /></button>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
          {rows.length === 0 && <Empty text="لا توجد مكوّنات. أضف أول مكوّن." />}
        </Card>
      )}

      {tab !== "stock" && (
        <Card>
          <Table head={["الوقت", "المكوّن", "النوع", "الكمية", "التكلفة", "السبب"]}>
            {(tab === "waste" ? wasteLogs : logs.data?.rows ?? []).map((l) => (
              <tr key={l.id}>
                <Td className="whitespace-nowrap text-xs">{dateTime(l.createdAt)}</Td>
                <Td className="font-semibold">{nameOf(l.ingredientId)?.name ?? "—"}</Td>
                <Td><Badge tone={TYPE_TONE[l.type]}>{TYPE_LABEL[l.type] ?? l.type}</Badge></Td>
                <Td className={l.quantityChange < 0 ? "font-bold text-rose-600" : "font-bold text-emerald-600"} >{l.quantityChange > 0 ? "+" : ""}{num(l.quantityChange, 2)} {nameOf(l.ingredientId)?.unit}</Td>
                <Td>{money(l.estimatedCost)}</Td>
                <Td className="text-xs text-slate-500">{l.reason}</Td>
              </tr>
            ))}
          </Table>
          {(tab === "waste" ? wasteLogs : logs.data?.rows ?? []).length === 0 && <Empty text="لا توجد سجلات" />}
        </Card>
      )}

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "تعديل مكوّن" : "مكوّن جديد"} footer={<><Button variant="ghost" onClick={() => setForm(null)}>إلغاء</Button><Button onClick={() => void save()}>حفظ</Button></>}>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="الاسم"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="الوحدة"><Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
            {!form.id && <Field label="الرصيد الافتتاحي"><Input type="number" value={form.currentStock} onChange={(e) => setForm({ ...form, currentStock: e.target.value })} /></Field>}
            <Field label="الحد الأدنى للتنبيه"><Input type="number" value={form.minThreshold} onChange={(e) => setForm({ ...form, minThreshold: e.target.value })} /></Field>
            <Field label="تكلفة الوحدة" hint="مثال: 0.65 ج.م لكل جرام"><Input type="number" step="0.001" value={form.costPerUnit} onChange={(e) => setForm({ ...form, costPerUnit: e.target.value })} /></Field>
            <Field label="المورد الافتراضي"><Select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}><option value="">—</option>{sups.data?.rows.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(adj)} onClose={() => setAdj(null)} title={adj ? `${TYPE_LABEL[adj.type]} — ${adj.ing.name}` : ""} footer={<><Button variant="ghost" onClick={() => setAdj(null)}>إلغاء</Button><Button onClick={() => void submitAdj()} disabled={!adj?.qty}>تسجيل</Button></>}>
        {adj && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">الرصيد الحالي: <b>{num(adj.ing.currentStock, 1)} {adj.ing.unit}</b></p>
            <Field label={adj.type === "adjust" ? `الفرق (+/-) بالـ${adj.ing.unit}` : `الكمية (${adj.ing.unit})`}><Input type="number" value={adj.qty} onChange={(e) => setAdj({ ...adj, qty: e.target.value })} autoFocus /></Field>
            {adj.type === "restock" && <Field label="تكلفة الوحدة (اختياري لتحديث متوسط التكلفة)"><Input type="number" step="0.001" value={adj.cost} onChange={(e) => setAdj({ ...adj, cost: e.target.value })} /></Field>}
            {adj.type === "waste" ? (
              <Field label="سبب الهدر"><Select value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })}>{WASTE.map((w) => <option key={w}>{w}</option>)}</Select></Field>
            ) : (
              <Field label="ملاحظة"><Input value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} /></Field>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
