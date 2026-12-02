"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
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
  description: string | null;
  badge: string | null;
  is_available: boolean;
};

type CafeTable = {
  id: string;
  table_number: string;
  qr_token: string;
};

type TabKey = "menu" | "qr";

function OwnerContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("menu");

  // حقول إضافة صنف جديد للمنيو
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("مشروبات ساخنة");
  const [newPrice, setNewPrice] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newBadge, setNewBadge] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  // حقول الطاولات والـ QR
  const [newTableNumber, setNewTableNumber] = useState("");
  const [savingTable, setSavingTable] = useState(false);
  const [siteOrigin, setSiteOrigin] = useState("");
  const [generalQrImg, setGeneralQrImg] = useState("");
  const [tableQrImgs, setTableQrImgs] = useState<Record<string, string>>({});

  const buildAllQRCodes = useCallback(
    async (cafeSlug: string, tableList: CafeTable[], origin: string) => {
      const generalUrl = `${origin}/m/${cafeSlug}`;
      const generalImg = await QRCode.toDataURL(generalUrl, {
        width: 300,
        margin: 2,
      });

      const entries = await Promise.all(
        tableList.map(async (t) => {
          const url = `${origin}/m/${cafeSlug}?table=${encodeURIComponent(
            t.table_number
          )}&token=${encodeURIComponent(t.qr_token)}`;
          const dataUrl = await QRCode.toDataURL(url, {
            width: 300,
            margin: 2,
          });
          return [t.id, dataUrl] as const;
        })
      );

      setGeneralQrImg(generalImg);
      setTableQrImgs(Object.fromEntries(entries));
    },
    []
  );

  useEffect(() => {
    if (!slug) return;
    let active = true;

    async function loadOwnerData() {
      const origin = window.location.origin;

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

      const [menuRes, tablesRes] = await Promise.all([
        supabase
          .from("menu_items")
          .select("id, name, category, price, description, badge, is_available")
          .eq("cafe_id", typedCafe.id)
          .order("category", { ascending: true }),
        supabase
          .from("cafe_tables")
          .select("id, table_number, qr_token")
          .eq("cafe_id", typedCafe.id)
          .order("table_number", { ascending: true }),
      ]);

      if (!active) return;

      const menuList = (menuRes.data as MenuItem[]) ?? [];
      const tableList = (tablesRes.data as CafeTable[]) ?? [];

      setCafe(typedCafe);
      setSiteOrigin(origin);
      setMenu(menuList);
      setTables(tableList);
      await buildAllQRCodes(typedCafe.slug, tableList, origin);
      if (active) setLoading(false);
    }

    void loadOwnerData();

    return () => {
      active = false;
    };
  }, [slug, buildAllQRCodes]);

  async function handleAddMenuItem(e: React.FormEvent) {
    e.preventDefault();
    if (!cafe || !newName.trim() || !newPrice) return;

    setSavingItem(true);
    const { data, error } = await supabase
      .from("menu_items")
      .insert({
        cafe_id: cafe.id,
        name: newName.trim(),
        category: newCategory.trim() || "مشروبات ساخنة",
        price: Number(newPrice),
        description: newDescription.trim() || null,
        badge: newBadge.trim() || null,
        is_available: true,
      })
      .select("id, name, category, price, description, badge, is_available")
      .single();

    setSavingItem(false);

    if (error || !data) {
      alert(`تعذّر إضافة الصنف: ${error?.message ?? "حاول مرة أخرى"}`);
      return;
    }

    setMenu((prev) => [...prev, data as MenuItem]);
    setNewName("");
    setNewPrice("");
    setNewDescription("");
    setNewBadge("");
  }

  async function toggleItemAvailability(item: MenuItem) {
    const nextVal = !item.is_available;
    setMenu((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, is_available: nextVal } : m))
    );

    const { error } = await supabase
      .from("menu_items")
      .update({ is_available: nextVal })
      .eq("id", item.id);

    if (error) {
      alert("تعذّر تحديث حالة الصنف.");
      setMenu((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, is_available: item.is_available } : m
        )
      );
    }
  }

  async function updateItemPrice(item: MenuItem) {
    const input = window.prompt(
      `أدخل السعر الجديد لصنف "${item.name}":`,
      String(item.price)
    );
    if (input === null) return;
    const parsed = Number(input);
    if (Number.isNaN(parsed) || parsed <= 0) {
      alert("من فضلك أدخل رقمًا صحيحًا أكبر من صفر.");
      return;
    }

    setMenu((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, price: parsed } : m))
    );

    const { error } = await supabase
      .from("menu_items")
      .update({ price: parsed })
      .eq("id", item.id);

    if (error) alert("تعذّر تعديل السعر.");
  }

  async function deleteMenuItem(item: MenuItem) {
    if (!window.confirm(`هل تريد حذف "${item.name}" من المنيو؟`)) return;
    const { error } = await supabase
      .from("menu_items")
      .delete()
      .eq("id", item.id);

    if (error) {
      alert("تعذّر حذف الصنف.");
      return;
    }
    setMenu((prev) => prev.filter((m) => m.id !== item.id));
  }

  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault();
    if (!cafe || !newTableNumber.trim()) return;

    setSavingTable(true);
    const token = `tok-${crypto.randomUUID().slice(0, 8)}`;
    const { data, error } = await supabase
      .from("cafe_tables")
      .insert({
        cafe_id: cafe.id,
        table_number: newTableNumber.trim(),
        qr_token: token,
      })
      .select("id, table_number, qr_token")
      .single();

    setSavingTable(false);

    if (error || !data) {
      alert(`تعذّر إضافة الطاولة: ${error?.message ?? "تأكد أن الرقم غير مكرر"}`);
      return;
    }

    const updatedTables = [...tables, data as CafeTable];
    setTables(updatedTables);
    setNewTableNumber("");
    await buildAllQRCodes(cafe.slug, updatedTables, siteOrigin);
  }

  async function deleteTable(table: CafeTable) {
    if (!cafe) return;
    if (!window.confirm(`حذف طاولة "${table.table_number}"؟`)) return;

    const { error } = await supabase
      .from("cafe_tables")
      .delete()
      .eq("id", table.id);

    if (error) {
      alert("تعذّر حذف الطاولة.");
      return;
    }

    const updated = tables.filter((t) => t.id !== table.id);
    setTables(updated);
    await buildAllQRCodes(cafe.slug, updated, siteOrigin);
  }

  function downloadQr(dataUrl: string, filename: string) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    a.click();
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
        جاري تحميل لوحة إدارة المقهى...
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

  const planInfo = PLANS[cafe.plan];

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 pb-14">
      {/* الترويسة (تُخفى عند الطباعة) */}
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-4 shadow print:hidden">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl">👑</span>
              <h1 className="text-xl sm:text-2xl font-bold">
                لوحة تحكم الأونر: {cafe.name}
              </h1>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                {planInfo.name}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              إدارة المقهى بالكامل من مكان واحد — {PLATFORM_NAME}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/cashier/${cafe.slug}`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950"
            >
              🧾 شاشة الكاشير
            </Link>
            <Link
              href={`/m/${cafe.slug}`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15"
            >
              📱 منيو العميل
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 space-y-6">
        {/* شريط أقسام الأونر الموحد */}
        <nav className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-2 print:hidden">
          <button
            onClick={() => setActiveTab("menu")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition ${
              activeTab === "menu"
                ? "bg-slate-900 text-white"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            ☕ إدارة المنيو ({menu.length})
          </button>
          <button
            onClick={() => setActiveTab("qr")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition ${
              activeTab === "qr"
                ? "bg-slate-900 text-white"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            📲 رموز QR والطاولات ({tables.length})
          </button>
          <Link
            href={`/owner/${cafe.slug}/inventory`}
            className="px-4 py-2 rounded-xl text-sm font-bold text-slate-700 hover:bg-amber-50 hover:text-amber-900 border border-slate-200 transition"
          >
            📦 المخزون والهدر {!planInfo.allowInventory && "🔒"}
          </Link>
          <Link
            href={`/owner/${cafe.slug}/loyalty`}
            className="px-4 py-2 rounded-xl text-sm font-bold text-slate-700 hover:bg-amber-50 hover:text-amber-900 border border-slate-200 transition"
          >
            🎁 الولاء وعملاء VIP {!planInfo.allowLoyaltyAndPayroll && "🔒"}
          </Link>
          <Link
            href={`/owner/${cafe.slug}/payroll`}
            className="px-4 py-2 rounded-xl text-sm font-bold text-slate-700 hover:bg-amber-50 hover:text-amber-900 border border-slate-200 transition"
          >
            👥 الموظفون والرواتب {!planInfo.allowLoyaltyAndPayroll && "🔒"}
          </Link>
        </nav>

        {/* تبويب 1: إدارة المنيو */}
        {activeTab === "menu" && (
          <div className="grid gap-6 lg:grid-cols-12 items-start">
            <form
              onSubmit={(e) => void handleAddMenuItem(e)}
              className="lg:col-span-4 bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-lg text-slate-900">
                ➕ إضافة صنف جديد
              </h2>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  اسم المشروب أو الحلوى
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: آيس ماتشا لاتيه"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    القسم
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="مشروبات ساخنة">مشروبات ساخنة</option>
                    <option value="مشروبات باردة">مشروبات باردة</option>
                    <option value="حلويات">حلويات</option>
                    <option value="مخبوزات">مخبوزات</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    السعر ({cafe.currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.5"
                    placeholder="85"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  شارة مميزة (اختياري)
                </label>
                <select
                  value={newBadge}
                  onChange={(e) => setNewBadge(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                >
                  <option value="">بدون شارة</option>
                  <option value="الأكثر طلبًا">الأكثر طلبًا</option>
                  <option value="جديد">جديد</option>
                  <option value="مميز">مميز</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  وصف قصير (اختياري)
                </label>
                <textarea
                  rows={2}
                  placeholder="وصف المكونات..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <button
                type="submit"
                disabled={savingItem}
                className="w-full py-2.5 rounded-2xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-sm disabled:opacity-50"
              >
                {savingItem ? "جاري الإضافة..." : "حفظ وإضافة للمنيو"}
              </button>
            </form>

            <div className="lg:col-span-8 bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="font-bold text-lg text-slate-900">
                قائمة الأصناف الحالية
              </h2>
              <div className="divide-y divide-slate-100">
                {menu.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {item.name}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {item.category}
                        </span>
                        {item.badge && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.price} {cafe.currency}
                        {item.description ? ` — ${item.description}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => void toggleItemAvailability(item)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                          item.is_available
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-slate-100 text-slate-500 border-slate-300"
                        }`}
                      >
                        {item.is_available ? "🟢 متاح" : "⛔ غير متاح"}
                      </button>
                      <button
                        onClick={() => void updateItemPrice(item)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
                      >
                        تعديل السعر
                      </button>
                      <button
                        onClick={() => void deleteMenuItem(item)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* تبويب 2: توليد وطباعة رموز QR */}
        {activeTab === "qr" && (
          <div className="space-y-6">
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4 print:hidden">
              <form
                onSubmit={(e) => void handleAddTable(e)}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  required
                  placeholder="رقم الطاولة (مثال: T-05)"
                  value={newTableNumber}
                  onChange={(e) => setNewTableNumber(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl w-44"
                />
                <button
                  type="submit"
                  disabled={savingTable}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold"
                >
                  {savingTable ? "جاري الإضافة..." : "+ إضافة طاولة و QR"}
                </button>
              </form>

              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-sm"
              >
                🖨️ طباعة جميع بطاقات QR
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">
              <div className="bg-white p-5 rounded-3xl border-2 border-amber-400 shadow-sm text-center flex flex-col items-center justify-between">
                <div>
                  <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-900 mb-2">
                    QR المنيو العام
                  </span>
                  <h3 className="font-bold text-lg">{cafe.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    امسح الكود لتصفح القائمة
                  </p>
                </div>

                {generalQrImg && (
                  <div className="my-4 p-2 bg-white border border-slate-200 rounded-2xl">
                    <Image
                      src={generalQrImg}
                      alt="QR المنيو العام"
                      width={180}
                      height={180}
                      unoptimized
                    />
                  </div>
                )}

                <div className="w-full space-y-2 print:hidden">
                  <button
                    onClick={() =>
                      downloadQr(generalQrImg, `menu-${cafe.slug}.png`)
                    }
                    className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    ⬇️ تحميل PNG
                  </button>
                  <Link
                    href={`/m/${cafe.slug}`}
                    target="_blank"
                    className="block w-full py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                  >
                    فتح الرابط للمعاينة
                  </Link>
                </div>
              </div>

              {tables.map((t) => {
                const qrImg = tableQrImgs[t.id];
                const tablePath = `/m/${cafe.slug}?table=${encodeURIComponent(
                  t.table_number
                )}&token=${encodeURIComponent(t.qr_token)}`;
                return (
                  <div
                    key={t.id}
                    className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm text-center flex flex-col items-center justify-between"
                  >
                    <div>
                      <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-800 mb-2">
                        🪑 طاولة {t.table_number}
                      </span>
                      <h3 className="font-bold text-lg">{cafe.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        امسح الكود للطلب من طاولتك مباشرة
                      </p>
                    </div>

                    {qrImg && (
                      <div className="my-4 p-2 bg-white border border-slate-200 rounded-2xl">
                        <Image
                          src={qrImg}
                          alt={`QR طاولة ${t.table_number}`}
                          width={180}
                          height={180}
                          unoptimized
                        />
                      </div>
                    )}

                    <div className="w-full space-y-2 print:hidden">
                      <div className="flex gap-2">
                        <button
                          onClick={() =>
                            downloadQr(
                              qrImg,
                              `table-${t.table_number}-${cafe.slug}.png`
                            )
                          }
                          className="flex-1 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                        >
                          ⬇️ تحميل PNG
                        </button>
                        <button
                          onClick={() => void deleteTable(t)}
                          className="px-3 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-bold"
                        >
                          حذف
                        </button>
                      </div>
                      <Link
                        href={tablePath}
                        target="_blank"
                        className="block w-full py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                      >
                        تجربة الطلب من الطاولة
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default function OwnerPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
          جاري تحميل لوحة الأونر...
        </main>
      }
    >
      <OwnerContent />
    </Suspense>
  );
}