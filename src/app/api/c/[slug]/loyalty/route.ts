import { authorize, handle } from "@/lib/auth";
import { loyaltyAdjust } from "@/lib/core";

type Ctx = { params: Promise<{ slug: string }> };

/** إضافة/خصم نقاط أو شحن رصيد عميل */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { cafe } = await authorize(slug, "cashier", "loyalty");
  const body = (await req.json()) as Parameters<typeof loyaltyAdjust>[1];
  const customer = await loyaltyAdjust(cafe, body);
  return Response.json({ customer });
});
