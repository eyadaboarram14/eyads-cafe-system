"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { PLATFORM_NAME } from "@/lib/plans";

type Cafe = {
  id: string;
  name: string;
  slug: string;
  currency: string;
  subscription_status: "active" | "trial" | "expired";
};

type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string | null;
  badge: string | null;
  is_available: boolean;
};

type CartItem = {
  item: MenuItem;
  qty: number;
};

function CafeMenuContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState("الكل");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [tableNumber, setTableNumber] = useState<string | null>(null);
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderDone, setOrderDone] = useState<{
    orderNumber: number;
    total: number;
  } | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;

    async function loadCafeAndMenu() {
      const searchParams = new URLSearchParams(window.location.search);
      const tbl = searchParams.get("table");

      const { data: cafeData, error: cafeError } = await supabase
        .from("cafes")
        .select("id, name, slug, currency, subscription_status")
        .eq("slug", slug)
        .maybeSingle();

      if (!active) return;

      if (cafeError || !cafeData) {
        setErrorMsg("عذرًا، لم يتم العثور على هذا المقهى.");
        setLoading(false);
        return;
      }

      const typedCafe = cafeData as Cafe;
      setCafe(typedCafe);
      if (tbl) setTableNumber(tbl);

      if (typedCafe.subscription_status === "expired") {
        setErrorMsg("هذا المنيو متوقف مؤقتًا لحين تجديد اشتراك المقهى.");
        setLoading(false);
        return;
      }

      const { data: menuData, error: menuError } = await supabase
        .from("menu_items")
        .select("id, name, category, price, description, badge, is_available")
        .eq("cafe_id", typedCafe.id)
        .eq("is_available", true)
        .order("category", { ascending: true });

      if (!active) return;

      if (menuError) {
        setErrorMsg(`تعذّر تحميل المنيو: ${menuError.message}`);
      } else {
        setMenu((menuData as MenuItem[]) ?? []);
      }
      setLoading(false);
    }

    void loadCafeAndMenu();

    return () => {
      active = false;
    };
  }, [slug]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(menu.map((m) => m.category)));
    return ["الكل", ...unique];
  }, [menu]);

  const visibleItems = useMemo(() => {
    return menu.filter((item) => {
      const matchCat =
        selectedCategory === "الكل" || item.category === selectedCategory;
      const matchSearch =
        !searchQuery.trim() ||
        item.name.includes(searchQuery.trim()) ||
        (item.description ?? "").includes(searchQuery.trim());
      return matchCat && matchSearch;
    });
  }, [menu, selectedCategory, searchQuery]);

  function addToCart(item: MenuItem) {
    setCart((prev) => {
      const found = prev.find((c) => c.item.id === item.id);
      if (found) {
        return prev.map((c) =>
          c.item.id === item.id ? { ...c, qty: c.qty + 1 } : c
        );
      }
      return [...prev, { item, qty: 1 }];
    });
  }

  function decreaseQty(itemId: string) {
    setCart((prev) =>
      prev
        .map((c) => (c.item.id === itemId ? { ...c, qty: c.qty - 1 } : c))
        .filter((c) => c.qty > 0)
    );
  }

  const total = cart.reduce((sum, c) => sum + Number(c.item.price) * c.qty, 0);
  const currency = cafe?.currency ?? "ج.م";

  async function submitOrder() {
    if (!cafe || cart.length === 0 || submitting) return;
    setSubmitting(true);

    const { data, error } = await supabase
      .from("orders")
      .insert({
        cafe_id: cafe.id,
        offline_client_uuid: crypto.randomUUID(),
        table_number: tableNumber,
        customer_phone: customerPhone.trim() || null,
        notes: orderNotes.trim() || null,
        items: cart.map((c) => ({
          id: c.item.id,
          name: c.item.name,
          price: Number(c.item.price),
          qty: c.qty,
        })),
        total_amount: total,
        status: "pending",
      })
      .select("order_number, total_amount")
      .single();

    setSubmitting(false);

    if (error || !data) {
      alert(`حدث خطأ أثناء إرسال الطلب: ${error?.message ?? "حاول مجددًا"}`);
      return;
    }

    setOrderDone({
      orderNumber: data.order_number,
      total: Number(data.total_amount),
    });
    setCart([]);
    setOrderNotes("");
  }

  return (
    <main className="min-h-screen bg-stone-50 text-stone-900 pb-48">
      <header className="bg-gradient-to-l from-stone-900 via-amber-950 to-stone-900 text-white px-5 pt-8 pb-10 rounded-b-3xl shadow-md">
        <div className="max-w-3xl mx-auto text-center">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-400/20 text-amber-200 text-xs font-bold mb-2">
            {tableNumber ? `🪑 طاولة رقم: ${tableNumber}` : "☕ المنيو الإلكتروني"}
          </span>
          <h1 className="text-3xl font-bold">{cafe?.name ?? "جاري التحميل..."}</h1>
          <p className="text-stone-300 text-sm mt-1.5">
            اختر مشروباتك وحلوياتك المفضلة — الدفع والاستلام عند الكاشير
          </p>

          <div className="mt-5 max-w-md mx-auto">
            <input
              type="search"
              placeholder="🔍 ابحث عن مشروب أو حلوى..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-white/95 text-stone-900 text-sm placeholder:text-stone-400 shadow focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 -mt-4">
        {orderDone && (
          <div className="mb-6 bg-emerald-50 border-2 border-emerald-400 text-emerald-950 p-5 rounded-3xl text-center shadow-sm">
            <h2 className="text-xl font-bold">✅ تم إرسال طلبك للمطبخ بنجاح!</h2>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              رقم الطلب: #{orderDone.orderNumber}
            </p>
            <p className="text-sm text-emerald-800 mt-1">
              الإجمالي: {orderDone.total} {currency} — يرجى الدفع والاستلام عند الكاشير.
            </p>
            <button
              onClick={() => setOrderDone(null)}
              className="mt-4 px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-sm font-bold"
            >
              إجراء طلب جديد
            </button>
          </div>
        )}

        {categories.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-2 mb-5 pt-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition shadow-sm ${
                  selectedCategory === cat
                    ? "bg-amber-800 text-white"
                    : "bg-white border border-stone-200 text-stone-700 hover:bg-stone-100"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {loading && (
          <p className="text-center text-stone-500 py-14">جاري تجهيز المنيو...</p>
        )}

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-5 rounded-2xl text-center my-6 font-medium">
            {errorMsg}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {visibleItems.map((item) => {
            const inCart = cart.find((c) => c.item.id === item.id);
            return (
              <div
                key={item.id}
                className="bg-white p-4 rounded-3xl border border-stone-200/80 shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      {item.badge && (
                        <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 mb-1.5">
                          ★ {item.badge}
                        </span>
                      )}
                      <h2 className="font-bold text-lg text-stone-900">{item.name}</h2>
                    </div>
                    <span className="text-amber-800 font-bold bg-amber-50 px-3 py-1 rounded-xl text-sm whitespace-nowrap">
                      {item.price} {currency}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-sm text-stone-500 mt-1.5 leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>

                {inCart ? (
                  <div className="mt-4 flex items-center justify-between bg-amber-50 border border-amber-200 rounded-2xl p-1.5">
                    <button
                      onClick={() => addToCart(item)}
                      className="w-10 h-10 rounded-xl bg-amber-800 text-white font-bold text-lg"
                    >
                      +
                    </button>
                    <span className="font-bold text-amber-950">
                      {inCart.qty} في السلة
                    </span>
                    <button
                      onClick={() => decreaseQty(item.id)}
                      className="w-10 h-10 rounded-xl bg-white border border-amber-300 text-amber-900 font-bold text-lg"
                    >
                      -
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => addToCart(item)}
                    className="mt-4 w-full py-2.5 rounded-2xl bg-stone-900 hover:bg-amber-900 text-white text-sm font-bold transition"
                  >
                    + أضف للطلب
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <footer className="text-center text-xs text-stone-400 mt-12 mb-4">
          مدعوم بواسطة {PLATFORM_NAME}
        </footer>
      </div>

      {cart.length > 0 && (
        <div className="fixed bottom-3 left-3 right-3 max-w-3xl mx-auto bg-stone-900 text-white p-4 rounded-3xl shadow-2xl border border-amber-500/30 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-base">
              🛒 {cart.reduce((s, c) => s + c.qty, 0)} أصناف
            </span>
            <span className="font-bold text-lg text-amber-300">
              الإجمالي: {total} {currency}
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="ملاحظات (مثال: سكر قليل / بدون ثلج)"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs text-stone-900 bg-white placeholder:text-stone-400"
            />
            <input
              type="tel"
              placeholder="رقم الجوال لنقاط الولاء (اختياري)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs text-stone-900 bg-white placeholder:text-stone-400"
            />
          </div>

          <button
            onClick={() => void submitOrder()}
            disabled={submitting}
            className="w-full bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold py-3 rounded-2xl transition disabled:opacity-60"
          >
            {submitting ? "جاري إرسال الطلب..." : "تأكيد وإرسال الطلب للكاشير"}
          </button>
        </div>
      )}
    </main>
  );
}

export default function CafeMenuPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-stone-50 text-stone-600">
          جاري تحميل المنيو...
        </main>
      }
    >
      <CafeMenuContent />
    </Suspense>
  );
}