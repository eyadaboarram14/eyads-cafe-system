"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Lock, X } from "lucide-react";
import { can, type Feature } from "@/lib/plans";

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------- سياق المقهى ----------
export type CafeInfo = { slug: string; name: string; plan: string; currency: string };
export const CafeCtx = createContext<CafeInfo>({ slug: "", name: "", plan: "starter", currency: "ج.م" });
export const useCafe = () => useContext(CafeCtx);

// ---------- Toast ----------
type ToastMsg = { id: number; text: string; kind: "ok" | "err" };
export function toast(text: string, kind: "ok" | "err" = "ok") {
  window.dispatchEvent(new CustomEvent("app-toast", { detail: { text, kind } }));
}
export function Toaster() {
  const [list, setList] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ text: string; kind: "ok" | "err" }>).detail;
      const id = Date.now() + Math.random();
      setList((l) => [...l, { id, ...d }]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 3800);
    };
    window.addEventListener("app-toast", h);
    return () => window.removeEventListener("app-toast", h);
  }, []);
  return (
    <div className="fixed bottom-4 left-4 z-[100] flex flex-col gap-2 print:hidden">
      {list.map((t) => (
        <div
          key={t.id}
          className={cn(
            "rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg",
            t.kind === "ok" ? "bg-emerald-600" : "bg-rose-600"
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ---------- أزرار ----------
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success" | "dark";
  size?: "sm" | "md" | "lg";
};
export function Button({ variant = "primary", size = "md", className, ...p }: BtnProps) {
  const v = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700",
    secondary: "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50",
    ghost: "text-slate-600 hover:bg-slate-100",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
    success: "bg-emerald-600 text-white hover:bg-emerald-700",
    dark: "bg-slate-900 text-white hover:bg-slate-800",
  }[variant];
  const s = { sm: "px-3 py-1.5 text-xs", md: "px-4 py-2 text-sm", lg: "px-5 py-3 text-base" }[size];
  return (
    <button
      {...p}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        v,
        s,
        className
      )}
    />
  );
}

// ---------- حقول ----------
export const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}
export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn(inputCls, p.className)} />;
}
export function Select(p: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cn(inputCls, p.className)} />;
}
export function Textarea(p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cn(inputCls, "min-h-[72px]", p.className)} />;
}

// ---------- كروت ----------
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-slate-200 bg-white shadow-sm", className)}>{children}</div>;
}
export function CardHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

const toneMap = {
  indigo: "bg-indigo-50 text-indigo-600",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  rose: "bg-rose-50 text-rose-600",
  sky: "bg-sky-50 text-sky-600",
  slate: "bg-slate-100 text-slate-600",
};
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "indigo",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: keyof typeof toneMap;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        {icon && <div className={cn("grid h-10 w-10 place-items-center rounded-xl", toneMap[tone])}>{icon}</div>}
      </div>
    </Card>
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "green" | "red" | "amber" | "blue" | "indigo" }) {
  const t = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-100 text-emerald-700",
    red: "bg-rose-100 text-rose-700",
    amber: "bg-amber-100 text-amber-800",
    blue: "bg-sky-100 text-sky-700",
    indigo: "bg-indigo-100 text-indigo-700",
  }[tone];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold", t)}>{children}</span>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4 print:hidden" onClick={onClose}>
      <div
        className={cn("flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl", wide ? "max-w-3xl" : "max-w-lg")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Empty({ text, icon }: { text: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center text-sm text-slate-400">
      {icon}
      {text}
    </div>
  );
}

export function Spinner({ text = "جاري التحميل..." }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-500">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
      {text}
    </div>
  );
}

export function ErrorBox({ text }: { text: string }) {
  return <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{text}</div>;
}

export function Table({ head, children, className }: { head: string[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/70 text-right text-xs font-bold text-slate-500">
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-4 py-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}
export const Td = ({ children, className, ...rest }: React.TdHTMLAttributes<HTMLTableCellElement>) => (
  <td {...rest} className={cn("px-4 py-3 text-slate-700", className)}>
    {children}
  </td>
);

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; count?: number }[] }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
      {items.map((it) => (
        <button
          key={it.key}
          onClick={() => onChange(it.key)}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-xs font-bold transition",
            value === it.key ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
          )}
        >
          {it.label}
          {it.count !== undefined && <span className="mr-1.5 rounded-full bg-slate-200 px-1.5 text-[10px] text-slate-600">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------- رسوم بيانية ----------
export function BarChart({
  data,
  format = (n: number) => String(Math.round(n)),
  height = 180,
  color = "bg-indigo-500",
}: {
  data: { label: string; value: number; value2?: number }[];
  format?: (n: number) => string;
  height?: number;
  color?: string;
}) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.value2 ?? 0)));
  if (!data.length) return <Empty text="لا توجد بيانات في هذه الفترة" />;
  return (
    <div className="flex items-end gap-1.5 overflow-x-auto px-1 pb-1" style={{ height: height + 28 }}>
      {data.map((d, i) => (
        <div key={i} className="flex min-w-[26px] flex-1 flex-col items-center justify-end gap-1" title={`${d.label}: ${format(d.value)}`}>
          <span className="text-[10px] font-semibold text-slate-500">{d.value > 0 ? format(d.value) : ""}</span>
          <div className="flex w-full items-end justify-center gap-0.5" style={{ height }}>
            <div className={cn("w-full max-w-[28px] rounded-t-md", color)} style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 3 : 0 }} />
            {d.value2 !== undefined && (
              <div className="w-full max-w-[28px] rounded-t-md bg-slate-300" style={{ height: `${(d.value2 / max) * 100}%`, minHeight: d.value2 > 0 ? 3 : 0 }} />
            )}
          </div>
          <span className="text-[10px] text-slate-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Progress({ value, max, tone = "indigo" }: { value: number; max: number; tone?: "indigo" | "rose" | "amber" | "emerald" }) {
  const pct = Math.min(100, Math.max(0, max > 0 ? (value / max) * 100 : 0));
  const c = { indigo: "bg-indigo-500", rose: "bg-rose-500", amber: "bg-amber-500", emerald: "bg-emerald-500" }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={cn("h-full rounded-full", c)} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ---------- بوابة الباقات ----------
export function FeatureGate({ feature, children, title }: { feature: Feature; children: ReactNode; title: string }) {
  const cafe = useCafe();
  if (can(cafe.plan, feature)) return <>{children}</>;
  return (
    <Card className="mx-auto mt-10 max-w-lg p-10 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600">
        <Lock size={26} />
      </div>
      <h2 className="text-xl font-extrabold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-500">هذه الميزة غير متاحة في باقتك الحالية. قم بترقية الباقة للاستفادة منها.</p>
      <Link href="/#plans" className="mt-5 inline-block rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
        استعراض الباقات
      </Link>
    </Card>
  );
}
