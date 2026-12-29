import { ArrowLeft, PackageCheck, Share2, X } from 'lucide-react';
import { useState } from 'react';
import { BulkRestockModal } from '../components/BulkRestockModal';
import { MarketListItem } from '../logic/marketList';
import { shareText } from '../logic/receipt';
import { useStore } from '../store/StoreContext';
import { dayKey, fmtQty, peso, round2 } from '../utils/format';

export function MarketListScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const { state, marketList, isOwner, adjustStock } = useStore();
  const [buying, setBuying] = useState<MarketListItem | null>(null);
  const [showBulk, setShowBulk] = useState(false);
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');

  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const grouped = new Map<string, MarketListItem[]>();
  let estTotal = 0;
  for (const it of marketList) {
    const cat = it.product.categoryId ? (catMap.get(it.product.categoryId) ?? 'Uncategorized') : 'Uncategorized';
    const arr = grouped.get(cat) ?? [];
    arr.push(it);
    grouped.set(cat, arr);
    estTotal += it.estimatedCost;
  }
  estTotal = round2(estTotal);

  function buildShareText(): string {
    const lines = [`${state.settings.storeName} - Market List (${dayKey(new Date())})`];
    for (const [cat, items] of grouped.entries()) {
      lines.push(`\n[${cat}]`);
      for (const it of items) {
        lines.push(
          `- ${it.product.name}: ${it.suggestedQty} ${it.product.unit} (est. P${it.estimatedCost.toFixed(2)})`,
        );
      }
    }
    lines.push(`\nEstimated Total: P${estTotal.toFixed(2)}`);
    return lines.join('\n');
  }

  function submitBought(e: React.FormEvent) {
    e.preventDefault();
    if (!buying) return;
    const q = Number.parseFloat(qty) || 0;
    if (q <= 0) return;
    adjustStock({
      productId: buying.product.id,
      qtyDelta: q,
      reason: 'restock',
      unitCost: Number.parseFloat(cost) || buying.product.cost,
      note: 'Market list purchase',
    });
    setBuying(null);
    onToast(`Restocked ${buying.product.name}`);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Market List</h1>
        </div>
        {marketList.length > 0 && (
          <button
            className="icon-btn"
            onClick={async () => {
              const res = await shareText('Market List', buildShareText());
              if (res === 'copied') onToast('Market list copied');
            }}
            aria-label="Share"
          >
            <Share2 size={20} />
          </button>
        )}
      </header>

      <main className="page-body">
        {marketList.length === 0 ? (
          <div className="empty-state">Nothing low on stock!</div>
        ) : (
          <>
            {isOwner && (
              <div className="card row-between">
                <div>
                  <div style={{ fontWeight: 700 }}>{marketList.length} item(s) to buy</div>
                  <div className="list-sub">Est. {peso(estTotal)}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 38, padding: '6px 12px', fontSize: 13 }}
                  onClick={() => setShowBulk(true)}
                >
                  <PackageCheck size={16} /> Receive All
                </button>
              </div>
            )}
            {Array.from(grouped.entries()).map(([cat, items]) => (
              <div key={cat}>
                <div className="section-label">{cat}</div>
                {items.map((it) => (
                  <div className="list-item" key={it.product.id}>
                    <div className="list-main">
                      <div className="list-title">{it.product.name}</div>
                      <div className="list-sub">
                        Have: {fmtQty(it.product.stock)} · Buy: {it.suggestedQty} {it.product.unit}
                        {isOwner ? ` · Est. ${peso(it.estimatedCost)}` : ''}
                      </div>
                    </div>
                    {isOwner && (
                      <button
                        className="btn btn-tonal"
                        onClick={() => {
                          setBuying(it);
                          setQty(String(it.suggestedQty));
                          setCost(it.product.cost.toFixed(2));
                        }}
                      >
                        Bought
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </>
        )}
      </main>

      {buying && (
        <div className="modal-backdrop" onClick={() => setBuying(null)}>
          <form className="modal-sheet" onClick={(e) => e.stopPropagation()} onSubmit={submitBought}>
            <div className="modal-header">
              <h2>Restock {buying.product.name}</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setBuying(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Qty Bought ({buying.product.unit})</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="field">
                <label>Unit Cost (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Confirm Restock
            </button>
          </form>
        </div>
      )}

      {showBulk && (
        <BulkRestockModal
          initialItems={marketList.map((it) => ({
            product: it.product,
            qty: it.suggestedQty,
            unitCost: it.product.cost,
          }))}
          onClose={() => setShowBulk(false)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
