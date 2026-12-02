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

type UnitType = "جرام" | "مل" | "قطعة" | "كيلو" | "لتر";
type LogType = "restock" | "usage" | "waste";

type Ingredient = {
  id: string;
  cafe_id: string;
  name: string;
  unit: UnitType;
  current_stock: number;
  min_threshold: number;
  cost_per_unit: number;
};

type InventoryLog = {
  id: string;
  ingredient_id: string;
  type: LogType;
  quantity_change: number;
  reason: string | null;
  estimated_cost: number;
  created_at: string;
  ingredients?: { name: string; unit: string } | null;
};

const WASTE_REASONS = [
  "انتهاء الصلاحية",
  "سكب أو كسر بالخطأ",
  "تحضير خاطئ",
  "تلف بسبب التخزين",
];

function InventoryContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // إضافة مادة خام جديدة
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<UnitType>("جرام");
  const [initialStock, setInitialStock] = useState("");
  const [minThreshold, setMinThreshold] = useState("");
  const [costPerUnit, setCostPerUnit] = useState("");
  const [savingNew, setSavingNew] = useState(false);

  // نموذج الحركة السريعة (توريد / استخدام / هدر)
  const [activeAction, setActiveAction] = useState<{
    ingredient: Ingredient;
    type: LogType;
  } | null>(null);
  const [actionQty, setActionQty] = useState("");
  const [actionReason, setActionReason] = useState("");
  const [savingAction, setSavingAction] = useState(false);

  const reloadData = useCallback(async (cafeId: string) => {
    const [ingRes, logRes] = await Promise.all([
      supabase
        .from("ingredients")
        .select("*")
        .eq("cafe_id", cafeId)
        .order("name", { ascending: true }),
      supabase
        .from("inventory_logs")
        .select("*, ingredients(name, unit)")
        .eq("cafe_id", cafeId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    if (!ingRes.error && ingRes.data) {
      setIngredients(ingRes.data as Ingredient[]);
    }
    if (!logRes.error && logRes.data) {
      setLogs(logRes.data as InventoryLog[]);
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

      if (PLANS[typedCafe.plan].allowInventory) {
        await reloadData(typedCafe.id);
      }
      if (active) setLoading(false);
    }

    void init();

    return () => {
      active = false;
    };
  }, [slug, reloadData]);

  async function handleAddIngredient(e: React.FormEvent) {
    e.preventDefault();
    if (!cafe || !name.trim()) return;

    setSavingNew(true);
    const { error } = await supabase.from("ingredients").insert({
      cafe_id: cafe.id,
      name: name.trim(),
      unit,
      current_stock: Number(initialStock || 0),
      min_threshold: Number(minThreshold || 0),
      cost_per_unit: Number(costPerUnit || 0),
    });

    setSavingNew(false);

    if (error) {
      alert(`تعذّر إضافة المادة: ${error.message}`);
      return;
    }

    setName("");
    setInitialStock("");
    setMinThreshold("");
    setCostPerUnit("");
    await reloadData(cafe.id);
  }

  async function handleSaveMovement(e: React.FormEvent) {
    e.preventDefault();
    if (!cafe || !activeAction) return;

    const qty = Number(actionQty);
    if (Number.isNaN(qty) || qty <= 0) {
      alert("أدخل كمية صحيحة أكبر من صفر.");
      return;
    }

    const { ingredient, type } = activeAction;
    const current = Number(ingredient.current_stock);

    if (type !== "restock" && qty > current) {
      alert(`الرصيد الحالي (${current} ${ingredient.unit}) لا يكفي لهذه العملية.`);
      return;
    }

    setSavingAction(true);

    const delta = type === "restock" ? qty : -qty;
    const nextStock = Number((current + delta).toFixed(2));
    const estimatedCost = Number(
      (qty * Number(ingredient.cost_per_unit)).toFixed(2)
    );

    const { error: updateErr } = await supabase
      .from("ingredients")
      .update({ current_stock: nextStock })
      .eq("id", ingredient.id);

    if (updateErr) {
      setSavingAction(false);
      alert("حدث خطأ أثناء تحديث الرصيد.");
      return;
    }

    await supabase.from("inventory_logs").insert({
      cafe_id: cafe.id,
      ingredient_id: ingredient.id,
      type,
      quantity_change: delta,
      reason:
        actionReason.trim() ||
        (type === "restock"
          ? "توريد جديد"
          : type === "waste"
          ? "هدر غير محدد"
          : "استخدام تشغيلي"),
      estimated_cost: estimatedCost,
    });

    setSavingAction(false);
    setActiveAction(null);
    setActionQty("");
    setActionReason("");
    await reloadData(cafe.id);
  }

  const lowStockItems = useMemo(
    () =>
      ingredients.filter(
        (i) => Number(i.current_stock) <= Number(i.min_threshold)
      ),
    [ingredients]
  );

  const totalWasteLoss = useMemo(
    () =>
      logs
        .filter((l) => l.type === "waste")
        .reduce((sum, l) => sum + Number(l.estimated_cost), 0),
    [logs]
  );

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
        جاري تحميل شاشة المخزون والهدر...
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

  if (!PLANS[cafe.plan].allowInventory) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white p-8 rounded-3xl border border-amber-300 text-center max-w-md space-y-3">
          <h1 className="text-2xl font-bold text-slate-900">
            🔒 ميزة المخزون والهدر
          </h1>
          <p className="text-sm text-slate-600">
            هذه الميزة متاحة بدءًا من <strong>باقة النمو (Pro)</strong>. باقتك الحالية هي:{" "}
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

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 pb-14">
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-4 shadow">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">
              📦 إدارة المخزون والهدر: {cafe.name}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              تتبع المواد الخام، تنبيهات النقص، وحساب خسائر الهدر — {PLATFORM_NAME}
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
              href={`/cashier/${cafe.slug}`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950"
            >
              🧾 شاشة الكاشير
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 space-y-6">
        {/* ملخص سريع */}
        <section className="grid grid-cols-3 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">إجمالي المواد بالمخزون</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {ingredients.length}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">أصناف أوشكت على النفاذ</p>
            <p className="text-2xl font-bold text-amber-600 mt-0.5">
              {lowStockItems.length}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">خسائر الهدر المسجلة</p>
            <p className="text-xl sm:text-2xl font-bold text-red-600 mt-0.5">
              {totalWasteLoss.toFixed(2)}{" "}
              <span className="text-xs">{cafe.currency}</span>
            </p>
          </div>
        </section>

        {/* شريط تنبيه نقص المخزون */}
        {lowStockItems.length > 0 && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 p-4 rounded-2xl">
            <p className="font-bold text-sm">
              ⚠️ تنبيه نقص مخزون ({lowStockItems.length} أصناف تحتاج توريد):
            </p>
            <p className="text-xs mt-1 text-amber-800">
              {lowStockItems
                .map((i) => `${i.name} (${i.current_stock} ${i.unit})`)
                .join(" · ")}
            </p>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* إضافة مادة جديدة */}
          <form
            onSubmit={(e) => void handleAddIngredient(e)}
            className="lg:col-span-4 bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3"
          >
            <h2 className="font-bold text-lg">➕ إضافة صنف مخزون جديد</h2>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                اسم المادة الخام
              </label>
              <input
                type="text"
                required
                placeholder="مثال: شاي أخضر / سكر أبيض"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  الوحدة
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as UnitType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                >
                  <option value="جرام">جرام</option>
                  <option value="كيلو">كيلو</option>
                  <option value="مل">مل</option>
                  <option value="لتر">لتر</option>
                  <option value="قطعة">قطعة</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  الرصيد الحالي
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  placeholder="1000"
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  حد التنبيه الأدنى
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  placeholder="200"
                  value={minThreshold}
                  onChange={(e) => setMinThreshold(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  تكلفة الوحدة ({cafe.currency})
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  placeholder="1.5"
                  value={costPerUnit}
                  onChange={(e) => setCostPerUnit(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingNew}
              className="w-full py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
            >
              {savingNew ? "جاري الحفظ..." : "إضافة للمخزون"}
            </button>
          </form>

          {/* قائمة المخزون وأزرار التوريد والاستخدام والهدر */}
          <div className="lg:col-span-8 space-y-6">
            <section className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="font-bold text-lg">أرصدة المخزون الحالية</h2>

              <div className="divide-y divide-slate-100">
                {ingredients.map((item) => {
                  const isLow =
                    Number(item.current_stock) <= Number(item.min_threshold);
                  const isEditingThis =
                    activeAction?.ingredient.id === item.id;

                  return (
                    <div key={item.id} className="py-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">
                              {item.name}
                            </span>
                            {isLow && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                                ⚠️ منخفض
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            الرصيد:{" "}
                            <strong className="text-slate-800">
                              {item.current_stock} {item.unit}
                            </strong>{" "}
                            | حد التنبيه: {item.min_threshold} | التكلفة:{" "}
                            {item.cost_per_unit} {cafe.currency}/{item.unit}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            onClick={() => {
                              setActiveAction({ ingredient: item, type: "restock" });
                              setActionQty("");
                              setActionReason("");
                            }}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                          >
                            ➕ توريد
                          </button>
                          <button
                            onClick={() => {
                              setActiveAction({ ingredient: item, type: "usage" });
                              setActionQty("");
                              setActionReason("");
                            }}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100"
                          >
                            ☕ استخدام
                          </button>
                          <button
                            onClick={() => {
                              setActiveAction({ ingredient: item, type: "waste" });
                              setActionQty("");
                              setActionReason("");
                            }}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                          >
                            🗑️ تسجيل هدر
                          </button>
                        </div>
                      </div>

                      {/* نموذج تسجيل الحركة المفتوح */}
                      {isEditingThis && activeAction && (
                        <form
                          onSubmit={(e) => void handleSaveMovement(e)}
                          className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl space-y-2.5"
                        >
                          <p className="text-xs font-bold text-slate-800">
                            {activeAction.type === "restock" &&
                              `➕ توريد كمية جديدة إلى "${item.name}"`}
                            {activeAction.type === "usage" &&
                              `☕ خصم استخدام يومي من "${item.name}"`}
                            {activeAction.type === "waste" &&
                              `🗑️ تسجيل هدر/تلف من "${item.name}"`}
                          </p>

                          <div className="grid sm:grid-cols-2 gap-2">
                            <input
                              type="number"
                              required
                              min="0.01"
                              step="0.01"
                              placeholder={`الكمية (${item.unit})`}
                              value={actionQty}
                              onChange={(e) => setActionQty(e.target.value)}
                              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                            />
                            <input
                              type="text"
                              placeholder="السبب أو ملاحظة (اختياري)"
                              value={actionReason}
                              onChange={(e) => setActionReason(e.target.value)}
                              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                            />
                          </div>

                          {activeAction.type === "waste" && (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap gap-1.5">
                                {WASTE_REASONS.map((r) => (
                                  <button
                                    key={r}
                                    type="button"
                                    onClick={() => setActionReason(r)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                      actionReason === r
                                        ? "bg-red-600 text-white border-red-600"
                                        : "bg-white text-slate-700 border-slate-200"
                                    }`}
                                  >
                                    {r}
                                  </button>
                                ))}
                              </div>
                              {Number(actionQty) > 0 && (
                                <p className="text-xs font-bold text-red-700">
                                  الخسارة المالية المُقدّرة:{" "}
                                  {(
                                    Number(actionQty) *
                                    Number(item.cost_per_unit)
                                  ).toFixed(2)}{" "}
                                  {cafe.currency}
                                </p>
                              )}
                            </div>
                          )}

                          <div className="flex gap-2">
                            <button
                              type="submit"
                              disabled={savingAction}
                              className="px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
                            >
                              {savingAction ? "جاري الحفظ..." : "تأكيد الحركة"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveAction(null)}
                              className="px-4 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                            >
                              إلغاء
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* سجل آخر الحركات والهدر */}
            <section className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="font-bold text-lg">سجل آخر الحركات والهدر</h2>
              {logs.length === 0 ? (
                <p className="text-sm text-slate-500">
                  لم يتم تسجيل أي حركات بعد — جرّب تسجيل توريد أو هدر من الأعلى.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span
                          className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full ml-2 ${
                            log.type === "restock"
                              ? "bg-emerald-100 text-emerald-800"
                              : log.type === "waste"
                              ? "bg-red-100 text-red-700"
                              : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {log.type === "restock"
                            ? "توريد"
                            : log.type === "waste"
                            ? "هدر"
                            : "استخدام"}
                        </span>
                        <span className="font-bold">
                          {log.ingredients?.name ?? "صنف"}
                        </span>
                        <span className="text-slate-500 text-xs mr-2">
                          ({log.quantity_change > 0 ? "+" : ""}
                          {log.quantity_change} {log.ingredients?.unit ?? ""})
                        </span>
                        {log.reason && (
                          <p className="text-xs text-slate-500 mt-0.5">
                            السبب: {log.reason}
                          </p>
                        )}
                      </div>

                      {log.type === "waste" && (
                        <span className="text-xs font-bold text-red-700">
                          خسارة: {log.estimated_cost} {cafe.currency}
                        </span>
                      )}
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

export default function InventoryPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
          جاري تحميل المخزون...
        </main>
      }
    >
      <InventoryContent />
    </Suspense>
  );
}