import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const num = (name: string, scale = 2) =>
  numeric(name, { precision: 14, scale, mode: "number" }).notNull().default(0);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export type OrderLine = {
  menuItemId: string;
  name: string;
  price: number;
  qty: number;
  cost: number;
  notes?: string;
};

export const cafes = pgTable("cafes", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  plan: text("plan").notNull().default("pro"),
  currency: text("currency").notNull().default("ج.م"),
  subscriptionStatus: text("subscription_status").notNull().default("trial"),
  ownerPinHash: text("owner_pin_hash").notNull(),
  cashierPinHash: text("cashier_pin_hash").notNull(),
  taxRate: num("tax_rate"),
  earnEvery: num("earn_every").default(10),
  pointValue: num("point_value").default(0.5),
  minRedeemPoints: integer("min_redeem_points").notNull().default(50),
  phone: text("phone"),
  address: text("address"),
  receiptFooter: text("receipt_footer").default("شكراً لزيارتكم ☕"),
  createdAt: createdAt(),
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const menuItems = pgTable("menu_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  price: num("price"),
  description: text("description"),
  badge: text("badge"),
  imageUrl: text("image_url"),
  isAvailable: boolean("is_available").notNull().default(true),
  createdAt: createdAt(),
});

export const cafeTables = pgTable("cafe_tables", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  tableNumber: text("table_number").notNull(),
  qrToken: text("qr_token").notNull().unique(),
});

export const suppliers = pgTable("suppliers", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: text("phone"),
  notes: text("notes"),
  balance: num("balance"),
  createdAt: createdAt(),
});

export const ingredients = pgTable("ingredients", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  unit: text("unit").notNull().default("جرام"),
  currentStock: num("current_stock", 3),
  minThreshold: num("min_threshold", 3),
  costPerUnit: num("cost_per_unit", 4),
  createdAt: createdAt(),
});

export const recipeItems = pgTable(
  "recipe_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
    menuItemId: uuid("menu_item_id").notNull().references(() => menuItems.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "cascade" }),
    quantity: num("quantity", 3),
  },
  (t) => [uniqueIndex("recipe_unique").on(t.menuItemId, t.ingredientId)]
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    points: integer("points").notNull().default(0),
    credit: num("credit"),
    totalSpent: num("total_spent"),
    ordersCount: integer("orders_count").notNull().default(0),
    tier: text("tier").notNull().default("عادي"),
    favoriteDrink: text("favorite_drink"),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("customer_phone_unique").on(t.cafeId, t.phone)]
);

export const shifts = pgTable(
  "shifts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    cashierName: text("cashier_name").notNull(),
    openingCash: num("opening_cash"),
    closingCash: numeric("closing_cash", { precision: 14, scale: 2, mode: "number" }),
    expectedCash: numeric("expected_cash", { precision: 14, scale: 2, mode: "number" }),
    cashSales: num("cash_sales"),
    cardSales: num("card_sales"),
    creditSales: num("credit_sales"),
    ordersCount: integer("orders_count").notNull().default(0),
    status: text("status").notNull().default("open"),
    notes: text("notes"),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("shift_client_unique").on(t.cafeId, t.clientId)]
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
    orderNumber: integer("order_number").notNull(),
    clientId: text("client_id").notNull(),
    tempNumber: text("temp_number"),
    source: text("source").notNull().default("pos"),
    shiftId: uuid("shift_id").references(() => shifts.id, { onDelete: "set null" }),
    tableNumber: text("table_number"),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    customerName: text("customer_name"),
    customerPhone: text("customer_phone"),
    notes: text("notes"),
    items: jsonb("items").$type<OrderLine[]>().notNull(),
    subtotal: num("subtotal"),
    discount: num("discount"),
    tax: num("tax"),
    total: num("total"),
    cogs: num("cogs"),
    paymentMethod: text("payment_method"),
    paymentStatus: text("payment_status").notNull().default("paid"),
    status: text("status").notNull().default("pending"),
    pointsEarned: integer("points_earned").notNull().default(0),
    pointsRedeemed: integer("points_redeemed").notNull().default(0),
    cashierName: text("cashier_name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("order_number_unique").on(t.cafeId, t.orderNumber),
    uniqueIndex("order_client_unique").on(t.cafeId, t.clientId),
    index("order_created_idx").on(t.cafeId, t.createdAt),
  ]
);

export const inventoryLogs = pgTable(
  "inventory_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    type: text("type").notNull(), // restock | usage | waste | adjust | return
    quantityChange: num("quantity_change", 3),
    reason: text("reason"),
    estimatedCost: num("estimated_cost"),
    createdAt: createdAt(),
  },
  (t) => [index("inv_log_idx").on(t.cafeId, t.createdAt)]
);

export const purchases = pgTable("purchases", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
  supplierName: text("supplier_name"),
  invoiceNo: text("invoice_no"),
  total: num("total"),
  paid: num("paid"),
  notes: text("notes"),
  items: jsonb("items").$type<{ ingredientId: string; name: string; unit: string; quantity: number; unitCost: number }[]>().notNull(),
  createdAt: createdAt(),
});

export const expenses = pgTable("expenses", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  category: text("category").notNull().default("أخرى"),
  amount: num("amount"),
  notes: text("notes"),
  createdAt: createdAt(),
});

export const loyaltyLogs = pgTable("loyalty_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  pointsChange: integer("points_change").notNull().default(0),
  creditChange: num("credit_change"),
  reason: text("reason").notNull(),
  createdAt: createdAt(),
});

export const employees = pgTable("employees", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  phone: text("phone"),
  role: text("role").notNull().default("كاشير"),
  baseSalary: num("base_salary"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const payrollRecords = pgTable("payroll_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  cafeId: uuid("cafe_id").notNull().references(() => cafes.id, { onDelete: "cascade" }),
  employeeId: uuid("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  monthLabel: text("month_label").notNull(),
  baseSalary: num("base_salary"),
  bonuses: num("bonuses"),
  deductions: num("deductions"),
  netSalary: num("net_salary"),
  status: text("status").notNull().default("pending"),
  notes: text("notes"),
  createdAt: createdAt(),
});
