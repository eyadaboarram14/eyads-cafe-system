import type { ReactNode } from "react";
import OwnerShell from "@/components/OwnerShell";
import { guard } from "@/lib/access";

export default async function OwnerLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { block, cafe } = await guard(slug, "owner");
  if (block) return block;
  return (
    <OwnerShell cafe={{ slug: cafe.slug, name: cafe.name, plan: cafe.plan, currency: cafe.currency }}>
      {children}
    </OwnerShell>
  );
}
