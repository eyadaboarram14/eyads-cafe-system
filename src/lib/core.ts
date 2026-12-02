import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { HttpError, type Cafe } from "@/lib/auth";
import { can } from "@/lib/plans";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const tierFor = (spent: number) => (spent >= 5000 ? "VIP" : spent >= 2000 ? "فضي" : "عادي");

export type PaymentMethod = "cash" | "card" | "credit";

export type OrderInput = {
  clientId: string;
  tempNumber?: string | null;
  shiftClientId?: string | null;
  tableNumber?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  notes?: string | null;
  items: { menuItemId: string; qty: number; notes?: string }[];
  discount?: number;
  paymentMethod?: PaymentMethod | null;
  redeemPoints?: number;
  createdAt?: string;
  cashierName?: string | null;
};

type CustomerRow = typeof s.customers.$inferSelect;

function computeTotals(
  cafe: Cafe,
  subtotal: number,
  manualDiscount: number,
  redeemPoints: number,
  customer: CustomerRow | null
) {
  let discount = Math.min(Math.max(manualDiscount || 0, 0), subtotal);
  let pointsRedeemed = 0;
  if (customer && redeemPoints > 0) {
    if (redeemPoints > customer.points) throw new HttpError(400, "نقاط العميل غير كافية.");
    if (redeemPoints < cafe.minRedeemPoints) {
      throw new HttpError(400, `الحد الأدنى لاستبدال النقاط ${cafe.minRedeemPoints}.`);
    }
    const value = Math.min(redeemPoints * cafe.pointValue, subtotal - discount);
    pointsRedeemed = cafe.pointValue > 0 ? Math.min(redeemPoints, Math.ceil(value / cafe.pointValue)) : 0;
    discount += value;
  }
  discount = r2(discount);
  const tax = r2(((subtotal - discount) * cafe.taxRate) / 100);
  const total = r2(subtotal - discount + tax);
  return { discount, pointsRedeemed, tax, total };
}

async function lockCafe(tx: Tx, cafeId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${cafeId}))`);
}

async function applyCustomerPayment(
  tx: Tx,
  cafe: Cafe,
  customerId: string,
  o: { total: number; method: PaymentMethod; pointsRedeemed: number; earned: number; orderNumber: number }
) {
  const [c] = await tx
    .select()
    .from(s.customers)
    .where(and(eq(s.customers.id, customerId), eq(s.customers.cafeId, cafe.id)))
    .for("update");
  if (!c) return;
  const creditUsed = o.method === "credit" ? o.total : 0;
  if (creditUsed > c.credit + 0.001) throw new HttpError(400, "رصيد العميل غير كافٍ.");
  const totalSpent = r2(c.totalSpent + o.total);
  await tx
    .update(s.customers)
    .set({
      points: c.points - o.pointsRedeemed + o.earned,
      credit: r2(c.credit - creditUsed),
      totalSpent,
      ordersCount: c.ordersCount + 1,
      tier: tierFor(totalSpent),
    })
    .where(eq(s.customers.id, c.id));
  const logs: (typeof s.loyaltyLogs.$inferInsert)[] = [];
  if (o.earned > 0) {
    logs.push({ cafeId: cafe.id, customerId: c.id, pointsChange: o.earned, reason: `مكتسبة من الطلب #${o.orderNumber}` });
  }
  if (o.pointsRedeemed > 0) {
    logs.push({ cafeId: cafe.id, customerId: c.id, pointsChange: -o.pointsRedeemed, reason: `استبدال نقاط في الطلب #${o.orderNumber}` });
  }
  if (creditUsed > 0) {
    logs.push({ cafeId: cafe.id, customerId: c.id, creditChange: -creditUsed, reason: `دفع بالرصيد للطلب #${o.orderNumber}` });
  }
  if (logs.length) await tx.insert(s.loyaltyLogs).values(logs);
}

