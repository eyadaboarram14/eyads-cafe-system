"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  ChefHat,
  Clock,
  Coffee,
  CookingPot,
  CreditCard,
  ExternalLink,
  Gift,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu as MenuIcon,
  QrCode,
  Receipt,
  Settings,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { CafeCtx, cn, type CafeInfo } from "@/components/ui";
import { api } from "@/lib/client";
import { can, planOf, type Feature } from "@/lib/plans";

type Item = { href: string; label: string; icon: ReactNode; feature?: Feature };
type Group = { title: string; items: Item[] };

const GROUPS: Group[] = [
  {
    title: "الرئيسية",
    items: [
      { href: "", label: "لوحة التحكم", icon: <LayoutDashboard size={18} /> },
      { href: "/orders", label: "الطلبات", icon: <ShoppingBag size={18} /> },
      { href: "/reports", label: "التقارير والأرباح", icon: <BarChart3 size={18} /> },
      { href: "/shifts", label: "ورديات الكاشير", icon: <Clock size={18} /> },
    ],
  },
  {
    title: "المنيو والتشغيل",
    items: [
      { href: "/menu", label: "إدارة المنيو", icon: <UtensilsCrossed size={18} /> },
      { href: "/recipes", label: "الوصفات والأوزان", icon: <CookingPot size={18} />, feature: "inventory" },
      { href: "/tables", label: "الطاولات و QR", icon: <QrCode size={18} /> },
    ],
  },
  {
    title: "المخزون والمشتريات",
    items: [
      { href: "/inventory", label: "المخزون والهدر", icon: <Boxes size={18} />, feature: "inventory" },
      { href: "/suppliers", label: "الموردون والمشتريات", icon: <Truck size={18} />, feature: "suppliers" },
      { href: "/expenses", label: "المصروفات", icon: <Wallet size={18} /> },
    ],
  },
  {
    title: "العملاء والفريق",
    items: [
      { href: "/customers", label: "العملاء والولاء", icon: <Gift size={18} />, feature: "loyalty" },
      { href: "/staff", label: "الموظفون والرواتب", icon: <Users size={18} />, feature: "payroll" },
      { href: "/settings", label: "الإعدادات", icon: <Settings size={18} /> },
    ],
  },
];

export default function OwnerShell({ cafe, children }: { cafe: CafeInfo; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const base = `/owner/${cafe.slug}`;

  async function logout() {
    await api("/api/auth", "DELETE");
    router.refresh();
  }

  const nav = (
    <nav className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-500 text-white">
          <Coffee size={22} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold text-white">{cafe.name}</p>
          <p className="text-[11px] text-indigo-300">{planOf(cafe.plan).name.replace(" (الأكثر مبيعًا)", "")}</p>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">{g.title}</p>
            {g.items.map((it) => {
              const href = base + it.href;
              const active = it.href === "" ? pathname === base : pathname.startsWith(href);
              const locked = it.feature && !can(cafe.plan, it.feature);
              return (
                <Link
                  key={it.href}
                  href={href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition",
                    active ? "bg-indigo-600 text-white shadow" : "text-slate-300 hover:bg-white/10 hover:text-white"
                  )}
                >
                  {it.icon}
                  <span className="flex-1">{it.label}</span>
                  {locked && <Lock size={13} className="text-amber-400" />}
                </Link>
              );
            })}
          </div>
        ))}

        <div>
          <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">شاشات التشغيل</p>
          {[
            { href: `/cashier/${cafe.slug}`, label: "شاشة الكاشير", icon: <CreditCard size={18} /> },
            { href: `/kitchen/${cafe.slug}`, label: "شاشة المطبخ", icon: <ChefHat size={18} />, locked: !can(cafe.plan, "kds") },
            { href: `/m/${cafe.slug}`, label: "المنيو العام", icon: <Receipt size={18} /> },
          ].map((l) => (
            <a
              key={l.href}
              href={l.href}
              target="_blank"
              className="mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              {l.icon}
              <span className="flex-1">{l.label}</span>
              {l.locked ? <Lock size={13} className="text-amber-400" /> : <ExternalLink size={13} className="text-slate-500" />}
            </a>
          ))}
        </div>
      </div>

      <button onClick={() => void logout()} className="m-3 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-400 hover:bg-white/10 hover:text-white">
        <LogOut size={18} /> تسجيل الخروج
      </button>
    </nav>
  );

  return (
    <CafeCtx.Provider value={cafe}>
      <div className="min-h-screen lg:flex">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 bg-slate-900 lg:block print:hidden">{nav}</aside>

        <div className="fixed inset-x-0 top-0 z-30 flex items-center justify-between bg-slate-900 px-4 py-3 text-white lg:hidden print:hidden">
          <button onClick={() => setOpen(true)} aria-label="القائمة">
            <MenuIcon size={22} />
          </button>
          <span className="text-sm font-bold">{cafe.name}</span>
          <span className="w-6" />
        </div>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
            <div className="absolute right-0 top-0 h-full w-72 bg-slate-900">
              <button onClick={() => setOpen(false)} className="absolute left-3 top-4 text-slate-400">
                <X size={20} />
              </button>
              {nav}
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 px-4 pb-12 pt-20 sm:px-8 lg:pt-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </CafeCtx.Provider>
  );
}
