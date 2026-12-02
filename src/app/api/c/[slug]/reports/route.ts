import { authorize, handle } from "@/lib/auth";
import { can } from "@/lib/plans";
import { buildReport } from "@/lib/reports";

type Ctx = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

function cairoDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d);
}

export const GET = handle(async (req: Request, ctx: Ctx) => {
  const { slug } = await ctx.params;
  const { cafe } = await authorize(slug, "owner");
  const url = new URL(req.url);
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const f = url.searchParams.get("from") ?? "";
  const t = url.searchParams.get("to") ?? "";
  const from = re.test(f) ? f : cairoDate(-6);
  const to = re.test(t) ? t : cairoDate(0);
  const report = await buildReport(cafe.id, from, to, can(cafe.plan, "advancedReports"));
  return Response.json(report);
});
