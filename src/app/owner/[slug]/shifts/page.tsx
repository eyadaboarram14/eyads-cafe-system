"use client";

import { Printer } from "lucide-react";
import { Badge, Button, Card, Empty, PageHeader, Spinner, Table, Td, useCafe } from "@/components/ui";
import { dateTime, money, useApi } from "@/lib/client";
import { printShiftReport } from "@/lib/print";

type Shift = {
  id: string; cashierName: string; openingCash: number; closingCash: number | null; expectedCash: number | null; cashSales: number; cardSales: number;
  creditSales: number; ordersCount: number; status: string; notes: string | null; openedAt: string; closedAt: string | null;
};

export default function ShiftsPage() {
  const cafe = useCafe();
  const { data, loading } = useApi<{ rows: Shift[] }>(`/api/c/${cafe.slug}/r/shifts`);
  if (loading) return <Spinner />;
  const rows = data?.rows ?? [];
  return (
    <div>
      <PageHeader title="ورديات الكاشير" subtitle="فتح وإغلاق الورديات ومطابقة النقدية" />
      <Card>
        <Table head={["الكاشير", "الفتح", "الإغلاق", "الطلبات", "نقدي", "بطاقة", "المتوقع", "الفعلي", "الفرق", ""]}>
          {rows.map((s) => {
            const diff = s.status === "closed" ? (s.closingCash ?? 0) - (s.expectedCash ?? 0) : null;
            return (
              <tr key={s.id}>
                <Td className="font-bold">{s.cashierName} {s.status === "open" && <Badge tone="green">مفتوحة</Badge>}</Td>
                <Td className="whitespace-nowrap text-xs">{dateTime(s.openedAt)}</Td>
                <Td className="whitespace-nowrap text-xs">{s.closedAt ? dateTime(s.closedAt) : "—"}</Td>
                <Td>{s.ordersCount}</Td>
                <Td>{money(s.cashSales)}</Td>
                <Td>{money(s.cardSales)}</Td>
                <Td>{s.expectedCash !== null ? money(s.expectedCash) : "—"}</Td>
                <Td>{s.closingCash !== null ? money(s.closingCash) : "—"}</Td>
                <Td>{diff === null ? "—" : diff === 0 ? <Badge tone="green">مطابق</Badge> : <Badge tone={diff < 0 ? "red" : "amber"}>{diff < 0 ? "عجز" : "زيادة"} {money(Math.abs(diff))}</Badge>}</Td>
                <Td>
                  {s.status === "closed" && (
                    <Button size="sm" variant="secondary" onClick={() => printShiftReport(cafe, { cashierName: s.cashierName, openedAt: s.openedAt, closedAt: s.closedAt!, openingCash: s.openingCash, cashSales: s.cashSales, cardSales: s.cardSales, creditSales: s.creditSales, ordersCount: s.ordersCount, expectedCash: s.expectedCash ?? 0, closingCash: s.closingCash ?? 0, notes: s.notes })}>
                      <Printer size={14} />
                    </Button>
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
        {rows.length === 0 && <Empty text="لا توجد ورديات بعد" />}
      </Card>
    </div>
  );
}
