import { ScanLine, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useStore } from '../store/StoreContext';
import { Product } from '../types';
import { fmtQty, peso, round2 } from '../utils/format';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface RestockRow {
  product: Product;
  qty: string;
  cost: string;
}

export function BulkRestockModal({
  initialItems,
  onClose,
  onToast,
}: {
  initialItems?: Array<{ product: Product; qty: number; unitCost: number }>;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const { branchProducts, findByBarcode, bulkRestock } = useStore();
  const [rows, setRows] = useState<RestockRow[]>(() =>
    (initialItems ?? []).map((it) => ({
      product: it.product,
      qty: String(it.qty),
      cost: it.unitCost.toFixed(2),
    })),
  );
  const [search, setSearch] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [recordExpense, setRecordExpense] = useState(false);
  const [note, setNote] = useState('');

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const existingIds = new Set(rows.map((r) => r.product.id));
    return branchProducts
      .filter(
        (p) =>
          p.active &&
          !existingIds.has(p.id) &&
          (p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q)),
      )
      .slice(0, 10);
  }, [branchProducts, rows, search]);

  function addRow(p: Product) {
    setRows((prev) => {
      if (prev.some((r) => r.product.id === p.id)) return prev;
      return [{ product: p, qty: '1', cost: p.cost.toFixed(2) }, ...prev];
    });
    setSearch('');
  }

  function handleBarcode(code: string) {
    setShowScanner(false);
    const prod = findByBarcode(code);
    if (!prod) {
      onToast(`Barcode not found: ${code}`);
      return;
    }
    addRow(prod);
    onToast(`Added ${prod.name}`);
  }

  const parsedItems = rows.map((r) => ({
    productId: r.product.id,
    qty: Number.parseFloat(r.qty) || 0,
    unitCost: Number.parseFloat(r.cost) || 0,
  }));
  const validItems = parsedItems.filter((it) => it.qty > 0);
  const totalCost = round2(validItems.reduce((acc, it) => acc + it.qty * it.unitCost, 0));

  function handleApply(e: React.FormEvent) {
    e.preventDefault();
    if (validItems.length === 0) return;
    bulkRestock({
      items: validItems,
      recordExpense,
      note: note.trim() || undefined,
    });
    onToast(`Restocked ${validItems.length} item(s)`);
    onClose();
  }

  return (
    <>
      <div className="modal-backdrop" onClick={onClose}>
        <form
          className="modal-sheet"
          onClick={(e) => e.stopPropagation()}
          onSubmit={handleApply}
        >
          <div className="modal-header">
            <h2>Bulk Restock</h2>
            <button type="button" className="icon-btn icon-btn-dark" onClick={onClose}>
              <X size={20} />
            </button>
          </div>

          <div className="row" style={{ marginBottom: 8 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search
                size={15}
                color="var(--muted)"
                style={{ position: 'absolute', left: 10, top: 14 }}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product or barcode to add..."
                style={{ paddingLeft: 32 }}
              />
            </div>
            <button
              type="button"
              className="btn btn-tonal"
              onClick={() => setShowScanner(true)}
              aria-label="Scan barcode"
            >
              <ScanLine size={18} />
            </button>
          </div>

          {matches.length > 0 && (
            <div className="utang-picker-list">
              {matches.map((p) => (
                <div className="utang-picker-row" key={p.id}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="utang-picker-name">{p.name}</div>
                    <div className="list-sub">
                      Stock: {fmtQty(p.stock)} {p.unit} · Cost: {peso(p.cost)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="chip"
                    style={{ minHeight: 34, padding: '4px 11px', fontSize: 12 }}
                    onClick={() => addRow(p)}
                  >
                    + Add
                  </button>
                </div>
              ))}
            </div>
          )}

          {rows.length === 0 ? (
            <div className="empty-state" style={{ padding: '20px 12px' }}>
              Search or scan products above to restock multiple items at once.
            </div>
          ) : (
            <div style={{ maxHeight: '42dvh', overflowY: 'auto', marginBottom: 10 }}>
              {rows.map((r, i) => (
                <div
                  key={r.product.id}
                  style={{
                    padding: '8px 0',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{r.product.name}</div>
                      <div className="list-sub">
                        Current: {fmtQty(r.product.stock)} {r.product.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn-dark"
                      aria-label="Remove item"
                      onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="field-row">
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginBottom: 2 }}>
                        +Qty ({r.product.unit})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={r.qty}
                        onChange={(e) => {
                          const v = e.target.value;
                          setRows((prev) =>
                            prev.map((row, idx) => (idx === i ? { ...row, qty: v } : row)),
                          );
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginBottom: 2 }}>
                        Unit Cost (₱)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={r.cost}
                        onChange={(e) => {
                          const v = e.target.value;
                          setRows((prev) =>
                            prev.map((row, idx) => (idx === i ? { ...row, cost: v } : row)),
                          );
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="field">
            <label>Note (optional)</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Puregold grocery run"
            />
          </div>

          <label className="row" style={{ fontWeight: 600, fontSize: 13, marginBottom: 10 }}>
            <input
              type="checkbox"
              checked={recordExpense}
              onChange={(e) => setRecordExpense(e.target.checked)}
              style={{ width: 20, height: 20 }}
            />
            Also log {peso(totalCost)} as Restock Expense (deducts from drawer)
          </label>

          <div className="kv-row" style={{ fontWeight: 800, fontSize: 16, marginBottom: 8 }}>
            <span>Total Restock Cost</span>
            <span className="text-primary">{peso(totalCost)}</span>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={validItems.length === 0}
          >
            Apply Restock ({validItems.length} item{validItems.length === 1 ? '' : 's'})
          </button>
        </form>
      </div>

      {showScanner && (
        <BarcodeScannerModal
          onScan={handleBarcode}
          onClose={() => setShowScanner(false)}
        />
      )}
    </>
  );
}
