"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, Empty, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Textarea, toast, useCafe } from "@/components/ui";
import { money, num, rapi, useApi } from "@/lib/client";
import { can } from "@/lib/plans";

type Cat = { id: string; name: string; sortOrder: number };
type Item = { id: string; name: string; price: number; categoryId: string | null; description: string | null; badge: string | null; isAvailable: boolean };
type Recipe = { menuItemId: string; ingredientId: string; quantity: number };
type Ing = { id: string; costPerUnit: number };

const EMPTY = { id: "", name: "", price: "", categoryId: "", description: "", badge: "", isAvailable: true };

export default function MenuPage() {
  const cafe = useCafe();
  const slug = cafe.slug;
  const items = useApi<{ rows: Item[] }>(`/api/c/${slug}/r/menu-items`);
  const cats = useApi<{ rows: Cat[] }>(`/api/c/${slug}/r/categories`);
  const hasInv = can(cafe.plan, "inventory");
  const recipes = useApi<{ rows: Recipe[] }>(hasInv ? `/api/c/${slug}/r/recipe-items` : null);
  const ings = useApi<{ rows: Ing[] }>(hasInv ? `/api/c/${slug}/r/ingredients` : null);

  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [catForm, setCatForm] = useState<{ id?: string; name: string } | null>(null);

  const costMap = useMemo(() => {
    const ic = new Map((ings.data?.rows ?? []).map((i) => [i.id, i.costPerUnit]));
    const m = new Map<string, number>();
    for (const r of recipes.data?.rows ?? []) m.set(r.menuItemId, (m.get(r.menuItemId) ?? 0) + r.quantity * (ic.get(r.ingredientId) ?? 0));
    return m;
  }, [recipes.data, ings.data]);

  const list = (items.data?.rows ?? []).filter((i) => filter === "all" || i.categoryId === filter);

  async function saveItem() {
    if (!form) return;
    try {
      const body = { name: form.name, price: Number(form.price), categoryId: form.categoryId || null, description: form.description, badge: form.badge, isAvailable: form.isAvailable };
      if (form.id) await rapi(slug, "menu-items").update({ id: form.id, ...body });
      else await rapi(slug, "menu-items").create(body);
      toast("تم الحفظ");
      setForm(null);
      void items.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function toggle(i: Item) {
    await rapi(slug, "menu-items").update({ id: i.id, isAvailable: !i.isAvailable }).catch(() => undefined);
    void items.reload();
  }
  async function del(i: Item) {
    if (!confirm(`حذف "${i.name}"؟`)) return;
    try {
      await rapi(slug, "menu-items").remove(i.id);
      void items.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function saveCat() {
    if (!catForm) return;
    try {
      if (catForm.id) await rapi(slug, "categories").update({ id: catForm.id, name: catForm.name });
      else await rapi(slug, "categories").create({ name: catForm.name, sortOrder: (cats.data?.rows.length ?? 0) + 1 });
      setCatForm(null);
      void cats.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function delCat(c: Cat) {
    if (!confirm(`حذف التصنيف "${c.name}"؟ ستبقى أصنافه بدون تصنيف.`)) return;
    await rapi(slug, "categories").remove(c.id).catch(() => undefined);
    if (filter === c.id) setFilter("all");
    void cats.reload();
    void items.reload();
  }

  if (items.loading || cats.loading) return <Spinner />;

  return (
    <div>
      <PageHeader title="إدارة المنيو" subtitle="الأصناف والتصنيفات والأسعار" actions={<Button onClick={() => setForm({ ...EMPTY, categoryId: cats.data?.rows[0]?.id ?? "" })}><Plus size={16} /> صنف جديد</Button>} />
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit">
          <CardHeader title="التصنيفات" actions={<Button size="sm" variant="ghost" onClick={() => setCatForm({ name: "" })}><Plus size={14} /></Button>} />
          <div className="p-2">
            {[{ id: "all", name: "الكل", sortOrder: 0 }, ...(cats.data?.rows ?? [])].map((c) => (
              <div key={c.id} className={`group flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold ${filter === c.id ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50"}`}>
                <button className="flex-1 text-right" onClick={() => setFilter(c.id)}>{c.name}</button>
                {c.id !== "all" && (
                  <span className="flex gap-1 opacity-0 group-hover:opacity-100">
                    <button onClick={() => setCatForm({ id: c.id, name: c.name })}><Pencil size={13} /></button>
                    <button onClick={() => void delCat(c)} className="text-rose-500"><Trash2 size={13} /></button>
                  </span>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <Table head={["الصنف", "التصنيف", "السعر", ...(hasInv ? ["التكلفة", "الهامش"] : []), "متاح", ""]}>
            {list.map((i) => {
              const cost = costMap.get(i.id);
              const margin = cost !== undefined && i.price > 0 ? ((i.price - cost) / i.price) * 100 : null;
              return (
                <tr key={i.id} className="hover:bg-slate-50">
                  <Td>
                    <p className="font-bold text-slate-900">{i.name} {i.badge && <Badge tone="amber">{i.badge}</Badge>}</p>
                    {i.description && <p className="max-w-xs truncate text-xs text-slate-400">{i.description}</p>}
                  </Td>
                  <Td>{cats.data?.rows.find((c) => c.id === i.categoryId)?.name ?? "—"}</Td>
                  <Td className="font-bold">{money(i.price)}</Td>
                  {hasInv && <Td>{cost !== undefined ? num(cost, 2) : <span className="text-slate-300">بدون وصفة</span>}</Td>}
                  {hasInv && <Td>{margin !== null ? <Badge tone={margin >= 60 ? "green" : margin >= 40 ? "amber" : "red"}>{num(margin, 0)}%</Badge> : "—"}</Td>}
                  <Td>
                    <button onClick={() => void toggle(i)} className={`relative h-6 w-11 rounded-full transition ${i.isAvailable ? "bg-emerald-500" : "bg-slate-300"}`}>
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${i.isAvailable ? "right-0.5" : "right-[22px]"}`} />
                    </button>
                  </Td>
                  <Td>
                    <div className="flex gap-1">
                      <button onClick={() => setForm({ id: i.id, name: i.name, price: String(i.price), categoryId: i.categoryId ?? "", description: i.description ?? "", badge: i.badge ?? "", isAvailable: i.isAvailable })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></button>
                      <button onClick={() => void del(i)} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15} /></button>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
          {list.length === 0 && <Empty text="لا توجد أصناف في هذا التصنيف" />}
        </Card>
      </div>

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "تعديل صنف" : "صنف جديد"} footer={<><Button variant="ghost" onClick={() => setForm(null)}>إلغاء</Button><Button onClick={() => void saveItem()}>حفظ</Button></>}>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="اسم الصنف"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label={`السعر (${cafe.currency})`}><Input type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
            <Field label="التصنيف">
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="">بدون تصنيف</option>
                {cats.data?.rows.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="شارة (اختياري)"><Input value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="الأكثر مبيعًا" /></Field>
            <Field label="الوصف" className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={form.isAvailable} onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })} /> متاح للطلب</label>
          </div>
        )}
      </Modal>
      <Modal open={Boolean(catForm)} onClose={() => setCatForm(null)} title="تصنيف" footer={<Button onClick={() => void saveCat()}>حفظ</Button>}>
        <Field label="اسم التصنيف"><Input value={catForm?.name ?? ""} onChange={(e) => setCatForm((c) => (c ? { ...c, name: e.target.value } : c))} autoFocus /></Field>
      </Modal>
    </div>
  );
}
