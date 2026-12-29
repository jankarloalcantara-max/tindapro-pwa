import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Edit2,
  MessageCircle,
  Minus,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { cartTotals, unitPrice } from '../logic/pricing';
import { formatUtangReminder, summarizeSaleItems } from '../logic/qol';
import { shareText } from '../logic/receipt';
import { useStore } from '../store/StoreContext';
import { CartLine, Customer, Product, UtangEntryType } from '../types';
import { dayKey, fmtDate, fmtDateTime, fmtQty, peso, round2 } from '../utils/format';

export function UtangScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const {
    state,
    branchProducts,
    branchCustomers,
    topSellerIds,
    totalUtangOutstanding,
    isOwner,
    checkout,
    deleteSale,
    saveCustomer,
    deleteCustomer,
    addUtangEntry,
    deleteUtangEntry,
  } = useStore();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [expandedEntryId, setExpandedEntryId] = useState<number | null>(null);
  const [custSearch, setCustSearch] = useState('');
  const [customerModal, setCustomerModal] = useState<Customer | 'new' | null>(null);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cLimit, setCLimit] = useState('');

  const [entryType, setEntryType] = useState<UtangEntryType>('payment');
  const [chargeMode, setChargeMode] = useState<'product' | 'manual'>('product');
  const [prodSearch, setProdSearch] = useState('');
  const [chargeCart, setChargeCart] = useState<CartLine[]>([]);
  const [entryAmt, setEntryAmt] = useState('');
  const [entryDue, setEntryDue] = useState('');
  const [entryNote, setEntryNote] = useState('');

  const activeProducts = useMemo(
    () => branchProducts.filter((p) => p.active),
    [branchProducts],
  );
  const topRank = useMemo(
    () => new Map(topSellerIds.map((id, i) => [id, i])),
    [topSellerIds],
  );
  const pickerProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    if (q) {
      return activeProducts
        .filter((p) => p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q))
        .slice(0, 15);
    }
    const prioritized = [...activeProducts].sort((a, b) => {
      const ra = topRank.get(a.id) ?? 9999;
      const rb = topRank.get(b.id) ?? 9999;
      if (ra !== rb) return ra - rb;
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
    return prioritized.slice(0, 8);
  }, [activeProducts, prodSearch, topRank]);

  const chargeTotals = cartTotals(chargeCart, 0);

  const sorted = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    return [...branchCustomers]
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q),
      )
      .sort((a, b) => b.balance - a.balance);
  }, [branchCustomers, custSearch]);
  const selected = selectedId ? branchCustomers.find((c) => c.id === selectedId) ?? null : null;
  const entries = selected
    ? state.utangEntries
        .filter((e) => e.customerId === selected.id)
        .sort((a, b) => b.id - a.id)
    : [];

  function openCustomerModal(target: Customer | 'new') {
    setCustomerModal(target);
    if (target === 'new') {
      setCName('');
      setCPhone('');
      setCLimit('');
    } else {
      setCName(target.name);
      setCPhone(target.phone);
      setCLimit(target.creditLimit ? String(target.creditLimit) : '');
    }
  }

  function submitCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!cName.trim()) return;
    const isEdit = customerModal && customerModal !== 'new';
    saveCustomer({
      id: isEdit ? customerModal.id : undefined,
      name: cName,
      phone: cPhone,
      creditLimit: cLimit.trim() ? Number.parseFloat(cLimit) || null : null,
    });
    setCName('');
    setCPhone('');
    setCLimit('');
    setCustomerModal(null);
    onToast(isEdit ? 'Customer updated' : 'Customer added');
  }

  function addChargeProduct(p: Product, delta = 1) {
    setChargeCart((prev) => {
      const idx = prev.findIndex((l) => l.productId === p.id);
      if (idx >= 0) {
        const nextQty = Math.round((prev[idx].qty + delta) * 1000) / 1000;
        if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
        const up = unitPrice(p.price, p.tiers, nextQty);
        return prev.map((l, i) => (i === idx ? { ...l, qty: nextQty, unitPrice: up } : l));
      }
      if (delta <= 0) return prev;
      const up = unitPrice(p.price, p.tiers, delta);
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          qty: delta,
          unitPrice: up,
          unitCost: p.cost,
          retailPrice: p.price,
          tiers: p.tiers,
          availableStock: p.stock,
        },
      ];
    });
  }

  function updateChargeQty(index: number, delta: number) {
    setChargeCart((prev) => {
      const line = prev[index];
      if (!line) return prev;
      const nextQty = Math.round((line.qty + delta) * 1000) / 1000;
      if (nextQty <= 0) return prev.filter((_, i) => i !== index);
      const up =
        line.productId === null
          ? line.unitPrice
          : unitPrice(line.retailPrice, line.tiers, nextQty);
      return prev.map((l, i) => (i === index ? { ...l, qty: nextQty, unitPrice: up } : l));
    });
  }

  function submitEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;

    if (entryType === 'charge' && chargeMode === 'product') {
      if (chargeCart.length === 0) return;
      const shorts = chargeCart.filter(
        (l) => l.availableStock !== null && l.qty > l.availableStock,
      );
      if (shorts.length > 0) {
        const msg = shorts
          .map((l) => `${l.name}: ${fmtQty(l.qty)} > ${fmtQty(l.availableStock ?? 0)}`)
          .join('\n');
        if (!window.confirm(`Insufficient stock:\n${msg}\n\nCharge anyway?`)) return;
      }
      if (selected.creditLimit && selected.balance + chargeTotals.total > selected.creditLimit) {
        if (
          !window.confirm(
            `${selected.name} will reach ${peso(selected.balance + chargeTotals.total)} (limit ${peso(selected.creditLimit)}). Proceed?`,
          )
        ) {
          return;
        }
      }
      checkout({
        cart: chargeCart,
        paymentMethod: 'utang',
        discount: 0,
        cashReceived: 0,
        customerId: selected.id,
        dueDate: entryDue || null,
        note: entryNote,
      });
      setChargeCart([]);
      setProdSearch('');
      setEntryDue('');
      setEntryNote('');
      onToast('Charge added');
      return;
    }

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

        <div className="row" style={{ marginBottom: 10 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={15}
              color="var(--muted)"
              style={{ position: 'absolute', left: 10, top: 14 }}
            />
            <input
              value={custSearch}
              onChange={(e) => setCustSearch(e.target.value)}
              placeholder="Search customer or phone..."
              style={{ paddingLeft: 32 }}
            />
          </div>
          {custSearch && (
            <button
              type="button"
              className="icon-btn icon-btn-dark"
              onClick={() => setCustSearch('')}
              aria-label="Clear search"
            >
              <X size={18} />
            </button>
          )}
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
                  setChargeMode(activeProducts.length > 0 ? 'product' : 'manual');
                  setChargeCart([]);
                  setProdSearch('');
                  setEntryAmt('');
                  setEntryDue('');
                  setEntryNote('');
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

      <button className="fab" onClick={() => openCustomerModal('new')}>
        <UserPlus size={20} /> Add Customer
      </button>

      {customerModal && (
        <div className="modal-backdrop" onClick={() => setCustomerModal(null)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitCustomer}
          >
            <div className="modal-header">
              <h2>{customerModal === 'new' ? 'Add Customer' : 'Edit Customer'}</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setCustomerModal(null)}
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
                <button
                  type="button"
                  className="icon-btn icon-btn-dark"
                  aria-label="Edit customer"
                  onClick={() => openCustomerModal(selected)}
                >
                  <Edit2 size={18} />
                </button>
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
              {entryType === 'charge' && (
                <div
                  className="seg-group"
                  style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 10 }}
                >
                  <button
                    type="button"
                    className={`seg-btn${chargeMode === 'product' ? ' active' : ''}`}
                    style={{ fontSize: 13, padding: '8px 6px' }}
                    onClick={() => setChargeMode('product')}
                  >
                    Select Products
                  </button>
                  <button
                    type="button"
                    className={`seg-btn${chargeMode === 'manual' ? ' active' : ''}`}
                    style={{ fontSize: 13, padding: '8px 6px' }}
                    onClick={() => setChargeMode('manual')}
                  >
                    Manual Amount
                  </button>
                </div>
              )}

              {entryType === 'charge' && chargeMode === 'product' ? (
                <>
                  <div className="row" style={{ marginBottom: 8 }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                      <Search
                        size={15}
                        color="var(--muted)"
                        style={{ position: 'absolute', left: 10, top: 14 }}
                      />
                      <input
                        value={prodSearch}
                        onChange={(e) => setProdSearch(e.target.value)}
                        placeholder="Search product or barcode..."
                        style={{ paddingLeft: 32 }}
                      />
                    </div>
                    {prodSearch && (
                      <button
                        type="button"
                        className="icon-btn icon-btn-dark"
                        onClick={() => setProdSearch('')}
                        aria-label="Clear search"
                      >
                        <X size={17} />
                      </button>
                    )}
                  </div>

                  {pickerProducts.length === 0 ? (
                    <div className="text-muted" style={{ fontSize: 13, marginBottom: 10 }}>
                      {activeProducts.length === 0
                        ? 'No products yet. Switch to Manual Amount.'
                        : 'No matching products.'}
                    </div>
                  ) : (
                    <div className="utang-picker-list">
                      {pickerProducts.map((p) => {
                        const inCartQty = round2(
                          chargeCart
                            .filter((l) => l.productId === p.id)
                            .reduce((s, l) => s + l.qty, 0),
                        );
                        return (
                          <div className="utang-picker-row" key={p.id}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="utang-picker-name">{p.name}</div>
                              <div className="list-sub">
                                {peso(p.price)} · Stock: {fmtQty(p.stock)} {p.unit}
                              </div>
                            </div>
                            <button
                              type="button"
                              className={`chip${inCartQty > 0 ? ' active' : ''}`}
                              style={{ minHeight: 34, padding: '4px 11px', fontSize: 12 }}
                              onClick={() => addChargeProduct(p, 1)}
                            >
                              {inCartQty > 0 ? `+1 (${fmtQty(inCartQty)})` : '+ Add'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {chargeCart.length > 0 && (
                    <div className="utang-cart-box">
                      {chargeCart.map((line, i) => (
                        <div
                          className="row-between"
                          key={`${line.productId ?? 'c'}-${i}`}
                          style={{
                            padding: '5px 0',
                            borderBottom: '1px solid var(--border)',
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>{line.name}</div>
                            <div className="list-sub">
                              {peso(line.unitPrice)} ·{' '}
                              <strong>{peso(round2(line.qty * line.unitPrice))}</strong>
                            </div>
                          </div>
                          <div className="row" style={{ gap: 4 }}>
                            <button
                              type="button"
                              className="tile-step-btn"
                              aria-label={`Remove one ${line.name}`}
                              onClick={() => updateChargeQty(i, -1)}
                            >
                              <Minus size={15} />
                            </button>
                            <span className="tile-step-qty">{fmtQty(line.qty)}</span>
                            <button
                              type="button"
                              className="tile-step-btn"
                              aria-label={`Add one ${line.name}`}
                              onClick={() => updateChargeQty(i, 1)}
                            >
                              <Plus size={15} />
                            </button>
                          </div>
                        </div>
                      ))}
                      <div
                        className="kv-row"
                        style={{ fontWeight: 800, fontSize: 15, paddingTop: 6, paddingBottom: 0 }}
                      >
                        <span>Total Charge</span>
                        <span className="text-danger">{peso(chargeTotals.total)}</span>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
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
                </>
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
              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={
                  entryType === 'charge' && chargeMode === 'product' && chargeCart.length === 0
                }
              >
                {entryType === 'payment'
                  ? 'Save Payment'
                  : chargeMode === 'product' && chargeCart.length > 0
                    ? `Save Charge ${peso(chargeTotals.total)}`
                    : 'Save Charge'}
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
                const isExpanded = expandedEntryId === e.id;
                const deletesLinkedSale = Boolean(linkedSale && !linkedSale.voided);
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
                      {isOwner && (
                        <button
                          type="button"
                          className="icon-btn icon-btn-dark"
                          aria-label="Delete entry"
                          onClick={() => {
                            if (deletesLinkedSale && linkedSale) {
                              if (
                                window.confirm(
                                  `Delete this utang charge (Sale #${linkedSale.id} · ${peso(e.amount)})? Product stock will be restored.`,
                                )
                              ) {
                                deleteSale(linkedSale.id);
                                onToast('Charge deleted & stock restored');
                              }
                            } else if (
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
