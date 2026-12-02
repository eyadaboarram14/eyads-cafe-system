"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Coffee, Delete, ShieldCheck } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/components/ui";

type Props = { role: "owner" | "cashier" | "super_admin"; slug?: string; cafeName?: string; message?: string };

const TITLES = { owner: "لوحة المالك", cashier: "شاشة الكاشير", super_admin: "إدارة المنصة" };

export default function PinLogin({ role, slug, cafeName, message }: Props) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(message ?? null);
  const [busy, setBusy] = useState(false);

  async function submit(value = pin) {
    if (value.length < 4 || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await api("/api/auth", "POST", { role, cafeSlug: slug, pin: value });
      try {
        if (role === "cashier") localStorage.setItem(`eyad_auth_${slug}`, "1");
      } catch {
        // ignore
      }
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "تعذر تسجيل الدخول");
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  const press = (d: string) => setPin((p) => (p.length < 8 ? p + d : p));

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-5">
      <div className="animate-pop w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-600 text-white">
            {role === "super_admin" ? <ShieldCheck size={28} /> : <Coffee size={28} />}
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">{TITLES[role]}</h1>
          {cafeName && <p className="mt-1 text-sm text-slate-500">{cafeName}</p>}
          <p className="mt-0.5 text-xs text-slate-400">أدخل رمز الدخول (PIN)</p>
        </div>

        <div className="my-5 flex justify-center gap-2" dir="ltr">
          {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
            <span key={i} className={cn("h-3.5 w-3.5 rounded-full border-2", i < pin.length ? "border-indigo-600 bg-indigo-600" : "border-slate-300")} />
          ))}
        </div>

        {err && <div className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">{err}</div>}

        <div className="grid grid-cols-3 gap-2.5" dir="ltr">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button key={d} onClick={() => press(d)} className="rounded-xl bg-slate-100 py-3.5 text-lg font-bold text-slate-800 transition hover:bg-slate-200 active:scale-95">
              {d}
            </button>
          ))}
          <button onClick={() => setPin("")} className="rounded-xl bg-slate-50 py-3.5 text-xs font-bold text-slate-500 hover:bg-slate-100">
            مسح
          </button>
          <button onClick={() => press("0")} className="rounded-xl bg-slate-100 py-3.5 text-lg font-bold text-slate-800 hover:bg-slate-200 active:scale-95">
            0
          </button>
          <button onClick={() => setPin((p) => p.slice(0, -1))} className="grid place-items-center rounded-xl bg-slate-50 text-slate-500 hover:bg-slate-100">
            <Delete size={20} />
          </button>
        </div>

        <button
          onClick={() => void submit()}
          disabled={pin.length < 4 || busy}
          className="mt-4 w-full rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? "جاري التحقق..." : "دخول"}
        </button>
        <div className="mt-4 text-center">
          <Link href="/login" className="text-xs font-semibold text-indigo-600 hover:underline">
            تغيير المقهى / الدور
          </Link>
        </div>
      </div>
    </main>
  );
}
