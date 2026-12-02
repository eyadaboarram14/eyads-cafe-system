import { sql } from "drizzle-orm";
import { db } from "@/db";

const TZ = "Africa/Cairo";

type Row = Record<string, unknown>;
async function q(query: ReturnType<typeof sql>): Promise<Row[]> {
  const res = await db.execute(query);
  return res.rows as Row[];
}
const n = (v: unknown) => Number(v ?? 0) || 0;

export async function buildReport(cafeId: string, from: string, to: string, advanced: boolean) {
  const dayOf = (col: string) => sql.raw(`((${col} at time zone '${TZ}')::date)`);
  const orderDay = dayOf("o.created_at");
  const logDay = dayOf("l.created_at");
  const expDay = dayOf("e.created_at");
  const payDay = dayOf("p.created_at");
  const purDay = dayOf("p.created_at");

  const [sales] = await q(sql`
    select count(*)::int as orders,
      coalesce(sum(o.subtotal),0) as gross,
      coalesce(sum(o.discount),0) as discounts,
      coalesce(sum(o.subtotal - o.discount),0) as net_sales,
      coalesce(sum(o.tax),0) as tax,
      coalesce(sum(o.total),0) as total,
      coalesce(sum(o.cogs),0) as cogs
    from orders o
    where o.cafe_id = ${cafeId} and o.status <> 'cancelled' and o.payment_status = 'paid'
      and ${orderDay} between ${from}::date and ${to}::date`);

  const [cancelled] = await q(sql`
    select count(*)::int as c, coalesce(sum(o.total),0) as v from orders o
    where o.cafe_id = ${cafeId} and o.status = 'cancelled' and ${orderDay} between ${from}::date and ${to}::date`);

  const [unpaid] = await q(sql`
    select count(*)::int as c, coalesce(sum(o.total),0) as v from orders o
    where o.cafe_id = ${cafeId} and o.status <> 'cancelled' and o.payment_status = 'unpaid'
      and ${orderDay} between ${from}::date and ${to}::date`);

  const byDayRows = await q(sql`
    select ${orderDay}::text as day, count(*)::int as orders,
      coalesce(sum(o.subtotal - o.discount),0) as sales, coalesce(sum(o.cogs),0) as cogs
    from orders o
    where o.cafe_id = ${cafeId} and o.status <> 'cancelled' and o.payment_status = 'paid'
      and ${orderDay} between ${from}::date and ${to}::date
    group by 1 order by 1`);

  const byPayment = await q(sql`
    select coalesce(o.payment_method,'—') as method, count(*)::int as orders, coalesce(sum(o.total),0) as total
    from orders o
    where o.cafe_id = ${cafeId} and o.status <> 'cancelled' and o.payment_status = 'paid'
      and ${orderDay} between ${from}::date and ${to}::date
    group by 1 order by 3 desc`);

  const byHour = await q(sql`
    select extract(hour from (o.created_at at time zone ${TZ}))::int as hour, count(*)::int as orders,
      coalesce(sum(o.total),0) as total
    from orders o
    where o.cafe_id = ${cafeId} and o.status <> 'cancelled' and o.payment_status = 'paid'
      and ${orderDay} between ${from}::date and ${to}::date
    group by 1 order by 1`);

  const topItems = await q(sql`
    select it->>'name' as name, sum((it->>'qty')::numeric) as qty,
      sum((it->>'qty')::numeric * (it->>'price')::numeric) as revenue,
      sum((it->>'qty')::numeric * coalesce((it->>'cost')::numeric,0)) as cost
    from orders o, jsonb_array_elements(o.items) it
    where o.cafe_id = ${cafeId} and o.status <> 'cancelled' and o.payment_status = 'paid'
      and ${orderDay} between ${from}::date and ${to}::date
    group by 1 order by 3 desc limit 12`);

  const [waste] = await q(sql`
    select coalesce(sum(l.estimated_cost),0) as cost, count(*)::int as events from inventory_logs l
    where l.cafe_id = ${cafeId} and l.type = 'waste' and ${logDay} between ${from}::date and ${to}::date`);

  const wasteBy = await q(sql`
    select i.name, i.unit, sum(abs(l.quantity_change)) as qty, sum(l.estimated_cost) as cost
    from inventory_logs l join ingredients i on i.id = l.ingredient_id
    where l.cafe_id = ${cafeId} and l.type = 'waste' and ${logDay} between ${from}::date and ${to}::date
    group by 1,2 order by 4 desc limit 10`);

  const [exp] = await q(sql`
    select coalesce(sum(e.amount),0) as total from expenses e
    where e.cafe_id = ${cafeId} and ${expDay} between ${from}::date and ${to}::date`);

  const expBy = await q(sql`
    select e.category, sum(e.amount) as total from expenses e
    where e.cafe_id = ${cafeId} and ${expDay} between ${from}::date and ${to}::date
    group by 1 order by 2 desc`);

  const [pay] = await q(sql`
    select coalesce(sum(p.net_salary),0) as total from payroll_records p
    where p.cafe_id = ${cafeId} and p.status = 'paid' and ${payDay} between ${from}::date and ${to}::date`);

  const [pur] = await q(sql`
    select coalesce(sum(p.total),0) as total, count(*)::int as c from purchases p
    where p.cafe_id = ${cafeId} and ${purDay} between ${from}::date and ${to}::date`);

  const lowStock = await q(sql`
    select name, unit, current_stock, min_threshold from ingredients
    where cafe_id = ${cafeId} and current_stock <= min_threshold order by (current_stock - min_threshold) limit 20`);

  const netSales = n(sales.net_sales);
  const cogs = n(sales.cogs);
  const gross = netSales - cogs;
  const wasteCost = n(waste.cost);
  const expenses = n(exp.total);
  const payroll = n(pay.total);
  const net = gross - wasteCost - expenses - payroll;

  return {
    range: { from, to },
    summary: {
      orders: n(sales.orders),
      grossSales: n(sales.gross),
      discounts: n(sales.discounts),
      netSales,
      tax: n(sales.tax),
      total: n(sales.total),
      avgTicket: n(sales.orders) ? netSales / n(sales.orders) : 0,
      cancelledCount: n(cancelled.c),
      cancelledValue: n(cancelled.v),
      unpaidCount: n(unpaid.c),
      unpaidValue: n(unpaid.v),
      purchases: n(pur.total),
    },
    pnl: advanced
      ? {
          netSales,
          cogs,
          grossProfit: gross,
          grossMargin: netSales ? (gross / netSales) * 100 : 0,
          waste: wasteCost,
          expenses,
          payroll,
          netProfit: net,
          netMargin: netSales ? (net / netSales) * 100 : 0,
          expensesBy: expBy.map((r) => ({ category: String(r.category), total: n(r.total) })),
        }
      : null,
    byDay: byDayRows.map((r) => ({ day: String(r.day), orders: n(r.orders), sales: n(r.sales), cogs: n(r.cogs) })),
    byPayment: byPayment.map((r) => ({ method: String(r.method), orders: n(r.orders), total: n(r.total) })),
    byHour: byHour.map((r) => ({ hour: n(r.hour), orders: n(r.orders), total: n(r.total) })),
    topItems: topItems.map((r) => ({
      name: String(r.name),
      qty: n(r.qty),
      revenue: n(r.revenue),
      cost: n(r.cost),
    })),
    waste: {
      cost: wasteCost,
      events: n(waste.events),
      by: wasteBy.map((r) => ({ name: String(r.name), unit: String(r.unit), qty: n(r.qty), cost: n(r.cost) })),
    },
    lowStock: lowStock.map((r) => ({
      name: String(r.name),
      unit: String(r.unit),
      stock: n(r.current_stock),
      min: n(r.min_threshold),
    })),
  };
}
