import crypto from "node:crypto";
import { and, asc, count, desc, eq } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";
import * as s from "@/db/schema";
import { authorize, handle, HttpError } from "@/lib/auth";
import { tierFor, r2 } from "@/lib/core";
import { planOf } from "@/lib/plans";
import { RESOURCES, type Resource } from "@/lib/resources";

type Ctx = { params: Promise<{ slug: string; resource: string }> };
export const dynamic = "force-dynamic";

const cols = (def: Resource) => def.table as unknown as Record<string, PgColumn>;

function coerce(def: Resource, body: Record<string, unknown>, creating: boolean) {
  const out: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(def.fields)) {
    if (!(key in body)) continue;
    const raw = body[key];
    if (type === "number") {
      const v = Number(raw);
      if (!Number.isFinite(v)) throw new HttpError(400, `قيمة غير صالحة: ${key}`);
      out[key] = v;
    } else if (type === "boolean") {
      out[key] = Boolean(raw);
    } else if (type === "date") {
      const d = new Date(String(raw));
      if (Number.isNaN(d.getTime())) throw new HttpError(400, `تاريخ غير صالح: ${key}`);
      out[key] = d;
    } else {
      const v = raw === null || raw === undefined ? "" : String(raw).trim();
      if (type === "uuid") out[key] = v || null;
      else out[key] = v === "" && !(def.required ?? []).includes(key) ? null : v.slice(0, 500);
    }
  }
  if (creating) {
    for (const r of def.required ?? []) {
      if (out[r] === undefined || out[r] === null || out[r] === "") {
        throw new HttpError(400, `الحقل مطلوب: ${r}`);
      }
    }
  }
  return out;
}

function getDef(resource: string): Resource {
  const def = RESOURCES[resource];
  if (!def) throw new HttpError(404, "مورد غير معروف.");
  return def;
}

function friendly(e: unknown): never {
  const msg = e instanceof Error ? `${e.message} ${(e as { cause?: { code?: string } }).cause?.code ?? ""}` : "";
  if (msg.includes("23505") || msg.includes("duplicate key")) {
    throw new HttpError(409, "القيمة مسجّلة بالفعل (مكررة).");
  }
  if (msg.includes("23503")) throw new HttpError(400, "لا يمكن الحذف لارتباط السجل ببيانات أخرى.");
  throw e;
}

export const GET = handle(async (req: Request, ctx: Ctx) => {
  const { slug, resource } = await ctx.params;
  const def = getDef(resource);
  const { cafe } = await authorize(slug, def.read, def.feature);
  const t = cols(def);
  const url = new URL(req.url);
  const conds = [eq(t.cafeId, cafe.id)];
  for (const f of def.filters ?? []) {
    const v = url.searchParams.get(f);
    if (v) conds.push(eq(t[f], v));
  }
  const ob = def.orderBy;
  const orderCol = ob ? t[ob.replace("-", "")] : undefined;
  let query = db.select().from(def.table as PgTable).where(and(...conds)).$dynamic();
  if (orderCol) query = query.orderBy(ob!.startsWith("-") ? desc(orderCol) : asc(orderCol));
  if (def.limit) query = query.limit(def.limit);
  const rows = await query;
  return Response.json({ rows });
});

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { slug, resource } = await ctx.params;
  const def = getDef(resource);
  if (def.fields && Object.keys(def.fields).length === 0) throw new HttpError(405, "غير مسموح.");
  const { cafe } = await authorize(slug, def.write, def.feature);
  const body = (await req.json()) as Record<string, unknown>;
  const values = coerce(def, body, true);

  if (resource === "tables") {
    const [{ c }] = await db.select({ c: count() }).from(s.cafeTables).where(eq(s.cafeTables.cafeId, cafe.id));
    if (c >= planOf(cafe.plan).maxTables) {
      throw new HttpError(403, `باقتك تسمح بحد أقصى ${planOf(cafe.plan).maxTables} طاولات.`);
    }
    values.qrToken = crypto.randomBytes(9).toString("base64url");
  }
  if (resource === "payroll") {
    values.netSalary = r2(Number(values.baseSalary ?? 0) + Number(values.bonuses ?? 0) - Number(values.deductions ?? 0));
  }
  if (resource === "customers") values.tier = tierFor(0);

  try {
    const [row] = await db
      .insert(def.table as PgTable)
      .values({ cafeId: cafe.id, ...values } as never)
      .returning();
    return Response.json({ row });
  } catch (e) {
    friendly(e);
  }
});

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { slug, resource } = await ctx.params;
  const def = getDef(resource);
  if (Object.keys(def.fields).length === 0) throw new HttpError(405, "غير مسموح.");
  const { cafe } = await authorize(slug, def.write === "cashier" ? "owner" : def.write, def.feature);
  const body = (await req.json()) as Record<string, unknown>;
  const id = String(body.id ?? "");
  if (!id) throw new HttpError(400, "المعرّف مفقود.");
  const t = cols(def);
  const values = coerce(def, body, false);

  if (resource === "payroll") {
    const [cur] = await db
      .select()
      .from(s.payrollRecords)
      .where(and(eq(s.payrollRecords.id, id), eq(s.payrollRecords.cafeId, cafe.id)));
    if (!cur) throw new HttpError(404, "السجل غير موجود.");
    const m = { ...cur, ...values } as typeof cur;
    values.netSalary = r2(m.baseSalary + m.bonuses - m.deductions);
  }
  if (Object.keys(values).length === 0) throw new HttpError(400, "لا توجد تغييرات.");
  try {
    const [row] = await db
      .update(def.table as PgTable)
      .set(values as never)
      .where(and(eq(t.id, id), eq(t.cafeId, cafe.id)))
      .returning();
    if (!row) throw new HttpError(404, "السجل غير موجود.");
    return Response.json({ row });
  } catch (e) {
    friendly(e);
  }
});

export const DELETE = handle(async (req: Request, ctx: Ctx) => {
  const { slug, resource } = await ctx.params;
  const def = getDef(resource);
  if (["loyalty-logs", "inventory-logs", "shifts", "purchases"].includes(resource)) {
    throw new HttpError(405, "غير مسموح بالحذف.");
  }
  const { cafe } = await authorize(slug, "owner", def.feature);
  const id = new URL(req.url).searchParams.get("id");
  if (!id) throw new HttpError(400, "المعرّف مفقود.");
  const t = cols(def);
  try {
    await db.delete(def.table as PgTable).where(and(eq(t.id, id), eq(t.cafeId, cafe.id)));
    return Response.json({ ok: true });
  } catch (e) {
    friendly(e);
  }
});
