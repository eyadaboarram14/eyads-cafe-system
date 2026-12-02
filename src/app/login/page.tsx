"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PLATFORM_NAME } from "@/lib/plans";

export default function StaffLoginPage() {
  const router = useRouter();
  const [cafeSlug, setCafeSlug] = useState("saada");
  const [role, setRole] = useState<"owner" | "cashier">("cashier");
  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, cafeSlug, pin }),
    });

    setLoading(false);

    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      setErrorMsg(err.error ?? "بيانات الدخول غير صحيحة");
      return;
    }

    if (role === "owner") {
      router.push(`/owner/${cafeSlug.trim().toLowerCase()}`);
    } else {
      router.push(`/cashier/${cafeSlug.trim().toLowerCase()}`);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-b from-stone-900 to-amber-950 text-white p-6">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md bg-white text-slate-900 p-7 rounded-3xl shadow-2xl space-y-4"
      >
        <div className="text-center">
          <span className="text-4xl block mb-1">☕</span>
          <h1 className="text-2xl font-bold text-amber-950">
            دخول فريق المقهى
          </h1>
          <p className="text-xs text-slate-500 mt-1">{PLATFORM_NAME}</p>
        </div>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-3 rounded-xl text-center">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">
            معرّف المقهى (Slug)
          </label>
          <input
            type="text"
            required
            dir="ltr"
            placeholder="saada"
            value={cafeSlug}
            onChange={(e) => setCafeSlug(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">
            اختر الدور
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRole("cashier")}
              className={`py-2.5 rounded-xl text-sm font-bold border ${
                role === "cashier"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-slate-50 text-slate-700 border-slate-200"
              }`}
            >
              🧾 كاشير / باريستا
            </button>
            <button
              type="button"
              onClick={() => setRole("owner")}
              className={`py-2.5 rounded-xl text-sm font-bold border ${
                role === "owner"
                  ? "bg-amber-700 text-white border-amber-700"
                  : "bg-slate-50 text-slate-700 border-slate-200"
              }`}
            >
              👑 صاحب المقهى
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">
            الرمز السري (PIN)
          </label>
          <input
            type="password"
            required
            placeholder="الكاشير: 0000 | الأونر: 1234"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl text-center tracking-widest"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-2xl bg-amber-800 hover:bg-amber-900 text-white font-bold text-sm"
        >
          {loading ? "جاري التحقق..." : "دخول"}
        </button>

        <div className="flex justify-between text-xs text-slate-500 pt-1">
          <Link href="/" className="hover:text-slate-900">
            الرئيسية
          </Link>
          <Link href="/super-admin" className="hover:text-slate-900">
            دخول مالك المنصة
          </Link>
        </div>
      </form>
    </main>
  );
}