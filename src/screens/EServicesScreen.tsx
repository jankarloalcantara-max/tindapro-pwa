import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calcChange } from '../logic/pricing';
import { calcEServiceFee } from '../logic/qol';
import { useStore } from '../store/StoreContext';
import { EService, EServiceKind, Sale } from '../types';
import { eserviceKindLabel, fmtDateTime, peso } from '../utils/format';

const hasAutoFee = (k: EServiceKind) => k === 'gcash_in' || k === 'gcash_out' || k === 'eload';

type ActivityItem =
  | { kind: 'eservice'; key: string; createdAt: string; data: EService }
  | { kind: 'pos_gcash'; key: string; createdAt: string; data: Sale };

export function EServicesScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const { state, branchId, isOwner, todayGCash, addEService, deleteEService } = useStore();
  const [filter, setFilter] = useState<'all' | 'gcash' | 'other'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [kind, setKind] = useState<EServiceKind>('gcash_in');
  const [amt, setAmt] = useState('');
  const [fee, setFee] = useState('');
  const [feeManual, setFeeManual] = useState(false);
  const [cash, setCash] = useState('');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');

  const now = new Date();
  const startIso = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();

  const activity = useMemo<ActivityItem[]>(() => {
    const manual: ActivityItem[] = state.eservices
      .filter((e) => e.branchId === branchId && e.createdAt >= startIso)
      .map((e) => ({ kind: 'eservice', key: `es-${e.id}`, createdAt: e.createdAt, data: e }));
    const posGcash: ActivityItem[] = state.sales
      .filter(
        (s) =>
          s.branchId === branchId &&
          !s.voided &&
          s.paymentMethod === 'gcash' &&
          s.createdAt >= startIso,
      )
      .map((s) => ({ kind: 'pos_gcash', key: `sale-${s.id}`, createdAt: s.createdAt, data: s }));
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
                        {fmtDateTime(s.createdAt)} · {s.items.length} item(s) · POS Sale
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 700 }} className="text-primary tabular">
                        +{peso(s.total)}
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
    </div>
  );
}
