import type { PgTable } from "drizzle-orm/pg-core";
import * as s from "@/db/schema";
import type { Feature } from "@/lib/plans";

type FieldType = "string" | "number" | "boolean" | "uuid" | "date";

export type Resource = {
  table: PgTable;
  /** الحقول المسموح بتعديلها */
  fields: Record<string, FieldType>;
  required?: string[];
  read: "owner" | "cashier";
  write: "owner" | "cashier";
  feature?: Feature;
  orderBy?: string;
  /** حقول يمكن الفلترة بها من الـ query */
  filters?: string[];
  limit?: number;
};

export const RESOURCES: Record<string, Resource> = {
  categories: {
    table: s.categories,
    fields: { name: "string", sortOrder: "number" },
    required: ["name"],
    read: "cashier",
    write: "owner",
    orderBy: "sortOrder",
  },
  "menu-items": {
    table: s.menuItems,
    fields: {
      categoryId: "uuid",
      name: "string",
      price: "number",
      description: "string",
      badge: "string",
      imageUrl: "string",
      isAvailable: "boolean",
    },
    required: ["name", "price"],
    read: "cashier",
    write: "owner",
    orderBy: "createdAt",
  },
  tables: {
    table: s.cafeTables,
    fields: { tableNumber: "string" },
    required: ["tableNumber"],
    read: "cashier",
    write: "owner",
    orderBy: "tableNumber",
  },
  ingredients: {
    table: s.ingredients,
    fields: {
      name: "string",
      unit: "string",
      currentStock: "number",
      minThreshold: "number",
      costPerUnit: "number",
      supplierId: "uuid",
    },
    required: ["name"],
    read: "owner",
    write: "owner",
    feature: "inventory",
    orderBy: "name",
  },
  "recipe-items": {
    table: s.recipeItems,
    fields: { menuItemId: "uuid", ingredientId: "uuid", quantity: "number" },
    required: ["menuItemId", "ingredientId", "quantity"],
    read: "owner",
    write: "owner",
    feature: "inventory",
    filters: ["menuItemId"],
  },
  suppliers: {
    table: s.suppliers,
    fields: { name: "string", phone: "string", notes: "string", balance: "number" },
    required: ["name"],
    read: "owner",
    write: "owner",
    feature: "suppliers",
    orderBy: "name",
  },
  expenses: {
    table: s.expenses,
    fields: { category: "string", amount: "number", notes: "string", createdAt: "date" },
    required: ["amount"],
    read: "owner",
    write: "owner",
    orderBy: "-createdAt",
    limit: 300,
  },
  customers: {
    table: s.customers,
    fields: { name: "string", phone: "string", favoriteDrink: "string", notes: "string" },
    required: ["name", "phone"],
    read: "cashier",
    write: "cashier",
    feature: "loyalty",
    orderBy: "-totalSpent",
  },
  "loyalty-logs": {
    table: s.loyaltyLogs,
    fields: {},
    read: "owner",
    write: "owner",
    feature: "loyalty",
    orderBy: "-createdAt",
    filters: ["customerId"],
    limit: 200,
  },
  employees: {
    table: s.employees,
    fields: { fullName: "string", phone: "string", role: "string", baseSalary: "number", isActive: "boolean" },
    required: ["fullName"],
    read: "owner",
    write: "owner",
    feature: "payroll",
    orderBy: "fullName",
  },
  payroll: {
    table: s.payrollRecords,
    fields: {
      employeeId: "uuid",
      monthLabel: "string",
      baseSalary: "number",
      bonuses: "number",
      deductions: "number",
      status: "string",
      notes: "string",
    },
    required: ["employeeId", "monthLabel"],
    read: "owner",
    write: "owner",
    feature: "payroll",
    orderBy: "-createdAt",
    limit: 300,
  },
  "inventory-logs": {
    table: s.inventoryLogs,
    fields: {},
    read: "owner",
    write: "owner",
    feature: "inventory",
    orderBy: "-createdAt",
    filters: ["ingredientId", "type"],
    limit: 300,
  },
  purchases: {
    table: s.purchases,
    fields: {},
    read: "owner",
    write: "owner",
    feature: "suppliers",
    orderBy: "-createdAt",
    limit: 200,
  },
  shifts: {
    table: s.shifts,
    fields: {},
    read: "owner",
    write: "owner",
    orderBy: "-openedAt",
    limit: 200,
  },
};
