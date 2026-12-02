import { handle } from "@/lib/auth";
import { seedDemo } from "@/lib/seed";

export const dynamic = "force-dynamic";

/** ينشئ مقهى تجريبيًا (slug = demo) إن لم يكن موجودًا. آمن ومتكرر. */
export const POST = handle(async () => {
  const cafe = await seedDemo();
  return Response.json({ slug: cafe.slug, ownerPin: "1234", cashierPin: "0000" });
});
