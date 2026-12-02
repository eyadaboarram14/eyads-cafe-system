import { authorize, handle } from "@/lib/auth";
import { adjustInventory, createPurchase } from "@/lib/core";

type Ctx = { params: Promise<{ slug: string }> };

/** تسجيل توريد / هدر / تسوية مخزون، أو فاتورة شراء كاملة */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const body = (await req.json()) as
    | ({ kind: "adjust" } & Parameters<typeof adjustInventory>[1])
    | ({ kind: "purchase" } & Parameters<typeof createPurchase>[1]);
  if (body.kind === "purchase") {
    const { cafe } = await authorize(slug, "owner", "suppliers");
    const purchase = await createPurchase(cafe, body);
    return Response.json({ purchase });
  }
  const { cafe } = await authorize(slug, "owner", "inventory");
  const res = await adjustInventory(cafe, body);
  return Response.json(res);
});