export async function createOrder(
  cafe: Cafe,
  input: OrderInput,
  source: "pos" | "qr"
): Promise<{ order: typeof s.orders.$inferSelect; duplicate: boolean }> {
  if (!input.clientId) throw new HttpError(400, "معرّف الطلب مفقود.");
  if (!Array.isArray(input.items) || input.items.length === 0) throw new HttpError(400, "الطلب فارغ.");

  return db.transaction(async (tx) => {
    await lockCafe(tx, cafe.id);

    const [existing] = await tx
      .select()
      .from(s.orders)
      .where(and(eq(s.orders.cafeId, cafe.id), eq(s.orders.clientId, input.clientId)))
      .limit(1);
    if (existing) return { order: existing, duplicate: true };

    const ids = [...new Set(input.items.map((i) => i.menuItemId))];
    const menu = await tx
      .select()
      .from(s.menuItems)
      .where(and(eq(s.menuItems.cafeId, cafe.id), inArray(s.menuItems.id, ids)));
    const menuMap = new Map(menu.map((m) => [m.id, m]));

    const recs = await tx
      .select({
        menuItemId: s.recipeItems.menuItemId,
        ingredientId: s.recipeItems.ingredientId,
        quantity: s.recipeItems.quantity,
        cost: s.ingredients.costPerUnit,
      })
      .from(s.recipeItems)
      .innerJoin(s.ingredients, eq(s.ingredients.id, s.recipeItems.ingredientId))
      .where(and(eq(s.recipeItems.cafeId, cafe.id), inArray(s.recipeItems.menuItemId, ids)));

    const lines: s.OrderLine[] = [];
    for (const it of input.items) {
      const m = menuMap.get(it.menuItemId);
      if (!m) throw new HttpError(400, "أحد الأصناف لم يعد موجودًا في المنيو.");
      if (source === "qr" && !m.isAvailable) throw new HttpError(400, `الصنف "${m.name}" غير متاح حاليًا.`);
      const qty = Math.max(1, Math.floor(Number(it.qty) || 1));
      const unitCost = recs
        .filter((r) => r.menuItemId === m.id)
        .reduce((sum, r) => sum + r.quantity * r.cost, 0);
      lines.push({
        menuItemId: m.id,
        name: m.name,
        price: m.price,
        qty,
        cost: r2(unitCost),
        notes: it.notes?.toString().slice(0, 200) || undefined,
      });
    }

    const subtotal = r2(lines.reduce((a, l) => a + l.price * l.qty, 0));
    const cogs = r2(lines.reduce((a, l) => a + l.cost * l.qty, 0));

    let customer: CustomerRow | null = null;
    if (input.customerId && can(cafe.plan, "loyalty")) {
      const [c] = await tx
        .select()
        .from(s.customers)
        .where(and(eq(s.customers.id, input.customerId), eq(s.customers.cafeId, cafe.id)))
        .limit(1);
      customer = c ?? null;
    }

    // null = حفظ الطلب بدون دفع (يُدفع لاحقًا)
    const method: PaymentMethod | null =
      source === "qr" ? null : input.paymentMethod === undefined ? "cash" : input.paymentMethod;
    const paid = method !== null;
    const totals = computeTotals(
      cafe,
      subtotal,
      source === "qr" ? 0 : input.discount ?? 0,
      paid ? input.redeemPoints ?? 0 : 0,
      customer
    );
    if (method === "credit" && (!customer || customer.credit < totals.total)) {
      throw new HttpError(400, "رصيد العميل غير كافٍ للدفع.");
    }

    const [{ next }] = await tx
      .select({ next: sql<number>`coalesce(max(${s.orders.orderNumber}), 0) + 1` })
      .from(s.orders)
      .where(eq(s.orders.cafeId, cafe.id));

    let shiftId: string | null = null;
    if (input.shiftClientId) {
      const [sh] = await tx
        .select({ id: s.shifts.id })
        .from(s.shifts)
        .where(and(eq(s.shifts.cafeId, cafe.id), eq(s.shifts.clientId, input.shiftClientId)))
        .limit(1);
      shiftId = sh?.id ?? null;
    }

    const earned =
      paid && customer && cafe.earnEvery > 0 ? Math.floor(totals.total / cafe.earnEvery) : 0;

    const created = input.createdAt ? new Date(input.createdAt) : new Date();
    const [order] = await tx
      .insert(s.orders)
      .values({
        cafeId: cafe.id,
        orderNumber: Number(next),
        clientId: input.clientId,
        tempNumber: input.tempNumber ?? null,
        source,
        shiftId,
        tableNumber: input.tableNumber || null,
        customerId: customer?.id ?? null,
        customerName: customer?.name ?? input.customerName?.slice(0, 80) ?? null,
        customerPhone: customer?.phone ?? input.customerPhone?.slice(0, 30) ?? null,
        notes: input.notes?.slice(0, 500) ?? null,
        items: lines,
        subtotal,
        discount: totals.discount,
        tax: totals.tax,
        total: totals.total,
        cogs,
        paymentMethod: method,
        paymentStatus: paid ? "paid" : "unpaid",
        status: "pending",
        pointsEarned: earned,
        pointsRedeemed: paid ? totals.pointsRedeemed : 0,
        cashierName: input.cashierName ?? null,
        createdAt: Number.isNaN(created.getTime()) ? new Date() : created,
      })
      .returning();

    // خصم المخزون حسب الوصفات
    const usage = new Map<string, { qty: number; cost: number }>();
    for (const l of lines) {
      for (const r of recs.filter((x) => x.menuItemId === l.menuItemId)) {
        const cur = usage.get(r.ingredientId) ?? { qty: 0, cost: r.cost };
        cur.qty += r.quantity * l.qty;
        usage.set(r.ingredientId, cur);
      }
    }
    if (usage.size) {
      const logs: (typeof s.inventoryLogs.$inferInsert)[] = [];
      for (const [ingredientId, u] of usage) {
        await tx
          .update(s.ingredients)
          .set({ currentStock: sql`${s.ingredients.currentStock} - ${u.qty}` })
          .where(eq(s.ingredients.id, ingredientId));
        logs.push({
          cafeId: cafe.id,
          ingredientId,
          orderId: order.id,
          type: "usage",
          quantityChange: -u.qty,
          estimatedCost: r2(u.qty * u.cost),
          reason: `طلب #${order.orderNumber}`,
        });
      }
      await tx.insert(s.inventoryLogs).values(logs);
    }

    if (paid && customer) {
      await applyCustomerPayment(tx, cafe, customer.id, {
        total: totals.total,
        method: method as PaymentMethod,
        pointsRedeemed: totals.pointsRedeemed,
        earned,
        orderNumber: order.orderNumber,
      });
    }

    return { order, duplicate: false };
  });
}

