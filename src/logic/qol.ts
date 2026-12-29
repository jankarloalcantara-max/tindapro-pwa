import { EServiceKind, Product, Sale, StoreState } from '../types';
import { fmtQty, peso, round2 } from '../utils/format';

export interface CategoryAccent {
  bg: string;
  fg: string;
  border: string;
}

const FALLBACK_PALETTE: CategoryAccent[] = [
  { bg: '#e8f5e9', fg: '#1b5e20', border: '#66bb6a' },
  { bg: '#e3f2fd', fg: '#0d47a1', border: '#42a5f5' },
  { bg: '#fff3e0', fg: '#e65100', border: '#ffa726' },
  { bg: '#f3e5f5', fg: '#6a1b9a', border: '#ab47bc' },
  { bg: '#e0f2f1', fg: '#004d40', border: '#26a69a' },
  { bg: '#fce4ec', fg: '#880e4f', border: '#ec407a' },
];

export function categoryColor(categoryName: string): CategoryAccent {
  const n = (categoryName || '').toLowerCase();
  if (!n) return { bg: '#f1f5f2', fg: '#4f5e52', border: '#b8c4ba' };
  if (/beverage|drink|coffee|milk|water|juice|soda|choco/.test(n)) {
    return { bg: '#e3f2fd', fg: '#1565c0', border: '#42a5f5' };
  }
  if (/snack|chip|biscuit|cracker|chocolate|candy|cereal|oats/.test(n)) {
    return { bg: '#fff3e0', fg: '#ef6c00', border: '#ffa726' };
  }
  if (/food|rice|noodle|can|oil|bread|bak|condiment|sauce|seafood|dish/.test(n)) {
    return { bg: '#e8f5e9', fg: '#2e7d32', border: '#66bb6a' };
  }
  if (/household|laundry|fabric|clean|detergent|soap/.test(n)) {
    return { bg: '#e8eaf6', fg: '#283593', border: '#5c6bc0' };
  }
  if (/personal|hair|health|wellness|toilet|skin|hygiene/.test(n)) {
    return { bg: '#fce4ec', fg: '#ad1457', border: '#ec407a' };
  }
  if (/cigarette|tobacco|vape/.test(n)) {
    return { bg: '#eceff1', fg: '#37474f', border: '#78909c' };
  }
  let hash = 0;
  for (let i = 0; i < n.length; i++) hash = (hash * 31 + n.charCodeAt(i)) >>> 0;
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
}

export function getTopSellerIds(sales: Sale[], branchId: number, limit = 30): number[] {
  const stats = new Map<number, { qty: number; rev: number }>();
  for (const s of sales) {
    if (s.branchId !== branchId || s.voided) continue;
    for (const it of s.items) {
      if (it.productId === null) continue;
      const cur = stats.get(it.productId) ?? { qty: 0, rev: 0 };
      cur.qty += it.qty;
      cur.rev += it.lineTotal;
      stats.set(it.productId, cur);
    }
  }
  return Array.from(stats.entries())
    .sort((a, b) => b[1].qty - a[1].qty || b[1].rev - a[1].rev)
    .slice(0, limit)
    .map(([id]) => id);
}

export function qtyFromPesoAmount(pesoAmount: number, unitPrice: number): number {
  if (!Number.isFinite(pesoAmount) || !Number.isFinite(unitPrice) || pesoAmount <= 0 || unitPrice <= 0) {
    return 0;
  }
  return Math.round((pesoAmount / unitPrice) * 1000) / 1000;
}

export function formatUtangReminder(params: {
  storeName: string;
  customerName: string;
  balance: number;
  dateLabel: string;
  unpaidItemsSummary?: string[];
}): string {
  const lines: string[] = [
    `Hi ${params.customerName},`,
    `Friendly reminder lang po sa balance niyo sa ${params.storeName} as of ${params.dateLabel}:`,
    ``,
    `Total Balance: ${peso(params.balance)}`,
  ];
  if (params.unpaidItemsSummary && params.unpaidItemsSummary.length > 0) {
    lines.push(``);
    lines.push(`Recent charges:`);
    for (const line of params.unpaidItemsSummary.slice(0, 5)) {
      lines.push(`• ${line}`);
    }
  }
  lines.push(``);
  lines.push(`Salamat po! Pwede po Cash o GCash anytime.`);
  return lines.join('\n');
}

export function needsBackupReminder(
  lastBackupAt: string | null | undefined,
  salesCount: number,
  now: Date = new Date(),
): { show: boolean; daysAgo: number | null } {
  if (salesCount <= 0) return { show: false, daysAgo: null };
  if (!lastBackupAt) return { show: true, daysAgo: null };
  const lastMs = Date.parse(lastBackupAt);
  if (Number.isNaN(lastMs)) return { show: true, daysAgo: null };
  const days = Math.floor((now.getTime() - lastMs) / 86_400_000);
  return { show: days >= 7, daysAgo: Math.max(0, days) };
}

