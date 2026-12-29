import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calcChange, salePaymentSplit } from '../logic/pricing';
import { calcEServiceFee } from '../logic/qol';
import { useStore } from '../store/StoreContext';
import { EService, EServiceKind, GCashMovementType, Sale } from '../types';
import { eserviceKindLabel, fmtDateTime, peso } from '../utils/format';

const hasAutoFee = (k: EServiceKind) => k === 'gcash_in' || k === 'gcash_out' || k === 'eload';
const GCASH_CHIPS = [100, 200, 300, 500, 1000, 2000];
const ELOAD_CHIPS = [10, 20, 30, 50, 99];

type ActivityItem =
  | { kind: 'eservice'; key: string; createdAt: string; data: EService }
  | { kind: 'pos_gcash'; key: string; createdAt: string; data: Sale; gcashAmount: number };

export function EServicesScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const {
    state,
    branchId,
    isOwner,
    todayGCash,
    gcashWallet,
    addEService,
    deleteEService,
    setGCashBalance,
    addGCashMovement,
    deleteGCashMovement,
  } = useStore();
  const [filter, setFilter] = useState<'all' | 'gcash' | 'other'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [walletModal, setWalletModal] = useState<'set' | GCashMovementType | null>(null);
  const [walletAmt, setWalletAmt] = useState('');
  const [walletNote, setWalletNote] = useState('');
  const [kind, setKind] = useState<EServiceKind>('gcash_in');
  const [amt, setAmt] = useState('');
  const [fee, setFee] = useState('');
  const [feeManual, setFeeManual] = useState(false);
  const [cash, setCash] = useState('');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');

  const now = new Date();
  const startIso = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();

  const recentRefs = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const sorted = [...state.eservices]
      .filter((e) => e.branchId === branchId && e.reference.trim().length > 0)
      .sort((a, b) => b.id - a.id);
    for (const e of sorted) {
      const r = e.reference.trim();
      if (seen.has(r)) continue;
      seen.add(r);
      out.push(r);
      if (out.length >= 6) break;
    }
    return out;
  }, [state.eservices, branchId]);

  const walletMoves = useMemo(
    () =>
      (state.gcashMovements ?? [])
        .filter((m) => m.branchId === branchId)
        .sort((a, b) => b.id - a.id)
        .slice(0, 10),
    [state.gcashMovements, branchId],
  );

  const activity = useMemo<ActivityItem[]>(() => {
    const manual: ActivityItem[] = state.eservices
      .filter((e) => e.branchId === branchId && e.createdAt >= startIso)
      .map((e) => ({ kind: 'eservice', key: `es-${e.id}`, createdAt: e.createdAt, data: e }));
    const posGcash: ActivityItem[] = [];
    for (const s of state.sales) {
      if (s.branchId !== branchId || s.voided || s.createdAt < startIso) continue;
      const g = salePaymentSplit(s).gcash;
      if (g > 0) {
        posGcash.push({
          kind: 'pos_gcash',
          key: `sale-${s.id}`,
          createdAt: s.createdAt,
          data: s,
          gcashAmount: g,
        });
      }
    }
    return [...manual, ...posGcash].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state.eservices, state.sales, branchId, startIso]);

  const visibleItems = useMemo(
    () =>
      activity.filter((item) => {
        if (filter === 'all') return true;
        const isGCash =
          item.kind === 'pos_gcash' ||
          item.data.kind === 'gcash_in' ||
          item.data.kind === 'gcash_out';
        return filter === 'gcash' ? isGCash : !isGCash;
      }),
    [activity, filter],
  );

  const amtNum = Number.parseFloat(amt) || 0;
  const feeNum = Number.parseFloat(fee) || 0;
  const due = Math.round((amtNum + feeNum + Number.EPSILON) * 100) / 100;
  const cashNum = cash.trim() ? Number.parseFloat(cash) || 0 : due;
  const change = calcChange(due, cashNum);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (amtNum <= 0) return;
    addEService({ kind, amount: amtNum, fee: feeNum, cashReceived: cashNum, reference: ref, note });
    setAmt('');
    setFee('');
    setFeeManual(false);
    setCash('');
    setRef('');
    setNote('');
    setShowAdd(false);
    onToast('Transaction logged');
  }

  function submitWallet(e: React.FormEvent) {
    e.preventDefault();
    const val = Number.parseFloat(walletAmt) || 0;
    if (walletModal === 'set') {
      setGCashBalance(val);
      onToast('GCash starting balance updated');
    } else if (walletModal === 'topup' || walletModal === 'withdraw') {
      if (val <= 0) return;
      addGCashMovement({ type: walletModal, amount: val, note: walletNote });
      onToast(walletModal === 'topup' ? 'GCash top-up recorded' : 'Transfer out recorded');
    }
    setWalletAmt('');
    setWalletNote('');
    setWalletModal(null);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>GCash &amp; E-Services</h1>
        </div>
      </header>

      <main className="page-body has-fab">
        <div className="card" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', textAlign: 'center' }}>
          <div>
            <div className="list-sub">Today&apos;s Total Volume</div>
            <div style={{ fontSize: 18, fontWeight: 800 }} className="tabular">
              {peso(todayGCash.totalEServiceVolume)}
            </div>
          </div>
          <div>
            <div className="list-sub">Fees Earned</div>
            <div style={{ fontSize: 18, fontWeight: 800 }} className="text-primary tabular">
              {peso(todayGCash.totalEServiceFees)}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="row-between" style={{ marginBottom: 4 }}>
            <span style={{ fontWeight: 700 }}>GCash Wallet Balance</span>
            {gcashWallet.configured && (
              <span className="list-sub" style={{ margin: 0 }}>
                Since {fmtDateTime(gcashWallet.openingAt)}
              </span>
            )}
          </div>
          {gcashWallet.configured ? (
            <div style={{ fontSize: 28, fontWeight: 800 }} className="text-primary tabular">
              {peso(gcashWallet.expectedBalance)}
            </div>
          ) : (
            <div className="list-sub" style={{ marginBottom: 6 }}>
              Set your starting GCash balance to track your live expected wallet balance.
            </div>
          )}
          {gcashWallet.configured && (
            <div className="list-sub" style={{ marginTop: 2, marginBottom: 8 }}>
              Start {peso(gcashWallet.openingBalance)} · In +{peso(gcashWallet.posSales + gcashWallet.cashOut + gcashWallet.topUps)} · Out -{peso(gcashWallet.cashIn + gcashWallet.withdrawals)}
            </div>
          )}
          {isOwner && (
            <div className="row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-tonal"
                style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                onClick={() => {
                  setWalletAmt(
                    gcashWallet.configured ? gcashWallet.expectedBalance.toFixed(2) : '',
                  );
                  setWalletNote('');
                  setWalletModal('set');
                }}
              >
                Set Balance
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                onClick={() => {
                  setWalletAmt('');
                  setWalletNote('');
                  setWalletModal('topup');
                }}
              >
                + Top-Up
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                onClick={() => {
                  setWalletAmt('');
                  setWalletNote('');
                  setWalletModal('withdraw');
                }}
              >
                − Transfer Out
              </button>
            </div>
          )}
          {walletMoves.length > 0 && (
            <div style={{ marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
              {walletMoves.slice(0, 4).map((m) => (
                <div className="row-between" key={m.id} style={{ padding: '3px 0' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {m.type === 'topup' ? 'Top-Up' : 'Transfer Out'}
                    </span>
                    <div className="list-sub" style={{ margin: 0 }}>
                      {fmtDateTime(m.createdAt)}
                      {m.note ? ` · ${m.note}` : ''}
                    </div>
                  </div>
                  <strong
                    className={`tabular ${m.type === 'topup' ? 'text-primary' : 'text-danger'}`}
                    style={{ fontSize: 13 }}
                  >
                    {m.type === 'topup' ? '+' : '-'}
                    {peso(m.amount)}
                  </strong>
                  {isOwner && (
                    <button
                      type="button"
                      className="icon-btn icon-btn-dark"
                      aria-label="Delete wallet movement"
                      onClick={() => {
                        if (window.confirm(`Delete this wallet entry (${peso(m.amount)})?`)) {
                          deleteGCashMovement(m.id);
                          onToast('Wallet entry deleted');
                        }
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: 6 }}>GCash Summary (Today)</div>
          <div className="kv-row">
            <span>GCash Purchases (POS · {todayGCash.posSalesCount})</span>
            <span className="text-primary">+{peso(todayGCash.posSalesTotal)}</span>
          </div>
          <div className="kv-row">
            <span>Cash-Out · Wallet In ({todayGCash.cashOutCount})</span>
            <span className="text-primary">+{peso(todayGCash.cashOutTotal)}</span>
          </div>
          <div className="kv-row">
            <span>Cash-In · Wallet Out ({todayGCash.cashInCount})</span>
            <span className="text-danger">-{peso(todayGCash.cashInTotal)}</span>
          </div>
          <div className="kv-row">
            <span>GCash Fees Earned</span>
            <span>{peso(todayGCash.gcashFees)}</span>
          </div>
          <div style={{ borderTop: '1px solid var(--border)', margin: '6px 0' }} />
          <div className="kv-row" style={{ fontWeight: 800 }}>
            <span>Net GCash Wallet</span>
            <span className={todayGCash.gcashNet >= 0 ? 'text-primary' : 'text-danger'}>
              {todayGCash.gcashNet >= 0 ? '+' : ''}
              {peso(todayGCash.gcashNet)}
            </span>
          </div>
        </div>

        <div className="chip-row" style={{ paddingTop: 0 }}>
          {(
            [
              ['all', 'All'],
              ['gcash', 'GCash'],
              ['other', 'E-Load & Bills'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`chip${filter === k ? ' active' : ''}`}
              onClick={() => setFilter(k)}
            >
              {label}
            </button>
          ))}
        </div>

        {visibleItems.length === 0 ? (
          <div className="empty-state">No e-service logs today.</div>
        ) : (
          <div>
            {visibleItems.map((item) => {
              if (item.kind === 'pos_gcash') {
                const s = item.data;
                return (
                  <div className="list-item" key={item.key}>
                    <div className="list-main">
                      <div className="list-title">GCash Purchase · Sale #{s.id}</div>
                      <div className="list-sub">
                        {fmtDateTime(s.createdAt)} · {s.items.length} item(s) ·{' '}
                        {s.paymentMethod === 'split' ? 'Split Sale' : 'POS Sale'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 700 }} className="text-primary tabular">
                        +{peso(item.gcashAmount)}
                      </div>
                      <div className="list-sub">Wallet In</div>
                    </div>
                  </div>
                );
              }
              const e = item.data;
              return (
                <div className="list-item" key={item.key}>
                  <div className="list-main">
                    <div className="list-title">{eserviceKindLabel(e.kind)}</div>
                    <div className="list-sub">
                      {[
                        fmtDateTime(e.createdAt),
                        e.reference ? `Ref: ${e.reference}` : '',
                        e.note,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700 }} className="tabular">
                      {peso(e.amount)}
                    </div>
                    <div className="text-primary" style={{ fontSize: 11, fontWeight: 700 }}>
                      Fee: {peso(e.fee)}
                    </div>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      className="icon-btn icon-btn-dark"
                      aria-label="Delete e-service log"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete this e-service log (${eserviceKindLabel(e.kind)} · ${peso(e.amount)})?`,
                          )
                        ) {
                          deleteEService(e.id);
                          onToast('Transaction deleted');
                        }
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      <button
        className="fab"
        onClick={() => {
          setFeeManual(false);
          if (hasAutoFee(kind)) {
            const auto = calcEServiceFee(kind, Number.parseFloat(amt) || 0);
            setFee(auto > 0 ? String(auto) : '');
          }
          setShowAdd(true);
        }}
      >
        <Plus size={20} /> Log Transaction
      </button>

      {showAdd && (
        <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
          <form className="modal-sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
            <div className="modal-header">
              <h2>Log E-Service</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setShowAdd(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field">
              <label>Service</label>
              <select
                value={kind}
                onChange={(e) => {
                  const nextKind = e.target.value as EServiceKind;
                  setKind(nextKind);
                  if (!feeManual) {
                    if (hasAutoFee(nextKind)) {
                      const auto = calcEServiceFee(nextKind, Number.parseFloat(amt) || 0);
                      setFee(auto > 0 ? String(auto) : '');
                    } else {
                      setFee('');
                    }
                  }
                }}
              >
                <option value="gcash_in">GCash Cash-In</option>
                <option value="gcash_out">GCash Cash-Out</option>
                <option value="eload">E-Load</option>
                <option value="bills">Bills Payment</option>
              </select>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Amount (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={amt}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setAmt(nextVal);
                    if (!feeManual && hasAutoFee(kind)) {
                      const auto = calcEServiceFee(kind, Number.parseFloat(nextVal) || 0);
                      setFee(auto > 0 ? String(auto) : '');
                    }
                  }}
                  required
                />
              </div>
              <div className="field">
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Fee (₱)</span>
                  {hasAutoFee(kind) &&
                    (feeManual ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFeeManual(false);
                          const auto = calcEServiceFee(kind, amtNum);
                          setFee(auto > 0 ? String(auto) : '');
                        }}
                        style={{
                          minHeight: 0,
                          padding: 0,
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'var(--primary)',
                        }}
                      >
                        Auto
                      </button>
                    ) : (
                      <span style={{ fontSize: 10.5, color: 'var(--primary)', fontWeight: 700 }}>
                        {kind === 'eload' ? 'Auto · +₱5' : 'Auto · ₱5/₱250'}
                      </span>
                    ))}
                </label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={fee}
                  onChange={(e) => {
                    setFee(e.target.value);
                    setFeeManual(true);
                  }}
                />
              </div>
            </div>
            {hasAutoFee(kind) && (
              <div className="chip-row" style={{ paddingTop: 0, paddingBottom: 8 }}>
                {(kind === 'eload' ? ELOAD_CHIPS : GCASH_CHIPS).map((v) => (
                  <button
                    type="button"
                    key={v}
                    className="chip"
                    onClick={() => {
                      setAmt(String(v));
                      if (!feeManual) {
                        const auto = calcEServiceFee(kind, v);
                        setFee(auto > 0 ? String(auto) : '');
                      }
                    }}
                  >
                    ₱{v}
                  </button>
                ))}
              </div>
            )}
            {kind === 'gcash_out' && amtNum > 0 && (
              <div style={{ fontWeight: 700, marginBottom: 12 }} className="tabular">
                Net Cash to Release: {peso(Math.max(0, amtNum - feeNum))}
              </div>
            )}
            {kind !== 'gcash_out' && (
              <>
                <div className="field">
                  <label>Cash Received (due {peso(due)})</label>
                  <input
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={cash}
                    onChange={(e) => setCash(e.target.value)}
                    placeholder={due.toFixed(2)}
                  />
                </div>
                <div style={{ fontWeight: 700, marginBottom: 12 }}>
                  Change: {peso(change)}
                </div>
              </>
            )}
            <div className="field">
              <label>Ref / Mobile # (optional)</label>
              <input value={ref} onChange={(e) => setRef(e.target.value)} />
              {recentRefs.length > 0 && (
                <div className="chip-row" style={{ paddingBottom: 0 }}>
                  {recentRefs.map((r) => (
                    <button
                      type="button"
                      key={r}
                      className="chip"
                      style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
                      onClick={() => setRef(r)}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="field">
              <label>Note (optional)</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Save
            </button>
          </form>
        </div>
      )}

      {walletModal && (
        <div className="modal-backdrop" onClick={() => setWalletModal(null)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitWallet}
          >
            <div className="modal-header">
              <h2>
                {walletModal === 'set'
                  ? 'Set Starting GCash Balance'
                  : walletModal === 'topup'
                    ? 'GCash Wallet Top-Up'
                    : 'GCash Transfer Out'}
              </h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setWalletModal(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field">
              <label>
                {walletModal === 'set' ? 'Current GCash App Balance (₱)' : 'Amount (₱)'}
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={walletAmt}
                onChange={(e) => setWalletAmt(e.target.value)}
                required
                autoFocus
              />
            </div>
            {walletModal !== 'set' && (
              <div className="field">
                <label>Note (optional)</label>
                <input
                  value={walletNote}
                  onChange={(e) => setWalletNote(e.target.value)}
                  placeholder={
                    walletModal === 'topup'
                      ? 'e.g. Loaded from BDO / 7-Eleven'
                      : 'e.g. Moved to bank'
                  }
                />
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-block">
              Confirm
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
