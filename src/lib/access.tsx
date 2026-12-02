import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import PinLogin from "@/components/PinLogin";
import { getCafeBySlug, getSession, type Cafe } from "@/lib/auth";

/** يتحقق على السيرفر من الصلاحية، ويرجع إما شاشة PIN أو null (مسموح) */
export async function guard(
  slug: string,
  min: "owner" | "cashier"
): Promise<{ block: ReactNode | null; cafe: Cafe }> {
  const cafe = await getCafeBySlug(slug);
  if (!cafe) notFound();
  const s = await getSession();
  const ok = s && (s.role === "super_admin" || (s.cafeSlug === cafe.slug && (min === "cashier" || s.role === "owner")));
  if (!ok) {
    return { block: <PinLogin role={min} slug={cafe.slug} cafeName={cafe.name} />, cafe };
  }
  if (cafe.subscriptionStatus === "expired" && s.role !== "super_admin") {
    return {
      block: (
        <main className="grid min-h-screen place-items-center bg-slate-950 p-6 text-center text-white">
          <div>
            <p className="text-5xl">⏳</p>
            <h1 className="mt-4 text-2xl font-extrabold">انتهى اشتراك {cafe.name}</h1>
            <p className="mt-2 text-sm text-slate-400">تواصل مع إدارة المنصة لتجديد الاشتراك.</p>
          </div>
        </main>
      ),
      cafe,
    };
  }
  return { block: null, cafe };
}
