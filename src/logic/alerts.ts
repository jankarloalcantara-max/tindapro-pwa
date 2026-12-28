import { Customer, Product, UtangEntry } from '../types';
import { dayKey, round2 } from '../utils/format';
import { isLowStock } from './marketList';

export function customerBalance(customerId: number, entries: UtangEntry[]): number {
  let sum = 0;
  for (const e of entries) {
    if (e.customerId !== customerId) continue;
    sum += e.type === 'charge' ? e.amount : -e.amount;
  }
  return round2(sum);
}

export function isCustomerOverdue(
  customerId: number,
  entries: UtangEntry[],
  todayKey: string,
): boolean {
  if (customerBalance(customerId, entries) <= 0) return false;
  return entries.some(
    (e) =>
      e.customerId === customerId &&
      e.type === 'charge' &&
      !!e.dueDate &&
      e.dueDate < todayKey,
  );
}

export interface OverdueCustomer {
  customer: Customer;
  balance: number;
}

export interface StoreAlerts {
  lowStock: Product[];
  expiring: Product[];
  overdueUtang: OverdueCustomer[];
  totalCount: number;
  summaryText: string;
}

export function computeAlerts(params: {
  products: Product[];
  customers: Customer[];
  entries: UtangEntry[];
  expiryWarnDays: number;
  now?: Date;
}): StoreAlerts {
  const ref = params.now ?? new Date();
  const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const todayKeyStr = dayKey(today);
  const warnUntil = new Date(today.getTime() + params.expiryWarnDays * 86400000);
  const warnUntilKey = dayKey(warnUntil);

  const lowStock = params.products.filter(isLowStock);
  const expiring = params.products
    .filter((p) => p.active && p.expiryDate && p.expiryDate <= warnUntilKey)
    .sort((a, b) => (a.expiryDate ?? '').localeCompare(b.expiryDate ?? ''));

  const overdueUtang: OverdueCustomer[] = [];
  for (const c of params.customers) {
    const bal = customerBalance(c.id, params.entries);
    if (bal > 0 && isCustomerOverdue(c.id, params.entries, todayKeyStr)) {
      overdueUtang.push({ customer: c, balance: bal });
    }
  }

  const parts: string[] = [];
  if (lowStock.length > 0) parts.push(`${lowStock.length} low stock`);
  if (expiring.length > 0) parts.push(`${expiring.length} expiring`);
  if (overdueUtang.length > 0) parts.push(`${overdueUtang.length} utang overdue`);

  return {
    lowStock,
    expiring,
    overdueUtang,
    totalCount: lowStock.length + expiring.length + overdueUtang.length,
    summaryText: parts.join(' · '),
  };
}
