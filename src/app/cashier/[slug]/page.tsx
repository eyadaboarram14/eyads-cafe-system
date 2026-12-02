"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Banknote,
  Bell,
  ChefHat,
  Clock,
  CloudOff,
  CreditCard,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Wallet,
  Wifi,
  X,
} from "lucide-react";
import { Badge, Button, Field, Input, Modal, Select, Tabs, cn, toast } from "@/components/ui";
import { ApiError, api, dateTime, money, PAY_LABEL, SOURCE_LABEL, STATUS_LABEL, timeOnly, uid } from "@/lib/client";
import { can } from "@/lib/plans";
import { printOrderReceipt, printShiftReport, type ReceiptCafe } from "@/lib/print";

// ---------- الأنواع ----------
type CafeInfo = ReceiptCafe & {
  id: string;
  slug: string;
  plan: string;
  taxRate: number;
  earnEvery: number;
  pointValue: number;
  minRedeemPoints: number;
};
type Cat = { id: string; name: string };
type Item = { id: string; name: string; price: number; categoryId: string | null; isAvailable: boolean; badge: string | null };
type Customer = { id: string; name: string; phone: string; points: number; credit: number; tier: string };
type TableRow = { id: string; tableNumber: string };
type Line = { menuItemId: string; name: string; price: number; qty: number; cost?: number; notes?: string };
type ServerOrder = {
  id: string;
  orderNumber: number;
  clientId: string;
  source: string;
  tableNumber: string | null;
  customerId: string | null;
  customerName: string | null;
  items: Line[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: string | null;
  paymentStatus: string;
  status: string;
  pointsEarned: number;
  createdAt: string;
  notes: string | null;
  cashierName: string | null;
};
type CartLine = { menuItemId: string; name: string; price: number; qty: number; notes: string };
type LocalShift = { clientId: string; cashierName: string; openingCash: number; openedAt: string; cash: number; card: number; credit: number; count: number };
type QOp = {
  id: string;
  kind: "order" | "shift_open" | "shift_close" | "pay";
  payload: Record<string, unknown>;
  error?: string;
  view?: { tempNumber: string; createdAt: string; items: Line[]; total: number; method: string | null; table: string | null };
};
type ShiftRow = {
  cashierName: string;
  openedAt: string;
  closedAt: string;
  openingCash: number;
  cashSales: number;
  cardSales: number;
  creditSales: number;
  ordersCount: number;
  expectedCash: number;
  closingCash: number;
  notes: string | null;
};
type PayResult = {
  method: "cash" | "card" | "credit" | null;
  discount: number;
  redeemPoints: number;
  customer: Customer | null;
  received: number;
  total: number;
  subtotal: number;
  tax: number;
  discountTotal: number;
};

const QUICK_NOTES = ["إكسترا شوت", "دبل شوت", "بدون سكر", "سكر خفيف", "حليب شوفان", "بدون ثلج", "حجم كبير", "تيك أواي"];

function load<T>(k: string, d: T): T {
  try {
    const r = localStorage.getItem(k);
    return r ? (JSON.parse(r) as T) : d;
  } catch {
    return d;
  }
}
function save(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // ignore
  }
}
function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.value = 0.15;
    o.start();
    o.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore
  }
}
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export default function CashierPage() {
  const { slug } = useParams<{ slug: string }>();
  const key = useCallback((n: string) => `eyad:${slug}:${n}`, [slug]);

  const [ready, setReady] = useState(false);
  const [cafe, setCafe] = useState<CafeInfo | null>(null);
  const [cats, setCats] = useState<Cat[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<ServerOrder[]>([]);
  const [queue, setQueue] = useState<QOp[]>([]);
  const [failed, setFailed] = useState<QOp[]>([]);
  const [shift, setShift] = useState<LocalShift | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const [cat, setCat] = useState("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [noteOpen, setNoteOpen] = useState<number | null>(null);
  const [table, setTable] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

  const [payOpen, setPayOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<ServerOrder | null>(null);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [closedShift, setClosedShift] = useState<ShiftRow | null>(null);

  const flushing = useRef(false);
  const seen = useRef<Set<string>>(new Set());
  const firstOrders = useRef(true);

  const allowOffline = cafe ? can(cafe.plan, "offline") : true;
  const hasLoyalty = cafe ? can(cafe.plan, "loyalty") : false;

  // ---------- تحميل أولي من التخزين المحلي ثم من الشبكة ----------
  useEffect(() => {
    setCafe(load<CafeInfo | null>(key("cafe"), null));
    setCats(load(key("cats"), []));
    setItems(load(key("items"), []));
    setTables(load(key("tables"), []));
    setCustomers(load(key("customers"), []));
    setOrders(load(key("orders"), []));
    setQueue(load(key("queue"), []));
    setFailed(load(key("failed"), []));
    setShift(load(key("shift"), null));
    setOnline(navigator.onLine);
    setReady(true);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, [key]);

  const refreshOrders = useCallback(async () => {
    try {
      const r = await api<{ orders: ServerOrder[] }>(`/api/c/${slug}/orders?scope=today`);
      setOrders(r.orders);
      save(key("orders"), r.orders);
      const fresh = r.orders.filter((o) => o.source === "qr" && o.paymentStatus === "unpaid" && o.status !== "cancelled");
      if (!firstOrders.current && fresh.some((o) => !seen.current.has(o.id))) {
        beep();
        toast("🔔 طلب جديد من طاولة!");
      }
      fresh.forEach((o) => seen.current.add(o.id));
      firstOrders.current = false;
      setAlertCount(fresh.length);
      setOnline(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setOnline(false);
    }
  }, [slug, key]);

  const refreshAll = useCallback(async () => {
    try {
      const pub = await api<{ cafe: CafeInfo; categories: Cat[]; items: Item[] }>(`/api/public/${slug}`);
      setCafe(pub.cafe);
      setCats(pub.categories);
      setItems(pub.items);
      save(key("cafe"), pub.cafe);
      save(key("cats"), pub.categories);
      save(key("items"), pub.items);
      setOnline(true);
      setBootError(null);
      api<{ rows: TableRow[] }>(`/api/c/${slug}/r/tables`)
        .then((r) => {
          setTables(r.rows);
          save(key("tables"), r.rows);
        })
        .catch(() => undefined);
      if (can(pub.cafe.plan, "loyalty")) {
        api<{ rows: Customer[] }>(`/api/c/${slug}/r/customers`)
          .then((r) => {
            // لا نكتب فوق تغييرات محلية لم تُرسل بعد
            if (load<QOp[]>(key("queue"), []).length === 0) {
              setCustomers(r.rows);
              save(key("customers"), r.rows);
            }
          })
          .catch(() => undefined);
      }
      await refreshOrders();
      // استكمال وردية مفتوحة من جهاز آخر
      if (!load<LocalShift | null>(key("shift"), null)) {
        api<{ shift: { clientId: string; cashierName: string; openingCash: number; openedAt: string } | null }>(`/api/c/${slug}/sync`)
          .then((r) => {
            if (r.shift) {
              const s: LocalShift = { ...r.shift, cash: 0, card: 0, credit: 0, count: 0 };
              setShift(s);
              save(key("shift"), s);
            }
          })
          .catch(() => undefined);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setOnline(false);
      else if (e instanceof ApiError) setBootError(e.message);
    }
  }, [slug, key, refreshOrders]);

  // ---------- مزامنة الطابور ----------
  const flush = useCallback(async (): Promise<Record<string, unknown>> => {
    const out: Record<string, unknown> = {};
    if (flushing.current) return out;
    const q = load<QOp[]>(key("queue"), []);
    if (!q.length) return out;
    flushing.current = true;
    setSyncing(true);
    try {
      const sh = load<LocalShift | null>(key("shift"), null);
      const res = await api<{ results: { id: string; ok: boolean; data?: unknown; error?: string; retry?: boolean }[] }>(
        `/api/c/${slug}/sync`,
        "POST",
        { ops: q.map(({ id, kind, payload }) => ({ id, kind, payload })), cashierName: sh?.cashierName }
      );
      const newFailed: QOp[] = [];
      const remaining = q.filter((op) => {
        const r = res.results.find((x) => x.id === op.id);
        if (!r) return true;
        if (r.ok) {
          const d = r.data as { order?: unknown } | undefined;
          out[op.id] = op.kind === "order" || op.kind === "pay" ? (d && "order" in d ? d.order : d) : r.data;
          return false;
        }
        if (r.retry) return true;
        newFailed.push({ ...op, error: r.error });
        return false;
      });
      save(key("queue"), remaining);
      setQueue(remaining);
      if (newFailed.length) {
        const f = [...load<QOp[]>(key("failed"), []), ...newFailed];
        save(key("failed"), f);
        setFailed(f);
        toast(`تعذر قبول ${newFailed.length} عملية: ${newFailed[0].error}`, "err");
      }
      setOnline(true);
      void refreshOrders();
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setOnline(false);
      else if (e instanceof ApiError && e.status === 401) toast("انتهت الجلسة، أعد تسجيل الدخول", "err");
    } finally {
      flushing.current = false;
      setSyncing(false);
    }
    return out;
  }, [slug, key, refreshOrders]);

  useEffect(() => {
    if (!ready) return;
    void refreshAll().then(() => flush());
    const onOnline = () => {
      setOnline(true);
      void flush().then(() => refreshAll());
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const t = setInterval(() => {
      if (document.hidden) return;
      void flush().then(() => refreshOrders());
    }, 8000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(t);
    };
  }, [ready, refreshAll, flush, refreshOrders]);

  function enqueue(op: QOp) {
    const q = [...load<QOp[]>(key("queue"), []), op];
    save(key("queue"), q);
    setQueue(q);
  }

  // ---------- السلة ----------
  const subtotal = useMemo(() => r2(cart.reduce((a, l) => a + l.price * l.qty, 0)), [cart]);
  const visibleItems = useMemo(
    () =>
      items.filter(
        (i) => (cat === "all" || i.categoryId === cat) && (!search.trim() || i.name.includes(search.trim()))
      ),
    [items, cat, search]
  );

  function addItem(it: Item) {
    setCart((c) => {
      const idx = c.findIndex((l) => l.menuItemId === it.id && !l.notes);
      if (idx >= 0) return c.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      return [...c, { menuItemId: it.id, name: it.name, price: it.price, qty: 1, notes: "" }];
    });
  }
  const changeQty = (i: number, d: number) =>
    setCart((c) => c.map((l, idx) => (idx === i ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0));
  function toggleNote(i: number, tag: string) {
    setCart((c) =>
      c.map((l, idx) => {
        if (idx !== i) return l;
        const parts = l.notes.split("،").map((p) => p.trim()).filter(Boolean);
        const next = parts.includes(tag) ? parts.filter((p) => p !== tag) : [...parts, tag];
        return { ...l, notes: next.join("، ") };
      })
    );
  }

  function nextTemp(): string {
    const n = load<number>(key("tempSeq"), 0) + 1;
    save(key("tempSeq"), n);
    return `T${n}`;
  }

  function bumpShift(method: string | null, total: number) {
    if (!method) return;
    setShift((s) => {
      if (!s) return s;
      const n: LocalShift = {
        ...s,
        count: s.count + 1,
        cash: s.cash + (method === "cash" ? total : 0),
        card: s.card + (method === "card" ? total : 0),
        credit: s.credit + (method === "credit" ? total : 0),
      };
      save(key("shift"), n);
      return n;
    });
  }

  function patchCustomerLocal(p: PayResult) {
    if (!p.customer || !p.method) return;
    const earned = cafe && cafe.earnEvery > 0 ? Math.floor(p.total / cafe.earnEvery) : 0;
    setCustomers((cs) => {
      const n = cs.map((c) =>
        c.id === p.customer!.id
          ? { ...c, points: c.points - p.redeemPoints + earned, credit: p.method === "credit" ? r2(c.credit - p.total) : c.credit }
          : c
      );
      save(key("customers"), n);
      return n;
    });
  }

  async function completeSale(p: PayResult, autoPrint: boolean) {
    if (!shift || !cafe) return;
    if (!navigator.onLine && !allowOffline) {
      toast("لا يوجد اتصال. العمل أوفلاين غير متاح في باقتك.", "err");
      return;
    }
    const clientId = uid();
    const tempNumber = nextTemp();
    const createdAt = new Date().toISOString();
    const lines = cart.map((l) => ({ menuItemId: l.menuItemId, qty: l.qty, notes: l.notes || undefined }));
    enqueue({
      id: clientId,
      kind: "order",
      payload: {
        clientId,
        tempNumber,
        shiftClientId: shift.clientId,
        tableNumber: table || null,
        customerId: p.customer?.id ?? null,
        items: lines,
        discount: p.discount,
        paymentMethod: p.method,
        redeemPoints: p.redeemPoints,
        notes: orderNotes || null,
        createdAt,
      },
      view: {
        tempNumber,
        createdAt,
        items: cart.map((l) => ({ menuItemId: l.menuItemId, name: l.name, price: l.price, qty: l.qty, notes: l.notes })),
        total: p.total,
        method: p.method,
        table: table || null,
      },
    });
    bumpShift(p.method, p.total);
    patchCustomerLocal(p);
    const printLines = cart.map((l) => ({ name: l.name, qty: l.qty, price: l.price, notes: l.notes }));
    setCart([]);
    setTable("");
    setOrderNotes("");
    setNoteOpen(null);
    setPayOpen(false);

    const out = await flush();
    const real = out[clientId] as ServerOrder | undefined;
    toast(real ? `تم تسجيل الطلب #${real.orderNumber}` : `تم الحفظ محليًا (${tempNumber}) وسيُرسل تلقائيًا`);
    if (autoPrint) {
      printOrderReceipt(cafe, {
        number: real ? real.orderNumber : tempNumber,
        provisional: !real,
        createdAt,
        table: table || null,
        cashier: shift.cashierName,
        items: printLines,
        subtotal: p.subtotal,
        discount: p.discountTotal,
        tax: p.tax,
        total: p.total,
        paymentMethod: p.method,
        paid: Boolean(p.method),
        received: p.method === "cash" ? p.received : undefined,
        customer: p.customer ? { name: p.customer.name, points: Math.max(0, p.customer.points - p.redeemPoints + (cafe.earnEvery > 0 ? Math.floor(p.total / cafe.earnEvery) : 0)) } : null,
        pointsEarned: p.customer && p.method && cafe.earnEvery > 0 ? Math.floor(p.total / cafe.earnEvery) : 0,
      });
    }
  }

  async function payExisting(o: ServerOrder, p: PayResult, autoPrint: boolean) {
    if (!shift || !cafe || !p.method) return;
    const opId = uid();
    enqueue({
      id: opId,
      kind: "pay",
      payload: {
        orderId: o.id,
        paymentMethod: p.method,
        customerId: p.customer?.id ?? null,
        discount: p.discount,
        redeemPoints: p.redeemPoints,
        shiftClientId: shift.clientId,
      },
    });
    bumpShift(p.method, p.total);
    patchCustomerLocal(p);
    setPayOpen(false);
    setPayTarget(null);
    const out = await flush();
    const real = out[opId] as ServerOrder | undefined;
    toast(real ? `تم تحصيل الطلب #${o.orderNumber}` : "تم الحفظ وسيُرسل عند عودة الاتصال");
    if (autoPrint) {
      printOrderReceipt(cafe, {
        number: o.orderNumber,
        createdAt: o.createdAt,
        table: o.tableNumber,
        cashier: shift.cashierName,
        items: o.items.map((l) => ({ name: l.name, qty: l.qty, price: l.price, notes: l.notes })),
        subtotal: p.subtotal,
        discount: p.discountTotal,
        tax: p.tax,
        total: p.total,
        paymentMethod: p.method,
        paid: true,
        received: p.method === "cash" ? p.received : undefined,
        customer: p.customer ? { name: p.customer.name } : null,
      });
    }
  }

  async function orderAction(id: string, body: Record<string, unknown>, okMsg: string) {
    try {
      await api(`/api/c/${slug}/orders`, "PATCH", { id, ...body });
      toast(okMsg);
      await refreshOrders();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل التنفيذ", "err");
    }
  }

  function printServerOrder(o: ServerOrder) {
    if (!cafe) return;
    printOrderReceipt(cafe, {
      number: o.orderNumber,
      createdAt: o.createdAt,
      table: o.tableNumber,
      cashier: o.cashierName,
      items: o.items.map((l) => ({ name: l.name, qty: l.qty, price: l.price, notes: l.notes })),
      subtotal: o.subtotal,
      discount: o.discount,
      tax: o.tax,
      total: o.total,
      paymentMethod: o.paymentMethod,
      paid: o.paymentStatus === "paid",
      customer: o.customerName ? { name: o.customerName } : null,
      pointsEarned: o.pointsEarned,
    });
  }

  // ---------- الوردية ----------
  function openShift(name: string, opening: number) {
    const clientId = uid();
    const s: LocalShift = { clientId, cashierName: name, openingCash: opening, openedAt: new Date().toISOString(), cash: 0, card: 0, credit: 0, count: 0 };
    setShift(s);
    save(key("shift"), s);
    save(key("cashierName"), name);
    enqueue({
      id: `shift-open-${clientId}`,
      kind: "shift_open",
      payload: { clientId, cashierName: name, openingCash: opening, openedAt: s.openedAt },
    });
    void flush();
  }

  async function closeShift(counted: number, notes: string) {
    if (!shift || !cafe) return;
    const opId = `shift-close-${shift.clientId}`;
    const closedAt = new Date().toISOString();
    enqueue({ id: opId, kind: "shift_close", payload: { clientId: shift.clientId, closingCash: counted, notes, closedAt } });
    const out = await flush();
    const server = out[opId] as ShiftRow | undefined;
    const local: ShiftRow = {
      cashierName: shift.cashierName,
      openedAt: shift.openedAt,
      closedAt,
      openingCash: shift.openingCash,
      cashSales: shift.cash,
      cardSales: shift.card,
      creditSales: shift.credit,
      ordersCount: shift.count,
      expectedCash: r2(shift.openingCash + shift.cash),
      closingCash: counted,
      notes,
    };
    const result = server ?? local;
    setClosedShift(result);
    printShiftReport(cafe, result);
    setShift(null);
    localStorage.removeItem(key("shift"));
    setCloseOpen(false);
    if (!server) toast("تم إغلاق الوردية محليًا وسيتم إرسالها عند عودة الاتصال");
  }

  async function logout() {
    try {
      await api("/api/auth", "DELETE");
      if ("caches" in window) (await caches.keys()).forEach((k) => void caches.delete(k));
      window.location.reload();
    } catch {
      toast("تسجيل الخروج يتطلب اتصالًا بالإنترنت", "err");
    }
  }

  // ---------- العرض ----------
  if (!ready || !cafe) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 p-6 text-center text-white">
        <div>
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-700 border-t-indigo-400" />
          <p className="text-sm text-slate-300">{bootError ?? (online ? "جاري تحميل الكاشير..." : "لا يوجد اتصال ولا توجد نسخة محفوظة على هذا الجهاز. افتح الكاشير مرة واحدة أونلاين أولًا.")}</p>
        </div>
      </main>
    );
  }

  const queued = queue.filter((q) => q.kind === "order" || q.kind === "pay").length;
  const unpaidCount = orders.filter((o) => o.paymentStatus === "unpaid" && o.status !== "cancelled").length;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100 print:hidden">
      {/* الشريط العلوي */}
      <header className="flex flex-wrap items-center gap-2 bg-slate-900 px-4 py-2.5 text-white">
        <div className="ml-3 flex items-center gap-2">
          <CreditCard size={20} className="text-indigo-400" />
          <span className="text-sm font-extrabold">{cafe.name}</span>
        </div>
        <span className={cn("flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold", online ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300")}>
          {online ? <Wifi size={13} /> : <CloudOff size={13} />}
          {online ? "متصل" : "أوفلاين — البيع مستمر"}
        </span>
        {queued > 0 && (
          <button onClick={() => void flush()} className="flex items-center gap-1.5 rounded-full bg-indigo-500/25 px-3 py-1 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/40">
            <RefreshCw size={12} className={syncing ? "animate-spin" : ""} /> {queued} بانتظار الإرسال
          </button>
        )}
        {failed.length > 0 && (
          <button
            onClick={() => {
              setFailed([]);
              save(key("failed"), []);
            }}
            className="rounded-full bg-rose-500/25 px-3 py-1 text-[11px] font-bold text-rose-200"
            title={failed.map((f) => f.error).join(" | ")}
          >
            {failed.length} عملية مرفوضة (إخفاء)
          </button>
        )}
        {shift && (
          <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-slate-200">
            <Clock size={12} /> {shift.cashierName} • منذ {timeOnly(shift.openedAt)}
          </span>
        )}

        <div className="mr-auto flex flex-wrap items-center gap-2">
          <button onClick={() => setOrdersOpen(true)} className="relative flex items-center gap-2 rounded-lg bg-white/10 px-3.5 py-2 text-xs font-bold hover:bg-white/20">
            <ListOrdered size={16} /> الطلبات
            {(alertCount > 0 || unpaidCount > 0) && (
              <span className="pulse-ring absolute -left-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px]">{unpaidCount || alertCount}</span>
            )}
          </button>
          {can(cafe.plan, "kds") && (
            <a href={`/kitchen/${slug}`} target="_blank" className="flex items-center gap-2 rounded-lg bg-white/10 px-3.5 py-2 text-xs font-bold hover:bg-white/20">
              <ChefHat size={16} /> المطبخ
            </a>
          )}
          {shift && (
            <button onClick={() => setCloseOpen(true)} className="flex items-center gap-2 rounded-lg bg-rose-500/90 px-3.5 py-2 text-xs font-bold hover:bg-rose-500">
              <Wallet size={16} /> إغلاق الوردية
            </button>
          )}
          <Link href={`/owner/${slug}`} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20" title="لوحة المالك">
            <LayoutDashboard size={16} />
          </Link>
          <button onClick={() => void logout()} className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20" title="تسجيل الخروج">
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* المحتوى */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* المنتجات */}
        <section className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث عن صنف..." className="pr-9" />
            </div>
            <div className="flex flex-1 gap-2 overflow-x-auto">
              {[{ id: "all", name: "الكل" }, ...cats].map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCat(c.id)}
                  className={cn("shrink-0 rounded-full px-4 py-2 text-xs font-bold transition", cat === c.id ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {visibleItems.map((it) => (
              <button
                key={it.id}
                disabled={!it.isAvailable || !shift}
                onClick={() => addItem(it)}
                className="group relative flex min-h-[104px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-right shadow-sm transition hover:border-indigo-400 hover:shadow-md active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {it.badge && <span className="absolute left-2.5 top-2.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{it.badge}</span>}
                <span className="text-sm font-bold leading-snug text-slate-800">{it.name}</span>
                <span className="mt-2 flex items-center justify-between">
                  <span className="text-base font-extrabold text-indigo-600">
                    {money(it.price)} <span className="text-[10px] font-semibold text-slate-400">{cafe.currency}</span>
                  </span>
                  {!it.isAvailable ? (
                    <span className="text-[10px] font-bold text-rose-500">نفد</span>
                  ) : (
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white">
                      <Plus size={15} />
                    </span>
                  )}
                </span>
              </button>
            ))}
            {visibleItems.length === 0 && <p className="col-span-full py-16 text-center text-sm text-slate-400">لا توجد أصناف مطابقة</p>}
          </div>
        </section>

        {/* السلة */}
        <aside className="flex max-h-[55vh] min-h-0 w-full flex-col border-slate-200 bg-white lg:max-h-none lg:w-[400px] lg:border-r">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-extrabold text-slate-900">الطلب الحالي</h2>
            {cart.length > 0 && (
              <button onClick={() => setCart([])} className="flex items-center gap-1 text-xs font-semibold text-rose-500 hover:underline">
                <Trash2 size={13} /> مسح
              </button>
            )}
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {cart.length === 0 && <p className="py-14 text-center text-sm text-slate-400">اختر أصنافًا من القائمة</p>}
            {cart.map((l, i) => (
              <div key={`${l.menuItemId}-${i}`} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-800">{l.name}</p>
                    <p className="text-xs text-slate-500">{money(l.price)} × {l.qty} = <b className="text-slate-800">{money(l.price * l.qty)}</b></p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => changeQty(i, -1)} className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 hover:bg-slate-200"><Minus size={14} /></button>
                    <span className="w-6 text-center text-sm font-bold">{l.qty}</span>
                    <button onClick={() => changeQty(i, 1)} className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"><Plus size={14} /></button>
                  </div>
                </div>
                <button onClick={() => setNoteOpen(noteOpen === i ? null : i)} className="mt-1.5 text-[11px] font-semibold text-indigo-600 hover:underline">
                  {l.notes ? `📝 ${l.notes}` : "+ ملاحظة"}
                </button>
                {noteOpen === i && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_NOTES.map((t) => (
                      <button key={t} onClick={() => toggleNote(i, t)} className={cn("rounded-full border px-2.5 py-1 text-[11px] font-semibold", l.notes.includes(t) ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 text-slate-600")}>
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="space-y-3 border-t border-slate-100 p-4">
            <div className="grid grid-cols-2 gap-2">
              <Select value={table} onChange={(e) => setTable(e.target.value)}>
                <option value="">تيك أواي</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.tableNumber}>طاولة {t.tableNumber}</option>
                ))}
              </Select>
              <Input value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} placeholder="ملاحظة على الطلب" />
            </div>
            <div className="flex items-center justify-between text-base font-extrabold text-slate-900">
              <span>الإجمالي</span>
              <span>{money(subtotal)} {cafe.currency}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Button size="lg" className="col-span-2" disabled={!cart.length || !shift} onClick={() => { setPayTarget(null); setPayOpen(true); }}>
                <Banknote size={18} /> دفع
              </Button>
              <Button size="lg" variant="secondary" disabled={!cart.length || !shift} onClick={() => void completeSale({ method: null, discount: 0, redeemPoints: 0, customer: null, received: 0, total: r2(subtotal + (subtotal * cafe.taxRate) / 100), subtotal, tax: r2((subtotal * cafe.taxRate) / 100), discountTotal: 0 }, false)} title="حفظ الطلب ويُدفع لاحقًا">
                لاحقًا
              </Button>
            </div>
          </div>
        </aside>
      </div>

      {/* نوافذ */}
      {!shift && <OpenShiftModal defaultName={typeof window !== "undefined" ? load<string>(key("cashierName"), "") : ""} onOpen={openShift} slug={slug} />}

      {payOpen && (
        <PaymentModal
          cafe={cafe}
          hasLoyalty={hasLoyalty}
          customers={customers}
          online={online}
          slug={slug}
          subtotal={payTarget ? payTarget.subtotal : subtotal}
          title={payTarget ? `تحصيل الطلب #${payTarget.orderNumber}` : "إتمام الدفع"}
          onClose={() => { setPayOpen(false); setPayTarget(null); }}
          onCustomerAdded={(c) => {
            setCustomers((cs) => {
              const n = [c, ...cs];
              save(key("customers"), n);
              return n;
            });
          }}
          onConfirm={(p, auto) => (payTarget ? void payExisting(payTarget, p, auto) : void completeSale(p, auto))}
        />
      )}

      {ordersOpen && (
        <OrdersModal
          cafe={cafe}
          orders={orders}
          queue={queue}
          onClose={() => setOrdersOpen(false)}
          onRefresh={() => void refreshOrders()}
          onStatus={(id, status) => void orderAction(id, { action: "status", status }, "تم تحديث الحالة")}
          onCancel={(id) => confirm("إلغاء هذا الطلب؟") && void orderAction(id, { action: "cancel" }, "تم إلغاء الطلب")}
          onPrint={printServerOrder}
          onPay={(o) => { setPayTarget(o); setOrdersOpen(false); setPayOpen(true); }}
        />
      )}

      {closeOpen && shift && (
        <CloseShiftModal cafe={cafe} shift={shift} onClose={() => setCloseOpen(false)} onConfirm={(c, n) => void closeShift(c, n)} />
      )}

      <Modal open={Boolean(closedShift)} onClose={() => setClosedShift(null)} title="تم إغلاق الوردية" footer={<><Button variant="secondary" onClick={() => closedShift && printShiftReport(cafe, closedShift)}><Printer size={16} /> طباعة</Button><Button onClick={() => setClosedShift(null)}>حسنًا</Button></>}>
        {closedShift && (
          <div className="space-y-2 text-sm">
            <Row l="عدد الطلبات" v={closedShift.ordersCount} />
            <Row l="مبيعات نقدية" v={`${money(closedShift.cashSales)} ${cafe.currency}`} />
            <Row l="مبيعات بطاقة" v={`${money(closedShift.cardSales)} ${cafe.currency}`} />
            <Row l="النقد المتوقع" v={`${money(closedShift.expectedCash)} ${cafe.currency}`} />
            <Row l="النقد الفعلي" v={`${money(closedShift.closingCash)} ${cafe.currency}`} />
            <div className={cn("rounded-xl p-3 text-center font-extrabold", closedShift.closingCash - closedShift.expectedCash === 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>
              {closedShift.closingCash - closedShift.expectedCash === 0 ? "الدرج مطابق ✓" : `${closedShift.closingCash - closedShift.expectedCash < 0 ? "عجز" : "زيادة"} ${money(Math.abs(closedShift.closingCash - closedShift.expectedCash))} ${cafe.currency}`}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Row({ l, v }: { l: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between border-b border-slate-100 py-1.5">
      <span className="text-slate-500">{l}</span>
      <b className="text-slate-900">{v}</b>
    </div>
  );
}

// ---------- فتح الوردية ----------
function OpenShiftModal({ defaultName, onOpen, slug }: { defaultName: string; onOpen: (name: string, cash: number) => void; slug: string }) {
  const [name, setName] = useState(defaultName);
  const [cash, setCash] = useState("");
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return toast("اكتب اسم الكاشير", "err");
          onOpen(name.trim(), Math.max(0, Number(cash) || 0));
        }}
        className="animate-pop w-full max-w-sm space-y-4 rounded-3xl bg-white p-7 shadow-2xl"
      >
        <div className="text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-600 text-white"><Clock size={26} /></div>
          <h2 className="text-xl font-extrabold text-slate-900">فتح وردية جديدة</h2>
          <p className="mt-1 text-xs text-slate-500">ابدأ ورديتك بتسجيل العهدة النقدية في الدرج</p>
        </div>
        <Field label="اسم الكاشير"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: محمد" autoFocus /></Field>
        <Field label="النقدية في الدرج عند الفتح"><Input type="number" min={0} inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} placeholder="0" /></Field>
        <Button type="submit" size="lg" className="w-full">بدء الوردية</Button>
        <Link href={`/owner/${slug}`} className="block text-center text-xs font-semibold text-slate-400 hover:text-indigo-600">لوحة المالك</Link>
      </form>
    </div>
  );
}

// ---------- إغلاق الوردية ----------
function CloseShiftModal({ cafe, shift, onClose, onConfirm }: { cafe: CafeInfo; shift: LocalShift; onClose: () => void; onConfirm: (counted: number, notes: string) => void }) {
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const expected = r2(shift.openingCash + shift.cash);
  const diff = counted === "" ? 0 : r2(Number(counted) - expected);
  return (
    <Modal open onClose={onClose} title="إغلاق الوردية" footer={<><Button variant="ghost" onClick={onClose}>إلغاء</Button><Button variant="danger" disabled={counted === ""} onClick={() => onConfirm(Number(counted) || 0, notes)}>تأكيد الإغلاق وطباعة التقرير</Button></>}>
      <div className="space-y-4">
        <div className="space-y-1 rounded-xl bg-slate-50 p-4 text-sm">
          <Row l="عدد الطلبات" v={shift.count} />
          <Row l="عهدة الافتتاح" v={`${money(shift.openingCash)} ${cafe.currency}`} />
          <Row l="مبيعات نقدية" v={`${money(shift.cash)} ${cafe.currency}`} />
          <Row l="مبيعات بطاقة" v={`${money(shift.card)} ${cafe.currency}`} />
          <Row l="النقد المتوقع في الدرج" v={`${money(expected)} ${cafe.currency}`} />
        </div>
        <Field label="النقد الفعلي بعد الجرد"><Input type="number" min={0} inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus /></Field>
        {counted !== "" && (
          <div className={cn("rounded-xl p-3 text-center text-sm font-extrabold", diff === 0 ? "bg-emerald-50 text-emerald-700" : diff < 0 ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800")}>
            {diff === 0 ? "مطابق ✓" : `${diff < 0 ? "عجز" : "زيادة"} ${money(Math.abs(diff))} ${cafe.currency}`}
          </div>
        )}
        <Field label="ملاحظات (اختياري)"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <p className="text-[11px] text-slate-400">الأرقام الرسمية تُحتسب من السيرفر عند الإرسال.</p>
      </div>
    </Modal>
  );
}

// ---------- الدفع ----------
function PaymentModal({
  cafe, hasLoyalty, customers, online, slug, subtotal, title, onClose, onConfirm, onCustomerAdded,
}: {
  cafe: CafeInfo;
  hasLoyalty: boolean;
  customers: Customer[];
  online: boolean;
  slug: string;
  subtotal: number;
  title: string;
  onClose: () => void;
  onConfirm: (p: PayResult, autoPrint: boolean) => void;
  onCustomerAdded: (c: Customer) => void;
}) {
  const [method, setMethod] = useState<"cash" | "card" | "credit">("cash");
  const [discount, setDiscount] = useState("");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [q, setQ] = useState("");
  const [redeem, setRedeem] = useState("");
  const [received, setReceived] = useState("");
  const [autoPrint, setAutoPrint] = useState(true);
  const [adding, setAdding] = useState(false);
  const [nc, setNc] = useState({ name: "", phone: "" });

  const manual = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const afterManual = subtotal - manual;
  const redeemPts = customer ? Math.min(Math.max(Math.floor(Number(redeem) || 0), 0), customer.points) : 0;
  const redeemValue = r2(Math.min(redeemPts * cafe.pointValue, afterManual));
  const redeemUsed = cafe.pointValue > 0 ? Math.min(redeemPts, Math.ceil(redeemValue / cafe.pointValue)) : 0;
  const discountTotal = r2(manual + redeemValue);
  const tax = r2(((subtotal - discountTotal) * cafe.taxRate) / 100);
  const total = r2(subtotal - discountTotal + tax);
  const recv = Number(received) || 0;
  const change = method === "cash" && recv > total ? r2(recv - total) : 0;
  const earned = customer && cafe.earnEvery > 0 ? Math.floor(total / cafe.earnEvery) : 0;
  const redeemTooLow = redeemUsed > 0 && redeemUsed < cafe.minRedeemPoints;
  const creditShort = method === "credit" && (!customer || customer.credit < total);

  const matches = useMemo(() => {
    const s = q.trim();
    if (!s) return [];
    return customers.filter((c) => c.phone.includes(s) || c.name.includes(s)).slice(0, 5);
  }, [q, customers]);

  async function addCustomer() {
    if (!nc.name.trim() || !nc.phone.trim()) return toast("أدخل الاسم والهاتف", "err");
    try {
      const r = await api<{ row: Customer }>(`/api/c/${slug}/r/customers`, "POST", nc);
      onCustomerAdded(r.row);
      setCustomer(r.row);
      setAdding(false);
      setNc({ name: "", phone: "" });
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر الإضافة", "err");
    }
  }

  const canPay = !redeemTooLow && !creditShort && (method !== "cash" || received === "" || recv >= total);

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      wide
      footer={
        <>
          <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-slate-500">
            <input type="checkbox" checked={autoPrint} onChange={(e) => setAutoPrint(e.target.checked)} /> طباعة الإيصال
          </label>
          <Button variant="ghost" onClick={onClose}>إلغاء</Button>
          <Button variant="success" size="lg" disabled={!canPay} onClick={() => onConfirm({ method, discount: manual, redeemPoints: redeemUsed, customer, received: recv, total, subtotal, tax, discountTotal }, autoPrint)}>
            تأكيد الدفع • {money(total)} {cafe.currency}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-bold text-slate-600">طريقة الدفع</p>
            <div className="grid grid-cols-3 gap-2">
              {(["cash", "card", "credit"] as const).map((m) => (
                <button
                  key={m}
                  disabled={m === "credit" && !hasLoyalty}
                  onClick={() => setMethod(m)}
                  className={cn("rounded-xl border-2 py-3 text-xs font-bold transition disabled:opacity-40", method === m ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-600 hover:border-slate-300")}
                >
                  {PAY_LABEL[m]}
                </button>
              ))}
            </div>
            {creditShort && method === "credit" && <p className="mt-2 text-xs font-semibold text-rose-600">اختر عميلًا رصيده يكفي لهذا الطلب.</p>}
          </div>

          {method === "cash" && (
            <div>
              <Field label="المبلغ المستلم">
                <Input type="number" min={0} inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} placeholder={String(total)} />
              </Field>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[total, 50, 100, 200, 500].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
                  <button key={v} onClick={() => setReceived(String(v))} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200">{money(v)}</button>
                ))}
              </div>
              {change > 0 && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-extrabold text-emerald-700">الباقي للعميل: {money(change)} {cafe.currency}</p>}
              {received !== "" && recv < total && <p className="mt-2 text-xs font-semibold text-rose-600">المبلغ المستلم أقل من الإجمالي.</p>}
            </div>
          )}

          <Field label="خصم (مبلغ)">
            <Input type="number" min={0} inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
          </Field>
          <div className="flex gap-1.5">
            {[5, 10, 15, 20].map((p) => (
              <button key={p} onClick={() => setDiscount(String(r2((subtotal * p) / 100)))} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200">{p}%</button>
            ))}
            <button onClick={() => setDiscount("")} className="rounded-lg px-3 py-1.5 text-xs font-bold text-slate-400 hover:bg-slate-100">بدون</button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm">
            <Row l="المجموع" v={`${money(subtotal)} ${cafe.currency}`} />
            {discountTotal > 0 && <Row l="الخصم" v={`- ${money(discountTotal)} ${cafe.currency}`} />}
            {tax > 0 && <Row l={`الضريبة (${cafe.taxRate}%)`} v={`${money(tax)} ${cafe.currency}`} />}
            <div className="flex justify-between pt-1.5 text-lg font-extrabold text-slate-900"><span>الإجمالي</span><span>{money(total)} {cafe.currency}</span></div>
          </div>

          {hasLoyalty && (
            <div className="rounded-2xl border border-slate-200 p-4">
              <p className="mb-2 flex items-center justify-between text-xs font-bold text-slate-600">
                العميل (الولاء)
                <button onClick={() => setAdding((a) => !a)} disabled={!online} className="flex items-center gap-1 text-indigo-600 disabled:opacity-40"><UserPlus size={13} /> جديد</button>
              </p>
              {customer ? (
                <div className="rounded-xl bg-indigo-50 p-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-extrabold text-indigo-900">{customer.name} <Badge tone="indigo">{customer.tier}</Badge></p>
                      <p className="text-xs text-indigo-700" dir="ltr">{customer.phone}</p>
                    </div>
                    <button onClick={() => { setCustomer(null); setRedeem(""); }} className="text-indigo-400 hover:text-indigo-700"><X size={16} /></button>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-indigo-800">النقاط: {customer.points} • الرصيد: {money(customer.credit)} {cafe.currency}</p>
                  {customer.points >= cafe.minRedeemPoints && (
                    <div className="mt-2 flex items-center gap-2">
                      <Input type="number" min={0} max={customer.points} value={redeem} onChange={(e) => setRedeem(e.target.value)} placeholder="نقاط للاستبدال" className="h-9" />
                      <button onClick={() => setRedeem(String(Math.min(customer.points, Math.ceil(afterManual / Math.max(cafe.pointValue, 0.01)))))} className="shrink-0 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white">الكل</button>
                    </div>
                  )}
                  {redeemUsed > 0 && <p className="mt-1.5 text-xs font-bold text-emerald-700">خصم النقاط: {money(redeemValue)} {cafe.currency}</p>}
                  {redeemTooLow && <p className="mt-1.5 text-xs font-bold text-rose-600">الحد الأدنى للاستبدال {cafe.minRedeemPoints} نقطة.</p>}
                  {earned > 0 && <p className="mt-1.5 text-xs text-indigo-600">سيكسب العميل {earned} نقطة من هذه العملية.</p>}
                </div>
              ) : adding ? (
                <div className="space-y-2">
                  <Input value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} placeholder="الاسم" />
                  <Input value={nc.phone} onChange={(e) => setNc({ ...nc, phone: e.target.value })} placeholder="رقم الهاتف" inputMode="tel" dir="ltr" className="text-left" />
                  <Button size="sm" className="w-full" onClick={() => void addCustomer()}>حفظ واختيار</Button>
                </div>
              ) : (
                <>
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالهاتف أو الاسم..." />
                  <div className="mt-2 space-y-1">
                    {matches.map((c) => (
                      <button key={c.id} onClick={() => { setCustomer(c); setQ(""); }} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-right text-sm hover:bg-slate-50">
                        <span className="font-semibold">{c.name}</span>
                        <span className="text-xs text-slate-400" dir="ltr">{c.phone}</span>
                      </button>
                    ))}
                    {q.trim() && matches.length === 0 && <p className="px-1 text-xs text-slate-400">لا يوجد عميل مطابق.</p>}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ---------- الطلبات ----------
const NEXT: Record<string, { to: string; label: string } | undefined> = {
  pending: { to: "preparing", label: "بدء التحضير" },
  preparing: { to: "ready", label: "جاهز" },
  ready: { to: "served", label: "تم التسليم" },
};
const STATUS_TONE: Record<string, "amber" | "blue" | "green" | "slate" | "red"> = {
  pending: "amber", preparing: "blue", ready: "green", served: "slate", cancelled: "red",
};

function OrdersModal({
  cafe, orders, queue, onClose, onRefresh, onStatus, onCancel, onPrint, onPay,
}: {
  cafe: CafeInfo;
  orders: ServerOrder[];
  queue: QOp[];
  onClose: () => void;
  onRefresh: () => void;
  onStatus: (id: string, status: string) => void;
  onCancel: (id: string) => void;
  onPrint: (o: ServerOrder) => void;
  onPay: (o: ServerOrder) => void;
}) {
  const [tab, setTab] = useState<"active" | "unpaid" | "all">("active");
  const pending = queue.filter((q) => q.kind === "order" && q.view);
  const list = orders.filter((o) =>
    tab === "active" ? ["pending", "preparing", "ready"].includes(o.status) : tab === "unpaid" ? o.paymentStatus === "unpaid" && o.status !== "cancelled" : true
  );
  return (
    <Modal open onClose={onClose} title="طلبات اليوم" wide footer={<Button variant="secondary" onClick={onRefresh}><RefreshCw size={15} /> تحديث</Button>}>
      <div className="mb-4">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { key: "active", label: "قيد التنفيذ", count: orders.filter((o) => ["pending", "preparing", "ready"].includes(o.status)).length },
            { key: "unpaid", label: "غير مدفوعة", count: orders.filter((o) => o.paymentStatus === "unpaid" && o.status !== "cancelled").length },
            { key: "all", label: "كل الطلبات", count: orders.length },
          ]}
        />
      </div>

      {pending.length > 0 && (
        <div className="mb-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="flex items-center gap-2 text-xs font-bold text-amber-800"><Bell size={14} /> بانتظار الإرسال إلى السيرفر ({pending.length})</p>
          {pending.map((q) => (
            <div key={q.id} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm">
              <span className="font-bold">#{q.view!.tempNumber} <span className="text-xs font-normal text-slate-500">{q.view!.items.map((i) => `${i.name}×${i.qty}`).join("، ")}</span></span>
              <b>{money(q.view!.total)} {cafe.currency}</b>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {list.length === 0 && <p className="py-10 text-center text-sm text-slate-400">لا توجد طلبات</p>}
        {list.map((o) => (
          <div key={o.id} className={cn("rounded-2xl border p-4", o.source === "qr" && o.paymentStatus === "unpaid" ? "border-indigo-300 bg-indigo-50/40" : "border-slate-200")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-extrabold text-slate-900">#{o.orderNumber}</span>
                <Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge>
                <Badge tone={o.paymentStatus === "paid" ? "green" : "red"}>{o.paymentStatus === "paid" ? PAY_LABEL[o.paymentMethod ?? ""] ?? "مدفوع" : "غير مدفوع"}</Badge>
                {o.source === "qr" && <Badge tone="indigo">{SOURCE_LABEL.qr}</Badge>}
                {o.tableNumber && <Badge>طاولة {o.tableNumber}</Badge>}
              </div>
              <span className="text-xs text-slate-400">{dateTime(o.createdAt)}</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              {o.items.map((l) => `${l.name}×${l.qty}${l.notes ? ` (${l.notes})` : ""}`).join("، ")}
            </p>
            {o.notes && <p className="mt-1 text-xs text-amber-700">📝 {o.notes}</p>}
            {(o.customerName) && <p className="mt-1 text-xs text-slate-500">العميل: {o.customerName}</p>}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <b className="text-slate-900">{money(o.total)} {cafe.currency}</b>
              <div className="flex flex-wrap gap-2">
                {o.paymentStatus === "unpaid" && o.status !== "cancelled" && <Button size="sm" variant="success" onClick={() => onPay(o)}>تحصيل</Button>}
                {NEXT[o.status] && <Button size="sm" onClick={() => onStatus(o.id, NEXT[o.status]!.to)}>{NEXT[o.status]!.label}</Button>}
                <Button size="sm" variant="secondary" onClick={() => onPrint(o)}><Printer size={14} /></Button>
                {o.status !== "cancelled" && o.status !== "served" && <Button size="sm" variant="ghost" onClick={() => onCancel(o.id)}>إلغاء</Button>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
