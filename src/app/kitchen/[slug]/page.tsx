"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { ChefHat, CloudOff, Volume2, VolumeX } from "lucide-react";
import { api, SOURCE_LABEL, timeOnly } from "@/lib/client";
import { cn, toast } from "@/components/ui";

type Line = { name: string; qty: number; notes?: string };
type Order = {
  id: string;
  orderNumber: number;
  source: string;
  tableNumber: string | null;
  status: string;
  paymentStatus: string;
  items: Line[];
  notes: string | null;
  createdAt: string;
};

const COLS = [
  { key: "pending", title: "جديد", head: "bg-amber-500", next: "preparing", action: "بدء التحضير" },
  { key: "preparing", title: "قيد التحضير", head: "bg-sky-500", next: "ready", action: "جاهز ✓" },
  { key: "ready", title: "جاهز للتسليم", head: "bg-emerald-500", next: "served", action: "تم التسليم" },
] as const;

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.frequency.value = f;
      g.gain.value = 0.2;
      o.start(ctx.currentTime + i * 0.2);
      o.stop(ctx.currentTime + i * 0.2 + 0.18);
    });
  } catch {
    // ignore
  }
}

export default function KitchenPage() {
  const { slug } = useParams<{ slug: string }>();
  const [orders, setOrders] = useState<Order[]>([]);
  const [name, setName] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [offline, setOffline] = useState(false);
  const [sound, setSound] = useState(true);
  const seen = useRef<Set<string> | null>(null);
  const soundRef = useRef(true);
  soundRef.current = sound;

  const load = useCallback(async () => {
    try {
      const r = await api<{ orders: Order[] }>(`/api/c/${slug}/orders?scope=active`);
      setOrders(r.orders);
      setOffline(false);
      const ids = new Set(r.orders.map((o) => o.id));
      if (seen.current) {
        const fresh = r.orders.filter((o) => o.status === "pending" && !seen.current!.has(o.id));
        if (fresh.length && soundRef.current) beep();
      }
      seen.current = ids;
    } catch {
      setOffline(true);
    }
  }, [slug]);

  useEffect(() => {
    api<{ cafe: { name: string } }>(`/api/public/${slug}`).then((r) => setName(r.cafe.name)).catch(() => undefined);
    void load();
    const a = setInterval(() => void load(), 5000);
    const b = setInterval(() => setNow(Date.now()), 1000);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [slug, load]);

  async function advance(o: Order, status: string) {
    setOrders((os) => os.map((x) => (x.id === o.id ? { ...x, status } : x)).filter((x) => x.status !== "served"));
    try {
      await api(`/api/c/${slug}/orders`, "PATCH", { id: o.id, action: "status", status });
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل التحديث", "err");
      void load();
    }
  }

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-white">
      <header className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <div className="flex items-center gap-3">
          <ChefHat className="text-indigo-400" />
          <h1 className="text-lg font-extrabold">شاشة المطبخ {name && <span className="text-sm font-semibold text-slate-400">— {name}</span>}</h1>
        </div>
        <div className="flex items-center gap-3">
          {offline && (
            <span className="flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
              <CloudOff size={13} /> انقطع الاتصال — إعادة المحاولة...
            </span>
          )}
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{orders.length} طلب نشط</span>
          <button onClick={() => setSound((s) => !s)} className="rounded-lg bg-white/10 p-2 hover:bg-white/20" title="التنبيه الصوتي">
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 gap-4 p-4 md:grid-cols-3">
        {COLS.map((col) => {
          const list = orders.filter((o) => o.status === col.key);
          return (
            <section key={col.key} className="flex min-h-0 flex-col rounded-2xl bg-slate-900">
              <div className={cn("flex items-center justify-between rounded-t-2xl px-4 py-3 text-sm font-extrabold", col.head)}>
                {col.title}
                <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-xs">{list.length}</span>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {list.length === 0 && <p className="py-12 text-center text-sm text-slate-600">لا توجد طلبات</p>}
                {list.map((o) => {
                  const mins = Math.max(0, Math.floor((now - new Date(o.createdAt).getTime()) / 60000));
                  const secs = Math.max(0, Math.floor((now - new Date(o.createdAt).getTime()) / 1000)) % 60;
                  const late = col.key !== "ready" && mins >= 10;
                  const warn = col.key !== "ready" && mins >= 5 && !late;
                  return (
                    <div key={o.id} className={cn("rounded-xl border-2 bg-slate-800 p-4", late ? "border-rose-500" : warn ? "border-amber-500" : "border-transparent")}>
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-2xl font-extrabold">#{o.orderNumber}</p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {o.tableNumber ? `طاولة ${o.tableNumber}` : "تيك أواي"} • {SOURCE_LABEL[o.source] ?? o.source} • {timeOnly(o.createdAt)}
                          </p>
                        </div>
                        <span className={cn("rounded-lg px-2.5 py-1 font-mono text-sm font-bold", late ? "bg-rose-500 text-white" : warn ? "bg-amber-500 text-slate-900" : "bg-white/10 text-slate-200")}>
                          {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
                        </span>
                      </div>
                      <ul className="mt-3 space-y-1.5">
                        {o.items.map((l, i) => (
                          <li key={i}>
                            <p className="flex items-baseline gap-2 text-base font-bold">
                              <span className="grid h-7 min-w-7 place-items-center rounded-lg bg-indigo-500 px-1 text-sm">{l.qty}</span>
                              {l.name}
                            </p>
                            {l.notes && <p className="mr-9 text-xs font-semibold text-amber-300">↳ {l.notes}</p>}
                          </li>
                        ))}
                      </ul>
                      {o.notes && <p className="mt-2 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200">📝 {o.notes}</p>}
                      <button onClick={() => void advance(o, col.next)} className={cn("mt-3 w-full rounded-lg py-2.5 text-sm font-extrabold transition active:scale-[0.98]", col.head)}>
                        {col.action}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
