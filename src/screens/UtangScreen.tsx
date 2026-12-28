import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { formatUtangReminder, summarizeSaleItems } from '../logic/qol';
import { shareText } from '../logic/receipt';
import { useStore } from '../store/StoreContext';
import { UtangEntryType } from '../types';
import { dayKey, fmtDate, fmtDateTime, fmtQty, peso } from '../utils/format';

export function UtangScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const {
    state,
    branchCustomers,
    totalUtangOutstanding,
    isOwner,
    saveCustomer,
    deleteCustomer,
    addUtangEntry,
    deleteUtangEntry,
  } = useStore();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [expandedEntryId, setExpandedEntryId] = useState<number | null>(null);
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

  async function sendReminder() {
    if (!selected || selected.balance <= 0) return;
    const recentItems: string[] = [];
    for (const e of entries) {
      if (e.type !== 'charge') continue;
      if (e.saleId !== null) {
        const sale = state.sales.find((s) => s.id === e.saleId);
        if (sale) {
          recentItems.push(`${fmtDate(e.createdAt)}: ${summarizeSaleItems(sale).join(', ')}`);
          continue;
        }
      }
      recentItems.push(`${fmtDate(e.createdAt)}: ${peso(e.amount)}${e.note ? ` (${e.note})` : ''}`);
      if (recentItems.length >= 5) break;
    }
    const text = formatUtangReminder({
      storeName: state.settings.storeName,
      customerName: selected.name,
      balance: selected.balance,
      dateLabel: fmtDate(new Date().toISOString()),
      unpaidItemsSummary: recentItems,
    });
    const res = await shareText(`${state.settings.storeName} Reminder`, text);
    if (res === 'copied') onToast('Reminder copied — paste in Messenger or SMS');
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

      <main className="page-body has-fab">
        <div className="card row-between" style={{ background: 'var(--warn-soft)' }}>
          <span style={{ fontWeight: 600 }}>Total Outstanding Utang</span>
          <span style={{ fontSize: 21, fontWeight: 800, color: '#d84315' }} className="tabular">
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
                onClick={() => {
                  setSelectedId(c.id);
                  setExpandedEntryId(null);
                  setEntryType('payment');
                  setEntryAmt('');
                }}
              >
                <div className="avatar-circle">
                  {c.name.trim() ? c.name.trim()[0].toUpperCase() : '?'}
                </div>
                <div className="list-main">
                  <div className="list-title">{c.name}</div>
                  <div className="list-sub">
                    {[
                      c.phone,
                      c.creditLimit ? `Limit: ${peso(c.creditLimit)}` : '',
                      c.overdue ? 'OVERDUE' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'No balance notes'}
                  </div>
                </div>
                <strong
                  className={`tabular ${c.overdue ? 'text-danger' : c.balance === 0 ? 'text-primary' : ''}`}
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
              <div className="row">
                {isOwner && (
                  <button
                    type="button"
                    className="icon-btn icon-btn-dark"
                    aria-label="Delete customer"
                    onClick={() => {
                      const extra =
                        entries.length > 0
                          ? ` and all ${entries.length} ledger entr${entries.length === 1 ? 'y' : 'ies'} (balance ${peso(selected.balance)})`
                          : '';
                      if (window.confirm(`Delete "${selected.name}"${extra}?`)) {
                        deleteCustomer(selected.id);
                        setSelectedId(null);
                        onToast('Customer deleted');
                      }
                    }}
                  >
                    <Trash2 size={19} />
                  </button>
                )}
                <button className="icon-btn icon-btn-dark" onClick={() => setSelectedId(null)}>
                  <X size={20} />
                </button>
              </div>
            </div>

            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <div className="text-muted">Current Balance</div>
              <div
                style={{ fontSize: 30, fontWeight: 800 }}
                className={`tabular ${selected.overdue ? 'text-danger' : 'text-primary'}`}
              >
                {peso(selected.balance)}
              </div>
              {selected.overdue && (
                <div className="text-danger" style={{ fontSize: 12, fontWeight: 700 }}>
                  HAS OVERDUE BALANCE
                </div>
              )}
              {selected.balance > 0 && (
                <button
                  type="button"
                  className="btn btn-tonal"
                  style={{ marginTop: 10 }}
                  onClick={sendReminder}
                >
                  <MessageCircle size={18} /> Send Reminder
                </button>
              )}
            </div>

            <form onSubmit={submitEntry} className="card" style={{ background: 'var(--bg)' }}>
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
              {entryType === 'payment' && selected.balance > 0 && (
                <div className="chip-row" style={{ paddingTop: 0 }}>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => setEntryAmt(selected.balance.toFixed(2))}
                  >
                    Full ({peso(selected.balance)})
                  </button>
                  {[50, 100, 200, 500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className="chip"
                      onClick={() => setEntryAmt(String(amt))}
                    >
                      ₱{amt}
                    </button>
                  ))}
                </div>
              )}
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
                const linkedSale =
                  e.saleId !== null ? state.sales.find((s) => s.id === e.saleId) : undefined;
                const canExpand = Boolean(linkedSale && linkedSale.items.length > 0);
                const canDeleteEntry =
                  isOwner && (e.saleId === null || !linkedSale || linkedSale.voided);
                const isExpanded = expandedEntryId === e.id;
                return (
                  <div
                    key={e.id}
                    style={{ borderBottom: '1px solid var(--border)', padding: '6px 0' }}
                  >
                    <div className="row-between">
                      <button
                        type="button"
                        className="row-between"
                        style={{
                          flex: 1,
                          minWidth: 0,
                          textAlign: 'left',
                          padding: '4px 0',
                          cursor: canExpand ? 'pointer' : 'default',
                        }}
                        onClick={() => {
                          if (canExpand) setExpandedEntryId(isExpanded ? null : e.id);
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }} className="row">
                            <span>{isPay ? 'Payment' : 'Charge'}</span>
                            {canExpand &&
                              (isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />)}
                          </div>
                          <div className="list-sub">
                            {[
                              fmtDateTime(e.createdAt),
                              e.dueDate ? `Due: ${e.dueDate}` : '',
                              e.note,
                              canExpand ? `${linkedSale!.items.length} item(s) — tap` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                        <strong className={`tabular ${isPay ? 'text-primary' : 'text-danger'}`}>
                          {isPay ? '-' : '+'}
                          {peso(e.amount)}
                        </strong>
                      </button>
                      {canDeleteEntry && (
                        <button
                          type="button"
                          className="icon-btn icon-btn-dark"
                          aria-label="Delete entry"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete this ${isPay ? 'payment' : 'charge'} (${peso(e.amount)})?`,
                              )
                            ) {
                              deleteUtangEntry(e.id);
                              onToast('Entry deleted');
                            }
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                    {isExpanded && linkedSale && (
                      <div className="ledger-items">
                        {linkedSale.items.map((it) => (
                          <div className="kv-row" key={it.id} style={{ fontSize: 12 }}>
                            <span>
                              {fmtQty(it.qty)}× {it.name}
                            </span>
                            <span className="tabular">{peso(it.lineTotal)}</span>
                          </div>
                        ))}
                      </div>
                    )}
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
