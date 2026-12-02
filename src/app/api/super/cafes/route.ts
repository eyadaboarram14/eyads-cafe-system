import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { handle, hashPin, HttpError, requireSuperAdmin } from "@/lib/auth";
import { PLANS } from "@/lib/plans";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireSuperAdmin();
  const rows = await db
    .select({
      id: s.cafes.id,
      name: s.cafes.name,
      slug: s.cafes.slug,
      plan: s.cafes.plan,
      status: s.cafes.subscriptionStatus,
      createdAt: s.cafes.createdAt,
      orders: sql<number>`(select count(*) from orders o where o.cafe_id = ${s.cafes.id})::int`,
      revenue: sql<number>`coalesce((select sum(o.total) from orders o where o.cafe_id = ${s.cafes.id} and o.status <> 'cancelled' and o.payment_status='paid'),0)::float`,
    })
    .from(s.cafes)
    .orderBy(desc(s.cafes.createdAt));
  return Response.json({ cafes: rows });
});

export const POST = handle(async (req: Request) => {
  await requireSuperAdmin();
  const b = (await req.json()) as {
    name?: string;
    slug?: string;
    plan?: string;
    ownerPin?: string;
    cashierPin?: string;
    status?: string;
  };
  const name = String(b.name ?? "").trim();
  const slug = String(b.slug ?? "").trim().toLowerCase();
  if (!name) throw new HttpError(400, "اسم المقهى مطلوب.");
  if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(slug)) {
    throw new HttpError(400, "المعرّف: حروف إنجليزية صغيرة وأرقام وشرطة فقط (2-31 حرفًا).");
  }
  if (!/^\d{4,8}$/.test(b.ownerPin ?? "") || !/^\d{4,8}$/.test(b.cashierPin ?? "")) {
    throw new HttpError(400, "أرقام PIN يجب أن تكون من 4 إلى 8 أرقام.");
  }
  const plan = b.plan && b.plan in PLANS ? b.plan : "pro";
  const exists = await db.select({ id: s.cafes.id }).from(s.cafes).where(eq(s.cafes.slug, slug)).limit(1);
  if (exists.length) throw new HttpError(409, "المعرّف مستخدم بالفعل.");
  const [cafe] = await db
    .insert(s.cafes)
    .values({
      name,
      slug,
      plan,
      subscriptionStatus: b.status === "active" ? "active" : "trial",
      ownerPinHash: hashPin(b.ownerPin!),
      cashierPinHash: hashPin(b.cashierPin!),
    })
    .returning({ id: s.cafes.id, slug: s.cafes.slug });
  return Response.json({ cafe });
});

export const PATCH = handle(async (req: Request) => {
  await requireSuperAdmin();
  const b = (await req.json()) as { id?: string; plan?: string; status?: string; ownerPin?: string; cashierPin?: string };
  if (!b.id) throw new HttpError(400, "المعرّف مفقود.");
  const set: Partial<typeof s.cafes.$inferInsert> = {};
  if (b.plan && b.plan in PLANS) set.plan = b.plan;
  if (b.status && ["active", "trial", "expired"].includes(b.status)) set.subscriptionStatus = b.status;
  if (b.ownerPin) {
    if (!/^\d{4,8}$/.test(b.ownerPin)) throw new HttpError(400, "PIN غير صالح.");
    set.ownerPinHash = hashPin(b.ownerPin);
  }
  if (b.cashierPin) {
    if (!/^\d{4,8}$/.test(b.cashierPin)) throw new HttpError(400, "PIN غير صالح.");
    set.cashierPinHash = hashPin(b.cashierPin);
  }
  if (!Object.keys(set).length) throw new HttpError(400, "لا توجد تغييرات.");
  await db.update(s.cafes).set(set).where(eq(s.cafes.id, b.id));
  return Response.json({ ok: true });
});
