import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getCafeBySlug, handle, HttpError } from "@/lib/auth";
import { createOrder } from "@/lib/core";
import { can } from "@/lib/plans";

type Ctx = { params: Promise<{ slug: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const cafe = await getCafeBySlug(slug);
  if (!cafe) throw new HttpError(404, "المقهى غير موجود.");
  const url = new URL(req.url);

  const orderId = url.searchParams.get("orderId");
  if (orderId && UUID.test(orderId)) {
    const [o] = await db
      .select({ status: s.orders.status, orderNumber: s.orders.orderNumber })
      .from(s.orders)
      .where(and(eq(s.orders.id, orderId), eq(s.orders.cafeId, cafe.id)))
      .limit(1);
    return Response.json({ order: o ?? null });
  }

  const [cats, items] = await Promise.all([
    db.select().from(s.categories).where(eq(s.categories.cafeId, cafe.id)).orderBy(asc(s.categories.sortOrder)),
    db.select().from(s.menuItems).where(eq(s.menuItems.cafeId, cafe.id)).orderBy(asc(s.menuItems.createdAt)),
  ]);

  let table: { tableNumber: string } | null = null;
  const token = url.searchParams.get("t");
  if (token && can(cafe.plan, "tableQr")) {
    const [t] = await db
      .select({ tableNumber: s.cafeTables.tableNumber })
      .from(s.cafeTables)
      .where(and(eq(s.cafeTables.cafeId, cafe.id), eq(s.cafeTables.qrToken, token)))
      .limit(1);
    table = t ?? null;
  }

  return Response.json({
    cafe: {
      id: cafe.id,
      name: cafe.name,
      slug: cafe.slug,
      plan: cafe.plan,
      currency: cafe.currency,
      status: cafe.subscriptionStatus,
      taxRate: cafe.taxRate,
      earnEvery: cafe.earnEvery,
      pointValue: cafe.pointValue,
      minRedeemPoints: cafe.minRedeemPoints,
      phone: cafe.phone,
      address: cafe.address,
      receiptFooter: cafe.receiptFooter,
    },
    categories: cats,
    items,
    table,
    canOrder: Boolean(table),
  });
});

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const cafe = await getCafeBySlug(slug);
  if (!cafe) throw new HttpError(404, "المقهى غير موجود.");
  if (cafe.subscriptionStatus === "expired") throw new HttpError(402, "الخدمة متوقفة مؤقتًا.");
  if (!can(cafe.plan, "tableQr")) throw new HttpError(403, "الطلب من الطاولة غير مفعّل.");

  const body = (await req.json()) as {
    token?: string;
    clientId?: string;
    customerName?: string;
    customerPhone?: string;
    notes?: string;
    items?: { menuItemId: string; qty: number; notes?: string }[];
  };
  const [table] = await db
    .select()
    .from(s.cafeTables)
    .where(and(eq(s.cafeTables.cafeId, cafe.id), eq(s.cafeTables.qrToken, String(body.token ?? ""))))
    .limit(1);
  if (!table) throw new HttpError(400, "رمز الطاولة غير صالح. امسح QR الموجود على الطاولة.");
  const items = (body.items ?? []).slice(0, 40);
  const { order } = await createOrder(
    cafe,
    {
      clientId: body.clientId || crypto.randomUUID(),
      tableNumber: table.tableNumber,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      notes: body.notes,
      items,
    },
    "qr"
  );
  return Response.json({ id: order.id, orderNumber: order.orderNumber, total: order.total });
});
