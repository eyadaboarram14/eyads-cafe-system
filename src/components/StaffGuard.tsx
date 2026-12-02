"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PLATFORM_NAME } from "@/lib/plans";

type StaffGuardProps = {
  requiredRole: "owner" | "cashier";
  children: React.ReactNode;
};

type SessionData = {
  role: "super_admin" | "owner" | "cashier";
  cafeSlug?: string;
};

function GuardContent({ requiredRole, children }: StaffGuardProps) {
  const params = useParams<{ slug: string }>();
  const slug = (params?.slug ?? "").toLowerCase();

  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  const [loginRole, setLoginRole] = useState<"owner" | "cashier" | "super_admin">(
    requiredRole
  );
  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;

    async function verify() {
      try {
        const res = await fetch("/api/auth");
        const json = (await res.json()) as {
          authenticated: boolean;
          session: SessionData | null;
        };

        if (!active) return;

        const s = json.session;
        const ok =
          Boolean(json.authenticated && s) &&
          (s?.role === "super_admin" ||
            (requiredRole === "owner" &&
              s?.role === "owner" &&
              s?.cafeSlug === slug) ||
            (requiredRole === "cashier" &&
              (s?.role === "owner" || s?.role === "cashier") &&
              s?.cafeSlug === slug));

        setAuthorized(ok);
      } catch {
        // دعم استمرار الكاشير المسجّل مسبقًا عند انقطاع الإنترنت
        if (
          active &&
          requiredRole === "cashier" &&
          window.localStorage.getItem(`eyad_offline_auth_${slug}`) === "ok"
        ) {
          setAuthorized(true);
        }
      }

      if (active) setChecking(false);
    }

    void verify();

    return () => {
      active = false;
    };
  }, [slug, requiredRole]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: loginRole, cafeSlug: slug, pin }),
    });

    setSubmitting(false);

    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      setErrorMsg(err.error ?? "رمز الدخول غير صحيح.");
      return;
    }

    try {
      window.localStorage.setItem(`eyad_offline_auth_${slug}`, "ok");
    } catch {
      // تجاهل
    }
    setPin("");
    setAuthorized(true);
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" });
    try {
      window.localStorage.removeItem(`eyad_offline_auth_${slug}`);
    } catch {
      // تجاهل
    }
    setAuthorized(false);
  }

  if (checking) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
        جاري التحقق من صلاحية الدخول...
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6">
        <form
          onSubmit={(e) => void handleUnlock(e)}
          className="w-full max-w-sm bg-white text-slate-900 p-7 rounded-3xl shadow-2xl space-y-4"
        >
          <div className="text-center">
            <span className="text-4xl block mb-1">🔐</span>
            <h1 className="text-xl font-bold">
              {requiredRole === "owner"
                ? "دخول لوحة الأونر"
                : "دخول شاشة الكاشير"}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              مقهى: <strong>{slug}</strong> — {PLATFORM_NAME}
            </p>
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-2.5 rounded-xl text-center">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {requiredRole === "cashier" && (
              <button
                type="button"
                onClick={() => setLoginRole("cashier")}
                className={`py-2 rounded-xl text-xs font-bold border ${
                  loginRole === "cashier"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                🧾 الكاشير
              </button>
            )}
            <button
              type="button"
              onClick={() => setLoginRole("owner")}
              className={`py-2 rounded-xl text-xs font-bold border ${
                loginRole === "owner"
                  ? "bg-amber-700 text-white border-amber-700"
                  : "bg-slate-50 text-slate-700 border-slate-200"
              }`}
            >
              👑 الأونر
            </button>
            {requiredRole === "owner" && (
              <button
                type="button"
                onClick={() => setLoginRole("super_admin")}
                className={`py-2 rounded-xl text-xs font-bold border ${
                  loginRole === "super_admin"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                🛡️ مالك المنصة
              </button>
            )}
          </div>

          <input
            type="password"
            required
            placeholder="أدخل الرمز السري (PIN)"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="w-full px-4 py-2.5 text-sm border border-slate-300 rounded-xl text-center tracking-widest"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
          >
            {submitting ? "جاري الفتح..." : "فتح الشاشة"}
          </button>

          <Link
            href={`/m/${slug}`}
            className="block text-center text-xs text-slate-500 hover:text-slate-900"
          >
            الانتقال لمنيو العميل
          </Link>
        </form>
      </main>
    );
  }

  return (
    <>
      {children}
      <button
        onClick={() => void handleLogout()}
        className="fixed bottom-4 left-4 z-50 px-3 py-1.5 rounded-full bg-slate-900/85 hover:bg-red-700 text-white text-[11px] font-bold shadow-lg print:hidden transition"
        title="قفل الشاشة وتسجيل الخروج"
      >
        🔒 قفل / خروج
      </button>
    </>
  );
}

export default function StaffGuard(props: StaffGuardProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
          جاري التحميل...
        </main>
      }
    >
      <GuardContent {...props} />
    </Suspense>
  );
}