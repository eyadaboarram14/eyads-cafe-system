import type { ReactNode } from "react";
import PinLogin from "@/components/PinLogin";
import { getSession } from "@/lib/auth";

export default async function SuperLayout({ children }: { children: ReactNode }) {
  const s = await getSession();
  if (!s || s.role !== "super_admin") return <PinLogin role="super_admin" />;
  return <>{children}</>;
}
