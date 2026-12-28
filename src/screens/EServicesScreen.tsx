import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { calcChange } from '../logic/pricing';
import { useStore } from '../store/StoreContext';
import { EServiceKind } from '../types';
import { eserviceKindLabel, fmtDateTime, peso, round2 } from '../utils/format';

export function EServicesScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const { state, branchId, isOwner, addEService, deleteEService } = useStore();
  const [showAdd, setShowAdd] = useState(false);
  const [kind, setKind] = useState<EServiceKind>('gcash_in');
  const [amt, setAmt] = useState('');
  const [fee, setFee] = useState('');
  const [cash, setCash] = useState('');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');

  const now = new Date();
  const startIso = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const items = state.eservices
    .filter((e) => e.branchId === branchId && e.createdAt >= startIso)
    .sort((a, b) => b.id - a.id);

  const totalAmt = round2(items.reduce((s, e) => s + e.amount, 0));
  const totalFees = round2(items.reduce((s, e) => s + e.fee, 0));

  const amtNum = Number.parseFloat(amt) || 0;
  const feeNum = Number.parseFloat(fee) || 0;
  const due = round2(amtNum + feeNum);
  const cashNum = cash.trim() ? Number.parseFloat(cash) || 0 : due;
  const change = calcChange(due, cashNum);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (amtNum <= 0) return;
    addEService({ kind, amount: amtNum, fee: feeNum, cashReceived: cashNum, reference: ref, note });
    setAmt('');
    setFee('');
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
            <div className="list-sub">Today&apos;s Volume</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{peso(totalAmt)}</div>
          </div>
          <div>
            <div className="list-sub">Fees Earned</div>
            <div style={{ fontSize: 18, fontWeight: 800 }} className="text-primary">
              {peso(totalFees)}
            </div>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="empty-state">No e-service logs today.</div>
        ) : (
          <div>
            {items.map((e) => (
              <div className="list-item" key={e.id}>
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
                  <div style={{ fontWeight: 700 }}>{peso(e.amount)}</div>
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
            ))}
          </div>
        )}
      </main>

      <button className="fab" onClick={() => setShowAdd(true)}>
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
              <select value={kind} onChange={(e) => setKind(e.target.value as EServiceKind)}>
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
                  onChange={(e) => setAmt(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Fee (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                />
              </div>
            </div>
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
