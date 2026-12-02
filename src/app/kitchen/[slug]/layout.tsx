import type { ReactNode } from "react";
import { guard } from "@/lib/access";
import { can } from "@/lib/plans";

export default async function KitchenLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { block, cafe } = await guard(slug, "cashier");
  if (block) return block;
  if (!can(cafe.plan, "kds")) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 p-6 text-center text-white">
        <div>
          <p className="text-5xl">🔒</p>
          <h1 className="mt-4 text-2xl font-extrabold">شاشة المطبخ غير متاحة في باقتك</h1>
          <p className="mt-2 text-sm text-slate-400">متاحة في باقة النمو والباقة المتكاملة.</p>
        </div>
      </main>
    );
  }
  return <>{children}</>;
}
