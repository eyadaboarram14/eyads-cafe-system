"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { PLANS, PLATFORM_NAME, type PlanKey } from "@/lib/plans";

type Cafe = {
  id: string;
  name: string;
  slug: string;
  plan: PlanKey;
  currency: string;
  subscription_status: "active" | "trial" | "expired";
};

type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: number;
};

type OrderItem = {
  lineId?: string;
  id: string;
  name: string;
  price: number;
  qty: number;
  notes?: string;
};

type OrderStatus = "pending" | "preparing" | "ready" | "served" | "cancelled";
type FilterTab = "active" | "pending" | "preparing" | "ready" | "served";

type Order = {
  id: string;
  cafe_id: string;
  order_number: number | null;
  offline_client_uuid: string;
  table_number: string | null;
  customer_phone: string | null;
  notes: string | null;
  items: OrderItem[];
  total_amount: number;
  status: OrderStatus;
  created_at: string;
  is_offline_pending?: boolean;
};

const ITEM_QUICK_NOTES = [
  "إكسترا شوت",
  "دبل شوت",
  "بدون سكر",
  "سكر خفيف",
  "سكر زيادة",
  "حليب شوفان",
  "بدون ثلج",
  "ثلج قليل",
  "صوص كراميل إضافي",
  "حجم كبير",
  "حرارة دافئة",
];

const ORDER_QUICK_NOTES = [
  "طلب مستعجل",
  "تقديم الكل معًا",
  "تغليف تيك أواي",
  "كوب ورقي",
];

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // تجاهل امتلاء التخزين إن حدث
  }
}

function toggleNoteTag(currentNotes: string, tag: string): string {
  const parts = currentNotes
    .split("،")
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.includes(tag)) {
    return parts.filter((p) => p !== tag).join("، ");
  }
  return [...parts, tag].join("، ");
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "جديد",
  preparing: "قيد التحضير",
  ready: "جاهز للاستلام",
  served: "تم التسليم",
  cancelled: "ملغي",
};

const STATUS_BADGE: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-900 border-amber-300",
  preparing: "bg-sky-100 text-sky-900 border-sky-300",
  ready: "bg-emerald-100 text-emerald-900 border-emerald-300",
  served: "bg-stone-200 text-stone-700 border-stone-300",
  cancelled: "bg-red-100 text-red-800 border-red-300",
};

function CashierContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const offlineKey = `cafe_offline_queue_${slug}`;
  const cachedMenuKey = `cafe_cached_menu_${slug}`;
  const cachedOrdersKey = `cafe_cached_orders_${slug}`;
  const cachedCafeKey = `cafe_cached_info_${slug}`;

  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [posCategory, setPosCategory] = useState("الكل");
  const [posSearch, setPosSearch] = useState("");
  const [posCart, setPosCart] = useState<OrderItem[]>([]);
  const [activeNoteLineId, setActiveNoteLineId] = useState<string | null>(null);
  const [posTable, setPosTable] = useState("");
  const [posNotes, setPosNotes] = useState("");

  const [filterTab, setFilterTab] = useState<FilterTab>("active");
  const [editingOrderKey, setEditingOrderKey] = useState<string | null>(null);
  const [editingOrderNote, setEditingOrderNote] = useState("");

  const refreshOrders = useCallback(
    async (cafeId: string) => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("cafe_id", cafeId)
        .order("created_at", { ascending: false })
        .limit(80);

      if (!error && data) {
        const typed = data as Order[];
        setOrders(typed);
        writeStorage(cachedOrdersKey, typed);
      }
    },
    [cachedOrdersKey]
  );

  const syncOfflineOrders = useCallback(
    async (cafeId: string) => {
      const queue = readStorage<Order[]>(offlineKey, []);
      if (queue.length === 0) return;

      setSyncing(true);
      const remaining: Order[] = [];

      for (const q of queue) {
        const { error } = await supabase.from("orders").upsert(
          {
            cafe_id: cafeId,
            offline_client_uuid: q.offline_client_uuid,
            table_number: q.table_number,
            customer_phone: q.customer_phone,
            notes: q.notes,
            items: q.items,
            total_amount: q.total_amount,
            status: q.status,
          },
          { onConflict: "offline_client_uuid", ignoreDuplicates: true }
        );

        if (error) {
          remaining.push(q);
        }
      }

      writeStorage(offlineKey, remaining);
      setOfflineQueue(remaining);
      await refreshOrders(cafeId);
      setSyncing(false);
    },
    [offlineKey, refreshOrders]
  );

  useEffect(() => {
    if (!slug) return;
    let active = true;

    async function init() {
      const onlineNow = window.navigator.onLine;
      const savedQueue = readStorage<Order[]>(offlineKey, []);

      if (onlineNow) {
        const { data: cafeData, error: cafeError } = await supabase
          .from("cafes")
          .select("id, name, slug, plan, currency, subscription_status")
          .eq("slug", slug)
          .maybeSingle();

        if (!active) return;

        if (cafeError || !cafeData) {
          setErrorMsg("لم يتم العثور على المقهى.");
          setLoading(false);
          return;
        }

        const typedCafe = cafeData as Cafe;
        setCafe(typedCafe);
        writeStorage(cachedCafeKey, typedCafe);
        setIsOnline(true);
        setOfflineQueue(savedQueue);

        const [menuRes, ordersRes] = await Promise.all([
          supabase
            .from("menu_items")
            .select("id, name, category, price")
            .eq("cafe_id", typedCafe.id)
            .eq("is_available", true)
            .order("category", { ascending: true }),
          supabase
            .from("orders")
            .select("*")
            .eq("cafe_id", typedCafe.id)
            .order("created_at", { ascending: false })
            .limit(80),
        ]);

        if (!active) return;

        if (!menuRes.error && menuRes.data) {
          const m = menuRes.data as MenuItem[];
          setMenu(m);
          writeStorage(cachedMenuKey, m);
        } else {
          setMenu(readStorage<MenuItem[]>(cachedMenuKey, []));
        }

        if (!ordersRes.error && ordersRes.data) {
          const o = ordersRes.data as Order[];
          setOrders(o);
          writeStorage(cachedOrdersKey, o);
        } else {
          setOrders(readStorage<Order[]>(cachedOrdersKey, []));
        }

        setLoading(false);

        if (savedQueue.length > 0 && PLANS[typedCafe.plan].allowOffline) {
          void syncOfflineOrders(typedCafe.id);
        }
      } else {
        await Promise.resolve();
        if (!active) return;
        const cachedCafe = readStorage<Cafe | null>(cachedCafeKey, null);
        setCafe(cachedCafe);
        setIsOnline(false);
        setOfflineQueue(savedQueue);
        setMenu(readStorage<MenuItem[]>(cachedMenuKey, []));
        setOrders(readStorage<Order[]>(cachedOrdersKey, []));
        setLoading(false);
      }
    }

    void init();

    return () => {
      active = false;
    };
  }, [slug, cachedCafeKey, cachedMenuKey, cachedOrdersKey, offlineKey, syncOfflineOrders]);

  useEffect(() => {
    if (!cafe?.id) return;
    const cafeId = cafe.id;

    function onOnline() {
      setIsOnline(true);
      if (PLANS[cafe!.plan].allowOffline) {
        void syncOfflineOrders(cafeId);
      }
    }

    function onOffline() {
      setIsOnline(false);
    }

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const channel = supabase
      .channel(`cashier-realtime-${cafeId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `cafe_id=eq.${cafeId}`,
        },
        () => {
          void refreshOrders(cafeId);
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      void supabase.removeChannel(channel);
    };
  }, [cafe, refreshOrders, syncOfflineOrders]);

  async function updateOrderStatus(order: Order, nextStatus: OrderStatus) {
    if (order.is_offline_pending) {
      const updated = offlineQueue.map((o) =>
        o.offline_client_uuid === order.offline_client_uuid
          ? { ...o, status: nextStatus }
          : o
      );
      setOfflineQueue(updated);
      writeStorage(offlineKey, updated);
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o))
    );

    const { error } = await supabase
      .from("orders")
      .update({ status: nextStatus })
      .eq("id", order.id);

    if (error && cafe) {
      alert("تعذّر تحديث الحالة — تأكد من الاتصال بالإنترنت.");
      void refreshOrders(cafe.id);
    }
  }

  async function saveExistingOrderNote(order: Order) {
    const cleanNote = editingOrderNote.trim() || null;

    if (order.is_offline_pending) {
      const updated = offlineQueue.map((o) =>
        o.offline_client_uuid === order.offline_client_uuid
          ? { ...o, notes: cleanNote }
          : o
      );
      setOfflineQueue(updated);
      writeStorage(offlineKey, updated);
      setEditingOrderKey(null);
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, notes: cleanNote } : o))
    );
    setEditingOrderKey(null);

    const { error } = await supabase
      .from("orders")
      .update({ notes: cleanNote })
      .eq("id", order.id);

    if (error && cafe) {
      alert("تعذّر حفظ الملاحظة على الطلب.");
      void refreshOrders(cafe.id);
    }
  }

  function addPosItem(item: MenuItem) {
    setPosCart((prev) => {
      const existingPlain = prev.find(
        (i) => i.id === item.id && !(i.notes ?? "").trim()
      );
      if (existingPlain) {
        return prev.map((i) =>
          i.lineId === existingPlain.lineId ? { ...i, qty: i.qty + 1 } : i
        );
      }
      const lineId = crypto.randomUUID();
      return [
        ...prev,
        {
          lineId,
          id: item.id,
          name: item.name,
          price: Number(item.price),
          qty: 1,
          notes: "",
        },
      ];
    });
  }

  function changeLineQty(lineId: string, delta: number) {
    setPosCart((prev) =>
      prev
        .map((i) => (i.lineId === lineId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  }

  function splitLineForCustomNote(lineId: string) {
    const newLineId = crypto.randomUUID();
    setPosCart((prev) => {
      const target = prev.find((i) => i.lineId === lineId);
      if (!target || target.qty <= 1) return prev;
      return prev.flatMap((i) =>
        i.lineId === lineId
          ? [
              { ...i, qty: i.qty - 1 },
              { ...i, qty: 1, lineId: newLineId, notes: "" },
            ]
          : [i]
      );
    });
    setActiveNoteLineId(newLineId);
  }

  function updateLineNote(lineId: string, nextNote: string) {
    setPosCart((prev) =>
      prev.map((i) => (i.lineId === lineId ? { ...i, notes: nextNote } : i))
    );
  }

  async function createPosOrder() {
    if (!cafe || posCart.length === 0) return;

    const cleanItems = posCart.map((i) => ({
      id: i.id,
      name: i.name,
      price: i.price,
      qty: i.qty,
      notes: i.notes?.trim() || undefined,
    }));

    const total = cleanItems.reduce((s, i) => s + i.price * i.qty, 0);
    const clientUuid = crypto.randomUUID();
    const tableVal = posTable.trim() || null;
    const notesVal = posNotes.trim() || null;

    if (window.navigator.onLine) {
      const { error } = await supabase.from("orders").insert({
        cafe_id: cafe.id,
        offline_client_uuid: clientUuid,
        table_number: tableVal,
        notes: notesVal,
        items: cleanItems,
        total_amount: total,
        status: "pending",
      });

      if (!error) {
        setPosCart([]);
        setActiveNoteLineId(null);
        setPosTable("");
        setPosNotes("");
        await refreshOrders(cafe.id);
        return;
      }
    }

    if (!PLANS[cafe.plan].allowOffline) {
      alert("الإنترنت منقطع — باقة المقهى الحالية لا تدعم العمل أوفلاين.");
      return;
    }

    const offlineRecord: Order = {
      id: `local-${clientUuid}`,
      cafe_id: cafe.id,
      order_number: null,
      offline_client_uuid: clientUuid,
      table_number: tableVal,
      customer_phone: null,
      notes: notesVal,
      items: cleanItems,
      total_amount: total,
      status: "pending",
      created_at: new Date().toISOString(),
      is_offline_pending: true,
    };

    const nextQueue = [offlineRecord, ...offlineQueue];
    setOfflineQueue(nextQueue);
    writeStorage(offlineKey, nextQueue);
    setPosCart([]);
    setActiveNoteLineId(null);
    setPosTable("");
    setPosNotes("");
  }

  const allOrders = useMemo(
    () => [...offlineQueue, ...orders],
    [offlineQueue, orders]
  );

  const counts = useMemo(() => {
    const pending = allOrders.filter((o) => o.status === "pending").length;
    const preparing = allOrders.filter((o) => o.status === "preparing").length;
    const ready = allOrders.filter((o) => o.status === "ready").length;
    const served = allOrders.filter((o) => o.status === "served").length;
    return {
      active: pending + preparing + ready,
      pending,
      preparing,
      ready,
      served,
    };
  }, [allOrders]);

  const visibleOrders = useMemo(() => {
    if (filterTab === "active") {
      return allOrders.filter(
        (o) => o.status !== "served" && o.status !== "cancelled"
      );
    }
    return allOrders.filter((o) => o.status === filterTab);
  }, [allOrders, filterTab]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
        جاري تجهيز شاشة الكاشير...
      </main>
    );
  }

  if (errorMsg || !cafe) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white p-6 rounded-2xl border border-red-200 text-red-700 text-center">
          {errorMsg ?? "حدث خطأ غير متوقع."}
        </div>
      </main>
    );
  }

  if (cafe.subscription_status === "expired") {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white p-8 rounded-3xl border border-amber-300 text-center max-w-md">
          <h1 className="text-2xl font-bold text-amber-900">
            انتهت صلاحية الاشتراك الشهري
          </h1>
          <p className="text-slate-600 mt-2">
            يرجى التواصل مع إدارة {PLATFORM_NAME} لتجديد باقة &ldquo;{cafe.name}&rdquo;.
          </p>
        </div>
      </main>
    );
  }

  const servedTotal = allOrders
    .filter((o) => o.status === "served")
    .reduce((s, o) => s + Number(o.total_amount), 0);

  const posCategories = ["الكل", ...Array.from(new Set(menu.map((m) => m.category)))];
  const filteredPosMenu = menu.filter((m) => {
    const matchCat = posCategory === "الكل" || m.category === posCategory;
    const matchSearch = !posSearch.trim() || m.name.includes(posSearch.trim());
    return matchCat && matchSearch;
  });
  const posTotal = posCart.reduce((s, i) => s + i.price * i.qty, 0);

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 pb-10">
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-4 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">☕</span>
              <h1 className="text-xl sm:text-2xl font-bold">{cafe.name}</h1>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                {PLANS[cafe.plan].name}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              نقطة البيع ومتابعة التحضير — مدعوم من {PLATFORM_NAME}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                isOnline
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/40"
                  : "bg-red-500/20 text-red-200 border-red-400/50"
              }`}
            >
              {isOnline ? "🟢 متصل بالإنترنت" : "🔴 وضع الأوفلاين نشط"}
            </span>

            {offlineQueue.length > 0 && (
              <button
                onClick={() => void syncOfflineOrders(cafe.id)}
                disabled={syncing || !isOnline}
                className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {syncing
                  ? "جاري المزامنة..."
                  : `⏳ مزامنة (${offlineQueue.length}) طلب`}
              </button>
            )}

            <Link
              href={`/m/${cafe.slug}`}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15"
            >
              عرض منيو العميل
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-5 space-y-5">
        <section className="grid grid-cols-3 gap-3">
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">طلبات جديدة</p>
            <p className="text-2xl font-bold text-amber-600 mt-0.5">
              {counts.pending}
            </p>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">قيد التحضير الآن</p>
            <p className="text-2xl font-bold text-sky-600 mt-0.5">
              {counts.preparing}
            </p>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">المُحصّل (المُسلّم)</p>
            <p className="text-xl sm:text-2xl font-bold text-emerald-700 mt-0.5">
              {servedTotal} <span className="text-xs">{cafe.currency}</span>
            </p>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <section className="lg:col-span-5 bg-white p-4 rounded-3xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-lg text-slate-900">
                ➕ طلب جديد (كاشير)
              </h2>
              <input
                type="search"
                placeholder="🔍 بحث سريع..."
                value={posSearch}
                onChange={(e) => setPosSearch(e.target.value)}
                className="w-40 px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {posCategories.map((c) => (
                <button
                  key={c}
                  onClick={() => setPosCategory(c)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                    posCategory === c
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-0.5">
              {filteredPosMenu.map((item) => (
                <button
                  key={item.id}
                  onClick={() => addPosItem(item)}
                  className="p-3 text-right rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-amber-50 hover:border-amber-300 active:scale-95 transition"
                >
                  <p className="font-bold text-sm text-slate-900 leading-snug">
                    {item.name}
                  </p>
                  <p className="text-xs font-bold text-amber-700 mt-1">
                    {item.price} {cafe.currency}
                  </p>
                </button>
              ))}
            </div>

            {posCart.length > 0 && (
              <div className="border-t border-slate-200 pt-3 space-y-2.5">
                <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                  {posCart.map((c) => {
                    const lineId = c.lineId ?? c.id;
                    const isOpen = activeNoteLineId === lineId;
                    return (
                      <div
                        key={lineId}
                        className="bg-slate-50 border border-slate-200 p-2.5 rounded-2xl space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate">{c.name}</p>
                            {c.notes && (
                              <p className="text-xs text-amber-800 font-medium mt-0.5">
                                📝 {c.notes}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => changeLineQty(lineId, -1)}
                              className="w-7 h-7 rounded-lg bg-white border border-slate-300 font-bold text-sm"
                            >
                              -
                            </button>
                            <span className="w-5 text-center font-bold text-sm">
                              {c.qty}
                            </span>
                            <button
                              onClick={() => changeLineQty(lineId, 1)}
                              className="w-7 h-7 rounded-lg bg-slate-900 text-white font-bold text-sm"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                setActiveNoteLineId(isOpen ? null : lineId)
                              }
                              className={`px-2.5 py-1 rounded-lg font-bold transition ${
                                isOpen
                                  ? "bg-amber-600 text-white"
                                  : "bg-amber-100 text-amber-900 hover:bg-amber-200"
                              }`}
                            >
                              {isOpen ? "إغلاق الإضافات" : "📝 إضافات وملاحظات"}
                            </button>
                            {c.qty > 1 && (
                              <button
                                onClick={() => splitLineForCustomNote(lineId)}
                                className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                                title="فصل كوب واحد بملاحظة مختلفة"
                              >
                                ✂️ فصل كوب
                              </button>
                            )}
                          </div>
                          <span className="font-bold text-slate-700">
                            {c.price * c.qty} {cafe.currency}
                          </span>
                        </div>

                        {isOpen && (
                          <div className="bg-white p-2.5 rounded-xl border border-amber-200 space-y-2">
                            <p className="text-[11px] font-bold text-slate-500">
                              اختر إضافات سريعة بضغطة واحدة:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {ITEM_QUICK_NOTES.map((tag) => {
                                const selected = (c.notes ?? "")
                                  .split("،")
                                  .map((p) => p.trim())
                                  .includes(tag);
                                return (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() =>
                                      updateLineNote(
                                        lineId,
                                        toggleNoteTag(c.notes ?? "", tag)
                                      )
                                    }
                                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                                      selected
                                        ? "bg-amber-600 text-white border-amber-600"
                                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50"
                                    }`}
                                  >
                                    {selected ? `✓ ${tag}` : `+ ${tag}`}
                                  </button>
                                );
                              })}
                            </div>
                            <input
                              type="text"
                              placeholder="أو اكتب ملاحظة خاصة لهذا المشروب..."
                              value={c.notes ?? ""}
                              onChange={(e) =>
                                updateLineNote(lineId, e.target.value)
                              }
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="bg-amber-50/70 border border-amber-200 p-2.5 rounded-2xl space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="رقم الطاولة (فارغ = سفري)"
                      value={posTable}
                      onChange={(e) => setPosTable(e.target.value)}
                      className="w-1/2 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
                    />
                    <input
                      type="text"
                      placeholder="ملاحظة عامة للأوردر..."
                      value={posNotes}
                      onChange={(e) => setPosNotes(e.target.value)}
                      className="w-1/2 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {ORDER_QUICK_NOTES.map((tag) => {
                      const activeTag = posNotes
                        .split("،")
                        .map((p) => p.trim())
                        .includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setPosNotes(toggleNoteTag(posNotes, tag))}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                            activeTag
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-600 border-slate-200"
                          }`}
                        >
                          {activeTag ? `✓ ${tag}` : `+ ${tag}`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => void createPosOrder()}
                    className="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm"
                  >
                    تأكيد وحفظ الأوردر ({posTotal} {cafe.currency})
                  </button>
                  <button
                    onClick={() => {
                      setPosCart([]);
                      setActiveNoteLineId(null);
                    }}
                    className="px-4 py-3 rounded-2xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-sm"
                  >
                    مسح
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="lg:col-span-7 space-y-4">
            <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-1.5">
              {(
                [
                  { key: "active", label: `الكل النشط (${counts.active})` },
                  { key: "pending", label: `🟡 جديدة (${counts.pending})` },
                  { key: "preparing", label: `🔵 تحضير (${counts.preparing})` },
                  { key: "ready", label: `🟢 جاهزة (${counts.ready})` },
                  { key: "served", label: `✅ مُسلّمة (${counts.served})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setFilterTab(tab.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    filterTab === tab.key
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {visibleOrders.length === 0 ? (
              <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center text-slate-500">
                لا توجد طلبات في هذا التبويب حاليًا.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {visibleOrders.map((order) => {
                  const orderKey = order.offline_client_uuid || order.id;
                  const isEditingNote = editingOrderKey === orderKey;
                  const timeStr = new Date(order.created_at).toLocaleTimeString(
                    "ar-EG",
                    { hour: "2-digit", minute: "2-digit" }
                  );

                  return (
                    <div
                      key={orderKey}
                      className="bg-white p-4 rounded-3xl border border-slate-200 shadow-sm flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div>
                            <span className="font-bold text-lg text-slate-900">
                              {order.order_number
                                ? `أوردر #${order.order_number}`
                                : "أوردر محلي"}
                            </span>
                            <span className="text-[11px] text-slate-400 mr-2">
                              {timeStr}
                            </span>
                          </div>
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                              STATUS_BADGE[order.status]
                            }`}
                          >
                            {STATUS_LABELS[order.status]}
                          </span>
                        </div>

                        <p className="text-xs text-slate-500 mb-2">
                          {order.table_number
                            ? `🪑 طاولة: ${order.table_number}`
                            : "🛍️ سفري"}
                          {order.customer_phone
                            ? ` | 📱 ${order.customer_phone}`
                            : ""}
                          {order.is_offline_pending
                            ? " | ⏳ بانتظار المزامنة"
                            : ""}
                        </p>

                        {isEditingNote ? (
                          <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-2xl mb-2.5 space-y-2">
                            <input
                              type="text"
                              placeholder="اكتب ملاحظة للأوردر..."
                              value={editingOrderNote}
                              onChange={(e) =>
                                setEditingOrderNote(e.target.value)
                              }
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-amber-300 rounded-lg"
                            />
                            <div className="flex flex-wrap gap-1">
                              {ORDER_QUICK_NOTES.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() =>
                                    setEditingOrderNote(
                                      toggleNoteTag(editingOrderNote, tag)
                                    )
                                  }
                                  className="px-2 py-0.5 rounded bg-white border border-amber-200 text-[10px] font-bold text-amber-900"
                                >
                                  + {tag}
                                </button>
                              ))}
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                onClick={() => void saveExistingOrderNote(order)}
                                className="px-3 py-1 rounded-lg bg-amber-700 text-white text-xs font-bold"
                              >
                                حفظ
                              </button>
                              <button
                                onClick={() => setEditingOrderKey(null)}
                                className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs"
                              >
                                إلغاء
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mb-2.5 flex items-start justify-between gap-2 bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 rounded-xl">
                            <p className="text-xs text-slate-700">
                              {order.notes
                                ? `📝 ${order.notes}`
                                : "بدون ملاحظات عامة"}
                            </p>
                            <button
                              onClick={() => {
                                setEditingOrderKey(orderKey);
                                setEditingOrderNote(order.notes ?? "");
                              }}
                              className="text-[11px] font-bold text-amber-800 hover:underline shrink-0"
                            >
                              ✏️ تعديل
                            </button>
                          </div>
                        )}

                        <ul className="space-y-1.5 text-sm border-t border-slate-100 pt-2">
                          {order.items.map((it, idx) => (
                            <li
                              key={idx}
                              className="border-b border-dashed border-slate-100 pb-1 last:border-0"
                            >
                              <div className="flex justify-between">
                                <span className="font-medium">
                                  {it.name} × {it.qty}
                                </span>
                                <span className="text-slate-600 text-xs">
                                  {it.price * it.qty} {cafe.currency}
                                </span>
                              </div>
                              {it.notes && (
                                <p className="text-xs text-amber-800 font-bold mt-0.5">
                                  ↳ {it.notes}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {order.total_amount} {cafe.currency}
                        </span>

                        {order.status === "pending" && (
                          <button
                            onClick={() =>
                              void updateOrderStatus(order, "preparing")
                            }
                            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                          >
                            ابدأ التحضير
                          </button>
                        )}

                        {order.status === "preparing" && (
                          <button
                            onClick={() => void updateOrderStatus(order, "ready")}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            جاهز للاستلام
                          </button>
                        )}

                        {order.status === "ready" && (
                          <button
                            onClick={() =>
                              void updateOrderStatus(order, "served")
                            }
                            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                          >
                            تم الدفع والتسليم ✅
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default function CashierPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
          جاري تحميل شاشة الكاشير...
        </main>
      }
    >
      <CashierContent />
    </Suspense>
  );
}