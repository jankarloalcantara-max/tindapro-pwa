import { ArrowLeft, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../store/StoreContext';
import { UtangEntryType } from '../types';
import { dayKey, fmtDateTime, peso } from '../utils/format';

export function UtangScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const { state, branchCustomers, totalUtangOutstanding, saveCustomer, addUtangEntry } = useStore();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showAddCust, setShowAddCust] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cLimit, setCLimit] = useState('');

  const [entryType, setEntryType] = useState<UtangEntryType>('payment');
  const [entryAmt, setEntryAmt] = useState('');
  const [entryDue, setEntryDue] = useState('');
  const [entryNote, setEntryNote] = useState('');

  const sorted = [...branchCustomers].sort((a, b) => b.balance - a.balance);
  const selected = selectedId ? branchCustomers.find((c) => c.id === selectedId) ?? null : null;
  const entries = selected
    ? state.utangEntries
        .filter((e) => e.customerId === selected.id)
        .sort((a, b) => b.id - a.id)
    : [];

  function submitCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!cName.trim()) return;
    saveCustomer({
      name: cName,
      phone: cPhone,
      creditLimit: cLimit.trim() ? Number.parseFloat(cLimit) || null : null,
    });
    setCName('');
    setCPhone('');
    setCLimit('');
    setShowAddCust(false);
    onToast('Customer added');
  }

  function submitEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const amt = Number.parseFloat(entryAmt) || 0;
    if (amt <= 0) return;
    addUtangEntry({
      customerId: selected.id,
      type: entryType,
      amount: amt,
      dueDate: entryType === 'charge' && entryDue ? entryDue : null,
      note: entryNote,
    });
    setEntryAmt('');
    setEntryDue('');
    setEntryNote('');
    onToast(entryType === 'payment' ? 'Payment recorded' : 'Charge added');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Utang Ledger</h1>
        </div>
      </header>

      <main className="page-body" style={{ paddingBottom: 88 }}>
        <div className="card row-between" style={{ background: '#fff3e0' }}>
          <span style={{ fontWeight: 600 }}>Total Outstanding Utang</span>
          <span style={{ fontSize: 20, fontWeight: 800, color: '#d84315' }}>
            {peso(totalUtangOutstanding)}
          </span>
        </div>

        {sorted.length === 0 ? (
          <div className="empty-state">No customers yet.</div>
        ) : (
          <div>
            {sorted.map((c) => (
              <button
                key={c.id}
                className="list-item"
                style={{ width: '100%', textAlign: 'left' }}
                onClick={() => setSelectedId(c.id)}
              >
                <div className="list-main">
                  <div className="list-title">{c.name}</div>
                  <div className="list-sub">
                    {[
                      c.phone,
                      c.creditLimit ? `Limit: ${peso(c.creditLimit)}` : '',
                      c.overdue ? 'OVERDUE' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <strong
                  className={c.overdue ? 'text-danger' : c.balance === 0 ? 'text-primary' : ''}
                  style={{ fontSize: 16 }}
                >
                  {peso(c.balance)}
                </strong>
              </button>
            ))}
          </div>
        )}
      </main>

      <button className="fab" onClick={() => setShowAddCust(true)}>
        <UserPlus size={20} /> Add Customer
      </button>

      {showAddCust && (
        <div className="modal-backdrop" onClick={() => setShowAddCust(false)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitCustomer}
          >
            <div className="modal-header">
              <h2>Add Customer</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setShowAddCust(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field">
              <label>Customer Name</label>
              <input value={cName} onChange={(e) => setCName(e.target.value)} required autoFocus />
            </div>
            <div className="field">
              <label>Phone (optional)</label>
              <input type="tel" value={cPhone} onChange={(e) => setCPhone(e.target.value)} />
            </div>
            <div className="field">
              <label>Credit Limit (₱, optional)</label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={cLimit}
                onChange={(e) => setCLimit(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Save Customer
            </button>
          </form>
        </div>
      )}

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelectedId(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{selected.name}</h2>
              <button className="icon-btn icon-btn-dark" onClick={() => setSelectedId(null)}>
                <X size={20} />
              </button>
            </div>
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <div className="text-muted">Current Balance</div>
              <div
                style={{ fontSize: 28, fontWeight: 800 }}
                className={selected.overdue ? 'text-danger' : 'text-primary'}
              >
                {peso(selected.balance)}
              </div>
              {selected.overdue && (
                <div className="text-danger" style={{ fontSize: 12, fontWeight: 700 }}>
                  HAS OVERDUE BALANCE
                </div>
              )}
            </div>

            <form onSubmit={submitEntry} className="card" style={{ background: '#f4f7f4' }}>
              <div className="seg-group" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <button
                  type="button"
                  className={`seg-btn${entryType === 'payment' ? ' active' : ''}`}
                  onClick={() => setEntryType('payment')}
                >
                  Record Payment
                </button>
                <button
                  type="button"
                  className={`seg-btn${entryType === 'charge' ? ' active' : ''}`}
                  onClick={() => setEntryType('charge')}
                >
                  Add Charge
                </button>
              </div>
              <div className="field">
                <label>Amount (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={entryAmt}
                  onChange={(e) => setEntryAmt(e.target.value)}
                  required
                />
              </div>
              {entryType === 'charge' && (
                <div className="field">
                  <label>Due Date (optional)</label>
                  <input
                    type="date"
                    value={entryDue}
                    min={dayKey(new Date(Date.now() - 30 * 86400000))}
                    onChange={(e) => setEntryDue(e.target.value)}
                  />
                </div>
              )}
              <div className="field">
                <label>Note (optional)</label>
                <input value={entryNote} onChange={(e) => setEntryNote(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary btn-block">
                Save {entryType === 'payment' ? 'Payment' : 'Charge'}
              </button>
            </form>

            <div className="section-label">Ledger History</div>
            {entries.length === 0 ? (
              <div className="text-muted" style={{ fontSize: 13 }}>
                No entries yet.
              </div>
            ) : (
              entries.map((e) => {
                const isPay = e.type === 'payment';
                return (
                  <div className="row-between" key={e.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{isPay ? 'Payment' : 'Charge'}</div>
                      <div className="list-sub">
                        {[
                          fmtDateTime(e.createdAt),
                          e.dueDate ? `Due: ${e.dueDate}` : '',
                          e.note,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <strong className={isPay ? 'text-primary' : 'text-danger'}>
                      {isPay ? '-' : '+'}
                      {peso(e.amount)}
                    </strong>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
