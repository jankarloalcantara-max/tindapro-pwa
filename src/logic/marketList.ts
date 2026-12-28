import { Product } from '../types';
import { round2 } from '../utils/format';

export interface MarketListItem {
  product: Product;
  suggestedQty: number;
  estimatedCost: number;
}

export function isLowStock(p: Product): boolean {
  return p.active && p.reorderLevel > 0 && p.stock <= p.reorderLevel;
}

export function buildMarketList(products: Product[]): MarketListItem[] {
  const out: MarketListItem[] = [];
  for (const p of products) {
    if (!isLowStock(p)) continue;
    const raw = Math.ceil(p.reorderLevel * 2 - p.stock);
    const qty = raw < 1 ? 1 : raw;
    out.push({
      product: p,
      suggestedQty: qty,
      estimatedCost: round2(qty * p.cost),
    });
  }
  out.sort((a, b) => a.product.name.toLowerCase().localeCompare(b.product.name.toLowerCase()));
  return out;
}
