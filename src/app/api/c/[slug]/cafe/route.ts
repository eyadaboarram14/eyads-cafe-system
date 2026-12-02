import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cafes } from "@/db/schema";
import { authorize, handle, hashPin, HttpError } from "@/lib/auth";

type Ctx = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

function publicCafe(c: typeof cafes.$inferSelect) {
  const { ownerPinHash, cashierPinHash, ...rest } = c;
  void ownerPinHash;
  void cashierPinHash;
  return rest;
}

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { cafe } = await authorize(slug, "cashier");
  return Response.json({ cafe: publicCafe(cafe) });
});

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { cafe } = await authorize(slug, "owner");
  const b = (await req.json()) as Record<string, unknown>;
  const set: Partial<typeof cafes.$inferInsert> = {};
  const str = (k: string, max = 120) => (typeof b[k] === "string" ? String(b[k]).trim().slice(0, max) : undefined);
  const nonNeg = (k: string) => {
    if (b[k] === undefined) return undefined;
    const v = Number(b[k]);
    if (!Number.isFinite(v) || v < 0) throw new HttpError(400, "قيمة رقمية غير صالحة.");
    return v;
  };
  const name = str("name");
  if (name) set.name = name;
  const currency = str("currency", 12);
  if (currency) set.currency = currency;
  if (b.phone !== undefined) set.phone = str("phone", 30) || null;
  if (b.address !== undefined) set.address = str("address", 200) || null;
  if (b.receiptFooter !== undefined) set.receiptFooter = str("receiptFooter", 200) || null;
  const tax = nonNeg("taxRate");
  if (tax !== undefined) set.taxRate = Math.min(tax, 50);
  const ee = nonNeg("earnEvery");
  if (ee !== undefined) set.earnEvery = ee;
  const pv = nonNeg("pointValue");
  if (pv !== undefined) set.pointValue = pv;
  const mr = nonNeg("minRedeemPoints");
  if (mr !== undefined) set.minRedeemPoints = Math.floor(mr);
  for (const [k, col] of [
    ["ownerPin", "ownerPinHash"],
    ["cashierPin", "cashierPinHash"],
  ] as const) {
    const v = str(k, 12);
    if (v) {
      if (!/^\d{4,8}$/.test(v)) throw new HttpError(400, "الـ PIN يجب أن يكون من 4 إلى 8 أرقام.");
      set[col] = hashPin(v);
    }
  }
  if (Object.keys(set).length === 0) throw new HttpError(400, "لا توجد تغييرات.");
  const [u] = await db.update(cafes).set(set).where(eq(cafes.id, cafe.id)).returning();
  return Response.json({ cafe: publicCafe(u) });
});