export async function payOrder(
  cafe: Cafe,
  orderId: string,
  p: {
    paymentMethod: PaymentMethod;
    customerId?: string | null;
    discount?: number;
    redeemPoints?: number;
    shiftClientId?: string | null;
    cashierName?: string | null;
  }
) {
  return db.transaction(async (tx) => {
    const [o] = await tx
      .select()
      .from(s.orders)
      .where(and(eq(s.orders.id, orderId), eq(s.orders.cafeId, cafe.id)))
      .for("update");
    if (!o) throw new HttpError(404, "الطلب غير موجود.");
    if (o.status === "cancelled") throw new HttpError(400, "الطلب ملغي.");
    if (o.paymentStatus === "paid") return o;

    let customer: CustomerRow | null = null;
    if (p.customerId && can(cafe.plan, "loyalty")) {
      const [c] = await tx
        .select()
        .from(s.customers)
        .where(and(eq(s.customers.id, p.customerId), eq(s.customers.cafeId, cafe.id)))
        .limit(1);
      customer = c ?? null;
    }
    const totals = computeTotals(cafe, o.subtotal, p.discount ?? 0, p.redeemPoints ?? 0, customer);
    if (p.paymentMethod === "credit" && (!customer || customer.credit < totals.total)) {
      throw new HttpError(400, "رصيد العميل غير كافٍ للدفع.");
    }
    const earned = customer && cafe.earnEvery > 0 ? Math.floor(totals.total / cafe.earnEvery) : 0;

    let shiftId: string | null = null;
    if (p.shiftClientId) {
      const [sh] = await tx
        .select({ id: s.shifts.id })
        .from(s.shifts)
        .where(and(eq(s.shifts.cafeId, cafe.id), eq(s.shifts.clientId, p.shiftClientId)))
        .limit(1);
      shiftId = sh?.id ?? null;
    }

    const [updated] = await tx
      .update(s.orders)
      .set({
        discount: totals.discount,
        tax: totals.tax,
        total: totals.total,
        paymentMethod: p.paymentMethod,
        paymentStatus: "paid",
        customerId: customer?.id ?? o.customerId,
        customerName: customer?.name ?? o.customerName,
        customerPhone: customer?.phone ?? o.customerPhone,
        pointsEarned: earned,
        pointsRedeemed: totals.pointsRedeemed,
        shiftId: shiftId ?? o.shiftId,
        cashierName: p.cashierName ?? o.cashierName,
      })
      .where(eq(s.orders.id, o.id))
      .returning();

    if (customer) {
      await applyCustomerPayment(tx, cafe, customer.id, {
        total: totals.total,
        method: p.paymentMethod,
        pointsRedeemed: totals.pointsRedeemed,
        earned,
        orderNumber: o.orderNumber,
      });
    }
    return updated;
  });
}

