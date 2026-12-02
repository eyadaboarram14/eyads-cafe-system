import crypto from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cafes } from "@/db/schema";
import { can, type Feature } from "@/lib/plans";

export const COOKIE_NAME = "eyad_session";
const MAX_AGE = 60 * 60 * 24 * 14;

export type Role = "super_admin" | "owner" | "cashier";
export type Session = { role: Role; cafeSlug?: string; exp: number };
export type Cafe = typeof cafes.$inferSelect;

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function secret() {
  return process.env.SESSION_SECRET || "dev-only-insecure-secret-change-me";
}

export function signSession(s: Omit<Session, "exp">): string {
  const payload: Session = { ...s, exp: Date.now() + MAX_AGE * 1000 };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token: string | undefined): Session | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as Session;
    if (!s.exp || s.exp < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  return verifyToken(jar.get(COOKIE_NAME)?.value);
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE,
};

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(8).toString("hex");
  const hash = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function checkPin(pin: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pin, salt, 32);
  const real = Buffer.from(hash, "hex");
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}

export function superAdminPin(): string {
  return process.env.SUPER_ADMIN_PIN || "2026";
}

export async function getCafeBySlug(slug: string): Promise<Cafe | null> {
  const [cafe] = await db.select().from(cafes).where(eq(cafes.slug, slug.toLowerCase())).limit(1);
  return cafe ?? null;
}

/** Throws HttpError if the current session may not act on this cafe. */
export async function authorize(
  slug: string,
  min: "owner" | "cashier",
  feature?: Feature
): Promise<{ cafe: Cafe; session: Session }> {
  const session = await getSession();
  if (!session) throw new HttpError(401, "يجب تسجيل الدخول أولاً.");
  const cafe = await getCafeBySlug(slug);
  if (!cafe) throw new HttpError(404, "المقهى غير موجود.");
  if (session.role !== "super_admin") {
    if (session.cafeSlug !== cafe.slug) throw new HttpError(403, "غير مصرّح لك بالدخول لهذا المقهى.");
    if (min === "owner" && session.role !== "owner") throw new HttpError(403, "هذه الصلاحية للمالك فقط.");
    if (cafe.subscriptionStatus === "expired") throw new HttpError(402, "اشتراك المقهى منتهي.");
  }
  if (feature && !can(cafe.plan, feature)) {
    throw new HttpError(403, "هذه الميزة غير متاحة في باقتك الحالية.");
  }
  return { cafe, session };
}

export async function requireSuperAdmin(): Promise<void> {
  const s = await getSession();
  if (!s || s.role !== "super_admin") throw new HttpError(401, "صلاحية السوبر أدمن مطلوبة.");
}

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) {
        return Response.json({ error: e.message }, { status: e.status });
      }
      console.error(e);
      const msg = e instanceof Error ? e.message : "خطأ غير متوقع";
      return Response.json({ error: msg }, { status: 500 });
    }
  };
}

export type Ctx = { params: Promise<{ slug: string; [k: string]: string }> };
