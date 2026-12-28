import { ArrowLeft, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../store/StoreContext';
import { fmtDateTime, peso, round2 } from '../utils/format';

const EXPENSE_CATS = [
  'Restock / Supplies',
  'Utilities',
  'Rent',
  'Transport',
  'Staff / Wages',
  'Other',
];

export function ExpensesScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const { state, branchId, addExpense } = useStore();
  const [showAdd, setShowAdd] = useState(false);
  const [cat, setCat] = useState(EXPENSE_CATS[0]);
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');

  const items = state.expenses
    .filter((e) => e.branchId === branchId)
    .sort((a, b) => b.id - a.id);
  const total = round2(items.reduce((s, e) => s + e.amount, 0));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const val = Number.parseFloat(amt) || 0;
    if (val <= 0) return;
    addExpense({ category: cat, amount: val, note });
    setAmt('');
    setNote('');
    setShowAdd(false);
    onToast('Expense saved');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Expenses</h1>
        </div>
      </header>

      <main className="page-body" style={{ paddingBottom: 88 }}>
        <div className="card row-between">
          <span style={{ fontWeight: 600 }}>Recorded Expenses</span>
          <span style={{ fontSize: 18, fontWeight: 800 }}>{peso(total)}</span>
        </div>

        {items.length === 0 ? (
          <div className="empty-state">No expenses recorded.</div>
        ) : (
          <div>
            {items.map((e) => (
              <div className="list-item" key={e.id}>
                <div className="list-main">
                  <div className="list-title">{e.category}</div>
                  <div className="list-sub">
                    {fmtDateTime(e.createdAt)}
                    {e.note ? ` · ${e.note}` : ''}
                  </div>
                </div>
                <strong>{peso(e.amount)}</strong>
              </div>
            ))}
          </div>
        )}
      </main>

      <button className="fab" onClick={() => setShowAdd(true)}>
        <Plus size={20} /> Add Expense
      </button>

      {showAdd && (
        <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
          <form className="modal-sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
            <div className="modal-header">
              <h2>Add Expense</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setShowAdd(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field">
              <label>Category</label>
              <select value={cat} onChange={(e) => setCat(e.target.value)}>
                {EXPENSE_CATS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Amount (₱)</label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={amt}
                onChange={(e) => setAmt(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="field">
              <label>Note (optional)</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Save Expense
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