export async function cancelOrder(cafe: Cafe, orderId: string) {
  return db.transaction(async (tx) => {
    const [o] = await tx
      .select()
      .from(s.orders)
      .where(and(eq(s.orders.id, orderId), eq(s.orders.cafeId, cafe.id)))
      .for("update");
    if (!o) throw new HttpError(404, "الطلب غير موجود.");
    if (o.status === "cancelled") return o;

    const usage = await tx
      .select()
      .from(s.inventoryLogs)
      .where(and(eq(s.inventoryLogs.orderId, o.id), eq(s.inventoryLogs.type, "usage")));
    if (usage.length) {
      for (const u of usage) {
        await tx
          .update(s.ingredients)
          .set({ currentStock: sql`${s.ingredients.currentStock} + ${Math.abs(u.quantityChange)}` })
          .where(eq(s.ingredients.id, u.ingredientId));
      }
      await tx.insert(s.inventoryLogs).values(
        usage.map((u) => ({
          cafeId: cafe.id,
          ingredientId: u.ingredientId,
          orderId: o.id,
          type: "return",
          quantityChange: Math.abs(u.quantityChange),
          estimatedCost: u.estimatedCost,
          reason: `إلغاء الطلب #${o.orderNumber}`,
        }))
      );
    }

    if (o.paymentStatus === "paid" && o.customerId) {
      const [c] = await tx.select().from(s.customers).where(eq(s.customers.id, o.customerId)).for("update");
      if (c) {
        const spent = Math.max(0, r2(c.totalSpent - o.total));
        const creditBack = o.paymentMethod === "credit" ? o.total : 0;
        await tx
          .update(s.customers)
          .set({
            points: Math.max(0, c.points - o.pointsEarned + o.pointsRedeemed),
            credit: r2(c.credit + creditBack),
            totalSpent: spent,
            ordersCount: Math.max(0, c.ordersCount - 1),
            tier: tierFor(spent),
          })
          .where(eq(s.customers.id, c.id));
        await tx.insert(s.loyaltyLogs).values({
          cafeId: cafe.id,
          customerId: c.id,
          pointsChange: o.pointsRedeemed - o.pointsEarned,
          creditChange: creditBack,
          reason: `إلغاء الطلب #${o.orderNumber}`,
        });
      }
    }

    const [updated] = await tx
      .update(s.orders)
      .set({ status: "cancelled" })
      .where(eq(s.orders.id, o.id))
      .returning();
    return updated;
  });
}