export interface StockSummary {
  productCount: number;
  inStockCount: number;
  outOfStockCount: number;
  totalUnits: number;
  costValue: number;
  retailValue: number;
  potentialProfit: number;
}

export function computeStockSummary(products: Product[]): StockSummary {
  let productCount = 0;
  let inStockCount = 0;
  let outOfStockCount = 0;
  let totalUnits = 0;
  let costValue = 0;
  let retailValue = 0;
  for (const p of products) {
    if (!p.active) continue;
    productCount += 1;
    const rawQty = Number(p.stock) || 0;
    if (rawQty > 0) inStockCount += 1;
    else outOfStockCount += 1;
    const qty = Math.max(0, rawQty);
    totalUnits += qty;
    costValue += qty * (Number(p.cost) || 0);
    retailValue += qty * (Number(p.price) || 0);
  }
  const roundedCost = round2(costValue);
  const roundedRetail = round2(retailValue);
  return {
    productCount,
    inStockCount,
    outOfStockCount,
    totalUnits: round2(totalUnits),
    costValue: roundedCost,
    retailValue: roundedRetail,
    potentialProfit: round2(roundedRetail - roundedCost),
  };
}

export interface GCashSummary {
  posSalesTotal: number;
  posSalesCount: number;
  cashOutTotal: number;
  cashOutFees: number;
  cashOutCount: number;
  cashInTotal: number;
  cashInFees: number;
  cashInCount: number;
  otherVolume: number;
  otherFees: number;
  otherCount: number;
  gcashReceived: number;
  gcashSent: number;
  gcashNet: number;
  gcashFees: number;
  totalEServiceVolume: number;
  totalEServiceFees: number;
}

export function computeGCashSummary(
  state: StoreState,
  branchId: number,
  fromIso: string,
  toIso: string,
): GCashSummary {
  let posSalesTotal = 0;
  let posSalesCount = 0;
  for (const s of state.sales) {
    if (
      s.branchId !== branchId ||
      s.voided ||
      s.paymentMethod !== 'gcash' ||
      s.createdAt < fromIso ||
      s.createdAt >= toIso
    ) {
      continue;
    }
    posSalesTotal += s.total;
    posSalesCount += 1;
  }

  let cashOutTotal = 0;
  let cashOutFees = 0;
  let cashOutCount = 0;
  let cashInTotal = 0;
  let cashInFees = 0;
  let cashInCount = 0;
  let otherVolume = 0;
  let otherFees = 0;
  let otherCount = 0;

  for (const e of state.eservices) {
    if (e.branchId !== branchId || e.createdAt < fromIso || e.createdAt >= toIso) continue;
    if (e.kind === 'gcash_out') {
      cashOutTotal += e.amount;
      cashOutFees += e.fee;
      cashOutCount += 1;
    } else if (e.kind === 'gcash_in') {
      cashInTotal += e.amount;
      cashInFees += e.fee;
      cashInCount += 1;
    } else {
      otherVolume += e.amount;
      otherFees += e.fee;
      otherCount += 1;
    }
  }

  const rPos = round2(posSalesTotal);
  const rOut = round2(cashOutTotal);
  const rIn = round2(cashInTotal);
  const rOther = round2(otherVolume);
  const rOutFees = round2(cashOutFees);
  const rInFees = round2(cashInFees);
  const rOtherFees = round2(otherFees);
  const gcashReceived = round2(rPos + rOut);
  const gcashSent = rIn;
  const gcashFees = round2(rInFees + rOutFees);

  return {
    posSalesTotal: rPos,
    posSalesCount,
    cashOutTotal: rOut,
    cashOutFees: rOutFees,
    cashOutCount,
    cashInTotal: rIn,
    cashInFees: rInFees,
    cashInCount,
    otherVolume: rOther,
    otherFees: rOtherFees,
    otherCount,
    gcashReceived,
    gcashSent,
    gcashNet: round2(gcashReceived - gcashSent),
    gcashFees,
    totalEServiceVolume: round2(rPos + rIn + rOut + rOther),
    totalEServiceFees: round2(gcashFees + rOtherFees),
  };
}

export function calcGCashFee(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.ceil(amount / 250) * 5;
}

export function calcEServiceFee(kind: EServiceKind, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (kind === 'gcash_in' || kind === 'gcash_out') return calcGCashFee(amount);
  if (kind === 'eload') return 5;
  return 0;
}

export function addCashBill(currentStr: string, billAmount: number): string {
  if (!Number.isFinite(billAmount) || billAmount <= 0) return currentStr;
  const parsed = Number.parseFloat(currentStr);
  const cur = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  return String(round2(cur + billAmount));
}

export function summarizeSaleItems(sale: Sale): string[] {
  return sale.items.map((it) => `${fmtQty(it.qty)}× ${it.name} (${peso(it.lineTotal)})`);
}
