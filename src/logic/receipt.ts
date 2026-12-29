import { Sale } from '../types';
import { fmtDateTime, fmtQty } from '../utils/format';
import { salePaymentSplit } from './pricing';

const WIDTH = 32;

function lr(left: string, right: string): string {
  const space = WIDTH - left.length - right.length;
  if (space >= 1) return left + ' '.repeat(space) + right;
  const maxL = Math.max(4, WIDTH - right.length - 1);
  return `${left.slice(0, maxL)} ${right}`;
}

export function formatReceiptText(params: {
  storeName: string;
  branchName: string;
  sale: Sale;
  customerName?: string | null;
}): string {
  const { storeName, branchName, sale, customerName } = params;
  const lines: string[] = [];
  lines.push(storeName);
  lines.push(`Branch: ${branchName}`);
  lines.push(`Sale #${sale.id}  ${fmtDateTime(sale.createdAt)}`);
  lines.push('-'.repeat(WIDTH));
  for (const it of sale.items) {
    lines.push(it.name);
    lines.push(
      lr(`  ${fmtQty(it.qty)} x P${it.unitPrice.toFixed(2)}`, `P${it.lineTotal.toFixed(2)}`),
    );
  }
  lines.push('-'.repeat(WIDTH));
  lines.push(lr('Subtotal', `P${sale.subtotal.toFixed(2)}`));
  if (sale.discount > 0) {
    lines.push(lr('Discount', `-P${sale.discount.toFixed(2)}`));
  }
  lines.push(lr('TOTAL', `P${sale.total.toFixed(2)}`));
  lines.push(lr('Payment', sale.paymentMethod.toUpperCase()));
  if (customerName) lines.push(lr('Customer', customerName));
  if (sale.paymentMethod === 'cash') {
    lines.push(lr('Cash', `P${sale.cashReceived.toFixed(2)}`));
    lines.push(lr('Change', `P${sale.change.toFixed(2)}`));
  } else if (sale.paymentMethod === 'split') {
    const sp = salePaymentSplit(sale);
    if (sp.cash > 0) lines.push(lr('  Cash Paid', `P${sp.cash.toFixed(2)}`));
    if (sp.gcash > 0) lines.push(lr('  GCash Paid', `P${sp.gcash.toFixed(2)}`));
    if (sp.utang > 0) lines.push(lr('  Utang Balance', `P${sp.utang.toFixed(2)}`));
    if (sale.change > 0) lines.push(lr('  Change', `P${sale.change.toFixed(2)}`));
  }
  lines.push('-'.repeat(WIDTH));
  lines.push('Salamat po!');
  return lines.join('\n');
}

export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch {
    // Fall through to clipboard or user cancelled
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // Ignore
  }
  return 'failed';
}

export function printReceiptWindow(receiptText: string, title = 'Receipt'): void {
  const esc = receiptText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const win = window.open('', '_blank', 'width=360,height=600');
  if (!win) return;
  win.document.write(`<!doctype html><html><head><title>${title}</title>
<style>
  @page { margin: 6mm; }
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; white-space: pre-wrap; margin: 0 auto; max-width: 320px; }
</style></head><body>${esc}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 200);
}
