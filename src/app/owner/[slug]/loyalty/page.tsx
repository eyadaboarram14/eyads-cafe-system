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
};

type CustomerTier = "عادي" | "فضي" | "VIP";

type Customer = {
  id: string;
  cafe_id: string;
  name: string;
  phone: string;
  points: number;
  total_spent: number;
  orders_count: number;
  tier: CustomerTier;
  favorite_drink: string | null;
  notes: string | null;
};

type LoyaltyLog = {
  id: string;
  customer_id: string;
  points_change: number;
  reason: string;
  created_at: string;
  customers?: { name: string; phone: string } | null;
};

type PhoneOrder = {
  id: string;
  order_number: number;
  customer_phone: string;
  total_amount: number;
  created_at: string;
};

function LoyaltyContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [logs, setLogs] = useState<LoyaltyLog[]>([]);
  const [phoneOrders, setPhoneOrders] = useState<PhoneOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<"الكل" | CustomerTier>("الكل");

  // إضافة عميل جديد
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [tier, setTier] = useState<CustomerTier>("عادي");
  const [favoriteDrink, setFavoriteDrink] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const reloadData = useCallback(async (cafeId: string) => {
    const [custRes, logRes, ordRes] = await Promise.all([
      supabase
        .from("customers")
        .select("*")
        .eq("cafe_id", cafeId)
        .order("points", { ascending: false }),
      supabase
        .from("loyalty_logs")
        .select("*, customers(name, phone)")
        .eq("cafe_id", cafeId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("orders")
        .select("id, order_number, customer_phone, total_amount, created_at")
        .eq("cafe_id", cafeId)
        .not("customer_phone", "is", null)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    if (!custRes.error && custRes.data) {
      setCustomers(custRes.data as Customer[]);
    }
    if (!logRes.error && logRes.data) {
      setLogs(logRes.data as LoyaltyLog[]);
    }
    if (!ordRes.error && ordRes.data) {
      setPhoneOrders(ordRes.data as PhoneOrder[]);
    }
  }, []);

  useEffect(() => {
    if (!slug) return;
    let active = true;

    async function init() {
      const { data: cafeData, error: cafeError } = await supabase
        .from("cafes")
        .select("id, name, slug, plan, currency")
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

      if (PLANS[typedCafe.plan].allowLoyaltyAndPayroll) {
        await reloadData(typedCafe.id);
      }
      if (active) setLoading(false);
    }

    void init();

    return () => {
      active = false;
    };
  }, [slug, reloadData]);

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!cafe || !name.trim() || !phone.trim()) return;

    setSaving(true);
    const { error } = await supabase.from("customers").insert({
      cafe_id: cafe.id,
      name: name.trim(),
      phone: phone.trim(),
      tier,
      favorite_drink: favoriteDrink.trim() || null,
      notes: notes.trim() || null,
    });
    setSaving(false);

    if (error) {
      alert(`تعذّر إضافة العميل: ${error.message}`);
      return;
    }

    setName("");
    setPhone("");
    setTier("عادي");
    setFavoriteDrink("");
    setNotes("");
    await reloadData(cafe.id);
  }

  async function adjustPoints(
    customer: Customer,
    delta: number,
    reason: string
  ) {
    if (!cafe) return;
    const nextPoints = customer.points + delta;
    if (nextPoints < 0) {
      alert(`رصيد النقاط الحالي (${customer.points}) لا يكفي للاستبدال.`);
      return;
    }

    const nextTier: CustomerTier =
      nextPoints >= 100
        ? "VIP"
        : nextPoints >= 50 && customer.tier === "عادي"
        ? "فضي"
        : customer.tier;

    const { error } = await supabase
      .from("customers")
      .update({ points: nextPoints, tier: nextTier })
      .eq("id", customer.id);

    if (error) {
      alert("تعذّر تحديث النقاط.");
      return;
    }

    await supabase.from("loyalty_logs").insert({
      cafe_id: cafe.id,
      customer_id: customer.id,
      points_change: delta,
      reason,
    });

    await reloadData(cafe.id);
  }

  async function changeTier(customer: Customer, nextTier: CustomerTier) {
    if (!cafe) return;
    const { error } = await supabase
      .from("customers")
      .update({ tier: nextTier })
      .eq("id", customer.id);

    if (!error) {
      await reloadData(cafe.id);
    }
  }

  async function awardPointsForOrder(order: PhoneOrder) {
    if (!cafe) return;
    const earned = Math.max(1, Math.floor(Number(order.total_amount) / 10));
    const existing = customers.find((c) => c.phone === order.customer_phone);

    if (existing) {
      await supabase
        .from("customers")
        .update({
          points: existing.points + earned,
          total_spent:
            Number(existing.total_spent) + Number(order.total_amount),
          orders_count: existing.orders_count + 1,
        })
        .eq("id", existing.id);

      await supabase.from("loyalty_logs").insert({
        cafe_id: cafe.id,
        customer_id: existing.id,
        points_change: earned,
        reason: `نقاط أوردر #${order.order_number}`,
      });
    } else {
      const { data: created } = await supabase
        .from("customers")
        .insert({
          cafe_id: cafe.id,
          name: `عميل ${order.customer_phone}`,
          phone: order.customer_phone,
          points: earned,
          total_spent: Number(order.total_amount),
          orders_count: 1,
          tier: "عادي",
        })
        .select("id")
        .single();

      if (created) {
        await supabase.from("loyalty_logs").insert({
          cafe_id: cafe.id,
          customer_id: (created as { id: string }).id,
          points_change: earned,
          reason: `تسجيل ونقاط أوردر #${order.order_number}`,
        });
      }
    }

    alert(`✅ تم إضافة ${earned} نقطة لرقم ${order.customer_phone}`);
    await reloadData(cafe.id);
  }

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const matchTier = tierFilter === "الكل" || c.tier === tierFilter;
      const q = search.trim();
      const matchSearch = !q || c.name.includes(q) || c.phone.includes(q);
      return matchTier && matchSearch;
    });
  }, [customers, tierFilter, search]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
        جاري تحميل نظام الولاء والعملاء...
      </main>
    );
  }

  if (errorMsg || !cafe) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white p-6 rounded-2xl border border-red-200 text-red-700">
          {errorMsg ?? "حدث خطأ غير متوقع."}
        </div>
      </main>
    );
  }

  if (!PLANS[cafe.plan].allowLoyaltyAndPayroll) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white p-8 rounded-3xl border border-amber-300 text-center max-w-md space-y-3">
          <h1 className="text-2xl font-bold">🔒 ميزة الولاء وعملاء VIP</h1>
          <p className="text-sm text-slate-600">
            هذه الميزة متاحة في <strong>الباقة المتكاملة (VIP)</strong>. باقتك الحالية هي:{" "}
            <strong>{PLANS[cafe.plan].name}</strong>.
          </p>
          <Link
            href={`/owner/${cafe.slug}`}
            className="inline-block px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold"
          >
            العودة للوحة الأونر
          </Link>
        </div>
      </main>
    );
  }

  const vipCount = customers.filter((c) => c.tier === "VIP").length;
  const totalPoints = customers.reduce((s, c) => s + c.points, 0);

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 pb-14">
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-4 shadow">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">
              🎁 الولاء والعملاء المميزون (VIP): {cafe.name}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              إدارة نقاط العملاء والمكافآت والمشروبات المفضلة — {PLATFORM_NAME}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/owner/${cafe.slug}`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15"
            >
              👑 المنيو و QR
            </Link>
            <Link
              href={`/owner/${cafe.slug}/inventory`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15"
            >
              📦 المخزون
            </Link>
            <Link
              href={`/owner/${cafe.slug}/payroll`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-400 text-slate-950"
            >
              👥 الرواتب
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 space-y-6">
        <section className="grid grid-cols-3 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">إجمالي العملاء المسجلين</p>
            <p className="text-2xl font-bold mt-0.5">{customers.length}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">عملاء VIP</p>
            <p className="text-2xl font-bold text-amber-600 mt-0.5">
              {vipCount}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">إجمالي النقاط المتاحة</p>
            <p className="text-2xl font-bold text-emerald-700 mt-0.5">
              {totalPoints}
            </p>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* نموذج إضافة عميل + طلبات العملاء الأخيرة */}
          <div className="lg:col-span-4 space-y-5">
            <form
              onSubmit={(e) => void handleAddCustomer(e)}
              className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-lg">➕ تسجيل عميل جديد</h2>
              <input
                type="text"
                required
                placeholder="اسم العميل"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <input
                type="tel"
                required
                placeholder="رقم الجوال"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as CustomerTier)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                <option value="عادي">فئة: عادي</option>
                <option value="فضي">فئة: فضي</option>
                <option value="VIP">فئة: VIP ⭐</option>
              </select>
              <input
                type="text"
                placeholder="مشروبه المعتاد (مثال: فلات وايت بدون سكر)"
                value={favoriteDrink}
                onChange={(e) => setFavoriteDrink(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <input
                type="text"
                placeholder="ملاحظات خاصة للعميل (اختياري)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-2xl bg-slate-900 text-white font-bold text-sm"
              >
                {saving ? "جاري الحفظ..." : "حفظ العميل"}
              </button>
            </form>

            {/* طلبات واردة برقم الجوال لمنح النقاط بضغطة */}
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="font-bold text-base">
                📱 طلبات حديثة برقم الجوال
              </h2>
              {phoneOrders.length === 0 ? (
                <p className="text-xs text-slate-500">
                  لا توجد طلبات تحتوي على رقم جوال بعد.
                </p>
              ) : (
                <div className="space-y-2">
                  {phoneOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold">
                          أوردر #{ord.order_number} ({ord.total_amount}{" "}
                          {cafe.currency})
                        </p>
                        <p className="text-slate-500">{ord.customer_phone}</p>
                      </div>
                      <button
                        onClick={() => void awardPointsForOrder(ord)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-bold shrink-0"
                      >
                        + منح نقاط
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* قائمة العملاء وسجل النقاط */}
          <div className="lg:col-span-8 space-y-6">
            <section className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="search"
                  placeholder="🔍 ابحث بالاسم أو رقم الجوال..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="px-3.5 py-2 text-sm border border-slate-300 rounded-xl w-64"
                />
                <div className="flex gap-1.5">
                  {(["الكل", "VIP", "فضي", "عادي"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTierFilter(t)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold ${
                        tierFilter === t
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredCustomers.map((c) => (
                  <div key={c.id} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-base">{c.name}</span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              c.tier === "VIP"
                                ? "bg-amber-400 text-slate-950"
                                : c.tier === "فضي"
                                ? "bg-slate-200 text-slate-800"
                                : "bg-stone-100 text-stone-600"
                            }`}
                          >
                            {c.tier === "VIP" ? "⭐ VIP" : c.tier}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          📱 {c.phone} | 💎 الرصيد:{" "}
                          <strong className="text-emerald-700">
                            {c.points} نقطة
                          </strong>{" "}
                          | إجمالي إنفاق: {c.total_spent} {cafe.currency}
                        </p>
                        {c.favorite_drink && (
                          <p className="text-xs text-amber-800 mt-1">
                            ☕ المعتاد: {c.favorite_drink}
                          </p>
                        )}
                        {c.notes && (
                          <p className="text-xs text-slate-500">
                            📝 {c.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          onClick={() =>
                            void adjustPoints(c, 10, "مكافأة شراء (+10)")
                          }
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200"
                        >
                          +10 نقاط
                        </button>
                        <button
                          onClick={() =>
                            void adjustPoints(c, -50, "استبدال مشروب مجاني")
                          }
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200"
                        >
                          🎁 استبدال (-50)
                        </button>
                        {c.tier !== "VIP" && (
                          <button
                            onClick={() => void changeTier(c, "VIP")}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white"
                          >
                            ترقية لـ VIP
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* سجل النقاط */}
            <section className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-2">
              <h2 className="font-bold text-base">سجل حركات النقاط الأخير</h2>
              {logs.length === 0 ? (
                <p className="text-xs text-slate-500">لا توجد حركات مسجلة بعد.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {logs.map((l) => (
                    <div
                      key={l.id}
                      className="py-2 flex items-center justify-between"
                    >
                      <span>
                        <strong>{l.customers?.name ?? "عميل"}</strong> —{" "}
                        {l.reason}
                      </span>
                      <span
                        className={`font-bold ${
                          l.points_change >= 0
                            ? "text-emerald-700"
                            : "text-amber-700"
                        }`}
                      >
                        {l.points_change > 0 ? "+" : ""}
                        {l.points_change} نقطة
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LoyaltyPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
          جاري تحميل نظام الولاء...
        </main>
      }
    >
      <LoyaltyContent />
    </Suspense>
  );
}