import type { ReactNode } from "react";
import { guard } from "@/lib/access";

export default async function CashierLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { block } = await guard(slug, "cashier");
  if (block) return block;
  return <>{children}</>;
}
