"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Coffee, CreditCard, LayoutDashboard, Sparkles } from "lucide-react";
import { Button, Field, Input, cn, toast } from "@/components/ui";
import { api } from "@/lib/client";
import { PLATFORM_NAME } from "@/lib/plans";

export default function LoginPage() {
  const router = useRouter();
  const [slug, setSlug] = useState("");
  const [role, setRole] = useState<"owner" | "cashier">("owner");
  const [busy, setBusy] = useState(false);

  function go(e?: React.FormEvent) {
    e?.preventDefault();
    const s = slug.trim().toLowerCase();
    if (!s) return toast("اكتب معرّف المقهى (slug)", "err");
    router.push(`/${role}/${s}`);
  }

  async function demo() {
    setBusy(true);
    try {
      await api("/api/demo", "POST");
      setSlug("demo");
      toast("تم تجهيز المقهى التجريبي: PIN المالك 1234 — PIN الكاشير 0000");
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر إنشاء النسخة التجريبية", "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-5">
      <div className="animate-pop w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-600 text-white">
            <Coffee size={28} />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">{PLATFORM_NAME}</h1>
          <p className="mt-1 text-sm text-slate-500">سجّل الدخول إلى مقهاك</p>
        </div>

        <form onSubmit={go} className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["owner", "المالك", <LayoutDashboard key="o" size={18} />],
                ["cashier", "الكاشير", <CreditCard key="c" size={18} />],
              ] as const
            ).map(([k, label, icon]) => (
              <button
                type="button"
                key={k}
                onClick={() => setRole(k)}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-xl border-2 py-3 text-sm font-bold transition",
                  role === k ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-500 hover:border-slate-300"
                )}
              >
                {icon} {label}
              </button>
            ))}
          </div>
          <Field label="معرّف المقهى" hint="مثال: demo أو اسم الفرع الذي أعطاه لك الدعم">
            <Input dir="ltr" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="my-cafe" className="text-left" />
          </Field>
          <Button type="submit" size="lg" className="w-full">
            متابعة
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <span className="h-px flex-1 bg-slate-200" /> أو <span className="h-px flex-1 bg-slate-200" />
        </div>
        <Button variant="secondary" className="w-full" onClick={() => void demo()} disabled={busy}>
          <Sparkles size={16} /> {busy ? "جاري التجهيز..." : "جرّب مقهى تجريبي جاهز"}
        </Button>

        <div className="mt-5 flex justify-between text-xs">
          <Link href="/" className="font-semibold text-slate-500 hover:text-indigo-600">
            الصفحة الرئيسية
          </Link>
          <Link href="/super-admin" className="font-semibold text-slate-500 hover:text-indigo-600">
            إدارة المنصة
          </Link>
        </div>
      </div>
    </main>
  );
}
