import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { authorize, handle, HttpError } from "@/lib/auth";
import { cancelOrder, payOrder, setOrderStatus, type PaymentMethod } from "@/lib/core";

type Ctx = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { cafe } = await authorize(slug, "cashier");
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") ?? "today";
  const conds = [eq(s.orders.cafeId, cafe.id)];
  const day = sql`((${s.orders.createdAt} at time zone 'Africa/Cairo')::date)`;

  if (scope === "active") {
    conds.push(inArray(s.orders.status, ["pending", "preparing", "ready"]));
  } else if (scope === "range") {
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    if (!from || !to) throw new HttpError(400, "حدد الفترة.");
    conds.push(sql`${day} between ${from}::date and ${to}::date`);
  } else {
    conds.push(sql`${day} = (now() at time zone 'Africa/Cairo')::date`);
  }
  if (url.searchParams.get("unpaid") === "1") {
    conds.push(eq(s.orders.paymentStatus, "unpaid"));
    conds.push(sql`${s.orders.status} <> 'cancelled'`);
  }
  const rows = await db
    .select()
    .from(s.orders)
    .where(and(...conds))
    .orderBy(desc(s.orders.createdAt))
    .limit(300);
  return Response.json({ orders: rows });
});

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { cafe, session } = await authorize(slug, "cashier");
  const body = (await req.json()) as {
    id: string;
    action: "status" | "pay" | "cancel";
    status?: string;
    paymentMethod?: PaymentMethod;
    customerId?: string | null;
    discount?: number;
    redeemPoints?: number;
    shiftClientId?: string | null;
    cashierName?: string;
  };
  if (!body.id) throw new HttpError(400, "معرّف الطلب مفقود.");
  let order;
  if (body.action === "status") order = await setOrderStatus(cafe, body.id, String(body.status));
  else if (body.action === "cancel") order = await cancelOrder(cafe, body.id);
  else if (body.action === "pay") {
    if (!body.paymentMethod) throw new HttpError(400, "اختر طريقة الدفع.");
    order = await payOrder(cafe, body.id, {
      paymentMethod: body.paymentMethod,
      customerId: body.customerId,
      discount: body.discount,
      redeemPoints: body.redeemPoints,
      shiftClientId: body.shiftClientId,
      cashierName: body.cashierName ?? (session.role === "owner" ? "المالك" : undefined),
    });
  } else throw new HttpError(400, "إجراء غير معروف.");
  return Response.json({ order });
});