export async function setOrderStatus(cafe: Cafe, orderId: string, status: string) {
  if (status === "cancelled") return cancelOrder(cafe, orderId);
  if (!["pending", "preparing", "ready", "served"].includes(status)) {
    throw new HttpError(400, "حالة غير صالحة.");
  }
  const [u] = await db
    .update(s.orders)
    .set({ status })
    .where(and(eq(s.orders.id, orderId), eq(s.orders.cafeId, cafe.id)))
    .returning();
  if (!u) throw new HttpError(404, "الطلب غير موجود.");
  return u;
}

// ---------------- الورديات ----------------

export async function openShift(
  cafe: Cafe,
  p: { clientId: string; cashierName?: string; openingCash?: number; openedAt?: string }
) {
  if (!p.clientId) throw new HttpError(400, "معرّف الوردية مفقود.");
  const opened = p.openedAt ? new Date(p.openedAt) : new Date();
  await db
    .insert(s.shifts)
    .values({
      cafeId: cafe.id,
      clientId: p.clientId,
      cashierName: (p.cashierName || "كاشير").slice(0, 60),
      openingCash: Math.max(0, Number(p.openingCash) || 0),
      openedAt: Number.isNaN(opened.getTime()) ? new Date() : opened,
    })
    .onConflictDoNothing();
  const [sh] = await db
    .select()
    .from(s.shifts)
    .where(and(eq(s.shifts.cafeId, cafe.id), eq(s.shifts.clientId, p.clientId)))
    .limit(1);
  return sh;
}

export async function shiftSummary(cafeId: string, shiftId: string) {
  const [row] = await db
    .select({
      count: sql<number>`count(*) filter (where ${s.orders.status} <> 'cancelled' and ${s.orders.paymentStatus} = 'paid')::int`,
      cash: sql<number>`coalesce(sum(${s.orders.total}) filter (where ${s.orders.status} <> 'cancelled' and ${s.orders.paymentStatus} = 'paid' and ${s.orders.paymentMethod} = 'cash'), 0)::float`,
      card: sql<number>`coalesce(sum(${s.orders.total}) filter (where ${s.orders.status} <> 'cancelled' and ${s.orders.paymentStatus} = 'paid' and ${s.orders.paymentMethod} = 'card'), 0)::float`,
      credit: sql<number>`coalesce(sum(${s.orders.total}) filter (where ${s.orders.status} <> 'cancelled' and ${s.orders.paymentStatus} = 'paid' and ${s.orders.paymentMethod} = 'credit'), 0)::float`,
    })
    .from(s.orders)
    .where(and(eq(s.orders.cafeId, cafeId), eq(s.orders.shiftId, shiftId)));
  return row;
}

export async function closeShift(
  cafe: Cafe,
  p: { clientId: string; closingCash?: number; notes?: string; closedAt?: string }
) {
  const [sh] = await db
    .select()
    .from(s.shifts)
    .where(and(eq(s.shifts.cafeId, cafe.id), eq(s.shifts.clientId, p.clientId)))
    .limit(1);
  if (!sh) throw new HttpError(404, "الوردية غير موجودة.");
  if (sh.status === "closed") return sh;
  const sum = await shiftSummary(cafe.id, sh.id);
  const expected = r2(sh.openingCash + sum.cash);
  const closing = Math.max(0, Number(p.closingCash) || 0);
  const closed = p.closedAt ? new Date(p.closedAt) : new Date();
  const [u] = await db
    .update(s.shifts)
    .set({
      status: "closed",
      closingCash: closing,
      expectedCash: expected,
      cashSales: sum.cash,
      cardSales: sum.card,
      creditSales: sum.credit,
      ordersCount: sum.count,
      notes: p.notes?.slice(0, 500) ?? null,
      closedAt: Number.isNaN(closed.getTime()) ? new Date() : closed,
    })
    .where(eq(s.shifts.id, sh.id))
    .returning();
  return u;
}

// ---------------- المزامنة (أوفلاين) ----------------

