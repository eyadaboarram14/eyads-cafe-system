import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { hashPin } from "@/lib/auth";
import { r2, tierFor } from "@/lib/core";

const rnd = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = <T,>(arr: T[]): T => arr[rnd(0, arr.length - 1)];

export async function seedDemo() {
  const [ex] = await db.select().from(s.cafes).where(eq(s.cafes.slug, "demo")).limit(1);
  if (ex) return ex;

  const [cafe] = await db
    .insert(s.cafes)
    .values({
      name: "مقهى السعادة (تجريبي)",
      slug: "demo",
      plan: "vip",
      subscriptionStatus: "active",
      ownerPinHash: hashPin("1234"),
      cashierPinHash: hashPin("0000"),
      phone: "01000000000",
      address: "القاهرة - مدينة نصر",
    })
    .returning();
  const cafeId = cafe.id;

  const cats = await db
    .insert(s.categories)
    .values(
      ["قهوة ساخنة", "مشروبات باردة", "حلويات", "مخبوزات"].map((name, i) => ({ cafeId, name, sortOrder: i }))
    )
    .returning();
  const cat = (n: string) => cats.find((c) => c.name === n)!.id;

  const sups = await db
    .insert(s.suppliers)
    .values([
      { cafeId, name: "مؤسسة البن الذهبي", phone: "01011111111", balance: 1500 },
      { cafeId, name: "ألبان النيل", phone: "01022222222" },
    ])
    .returning();

  const ingDefs: [string, string, number, number, number, number][] = [
    ["بن إسبريسو", "جرام", 9000, 2000, 0.65, 0],
    ["حليب", "مل", 40000, 8000, 0.03, 1],
    ["سكر", "جرام", 6000, 1500, 0.02, 0],
    ["صوص شوكولاتة", "مل", 4000, 800, 0.08, 0],
    ["صوص كراميل", "مل", 1200, 800, 0.09, 0],
    ["أكواب ورق", "قطعة", 900, 200, 0.9, 0],
    ["ثلج", "جرام", 30000, 5000, 0.005, 0],
    ["دقيق", "جرام", 12000, 3000, 0.02, 0],
    ["زبدة", "جرام", 2500, 800, 0.2, 1],
    ["شاي", "جرام", 1800, 500, 0.15, 0],
  ];
  const ings = await db
    .insert(s.ingredients)
    .values(
      ingDefs.map(([name, unit, currentStock, minThreshold, costPerUnit, sup]) => ({
        cafeId,
        name,
        unit,
        currentStock,
        minThreshold,
        costPerUnit,
        supplierId: sups[sup].id,
      }))
    )
    .returning();
  const ing = (n: string) => ings.find((i) => i.name === n)!.id;

  type M = [string, string, number, string | null, [string, number][]];
  const menuDefs: M[] = [
    ["إسبريسو", "قهوة ساخنة", 45, null, [["بن إسبريسو", 9], ["أكواب ورق", 1]]],
    ["كابتشينو", "قهوة ساخنة", 70, "الأكثر مبيعًا", [["بن إسبريسو", 18], ["حليب", 150], ["أكواب ورق", 1]]],
    ["لاتيه", "قهوة ساخنة", 75, null, [["بن إسبريسو", 18], ["حليب", 220], ["أكواب ورق", 1]]],
    ["موكا", "قهوة ساخنة", 85, "جديد", [["بن إسبريسو", 18], ["حليب", 180], ["صوص شوكولاتة", 30], ["أكواب ورق", 1]]],
    ["شاي كرك", "قهوة ساخنة", 40, null, [["شاي", 6], ["حليب", 120], ["سكر", 12], ["أكواب ورق", 1]]],
    ["آيس لاتيه", "مشروبات باردة", 80, null, [["بن إسبريسو", 18], ["حليب", 200], ["ثلج", 150], ["أكواب ورق", 1]]],
    ["آيس كراميل ماكياتو", "مشروبات باردة", 95, "مميز", [["بن إسبريسو", 18], ["حليب", 180], ["صوص كراميل", 30], ["ثلج", 150], ["أكواب ورق", 1]]],
    ["فرابيه شوكولاتة", "مشروبات باردة", 90, null, [["حليب", 200], ["صوص شوكولاتة", 40], ["ثلج", 250], ["أكواب ورق", 1]]],
    ["براونيز", "حلويات", 60, null, [["دقيق", 60], ["زبدة", 40], ["صوص شوكولاتة", 20], ["سكر", 40]]],
    ["تشيز كيك", "حلويات", 90, null, [["دقيق", 40], ["زبدة", 50], ["سكر", 50]]],
    ["كوكيز", "حلويات", 35, null, [["دقيق", 50], ["زبدة", 30], ["سكر", 30]]],
    ["كرواسون", "مخبوزات", 55, null, [["دقيق", 70], ["زبدة", 45]]],
    ["كرواسون جبنة", "مخبوزات", 65, null, [["دقيق", 70], ["زبدة", 45]]],
    ["مافن", "مخبوزات", 40, null, [["دقيق", 60], ["زبدة", 30], ["سكر", 30]]],
  ];
  const items = await db
    .insert(s.menuItems)
    .values(menuDefs.map(([name, c, price, badge]) => ({ cafeId, name, categoryId: cat(c), price, badge })))
    .returning();

  const recipeRows: (typeof s.recipeItems.$inferInsert)[] = [];
  const unitCost: Record<string, number> = {};
  menuDefs.forEach(([name, , , , rec], i) => {
    let cost = 0;
    for (const [iname, qty] of rec) {
      recipeRows.push({ cafeId, menuItemId: items[i].id, ingredientId: ing(iname), quantity: qty });
      cost += qty * ingDefs.find((d) => d[0] === iname)![4];
    }
    unitCost[items[i].id] = r2(cost);
  });
  await db.insert(s.recipeItems).values(recipeRows);

  await db.insert(s.cafeTables).values(
    ["1", "2", "3", "4", "5", "6"].map((tableNumber) => ({
      cafeId,
      tableNumber,
      qrToken: crypto.randomBytes(9).toString("base64url"),
    }))
  );

  const custDefs: [string, string, number, number, number, number][] = [
    ["أحمد علي", "01001234567", 320, 150, 6400, 48],
    ["منى حسن", "01112345678", 120, 0, 2300, 21],
    ["كريم سمير", "01223456789", 45, 80, 900, 9],
    ["سارة محمود", "01512345678", 210, 0, 3100, 30],
    ["عمر خالد", "01098765432", 15, 0, 300, 4],
  ];
  const custs = await db
    .insert(s.customers)
    .values(
      custDefs.map(([name, phone, points, credit, totalSpent, ordersCount]) => ({
        cafeId,
        name,
        phone,
        points,
        credit,
        totalSpent,
        ordersCount,
        tier: tierFor(totalSpent),
        favoriteDrink: pick(["لاتيه", "كابتشينو", "موكا", "آيس لاتيه"]),
      }))
    )
    .returning();

  const emps = await db
    .insert(s.employees)
    .values([
      { cafeId, fullName: "محمد إبراهيم", role: "كاشير", baseSalary: 6000, phone: "01030000001" },
      { cafeId, fullName: "يوسف عادل", role: "باريستا", baseSalary: 7000, phone: "01030000002" },
      { cafeId, fullName: "هدى ناصر", role: "مشرف", baseSalary: 9000, phone: "01030000003" },
    ])
    .returning();
  await db.insert(s.payrollRecords).values(
    emps.map((e) => ({
      cafeId,
      employeeId: e.id,
      monthLabel: "الشهر الماضي",
      baseSalary: e.baseSalary,
      bonuses: 0,
      deductions: 0,
      netSalary: e.baseSalary,
      status: "paid",
    }))
  );

  await db.insert(s.expenses).values([
    { cafeId, category: "إيجار", amount: 400, notes: "حصة اليوم من الإيجار" },
    { cafeId, category: "كهرباء ومياه", amount: 150 },
    { cafeId, category: "صيانة", amount: 250, notes: "صيانة ماكينة القهوة" },
    { cafeId, category: "تسويق", amount: 120 },
  ]);

  await db.insert(s.purchases).values({
    cafeId,
    supplierId: sups[0].id,
    supplierName: sups[0].name,
    invoiceNo: "INV-1001",
    total: 4500,
    paid: 3000,
    items: [
      { ingredientId: ing("بن إسبريسو"), name: "بن إسبريسو", unit: "جرام", quantity: 5000, unitCost: 0.65 },
      { ingredientId: ing("أكواب ورق"), name: "أكواب ورق", unit: "قطعة", quantity: 1000, unitCost: 0.9 },
    ],
  });

  await db.insert(s.inventoryLogs).values(
    [
      ["حليب", 800, "انتهاء الصلاحية"],
      ["صوص كراميل", 150, "سكب أو كسر بالخطأ"],
      ["بن إسبريسو", 90, "تحضير خاطئ"],
      ["زبدة", 200, "تلف بسبب التخزين"],
    ].map(([n, q, reason]) => ({
      cafeId,
      ingredientId: ing(n as string),
      type: "waste",
      quantityChange: -(q as number),
      reason: reason as string,
      estimatedCost: r2((q as number) * ingDefs.find((d) => d[0] === n)![4]),
      createdAt: new Date(Date.now() - rnd(1, 6) * 86400000),
    }))
  );

  // سجل مبيعات آخر 14 يومًا
  const rows: (typeof s.orders.$inferInsert)[] = [];
  let num = 1;
  for (let d = 13; d >= 0; d--) {
    const count = d === 0 ? rnd(6, 10) : rnd(14, 34);
    for (let k = 0; k < count; k++) {
      const lines: s.OrderLine[] = [];
      for (let j = 0; j < rnd(1, 3); j++) {
        const it = pick(items);
        lines.push({ menuItemId: it.id, name: it.name, price: it.price, qty: rnd(1, 2), cost: unitCost[it.id] });
      }
      const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
      const cogs = r2(lines.reduce((a, l) => a + l.cost * l.qty, 0));
      const when = new Date(Date.now() - d * 86400000);
      when.setUTCHours(rnd(6, 20), rnd(0, 59), rnd(0, 59));
      if (d === 0 && when.getTime() > Date.now()) when.setTime(Date.now() - rnd(1, 300) * 60000);
      const cust = Math.random() < 0.25 ? pick(custs) : null;
      rows.push({
        cafeId,
        orderNumber: num,
        clientId: `seed-${num}`,
        source: Math.random() < 0.2 ? "qr" : "pos",
        tableNumber: Math.random() < 0.5 ? String(rnd(1, 6)) : null,
        customerId: cust?.id ?? null,
        customerName: cust?.name ?? null,
        customerPhone: cust?.phone ?? null,
        items: lines,
        subtotal,
        discount: 0,
        tax: 0,
        total: subtotal,
        cogs,
        paymentMethod: pick(["cash", "cash", "cash", "card", "card"]),
        paymentStatus: "paid",
        status: "served",
        cashierName: "محمد إبراهيم",
        createdAt: when,
      });
      num++;
    }
  }
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(s.orders).values(rows.slice(i, i + 200));
  }

  await db.insert(s.shifts).values({
    cafeId,
    clientId: "seed-shift-1",
    cashierName: "محمد إبراهيم",
    openingCash: 500,
    closingCash: 3180,
    expectedCash: 3200,
    cashSales: 2700,
    cardSales: 1500,
    ordersCount: 38,
    status: "closed",
    notes: "عجز بسيط 20 ج.م",
    openedAt: new Date(Date.now() - 30 * 3600000),
    closedAt: new Date(Date.now() - 22 * 3600000),
  });

  return cafe;
}
