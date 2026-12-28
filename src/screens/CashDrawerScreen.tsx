import { ArrowLeft, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../store/StoreContext';
import { fmtDateTime, peso, round2 } from '../utils/format';

export function CashDrawerScreen({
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
    drawerSummary: sum,
    openCashSession,
    closeCashSession,
    addCashMovement,
    deleteCashMovement,
    deleteCashSession,
  } = useStore();

  const [modal, setModal] = useState<'open' | 'close' | 'in' | 'out' | null>(null);
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');

  const moves = state.cashMovements
    .filter(
      (m) =>
        m.branchId === branchId && (!sum.session || m.createdAt >= sum.session.openedAt),
    )
    .sort((a, b) => b.id - a.id);

  const closed = state.cashSessions
    .filter((s) => s.branchId === branchId && s.closedAt !== null)
    .sort((a, b) => b.id - a.id)
    .slice(0, 15);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const val = Number.parseFloat(amt) || 0;
    if (modal === 'open') {
      openCashSession(val);
      onToast('Shift opened');
    } else if (modal === 'close' && sum.session) {
      const diff = round2(val - sum.expected);
      closeCashSession(sum.session.id, val);
      onToast(
        diff === 0
          ? 'Drawer balanced!'
          : diff > 0
            ? `Over by ${peso(diff)}`
            : `Short by ${peso(Math.abs(diff))}`,
      );
    } else if (modal === 'in' || modal === 'out') {
      if (val <= 0) return;
      addCashMovement({ type: modal, amount: val, note });
      onToast(modal === 'in' ? 'Cash in recorded' : 'Cash out recorded');
    }
    setAmt('');
    setNote('');
    setModal(null);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Cash Drawer</h1>
        </div>
      </header>

      <main className="page-body">
        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            {sum.session
              ? `Shift Open (${fmtDateTime(sum.session.openedAt)})`
              : 'No Open Shift (showing today)'}
          </div>
          <div className="list-sub">Expected Cash</div>
          <div style={{ fontSize: 30, fontWeight: 800, margin: '4px 0 12px' }}>
            {peso(sum.expected)}
          </div>
          <div className="kv-row"><span>Opening Cash</span><span>{peso(sum.openingCash)}</span></div>
          <div className="kv-row"><span>Cash Sales</span><span>{peso(sum.cashSales)}</span></div>
          <div className="kv-row"><span>Utang Payments</span><span>{peso(sum.cashUtangPayments)}</span></div>
          <div className="kv-row"><span>E-Services Net</span><span>{peso(sum.eserviceDelta)}</span></div>
          <div className="kv-row"><span>Expenses</span><span>{peso(-sum.expenses)}</span></div>
          <div className="kv-row"><span>Manual Cash In</span><span>{peso(sum.manualIn)}</span></div>
          <div className="kv-row"><span>Manual Cash Out</span><span>{peso(-sum.manualOut)}</span></div>

          <div className="row" style={{ flexWrap: 'wrap', marginTop: 12 }}>
            {!sum.session ? (
              <button
                className="btn btn-primary"
                onClick={() => {
                  setAmt('0');
                  setModal('open');
                }}
              >
                Open Shift
              </button>
            ) : (
              <>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setAmt(sum.expected.toFixed(2));
                    setModal('close');
                  }}
                >
                  Close Shift
                </button>
                {isOwner && (
                  <button
                    className="btn btn-danger"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete this open shift (opened ${fmtDateTime(sum.session!.openedAt)})?`,
                        )
                      ) {
                        deleteCashSession(sum.session!.id);
                        onToast('Shift deleted');
                      }
                    }}
                  >
                    <Trash2 size={16} /> Delete Shift
                  </button>
                )}
              </>
            )}
            <button
              className="btn btn-outline"
              onClick={() => {
                setAmt('');
                setNote('');
                setModal('in');
              }}
            >
              + Cash In
            </button>
            <button
              className="btn btn-outline"
              onClick={() => {
                setAmt('');
                setNote('');
                setModal('out');
              }}
            >
              - Cash Out
            </button>
          </div>
        </div>

        <div className="section-label">Manual Movements</div>
        {moves.length === 0 ? (
          <div className="card text-muted" style={{ fontSize: 13 }}>
            None yet.
          </div>
        ) : (
          <div>
            {moves.map((m) => (
              <div className="list-item" key={m.id}>
                <div className="list-main">
                  <div className="list-title">{m.type === 'in' ? 'Cash In' : 'Cash Out'}</div>
                  <div className="list-sub">
                    {fmtDateTime(m.createdAt)}
                    {m.note ? ` · ${m.note}` : ''}
                  </div>
                </div>
                <strong className={m.type === 'in' ? 'text-primary' : 'text-danger'}>
                  {peso(m.amount)}
                </strong>
                {isOwner && (
                  <button
                    type="button"
                    className="icon-btn icon-btn-dark"
                    aria-label="Delete cash movement"
                    onClick={() => {
                      const label = m.type === 'in' ? 'Cash In' : 'Cash Out';
                      if (window.confirm(`Delete this ${label} entry (${peso(m.amount)})?`)) {
                        deleteCashMovement(m.id);
                        onToast('Movement deleted');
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

        {closed.length > 0 && (
          <>
            <div className="section-label">Recent Closed Shifts</div>
            <div>
              {closed.map((s) => (
                <div className="list-item" key={s.id}>
                  <div className="list-main">
                    <div className="list-title">{fmtDateTime(s.openedAt)}</div>
                    <div className="list-sub">Opening: {peso(s.openingCash)}</div>
                  </div>
                  <strong>Counted: {peso(s.countedCash ?? 0)}</strong>
                  {isOwner && (
                    <button
                      type="button"
                      className="icon-btn icon-btn-dark"
                      aria-label="Delete closed shift"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete closed shift record from ${fmtDateTime(s.openedAt)}?`,
                          )
                        ) {
                          deleteCashSession(s.id);
                          onToast('Shift deleted');
                        }
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </main>

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <form className="modal-sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
            <div className="modal-header">
              <h2>
                {modal === 'open'
                  ? 'Open Shift'
                  : modal === 'close'
                    ? 'Close Shift'
                    : modal === 'in'
                      ? 'Manual Cash In'
                      : 'Manual Cash Out'}
              </h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setModal(null)}
              >
                <X size={20} />
              </button>
            </div>
            {modal === 'close' && (
              <p style={{ marginTop: 0 }}>Expected: {peso(sum.expected)}</p>
            )}
            <div className="field">
              <label>{modal === 'close' ? 'Counted Cash (₱)' : 'Amount (₱)'}</label>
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
            {(modal === 'in' || modal === 'out') && (
              <div className="field">
                <label>Note</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} />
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
