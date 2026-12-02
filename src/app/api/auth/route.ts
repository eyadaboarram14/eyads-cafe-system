import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

const COOKIE_NAME = "eyad_system_session";

type SessionPayload = {
  role: "super_admin" | "owner" | "cashier";
  cafeSlug?: string;
};

export async function GET(req: NextRequest) {
  const raw = req.cookies.get(COOKIE_NAME)?.value;
  if (!raw) {
    return NextResponse.json({ authenticated: false, session: null });
  }

  try {
    const parsed = JSON.parse(raw) as SessionPayload;
    return NextResponse.json({ authenticated: true, session: parsed });
  } catch {
    return NextResponse.json({ authenticated: false, session: null });
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    role?: string;
    pin?: string;
    cafeSlug?: string;
  };

  const role = body.role;
  const pin = (body.pin ?? "").trim();
  const cafeSlug = (body.cafeSlug ?? "").trim().toLowerCase();

  if (role === "super_admin") {
    const expectedPin = process.env.SUPER_ADMIN_PIN ?? "2026";
    if (pin !== expectedPin) {
      return NextResponse.json(
        { error: "الرمز السري غير صحيح." },
        { status: 401 }
      );
    }

    const session: SessionPayload = { role: "super_admin" };
    const res = NextResponse.json({ ok: true, session });
    res.cookies.set(COOKIE_NAME, JSON.stringify(session), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  }

  if ((role === "owner" || role === "cashier") && cafeSlug) {
    const { data: cafe, error } = await supabase
      .from("cafes")
      .select("slug, owner_pin, cashier_pin, subscription_status")
      .eq("slug", cafeSlug)
      .maybeSingle();

    if (error || !cafe) {
      return NextResponse.json(
        { error: "لم يتم العثور على مقهى بهذا المعرّف." },
        { status: 404 }
      );
    }

    const typed = cafe as {
      slug: string;
      owner_pin: string;
      cashier_pin: string;
      subscription_status: string;
    };

    const validPin =
      role === "owner" ? typed.owner_pin : typed.cashier_pin;

    if (pin !== validPin) {
      return NextResponse.json(
        { error: "رمز الدخول (PIN) غير صحيح." },
        { status: 401 }
      );
    }

    const session: SessionPayload = { role, cafeSlug: typed.slug };
    const res = NextResponse.json({ ok: true, session });
    res.cookies.set(COOKIE_NAME, JSON.stringify(session), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  }

  return NextResponse.json(
    { error: "بيانات تسجيل الدخول غير مكتملة." },
    { status: 400 }
  );
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_NAME);
  return res;
}