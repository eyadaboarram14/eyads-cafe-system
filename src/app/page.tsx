"use client";

import Link from "next/link";
import { PLANS, PLATFORM_NAME } from "@/lib/plans";

export default function PlatformHomePage() {
  const planList = [PLANS.starter, PLANS.pro, PLANS.vip];

  return (
    <main className="min-h-screen bg-gradient-to-b from-stone-950 via-stone-900 to-amber-950 text-stone-100">
      <header className="max-w-5xl mx-auto px-6 pt-6 flex items-center justify-between">
        <span className="font-bold text-lg text-amber-300">☕ {PLATFORM_NAME}</span>
        <div className="flex gap-2">
          <Link
            href="/login"
            className="px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15"
          >
            دخول الأونر والكاشير
          </Link>
          <Link
            href="/super-admin"
            className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-stone-950"
          >
            🛡️ إدارة المنصة
          </Link>
        </div>
      </header>

      <section className="max-w-5xl mx-auto px-6 pt-12 pb-12 text-center">
        <span className="inline-block px-4 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold mb-4">
          منصة إدارة المقاهي الذكية بنظام الباقات الشهرية
        </span>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white">
          ☕ {PLATFORM_NAME}
        </h1>
        <p className="mt-4 text-stone-300 max-w-2xl mx-auto text-base sm:text-lg leading-relaxed">
          نظام متكامل وسهل الاستخدام لصاحب المقهى والكاشير: منيو QR تفاعلي،
          طلب من الطاولة، شاشة كاشير تعمل أونلاين وأوفلاين، إدارة المخزون والهدر،
          وولاء العملاء والرواتب.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/m/saada"
            className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold transition shadow-lg shadow-amber-500/20"
          >
            📱 معاينة منيو العميل
          </Link>
          <Link
            href="/m/saada?table=T-01"
            className="px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold transition"
          >
            🪑 تجربة طلب الطاولة T-01
          </Link>
          <Link
            href="/login"
            className="px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold transition shadow-lg shadow-emerald-500/20"
          >
            🧾 دخول الكاشير / الأونر
          </Link>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-16">
        <h2 className="text-2xl font-bold text-center text-white mb-2">
          الباقات الشهرية لأصحاب المقاهي
        </h2>
        <p className="text-center text-stone-400 text-sm mb-8">
          اختر الباقة المناسبة لحجم مقهاك وابدأ خلال دقائق
        </p>

        <div className="grid gap-6 md:grid-cols-3">
          {planList.map((plan) => {
            const isPopular = plan.key === "pro";
            return (
              <div
                key={plan.key}
                className={`rounded-3xl p-6 flex flex-col justify-between border ${
                  isPopular
                    ? "bg-amber-900/40 border-amber-400 shadow-xl shadow-amber-950/50"
                    : "bg-white/5 border-white/10"
                }`}
              >
                <div>
                  {isPopular && (
                    <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-amber-400 text-stone-950 mb-3">
                      الأكثر طلبًا
                    </span>
                  )}
                  <h3 className="text-xl font-bold text-white">{plan.name}</h3>
                  <p className="text-sm text-stone-300 mt-1">{plan.tagline}</p>

                  <div className="mt-5 flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-amber-300">
                      {plan.priceMonthly}
                    </span>
                    <span className="text-sm text-stone-300">ج.م / شهريًا</span>
                  </div>

                  <ul className="mt-6 space-y-2.5 text-sm text-stone-200">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <span className="text-emerald-400">✓</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/login"
                  className={`mt-8 block text-center py-2.5 rounded-xl font-bold text-sm transition ${
                    isPopular
                      ? "bg-amber-400 hover:bg-amber-300 text-stone-950"
                      : "bg-white/10 hover:bg-white/20 text-white"
                  }`}
                >
                  ابدأ التجربة الآن
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}