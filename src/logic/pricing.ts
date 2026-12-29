import { CartLine, Sale, WholesaleTier } from '../types';
import { round2 } from '../utils/format';

export function unitPrice(price: number, tiers: WholesaleTier[], qty: number): number {
  let best: WholesaleTier | null = null;
  for (const t of tiers) {
    if (t.minQty <= qty && (best === null || t.minQty > best.minQty)) {
      best = t;
    }
  }
  return round2(best ? best.price : price);
}

export interface CartTotals {
  subtotal: number;
  discount: number;
  total: number;
  costTotal: number;
}

export function cartTotals(lines: CartLine[], discount: number): CartTotals {
  const subtotal = round2(lines.reduce((s, l) => s + round2(l.qty * l.unitPrice), 0));
  const costTotal = round2(lines.reduce((s, l) => s + round2(l.qty * l.unitCost), 0));
  const disc = round2(Math.max(0, Math.min(discount || 0, subtotal)));
  return {
    subtotal,
    discount: disc,
    total: round2(subtotal - disc),
    costTotal,
  };
}

export function calcChange(total: number, cashReceived: number): number {
  return round2(Math.max(0, cashReceived - total));
}

export function salePaymentSplit(
  sale: Pick<Sale, 'paymentMethod' | 'total' | 'cashPaid' | 'gcashPaid' | 'utangPaid'>,
): { cash: number; gcash: number; utang: number } {
  if (sale.paymentMethod === 'split') {
    return {
      cash: round2(sale.cashPaid ?? 0),
      gcash: round2(sale.gcashPaid ?? 0),
      utang: round2(sale.utangPaid ?? 0),
    };
  }
  return {
    cash: sale.paymentMethod === 'cash' ? sale.total : 0,
    gcash: sale.paymentMethod === 'gcash' ? sale.total : 0,
    utang: sale.paymentMethod === 'utang' ? sale.total : 0,
  };
}
