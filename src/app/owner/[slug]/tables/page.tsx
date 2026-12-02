"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Plus, Printer, Trash2 } from "lucide-react";
import { Button, Card, Empty, Field, Input, Modal, PageHeader, Spinner, toast, useCafe } from "@/components/ui";
import { rapi, useApi } from "@/lib/client";
import { can, planOf } from "@/lib/plans";
import { printHtml } from "@/lib/print";

type T = { id: string; tableNumber: string; qrToken: string };

export default function TablesPage() {
  const cafe = useCafe();
  const { data, loading, reload } = useApi<{ rows: T[] }>(`/api/c/${cafe.slug}/r/tables`);
  const [origin, setOrigin] = useState("");
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [num, setNum] = useState<string | null>(null);
  const canTableQr = can(cafe.plan, "tableQr");
  const max = planOf(cafe.plan).maxTables;

  useEffect(() => setOrigin(window.location.origin), []);
  const urlFor = (t?: T) => `${origin}/m/${cafe.slug}${t ? `?t=${t.qrToken}` : ""}`;

  useEffect(() => {
    if (!origin) return;
    const items: { key: string; url: string }[] = [{ key: "general", url: `${origin}/m/${cafe.slug}` }, ...(data?.rows ?? []).map((t) => ({ key: t.id, url: `${origin}/m/${cafe.slug}?t=${t.qrToken}` }))];
    Promise.all(items.map(async (i) => [i.key, await QRCode.toDataURL(i.url, { margin: 1, width: 360 })] as const)).then((e) => setQrs(Object.fromEntries(e)));
  }, [origin, data, cafe.slug]);

  async function add() {
    if (!num?.trim()) return;
    try {
      await rapi(cafe.slug, "tables").create({ tableNumber: num.trim() });
      setNum(null);
      void reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function del(t: T) {
    if (!confirm(`حذف الطاولة ${t.tableNumber}؟ سيتوقف QR الخاص بها.`)) return;
    await rapi(cafe.slug, "tables").remove(t.id).catch(() => undefined);
    void reload();
  }
  function printCard(title: string, sub: string, img: string) {
    printHtml(`<div class="c"><h1>${cafe.name}</h1><div class="big">${title}</div><img src="${img}" style="width:62mm"/><div class="sm">${sub}</div></div>`);
  }

  if (loading) return <Spinner />;
  const rows = data?.rows ?? [];
  return (
    <div>
      <PageHeader title="الطاولات و QR" subtitle={`كل طاولة لها رمز QR خاص؛ العميل يمسحه ويطلب مباشرة. (${rows.length}/${max > 100 ? "∞" : max})`} actions={<Button onClick={() => setNum(String(rows.length + 1))}><Plus size={16} /> طاولة</Button>} />

      <Card className="mb-6 flex flex-wrap items-center gap-5 p-5">
        {qrs.general && <img src={qrs.general} alt="QR" className="h-32 w-32 rounded-xl border border-slate-200" />}
        <div className="min-w-0 flex-1">
          <h3 className="font-extrabold text-slate-900">المنيو العام (للاطلاع فقط)</h3>
          <p className="mt-1 break-all text-xs text-slate-500" dir="ltr">{urlFor()}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => qrs.general && printCard("المنيو", "امسح لعرض المنيو", qrs.general)}><Printer size={14} /> طباعة</Button>
            <a href={urlFor()} target="_blank" className="inline-flex items-center rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">فتح</a>
          </div>
        </div>
      </Card>

      {!canTableQr && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">الطلب من الطاولة (QR مخصص) متاح في باقة النمو وما فوقها. رموز الطاولات أدناه تعرض المنيو فقط في باقتك الحالية.</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {rows.map((t) => (
          <Card key={t.id} className="p-4 text-center">
            <p className="text-lg font-extrabold text-slate-900">طاولة {t.tableNumber}</p>
            {qrs[t.id] ? <img src={qrs[t.id]} alt={`QR ${t.tableNumber}`} className="mx-auto my-2 h-40 w-40" /> : <div className="mx-auto my-2 h-40 w-40 animate-pulse rounded-xl bg-slate-100" />}
            <div className="flex justify-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => qrs[t.id] && printCard(`طاولة ${t.tableNumber}`, "امسح للطلب مباشرة", qrs[t.id])}><Printer size={14} /> طباعة</Button>
              <button onClick={() => void del(t)} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15} /></button>
            </div>
          </Card>
        ))}
      </div>
      {rows.length === 0 && <Card><Empty text="لا توجد طاولات. أضف أول طاولة." /></Card>}

      <Modal open={num !== null} onClose={() => setNum(null)} title="طاولة جديدة" footer={<Button onClick={() => void add()}>إضافة</Button>}>
        <Field label="رقم/اسم الطاولة"><Input value={num ?? ""} onChange={(e) => setNum(e.target.value)} autoFocus /></Field>
      </Modal>
    </div>
  );
}
