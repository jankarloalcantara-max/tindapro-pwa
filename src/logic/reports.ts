import { StoreState } from '../types';
import { round2 } from '../utils/format';
import { salePaymentSplit } from './pricing';

export interface ReportData {
  revenue: number;
  cogs: number;
  grossProfit: number;
  expenses: number;
  netProfit: number;
  saleCount: number;
  byPayment: Record<string, number>;
  utangCharged: number;
  utangCollected: number;
  eserviceFees: number;
  dailyRevenue: Array<{ day: string; total: number }>;
  topProducts: Array<{ name: string; qty: number; revenue: number }>;
  expenseBreakdown: Record<string, number>;
}

export function computeReport(
  state: StoreState,
  branchId: number,
  fromIso: string,
  toIso: string,
): ReportData {
  const sales = state.sales.filter(
    (s) =>
      s.branchId === branchId &&
      !s.voided &&
      s.createdAt >= fromIso &&
      s.createdAt < toIso,
  );

  let revenue = 0;
  let cogs = 0;
  let utangCharged = 0;
  const byPayment: Record<string, number> = { cash: 0, gcash: 0, utang: 0 };
  const dailyMap = new Map<string, number>();
  const prodMap = new Map<string, { qty: number; revenue: number }>();

  for (const s of sales) {
    revenue += s.total;
    cogs += s.costTotal;
    const split = salePaymentSplit(s);
    byPayment.cash = round2((byPayment.cash ?? 0) + split.cash);
    byPayment.gcash = round2((byPayment.gcash ?? 0) + split.gcash);
    byPayment.utang = round2((byPayment.utang ?? 0) + split.utang);
    utangCharged += split.utang;
    const dk = s.createdAt.slice(0, 10);
    dailyMap.set(dk, round2((dailyMap.get(dk) ?? 0) + s.total));
    for (const it of s.items) {
      const prev = prodMap.get(it.name) ?? { qty: 0, revenue: 0 };
      prodMap.set(it.name, {
        qty: round2(prev.qty + it.qty),
        revenue: round2(prev.revenue + it.lineTotal),
      });
    }
  }

  revenue = round2(revenue);
  cogs = round2(cogs);

  let expenses = 0;
  const expenseBreakdown: Record<string, number> = {};
  for (const e of state.expenses) {
    if (e.branchId !== branchId || e.createdAt < fromIso || e.createdAt >= toIso) continue;
    expenses += e.amount;
    expenseBreakdown[e.category] = round2((expenseBreakdown[e.category] ?? 0) + e.amount);
  }
  expenses = round2(expenses);

  let utangCollected = 0;
  for (const u of state.utangEntries) {
    if (u.branchId !== branchId || u.saleId !== null) continue;
    if (u.createdAt < fromIso || u.createdAt >= toIso) continue;
    if (u.type === 'charge') utangCharged += u.amount;
    if (u.type === 'payment') utangCollected += u.amount;
  }

  const eserviceFees = round2(
    state.eservices
      .filter((e) => e.branchId === branchId && e.createdAt >= fromIso && e.createdAt < toIso)
      .reduce((acc, e) => acc + e.fee, 0),
  );

  const dailyRevenue = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([day, total]) => ({ day, total }));

  const topProducts = Array.from(prodMap.entries())
    .map(([name, val]) => ({ name, qty: val.qty, revenue: val.revenue }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  const grossProfit = round2(revenue - cogs);
  return {
    revenue,
    cogs,
    grossProfit,
    expenses,
    netProfit: round2(grossProfit + eserviceFees - expenses),
    saleCount: sales.length,
    byPayment,
    utangCharged: round2(utangCharged),
    utangCollected: round2(utangCollected),
    eserviceFees,
    dailyRevenue,
    topProducts,
    expenseBreakdown,
  };
}
