import { ArrowLeft, Printer, Share2, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { salePaymentSplit } from '../logic/pricing';
import { formatReceiptText, printReceiptWindow, shareText } from '../logic/receipt';
import { useStore } from '../store/StoreContext';
import { Sale } from '../types';
import { fmtDateTime, fmtQty, peso } from '../utils/format';

export function SalesHistoryScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const { state, branchId, activeBranch, branchCustomers, isOwner, voidSale, deleteSale } =
    useStore();
  const [selected, setSelected] = useState<Sale | null>(null);

  const sales = state.sales
    .filter((s) => s.branchId === branchId)
    .sort((a, b) => b.id - a.id)
    .slice(0, 80);

  const custName = (id: number | null) =>
    id === null ? null : (branchCustomers.find((c) => c.id === id)?.name ?? null);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Recent Sales</h1>
        </div>
      </header>

      <main className="page-body">
        {sales.length === 0 ? (
          <div className="empty-state">No sales yet.</div>
        ) : (
          <div>
            {sales.map((s) => (
              <button
                key={s.id}
                className="list-item"
                style={{ width: '100%', textAlign: 'left' }}
                onClick={() => setSelected(s)}
              >
                <div className="list-main">
                  <div className={`list-title${s.voided ? ' strike' : ''}`}>
                    Sale #{s.id} · {s.paymentMethod.toUpperCase()}
                  </div>
                  <div className="list-sub">
                    {fmtDateTime(s.createdAt)} · {s.items.length} item(s)
                    {s.voided ? ' · VOIDED' : ''}
                  </div>
                </div>
                <strong style={{ color: s.voided ? '#999' : undefined }}>
                  {peso(s.total)}
                </strong>
              </button>
            ))}
          </div>
        )}
      </main>

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                Sale #{selected.id}
                {selected.voided ? ' (VOIDED)' : ''}
              </h2>
              <button className="icon-btn icon-btn-dark" onClick={() => setSelected(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="list-sub" style={{ marginBottom: 8 }}>
              {fmtDateTime(selected.createdAt)} · {selected.paymentMethod.toUpperCase()}
              {custName(selected.customerId) ? ` · ${custName(selected.customerId)}` : ''}
            </div>
            {selected.items.map((it) => (
              <div className="kv-row" key={it.id}>
                <span>
                  {fmtQty(it.qty)}× {it.name}
                </span>
                <span>{peso(it.lineTotal)}</span>
              </div>
            ))}
            {selected.discount > 0 && (
              <div className="kv-row">
                <span>Discount</span>
                <span>-{peso(selected.discount)}</span>
              </div>
            )}
            <div className="kv-row" style={{ fontSize: 18, fontWeight: 800, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
              <span>Total</span>
              <span>{peso(selected.total)}</span>
            </div>
            {selected.paymentMethod === 'split' && (() => {
              const sp = salePaymentSplit(selected);
              return (
                <div style={{ marginTop: 4 }}>
                  {sp.cash > 0 && (
                    <div className="kv-row" style={{ fontSize: 13 }}>
                      <span>Cash Paid</span>
                      <span>{peso(sp.cash)}</span>
                    </div>
                  )}
                  {sp.gcash > 0 && (
                    <div className="kv-row" style={{ fontSize: 13 }}>
                      <span>GCash Paid</span>
                      <span>{peso(sp.gcash)}</span>
                    </div>
                  )}
                  {sp.utang > 0 && (
                    <div className="kv-row" style={{ fontSize: 13 }}>
                      <span>Utang Balance</span>
                      <span className="text-danger">{peso(sp.utang)}</span>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="row" style={{ marginTop: 14 }}>
              <button
                className="btn btn-tonal"
                style={{ flex: 1 }}
                onClick={async () => {
                  const text = formatReceiptText({
                    storeName: state.settings.storeName,
                    branchName: activeBranch?.name ?? '',
                    sale: selected,
                    customerName: custName(selected.customerId),
                  });
                  const res = await shareText(`Receipt #${selected.id}`, text);
                  if (res === 'copied') onToast('Receipt copied');
                }}
              >
                <Share2 size={18} /> Share
              </button>
              <button
                className="btn btn-outline"
                style={{ flex: 1 }}
                onClick={() => {
                  const text = formatReceiptText({
                    storeName: state.settings.storeName,
                    branchName: activeBranch?.name ?? '',
                    sale: selected,
                    customerName: custName(selected.customerId),
                  });
                  printReceiptWindow(text, `Receipt #${selected.id}`);
                }}
              >
                <Printer size={18} /> Print
              </button>
            </div>

            {isOwner && !selected.voided && (
              <button
                className="btn btn-danger btn-block"
                style={{ marginTop: 8 }}
                onClick={() => {
                  if (
                    window.confirm(
                      'Void this sale? Stock will be restored and any utang charge reversed.',
                    )
                  ) {
                    voidSale(selected.id);
                    setSelected(null);
                    onToast(`Sale #${selected.id} voided`);
                  }
                }}
              >
                Void Sale
              </button>
            )}
            {isOwner && (
              <button
                className="btn btn-danger btn-block"
                style={{ marginTop: 8 }}
                onClick={() => {
                  if (
                    window.confirm(
                      `Permanently delete Sale #${selected.id}? Stock and any linked utang charge will be restored.`,
                    )
                  ) {
                    deleteSale(selected.id);
                    setSelected(null);
                    onToast(`Sale #${selected.id} deleted`);
                  }
                }}
              >
                <Trash2 size={17} />
                Delete Sale
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
