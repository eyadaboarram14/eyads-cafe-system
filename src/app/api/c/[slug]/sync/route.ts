import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { authorize, handle } from "@/lib/auth";
import { processOps, type Op } from "@/lib/core";

type Ctx = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

/** الوردية المفتوحة حاليًا (لاستكمال العمل من جهاز آخر) */
export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { cafe } = await authorize(slug, "cashier");
  const [shift] = await db
    .select()
    .from(s.shifts)
    .where(and(eq(s.shifts.cafeId, cafe.id), eq(s.shifts.status, "open")))
    .orderBy(desc(s.shifts.openedAt))
    .limit(1);
  return Response.json({ shift: shift ?? null });
});

/** استقبال عمليات الكاشير (مباشرة أو بعد عودة الإنترنت) بدون تكرار */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { cafe } = await authorize(slug, "cashier");
  const body = (await req.json()) as { ops?: Op[]; cashierName?: string };
  const ops = (body.ops ?? []).slice(0, 200);
  const results = await processOps(cafe, ops, body.cashierName);
  return Response.json({ results });
});