export type Op = {
  id: string;
  kind: "order" | "shift_open" | "shift_close" | "pay";
  payload: Record<string, unknown>;
};

export async function processOps(cafe: Cafe, ops: Op[], cashierName?: string) {
  const results: { id: string; ok: boolean; data?: unknown; error?: string; retry?: boolean }[] = [];
  for (const op of ops) {
    try {
      let data: unknown;
      if (op.kind === "order") {
        const { order, duplicate } = await createOrder(
          cafe,
          { cashierName, ...(op.payload as unknown as OrderInput) },
          "pos"
        );
        data = { order, duplicate };
      } else if (op.kind === "shift_open") {
        data = await openShift(cafe, op.payload as Parameters<typeof openShift>[1]);
      } else if (op.kind === "shift_close") {
        data = await closeShift(cafe, op.payload as Parameters<typeof closeShift>[1]);
      } else if (op.kind === "pay") {
        const { orderId, ...rest } = op.payload as { orderId: string } & Parameters<typeof payOrder>[2];
        data = await payOrder(cafe, orderId, { cashierName, ...rest });
      } else {
        throw new HttpError(400, "عملية غير معروفة.");
      }
      results.push({ id: op.id, ok: true, data });
    } catch (e) {
      const isHttp = e instanceof HttpError;
      results.push({
        id: op.id,
        ok: false,
        error: e instanceof Error ? e.message : "خطأ",
        retry: !isHttp,
      });
    }
  }
  return results;
}

// ---------------- المخزون ----------------

export async function adjustInventory(
  cafe: Cafe,
  p: { ingredientId: string; type: "restock" | "waste" | "adjust"; quantity: number; reason?: string; unitCost?: number }
) {
  const qty = Number(p.quantity);
  if (!Number.isFinite(qty) || qty === 0) throw new HttpError(400, "الكمية غير صالحة.");
  return db.transaction(async (tx) => {
    const [ing] = await tx
      .select()
      .from(s.ingredients)
      .where(and(eq(s.ingredients.id, p.ingredientId), eq(s.ingredients.cafeId, cafe.id)))
      .for("update");
    if (!ing) throw new HttpError(404, "المكوّن غير موجود.");
    let change = qty;
    if (p.type === "waste") change = -Math.abs(qty);
    if (p.type === "restock") change = Math.abs(qty);
    let costPerUnit = ing.costPerUnit;
    if (p.type === "restock" && p.unitCost && p.unitCost > 0) {
      // متوسط التكلفة المرجّح
      const base = Math.max(ing.currentStock, 0);
      costPerUnit = (base * ing.costPerUnit + change * p.unitCost) / (base + change);
    }
    await tx
      .update(s.ingredients)
      .set({ currentStock: sql`${s.ingredients.currentStock} + ${change}`, costPerUnit: Math.round(costPerUnit * 10000) / 10000 })
      .where(eq(s.ingredients.id, ing.id));
    await tx.insert(s.inventoryLogs).values({
      cafeId: cafe.id,
      ingredientId: ing.id,
      type: p.type,
      quantityChange: change,
      reason: p.reason?.slice(0, 200) || null,
      estimatedCost: r2(Math.abs(change) * (p.type === "restock" && p.unitCost ? p.unitCost : ing.costPerUnit)),
    });
    return { ok: true };
  });
}

