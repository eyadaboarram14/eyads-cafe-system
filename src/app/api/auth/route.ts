import { NextRequest } from "next/server";
import {
  COOKIE_NAME,
  checkPin,
  getCafeBySlug,
  getSession,
  handle,
  HttpError,
  sessionCookieOptions,
  signSession,
  superAdminPin,
} from "@/lib/auth";

const attempts = new Map<string, { count: number; first: number }>();

function throttle(key: string) {
  const now = Date.now();
  const rec = attempts.get(key);
  if (!rec || now - rec.first > 10 * 60 * 1000) {
    attempts.set(key, { count: 1, first: now });
    return;
  }
  rec.count += 1;
  if (rec.count > 10) throw new HttpError(429, "محاولات كثيرة. حاول بعد عدة دقائق.");
}

export const GET = handle(async () => {
  const s = await getSession();
  return Response.json({
    authenticated: Boolean(s),
    session: s ? { role: s.role, cafeSlug: s.cafeSlug } : null,
  });
});

export const POST = handle(async (req: NextRequest) => {
  const body = (await req.json()) as { role?: string; pin?: string; cafeSlug?: string };
  const pin = String(body.pin ?? "").trim();
  const slug = String(body.cafeSlug ?? "").trim().toLowerCase();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  throttle(`${ip}:${body.role}:${slug}`);

  let token: string;
  if (body.role === "super_admin") {
    if (pin !== superAdminPin()) throw new HttpError(401, "الرمز السري غير صحيح.");
    token = signSession({ role: "super_admin" });
  } else if ((body.role === "owner" || body.role === "cashier") && slug) {
    const cafe = await getCafeBySlug(slug);
    if (!cafe) throw new HttpError(404, "لم يتم العثور على مقهى بهذا المعرّف.");
    const ok = checkPin(pin, body.role === "owner" ? cafe.ownerPinHash : cafe.cashierPinHash);
    if (!ok) throw new HttpError(401, "رمز الدخول (PIN) غير صحيح.");
    if (cafe.subscriptionStatus === "expired") throw new HttpError(402, "اشتراك المقهى منتهي. تواصل مع الدعم.");
    token = signSession({ role: body.role, cafeSlug: cafe.slug });
  } else {
    throw new HttpError(400, "بيانات تسجيل الدخول غير مكتملة.");
  }
  attempts.delete(`${ip}:${body.role}:${slug}`);
  const res = Response.json({ ok: true });
  res.headers.append(
    "Set-Cookie",
    `${COOKIE_NAME}=${token}; Path=/; Max-Age=${sessionCookieOptions.maxAge}; HttpOnly; SameSite=Lax${
      sessionCookieOptions.secure ? "; Secure" : ""
    }`
  );
  return res;
});

export const DELETE = handle(async () => {
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
  return res;
});
