"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Coffee, Minus, Plus, ShoppingBag, Utensils } from "lucide-react";
import { Button, Field, Input, Modal, Textarea, cn, toast } from "@/components/ui";
import { api, money, STATUS_LABEL, uid } from "@/lib/client";

type Cafe = { name: string; currency: string; phone: string | null; address: string | null; status: string };
type Cat = { id: string; name: string };
type Item = { id: string; name: string; price: number; description: string | null; badge: string | null; categoryId: string | null; isAvailable: boolean };
type Data = { cafe: Cafe; categories: Cat[]; items: Item[]; table: { tableNumber: string } | null; canOrder: boolean };
type Placed = { id: string; orderNumber: number; total: number };

export default function MenuClient({ slug, token }: { slug: string; token: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [active, setActive] = useState<string>("");
  const [sheet, setSheet] = useState(false);
  const [notes, setNotes] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [status, setStatus] = useState<string>("pending");
  const orderKey = `eyad:${slug}:qr-order`;

  useEffect(() => {
    api<Data>(`/api/public/${slug}?t=${encodeURIComponent(token)}`)
      .then((d) => {
        setData(d);
        setActive(d.categories[0]?.id ?? "");
      })
      .catch((e: Error) => setError(e.message));
    try {
      const saved = localStorage.getItem(orderKey);
      if (saved) setPlaced(JSON.parse(saved) as Placed);
    } catch {
      // ignore
    }
  }, [slug, token, orderKey]);

  // متابعة حالة الطلب
  useEffect(() => {
    if (!placed) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await api<{ order: { status: string } | null }>(`/api/public/${slug}?orderId=${placed.id}`);
        if (stop) return;
        if (!r.order || ["served", "cancelled"].includes(r.order.status)) {
          setStatus(r.order?.status ?? "served");
          localStorage.removeItem(orderKey);
          return;
        }
        setStatus(r.order.status);
      } catch {
        // ignore
      }
    };
    void tick();
    const t = setInterval(() => void tick(), 6000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [placed, slug, orderKey]);

  const items = data?.items ?? [];
  const lines = useMemo(() => items.filter((i) => cart[i.id] > 0).map((i) => ({ ...i, qty: cart[i.id] })), [items, cart]);
  const total = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const count = lines.reduce((a, l) => a + l.qty, 0);

  const setQty = (id: string, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + d) }));

  async function submit() {
    if (!lines.length) return;
    setBusy(true);
    try {
      const r = await api<Placed>(`/api/public/${slug}`, "POST", {
        token,
        clientId: uid(),
        customerName: name,
        customerPhone: phone,
        notes,
        items: lines.map((l) => ({ menuItemId: l.id, qty: l.qty })),
      });
      localStorage.setItem(orderKey, JSON.stringify(r));
      setPlaced(r);
      setStatus("pending");
      setCart({});
      setSheet(false);
      setNotes("");
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر إرسال الطلب", "err");
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return <main className="grid min-h-screen place-items-center p-6 text-center text-slate-500">{error}</main>;
  }
  if (!data) {
    return <main className="grid min-h-screen place-items-center text-slate-400">جاري تحميل المنيو...</main>;
  }
  const { cafe, categories, canOrder, table } = data;

  const steps = ["pending", "preparing", "ready"];
  const stepIdx = Math.max(0, steps.indexOf(status));

  return (
    <div className="min-h-screen bg-stone-50 pb-28">
      <header className="relative overflow-hidden bg-gradient-to-br from-stone-900 via-stone-800 to-indigo-950 px-5 pb-8 pt-10 text-white">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15"><Coffee size={26} /></div>
            <div>
              <h1 className="text-2xl font-extrabold">{cafe.name}</h1>
              {cafe.address && <p className="text-xs text-stone-300">{cafe.address}</p>}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {table ? (
              <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/25 px-3.5 py-1.5 text-xs font-bold text-emerald-200"><Utensils size={13} /> طاولة {table.tableNumber} — اطلب مباشرة</span>
            ) : (
              <span className="rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-stone-200">{canOrder ? "" : "المنيو للاطلاع — امسح كود الطاولة للطلب"}</span>
            )}
            {cafe.phone && <span className="rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold" dir="ltr">{cafe.phone}</span>}
          </div>
        </div>
      </header>

      {placed && (
        <div className="mx-auto -mt-4 max-w-2xl px-4">
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-lg">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="text-emerald-500" size={30} />
              <div>
                <p className="font-extrabold text-slate-900">تم استلام طلبك #{placed.orderNumber}</p>
                <p className="text-xs text-slate-500">الحالة: <b>{STATUS_LABEL[status] ?? status}</b> • الدفع عند الكاشير</p>
              </div>
            </div>
            {status !== "cancelled" && status !== "served" && (
              <div className="mt-4 flex gap-1.5">
                {steps.map((s, i) => (
                  <div key={s} className="flex-1">
                    <div className={cn("h-1.5 rounded-full", i <= stepIdx ? "bg-emerald-500" : "bg-slate-200")} />
                    <p className={cn("mt-1 text-center text-[10px] font-bold", i <= stepIdx ? "text-emerald-700" : "text-slate-400")}>{STATUS_LABEL[s]}</p>
                  </div>
                ))}
              </div>
            )}
            {(status === "served" || status === "cancelled") && (
              <button onClick={() => { setPlaced(null); localStorage.removeItem(orderKey); }} className="mt-3 text-xs font-bold text-indigo-600">{status === "served" ? "بالهناء والشفاء! اطلب مجددًا" : "تم إلغاء الطلب — اطلب مجددًا"}</button>
            )}
          </div>
        </div>
      )}

      <nav className="sticky top-0 z-10 mt-4 border-b border-stone-200 bg-stone-50/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl gap-2 overflow-x-auto px-4 py-3">
          {categories.map((c) => (
            <a
              key={c.id}
              href={`#cat-${c.id}`}
              onClick={() => setActive(c.id)}
              className={cn("shrink-0 rounded-full px-4 py-2 text-xs font-bold transition", active === c.id ? "bg-stone-900 text-white" : "bg-white text-stone-600 shadow-sm")}
            >
              {c.name}
            </a>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-2xl space-y-8 px-4 py-5">
        {[...categories, { id: "none", name: "أخرى" }].map((c) => {
          const list = items.filter((i) => (c.id === "none" ? !i.categoryId || !categories.some((x) => x.id === i.categoryId) : i.categoryId === c.id));
          if (!list.length) return null;
          return (
            <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-20">
              <h2 className="mb-3 text-lg font-extrabold text-stone-900">{c.name}</h2>
              <div className="space-y-3">
                {list.map((it) => (
                  <div key={it.id} className={cn("flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm", !it.isAvailable && "opacity-50")}>
                    <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100 text-2xl">☕</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate font-bold text-stone-900">{it.name}</h3>
                        {it.badge && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{it.badge}</span>}
                      </div>
                      {it.description && <p className="mt-0.5 line-clamp-2 text-xs text-stone-500">{it.description}</p>}
                      <p className="mt-1.5 font-extrabold text-indigo-600">{money(it.price)} <span className="text-xs font-semibold text-stone-400">{cafe.currency}</span></p>
                    </div>
                    {canOrder && it.isAvailable && (
                      cart[it.id] > 0 ? (
                        <div className="flex items-center gap-2">
                          <button onClick={() => setQty(it.id, -1)} className="grid h-8 w-8 place-items-center rounded-full bg-stone-100"><Minus size={15} /></button>
                          <b className="w-5 text-center">{cart[it.id]}</b>
                          <button onClick={() => setQty(it.id, 1)} className="grid h-8 w-8 place-items-center rounded-full bg-indigo-600 text-white"><Plus size={15} /></button>
                        </div>
                      ) : (
                        <button onClick={() => setQty(it.id, 1)} className="grid h-9 w-9 place-items-center rounded-full bg-indigo-600 text-white shadow hover:bg-indigo-700"><Plus size={18} /></button>
                      )
                    )}
                    {!it.isAvailable && <span className="text-xs font-bold text-rose-500">غير متاح</span>}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
        {items.length === 0 && <p className="py-20 text-center text-stone-400">المنيو قيد الإعداد.</p>}
      </main>

      {canOrder && count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 p-4">
          <button onClick={() => setSheet(true)} className="mx-auto flex w-full max-w-2xl items-center justify-between rounded-2xl bg-indigo-600 px-5 py-4 text-white shadow-2xl shadow-indigo-900/30">
            <span className="flex items-center gap-2 font-bold"><ShoppingBag size={20} /> عرض السلة ({count})</span>
            <span className="font-extrabold">{money(total)} {cafe.currency}</span>
          </button>
        </div>
      )}

      <Modal open={sheet} onClose={() => setSheet(false)} title={`طلبك — طاولة ${table?.tableNumber ?? ""}`} footer={<Button size="lg" className="w-full" disabled={busy || !lines.length} onClick={() => void submit()}>{busy ? "جاري الإرسال..." : `إرسال الطلب • ${money(total)} ${cafe.currency}`}</Button>}>
        <div className="space-y-3">
          {lines.map((l) => (
            <div key={l.id} className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-slate-800">{l.name}</p>
                <p className="text-xs text-slate-500">{money(l.price)} × {l.qty}</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setQty(l.id, -1)} className="grid h-7 w-7 place-items-center rounded-full bg-slate-100"><Minus size={14} /></button>
                <b className="w-5 text-center text-sm">{l.qty}</b>
                <button onClick={() => setQty(l.id, 1)} className="grid h-7 w-7 place-items-center rounded-full bg-indigo-600 text-white"><Plus size={14} /></button>
              </div>
            </div>
          ))}
          <Field label="ملاحظات على الطلب"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="مثال: بدون سكر" /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="الاسم (اختياري)"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="الهاتف (اختياري)"><Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr" className="text-left" /></Field>
          </div>
          <p className="text-xs text-slate-400">سيتم الدفع عند الكاشير بعد استلام الطلب.</p>
        </div>
      </Modal>
    </div>
  );
}
