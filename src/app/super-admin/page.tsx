"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { PLANS, PLATFORM_NAME, type PlanKey } from "@/lib/plans";

type SubscriptionStatus = "active" | "trial" | "expired";

type CafeRecord = {
  id: string;
  name: string;
  slug: string;
  plan: PlanKey;
  subscription_status: SubscriptionStatus;
  subscription_ends_at: string;
  currency: string;
  owner_name: string | null;
  owner_phone: string | null;
  owner_pin: string;
  cashier_pin: string;
};

export default function SuperAdminPage() {
  const [authorized, setAuthorized] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [adminPin, setAdminPin] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [cafes, setCafes] = useState<CafeRecord[]>([]);
  const [loadingCafes, setLoadingCafes] = useState(false);

  // نموذج إضافة مقهى جديد
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [plan, setPlan] = useState<PlanKey>("pro");
  const [currency, setCurrency] = useState("ج.م");
  const [ownerPin, setOwnerPin] = useState("1234");
  const [cashierPin, setCashierPin] = useState("0000");
  const [seedDemoData, setSeedDemoData] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadCafes = useCallback(async () => {
    setLoadingCafes(true);
    const { data, error } = await supabase
      .from("cafes")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setCafes(data as CafeRecord[]);
    }
    setLoadingCafes(false);
  }, []);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      const res = await fetch("/api/auth");
      const json = (await res.json()) as {
        authenticated: boolean;
        session: { role: string } | null;
      };

      if (!active) return;

      if (json.authenticated && json.session?.role === "super_admin") {
        setAuthorized(true);
        await loadCafes();
      }
      if (active) setCheckingAuth(false);
    }

    void checkSession();

    return () => {
      active = false;
    };
  }, [loadCafes]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);

    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "super_admin", pin: adminPin }),
    });

    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      setAuthError(err.error ?? "فشل تسجيل الدخول");
      return;
    }

    setAuthorized(true);
    setAdminPin("");
    await loadCafes();
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" });
    setAuthorized(false);
  }

  async function handleCreateCafe(e: React.FormEvent) {
    e.preventDefault();
    const cleanSlug = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "-")
      .replace(/-+/g, "-");

    if (!name.trim() || !cleanSlug) {
      alert("أدخل اسم المقهى ومعرّف الرابط بالإنجليزية (مثال: nile-cafe).");
      return;
    }

    setCreating(true);
    const endsAt = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data: created, error } = await supabase
      .from("cafes")
      .insert({
        name: name.trim(),
        slug: cleanSlug,
        plan,
        subscription_status: "active",
        subscription_ends_at: endsAt,
        currency: currency.trim() || "ج.م",
        owner_name: ownerName.trim() || null,
        owner_phone: ownerPhone.trim() || null,
        owner_pin: ownerPin.trim() || "1234",
        cashier_pin: cashierPin.trim() || "0000",
      })
      .select("id")
      .single();

    if (error || !created) {
      setCreating(false);
      alert(`تعذّر إنشاء المقهى: ${error?.message ?? "تأكد أن الرابط غير مكرر"}`);
      return;
    }

    const cafeId = (created as { id: string }).id;

    // إنشاء 3 طاولات افتراضية + أصناف منيو مبدئية حسب الاختيار
    await supabase.from("cafe_tables").insert([
      { cafe_id: cafeId, table_number: "T-01", qr_token: `tok-${crypto.randomUUID().slice(0, 8)}` },
      { cafe_id: cafeId, table_number: "T-02", qr_token: `tok-${crypto.randomUUID().slice(0, 8)}` },
      { cafe_id: cafeId, table_number: "T-03", qr_token: `tok-${crypto.randomUUID().slice(0, 8)}` },
    ]);

    if (seedDemoData) {
      await supabase.from("menu_items").insert([
        {
          cafe_id: cafeId,
          name: "إسبريسو دبل",
          category: "مشروبات ساخنة",
          price: 45,
          description: "قهوة إسبريسو مركزة محمصة طازجة",
          badge: "الأكثر طلبًا",
        },
        {
          cafe_id: cafeId,
          name: "آيس سبانش لاتيه",
          category: "مشروبات باردة",
          price: 75,
          description: "إسبريسو مثلج مع حليب مكثف محلى",
          badge: "جديد",
        },
        {
          cafe_id: cafeId,
          name: "مولتن كيك",
          category: "حلويات",
          price: 90,
          description: "كيك شوكولاتة ساخن مع آيس كريم",
          badge: "مميز",
        },
      ]);
    }

    setCreating(false);
    setName("");
    setSlug("");
    setOwnerName("");
    setOwnerPhone("");
    await loadCafes();
  }

  async function renew30Days(cafe: CafeRecord) {
    const baseDate = Math.max(
      Date.now(),
      new Date(cafe.subscription_ends_at).getTime()
    );
    const nextEnd = new Date(
      baseDate + 30 * 24 * 60 * 60 * 1000
    ).toISOString();

    await supabase
      .from("cafes")
      .update({
        subscription_status: "active",
        subscription_ends_at: nextEnd,
      })
      .eq("id", cafe.id);

    await loadCafes();
  }

  async function toggleStatus(cafe: CafeRecord) {
    const next: SubscriptionStatus =
      cafe.subscription_status === "expired" ? "active" : "expired";

    await supabase
      .from("cafes")
      .update({ subscription_status: next })
      .eq("id", cafe.id);

    await loadCafes();
  }

  async function changePlan(cafe: CafeRecord, nextPlan: PlanKey) {
    await supabase
      .from("cafes")
      .update({ plan: nextPlan })
      .eq("id", cafe.id);

    await loadCafes();
  }

  const stats = useMemo(() => {
    const activeCafes = cafes.filter(
      (c) => c.subscription_status === "active"
    );
    const mrr = activeCafes.reduce(
      (sum, c) => sum + PLANS[c.plan].priceMonthly,
      0
    );
    return {
      total: cafes.length,
      activeCount: activeCafes.length,
      mrr,
    };
  }, [cafes]);

  if (checkingAuth) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300">
        جاري التحقق من الجلسة...
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6">
        <form
          onSubmit={(e) => void handleLogin(e)}
          className="w-full max-w-sm bg-slate-900 border border-slate-800 p-7 rounded-3xl shadow-2xl space-y-4 text-center"
        >
          <span className="text-4xl block">🛡️</span>
          <h1 className="text-xl font-bold">إدارة منصة {PLATFORM_NAME}</h1>
          <p className="text-xs text-slate-400">
            أدخل الرمز السري لصاحب المنصة (Super Admin PIN)
          </p>

          {authError && (
            <p className="text-xs bg-red-500/20 border border-red-500/40 text-red-200 p-2.5 rounded-xl">
              {authError}
            </p>
          )}

          <input
            type="password"
            required
            placeholder="الرمز السري (الافتراضي: 2026)"
            value={adminPin}
            onChange={(e) => setAdminPin(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-center tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-400"
          />

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm"
          >
            دخول للوحة التحكم
          </button>

          <Link
            href="/"
            className="block text-xs text-slate-400 hover:text-white pt-1"
          >
            العودة للصفحة الرئيسية
          </Link>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 pb-14">
      <header className="bg-slate-950 text-white px-4 sm:px-6 py-4 shadow">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">
              🛡️ لوحة مالك المنصة — {PLATFORM_NAME}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              إدارة المقاهي المشتركة، الباقات الشهرية، والتجديد
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20"
            >
              بوابة دخول العملاء/الكاشير
            </Link>
            <button
              onClick={() => void handleLogout()}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-red-500/20 text-red-200 hover:bg-red-500/30"
            >
              تسجيل خروج
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 space-y-6">
        {/* إحصائيات البيع والاشتراكات */}
        <section className="grid grid-cols-3 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">إجمالي المقاهي</p>
            <p className="text-2xl font-bold mt-0.5">{stats.total}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">الاشتراكات النشطة</p>
            <p className="text-2xl font-bold text-emerald-700 mt-0.5">
              {stats.activeCount}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">الدخل الشهري المتوقع (MRR)</p>
            <p className="text-xl sm:text-2xl font-bold text-amber-700 mt-0.5">
              {stats.mrr} <span className="text-xs">ج.م</span>
            </p>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* إنشاء حساب مقهى جديد */}
          <form
            onSubmit={(e) => void handleCreateCafe(e)}
            className="lg:col-span-4 bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3"
          >
            <h2 className="font-bold text-lg">➕ اشتراك مقهى جديد</h2>

            <input
              type="text"
              required
              placeholder="اسم المقهى (مثال: مقهى النيل)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />

            <input
              type="text"
              required
              dir="ltr"
              placeholder="nile-cafe (معرف الرابط بالإنجليزية)"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="اسم المالك"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <input
                type="tel"
                placeholder="جوال المالك"
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value as PlanKey)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                <option value="starter">الأساسية (299 ج.م)</option>
                <option value="pro">النمو Pro (599 ج.م)</option>
                <option value="vip">المتكاملة VIP (999 ج.م)</option>
              </select>
              <input
                type="text"
                placeholder="العملة"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  PIN الأونر
                </label>
                <input
                  type="text"
                  value={ownerPin}
                  onChange={(e) => setOwnerPin(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  PIN الكاشير
                </label>
                <input
                  type="text"
                  value={cashierPin}
                  onChange={(e) => setCashierPin(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
              <input
                type="checkbox"
                checked={seedDemoData}
                onChange={(e) => setSeedDemoData(e.target.checked)}
              />
              إنشاء 3 طاولات ومنيو مبدئي جاهز للمقهى فورًا
            </label>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
            >
              {creating ? "جاري التجهيز..." : "إنشاء وتفعيل المقهى"}
            </button>
          </form>

          {/* قائمة المقاهي المشتركة */}
          <section className="lg:col-span-8 bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="font-bold text-lg">
              المقاهي المشتركة ({cafes.length})
            </h2>

            {loadingCafes ? (
              <p className="text-sm text-slate-500">جاري التحميل...</p>
            ) : (
              <div className="divide-y divide-slate-100 space-y-3">
                {cafes.map((c) => {
                  const endsDate = new Date(
                    c.subscription_ends_at
                  ).toLocaleDateString("ar-EG");

                  return (
                    <div key={c.id} className="pt-3 first:pt-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-base">
                              {c.name}
                            </span>
                            <code className="text-xs bg-slate-100 px-2 py-0.5 rounded">
                              /{c.slug}
                            </code>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                                c.subscription_status === "active"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              {c.subscription_status === "active"
                                ? "🟢 نشط"
                                : "⛔ متوقف"}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            المالك: {c.owner_name ?? "غير محدد"} | ينتهي في:{" "}
                            {endsDate} | PIN الأونر:{" "}
                            <strong>{c.owner_pin}</strong> | الكاشير:{" "}
                            <strong>{c.cashier_pin}</strong>
                          </p>
                        </div>

                        <select
                          value={c.plan}
                          onChange={(e) =>
                            void changePlan(c, e.target.value as PlanKey)
                          }
                          className="px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded-xl bg-white"
                        >
                          <option value="starter">الأساسية</option>
                          <option value="pro">النمو Pro</option>
                          <option value="vip">المتكاملة VIP</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            onClick={() => void renew30Days(c)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200"
                          >
                            🔄 تجديد +30 يوم
                          </button>
                          <button
                            onClick={() => void toggleStatus(c)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200"
                          >
                            {c.subscription_status === "expired"
                              ? "▶️ إعادة تفعيل"
                              : "⏸️ إيقاف الاشتراك"}
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                          <Link
                            href={`/owner/${c.slug}`}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200"
                          >
                            👑 الأونر
                          </Link>
                          <Link
                            href={`/cashier/${c.slug}`}
                            className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-900 border border-sky-200"
                          >
                            🧾 الكاشير
                          </Link>
                          <Link
                            href={`/m/${c.slug}`}
                            className="px-2.5 py-1 rounded-lg bg-stone-100 text-stone-800 border border-stone-200"
                          >
                            📱 المنيو
                          </Link>
                        </div>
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