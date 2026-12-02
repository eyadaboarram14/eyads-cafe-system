"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, Empty, FeatureGate, Field, Input, PageHeader, Select, Spinner, Table, Td, toast, useCafe } from "@/components/ui";
import { money, num, rapi, useApi } from "@/lib/client";

type Item = { id: string; name: string; price: number };
type Ing = { id: string; name: string; unit: string; costPerUnit: number };
type RecipeRow = { id: string; menuItemId: string; ingredientId: string; quantity: number };

export default function RecipesPage() {
  return (
    <FeatureGate feature="inventory" title="الوصفات والأوزان">
      <Content />
    </FeatureGate>
  );
}

function Content() {
  const cafe = useCafe();
  const slug = cafe.slug;
  const items = useApi<{ rows: Item[] }>(`/api/c/${slug}/r/menu-items`);
  const ings = useApi<{ rows: Ing[] }>(`/api/c/${slug}/r/ingredients`);
  const recipes = useApi<{ rows: RecipeRow[] }>(`/api/c/${slug}/r/recipe-items`);
  const [sel, setSel] = useState<string>("");
  const [ingId, setIngId] = useState("");
  const [qty, setQty] = useState("");
  const [search, setSearch] = useState("");

  if (items.loading || ings.loading || recipes.loading) return <Spinner />;
  const menu = (items.data?.rows ?? []).filter((m) => !search || m.name.includes(search));
  const ingMap = new Map((ings.data?.rows ?? []).map((i) => [i.id, i]));
  const costOf = (menuId: string) => (recipes.data?.rows ?? []).filter((r) => r.menuItemId === menuId).reduce((a, r) => a + r.quantity * (ingMap.get(r.ingredientId)?.costPerUnit ?? 0), 0);
  const current = items.data?.rows.find((m) => m.id === sel);
  const rows = (recipes.data?.rows ?? []).filter((r) => r.menuItemId === sel);
  const cost = current ? costOf(current.id) : 0;
  const margin = current && current.price > 0 ? ((current.price - cost) / current.price) * 100 : 0;
  const selectedIng = ingMap.get(ingId);

  async function add() {
    if (!sel || !ingId || !(Number(qty) > 0)) return toast("اختر المكوّن وأدخل الكمية", "err");
    try {
      const existing = rows.find((r) => r.ingredientId === ingId);
      if (existing) await rapi(slug, "recipe-items").update({ id: existing.id, quantity: Number(qty) });
      else await rapi(slug, "recipe-items").create({ menuItemId: sel, ingredientId: ingId, quantity: Number(qty) });
      setQty("");
      setIngId("");
      void recipes.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function updQty(r: RecipeRow, v: string) {
    if (!(Number(v) > 0)) return;
    await rapi(slug, "recipe-items").update({ id: r.id, quantity: Number(v) }).catch(() => undefined);
    void recipes.reload();
  }
  async function del(r: RecipeRow) {
    await rapi(slug, "recipe-items").remove(r.id).catch(() => undefined);
    void recipes.reload();
  }

  return (
    <div>
      <PageHeader title="الوصفات والأوزان" subtitle="حدّد مكوّنات كل صنف بالجرام/المل؛ كل عملية بيع تخصم المخزون وتحسب التكلفة تلقائيًا" />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card className="h-fit">
          <div className="border-b border-slate-100 p-3"><Input placeholder="بحث عن صنف..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="max-h-[65vh] overflow-y-auto p-2">
            {menu.map((m) => {
              const has = (recipes.data?.rows ?? []).some((r) => r.menuItemId === m.id);
              return (
                <button key={m.id} onClick={() => setSel(m.id)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-right text-sm font-semibold transition ${sel === m.id ? "bg-indigo-50 text-indigo-700" : "text-slate-700 hover:bg-slate-50"}`}>
                  <span>{m.name}</span>
                  {has ? <Badge tone="green">وصفة</Badge> : <Badge tone="amber">بدون</Badge>}
                </button>
              );
            })}
          </div>
        </Card>

        {!current ? (
          <Card><Empty text="اختر صنفًا من القائمة لتعديل وصفته" /></Card>
        ) : (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="p-5"><p className="text-xs font-semibold text-slate-500">سعر البيع</p><p className="mt-1 text-2xl font-extrabold">{money(current.price)} {cafe.currency}</p></Card>
              <Card className="p-5"><p className="text-xs font-semibold text-slate-500">تكلفة الوصفة</p><p className="mt-1 text-2xl font-extrabold">{num(cost, 2)} {cafe.currency}</p></Card>
              <Card className="p-5"><p className="text-xs font-semibold text-slate-500">هامش الربح</p><p className={`mt-1 text-2xl font-extrabold ${margin >= 50 ? "text-emerald-600" : margin >= 30 ? "text-amber-600" : "text-rose-600"}`}>{rows.length ? `${num(margin, 0)}%` : "—"}</p></Card>
            </div>
            <Card>
              <CardHeader title={`مكوّنات: ${current.name}`} subtitle="الكمية المستهلكة في الوحدة الواحدة من الصنف" />
              <Table head={["المكوّن", "الكمية", "الوحدة", "التكلفة", ""]}>
                {rows.map((r) => {
                  const ing = ingMap.get(r.ingredientId);
                  return (
                    <tr key={r.id}>
                      <Td className="font-semibold">{ing?.name ?? "—"}</Td>
                      <Td><Input type="number" min={0} defaultValue={r.quantity} onBlur={(e) => e.target.value !== String(r.quantity) && void updQty(r, e.target.value)} className="w-28 py-1.5" /></Td>
                      <Td>{ing?.unit}</Td>
                      <Td>{num(r.quantity * (ing?.costPerUnit ?? 0), 2)}</Td>
                      <Td><button onClick={() => void del(r)} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15} /></button></Td>
                    </tr>
                  );
                })}
              </Table>
              {rows.length === 0 && <Empty text="لا توجد مكوّنات بعد" />}
              <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 p-4">
                <Field label="المكوّن" className="min-w-[200px] flex-1">
                  <Select value={ingId} onChange={(e) => setIngId(e.target.value)}>
                    <option value="">اختر...</option>
                    {ings.data?.rows.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                  </Select>
                </Field>
                <Field label={`الكمية ${selectedIng ? `(${selectedIng.unit})` : ""}`} className="w-32"><Input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
                <Button onClick={() => void add()}><Plus size={16} /> إضافة</Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