export async function createPurchase(
  cafe: Cafe,
  p: {
    supplierId?: string | null;
    invoiceNo?: string;
    paid?: number;
    notes?: string;
    items: { ingredientId: string; quantity: number; unitCost: number }[];
  }
) {
  if (!p.items?.length) throw new HttpError(400, "أضف صنفًا واحدًا على الأقل.");
  return db.transaction(async (tx) => {
    let supplierName: string | null = null;
    let supplierId: string | null = null;
    if (p.supplierId) {
      const [sup] = await tx
        .select()
        .from(s.suppliers)
        .where(and(eq(s.suppliers.id, p.supplierId), eq(s.suppliers.cafeId, cafe.id)))
        .for("update");
      if (sup) {
        supplierName = sup.name;
        supplierId = sup.id;
      }
    }
    const ids = p.items.map((i) => i.ingredientId);
    const ings = await tx
      .select()
      .from(s.ingredients)
      .where(and(eq(s.ingredients.cafeId, cafe.id), inArray(s.ingredients.id, ids)))
      .for("update");
    const map = new Map(ings.map((i) => [i.id, i]));
    const lines: { ingredientId: string; name: string; unit: string; quantity: number; unitCost: number }[] = [];
    let total = 0;
    for (const it of p.items) {
      const ing = map.get(it.ingredientId);
      const q = Number(it.quantity);
      const c = Number(it.unitCost);
      if (!ing || !(q > 0) || !(c >= 0)) throw new HttpError(400, "بيانات صنف غير صالحة.");
      lines.push({ ingredientId: ing.id, name: ing.name, unit: ing.unit, quantity: q, unitCost: c });
      total += q * c;
    }
    total = r2(total);
    const paid = Math.min(Math.max(Number(p.paid) || 0, 0), total);
    const [purchase] = await tx
      .insert(s.purchases)
      .values({
        cafeId: cafe.id,
        supplierId,
        supplierName,
        invoiceNo: p.invoiceNo?.slice(0, 60) || null,
        total,
        paid,
        notes: p.notes?.slice(0, 500) || null,
        items: lines,
      })
      .returning();
    for (const l of lines) {
      const ing = map.get(l.ingredientId)!;
      const base = Math.max(ing.currentStock, 0);
      const newCost = (base * ing.costPerUnit + l.quantity * l.unitCost) / (base + l.quantity);
      await tx
        .update(s.ingredients)
        .set({
          currentStock: sql`${s.ingredients.currentStock} + ${l.quantity}`,
          costPerUnit: Math.round(newCost * 10000) / 10000,
        })
        .where(eq(s.ingredients.id, ing.id));
      await tx.insert(s.inventoryLogs).values({
        cafeId: cafe.id,
        ingredientId: ing.id,
        type: "restock",
        quantityChange: l.quantity,
        estimatedCost: r2(l.quantity * l.unitCost),
        reason: `فاتورة شراء #${purchase.id.slice(0, 6)}`,
      });
    }
    if (supplierId && total - paid > 0) {
      await tx
        .update(s.suppliers)
        .set({ balance: sql`${s.suppliers.balance} + ${r2(total - paid)}` })
        .where(eq(s.suppliers.id, supplierId));
    }
    return purchase;
  });
}

export async function loyaltyAdjust(
  cafe: Cafe,
  p: { customerId: string; points?: number; credit?: number; reason?: string }
) {
  const pts = Math.trunc(Number(p.points) || 0);
  const cr = r2(Number(p.credit) || 0);
  if (!pts && !cr) throw new HttpError(400, "أدخل نقاطًا أو رصيدًا.");
  return db.transaction(async (tx) => {
    const [c] = await tx
      .select()
      .from(s.customers)
      .where(and(eq(s.customers.id, p.customerId), eq(s.customers.cafeId, cafe.id)))
      .for("update");
    if (!c) throw new HttpError(404, "العميل غير موجود.");
    if (c.points + pts < 0) throw new HttpError(400, "النقاط لا يمكن أن تصبح سالبة.");
    if (c.credit + cr < -0.001) throw new HttpError(400, "الرصيد لا يمكن أن يصبح سالبًا.");
    const [u] = await tx
      .update(s.customers)
      .set({ points: c.points + pts, credit: r2(c.credit + cr) })
      .where(eq(s.customers.id, c.id))
      .returning();
    await tx.insert(s.loyaltyLogs).values({
      cafeId: cafe.id,
      customerId: c.id,
      pointsChange: pts,
      creditChange: cr,
      reason: p.reason?.slice(0, 200) || (cr > 0 ? "شحن رصيد" : "تعديل يدوي"),
    });
    return u;
  });
}
