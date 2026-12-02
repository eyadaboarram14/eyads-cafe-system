"use client";

import { useCallback, useEffect, useState } from "react";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "لا يوجد اتصال بالإنترنت.");
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // ignore
  }
  if (!res.ok) {
    const msg = (json as { error?: string } | null)?.error ?? "حدث خطأ غير متوقع.";
    throw new ApiError(res.status, msg);
  }
  return json as T;
}

export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(url));

  const load = useCallback(async () => {
    if (!url) return;
    try {
      setData(await api<T>(url));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطأ");
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, reload: load, setData };
}

export const money = (n: number | null | undefined) =>
  (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });

export const num = (n: number | null | undefined, digits = 1) =>
  (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: digits });

export const dateTime = (iso: string | Date | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("ar-EG-u-nu-latn", {
        timeZone: "Africa/Cairo",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export const timeOnly = (iso: string | Date) =>
  new Date(iso).toLocaleTimeString("ar-EG-u-nu-latn", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" });

export function cairoDate(offsetDays = 0): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date(Date.now() + offsetDays * 86400000));
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const rapi = (slug: string, res: string) => ({
  list: <T,>(query = "") => api<{ rows: T[] }>(`/api/c/${slug}/r/${res}${query}`),
  create: <T = unknown,>(body: Record<string, unknown>) => api<{ row: T }>(`/api/c/${slug}/r/${res}`, "POST", body),
  update: <T = unknown,>(body: Record<string, unknown>) => api<{ row: T }>(`/api/c/${slug}/r/${res}`, "PATCH", body),
  remove: (id: string) => api(`/api/c/${slug}/r/${res}?id=${id}`, "DELETE"),
});

export const PAY_LABEL: Record<string, string> = { cash: "نقدًا", card: "بطاقة", credit: "رصيد العميل" };
export const STATUS_LABEL: Record<string, string> = {
  pending: "جديد",
  preparing: "قيد التحضير",
  ready: "جاهز",
  served: "تم التسليم",
  cancelled: "ملغي",
};
export const SOURCE_LABEL: Record<string, string> = { pos: "الكاشير", qr: "QR الطاولة" };

export function csvDownload(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const blob = new Blob(["\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\n")], {
    type: "text/csv;charset=utf-8",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
