import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DailyBarChart } from '../components/DailyBarChart';
import { useStore } from '../store/StoreContext';
import { dayKey, fmtCount, fmtQty, peso } from '../utils/format';

type RangeKey = 'today' | 'week' | 'month' | 'custom';

export function ReportsScreen({ onBack }: { onBack: () => void }) {
  const { isOwner, getReport, getGCashSummary, stockSummary } = useStore();
  const today = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }, []);

  const [range, setRange] = useState<RangeKey>('today');
  const [customFrom, setCustomFrom] = useState(dayKey(today));
  const [customTo, setCustomTo] = useState(dayKey(today));

  const { fromIso, toIso } = useMemo(() => {
    if (range === 'today') {
      return {
        fromIso: today.toISOString(),
        toIso: new Date(today.getTime() + 86400000).toISOString(),
      };
    }
    if (range === 'week') {
      const dow = (today.getDay() + 6) % 7; // Monday = 0
      const mon = new Date(today.getTime() - dow * 86400000);
      return {
        fromIso: mon.toISOString(),
        toIso: new Date(mon.getTime() + 7 * 86400000).toISOString(),
      };
    }
    if (range === 'month') {
      return {
        fromIso: new Date(today.getFullYear(), today.getMonth(), 1).toISOString(),
        toIso: new Date(today.getFullYear(), today.getMonth() + 1, 1).toISOString(),
      };
    }
    const f = new Date(`${customFrom}T00:00:00`);
    const t = new Date(`${customTo}T00:00:00`);
    return {
      fromIso: f.toISOString(),
      toIso: new Date(t.getTime() + 86400000).toISOString(),
    };
  }, [range, today, customFrom, customTo]);

  if (!isOwner) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <ArrowLeft size={22} />
          </button>
          <div className="topbar-title">
            <h1>Reports</h1>
          </div>
        </header>
        <div className="empty-state">Owner access required.</div>
      </div>
    );
  }

  const d = getReport(fromIso, toIso);
  const g = getGCashSummary(fromIso, toIso);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Sales &amp; Profit Reports</h1>
        </div>
      </header>

      <main className="page-body">
        <div className="chip-row">
          {(
            [
              ['today', 'Today'],
              ['week', 'This Week'],
              ['month', 'This Month'],
              ['custom', 'Custom'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              className={`chip${range === k ? ' active' : ''}`}
              onClick={() => setRange(k)}
            >
              {label}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="field-row" style={{ marginBottom: 10 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>From</label>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>To</label>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
            </div>
          </div>
        )}

        <div className="kpi-grid" style={{ marginBottom: 10 }}>
          <div className="kpi-card">
            <div className="kpi-label">Revenue</div>
            <div className="kpi-val text-primary">{peso(d.revenue)}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Gross Profit</div>
            <div className="kpi-val" style={{ color: '#00796b' }}>{peso(d.grossProfit)}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Expenses</div>
            <div className="kpi-val text-danger">{peso(d.expenses)}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Net Profit</div>
            <div className={`kpi-val${d.netProfit >= 0 ? ' text-primary' : ' text-danger'}`}>
              {peso(d.netProfit)}
            </div>
          </div>
        </div>

        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Summary ({d.saleCount} sales)</div>
          <div className="kv-row"><span>Cost of Goods (COGS)</span><span>{peso(d.cogs)}</span></div>
          <div className="kv-row"><span>E-Service Fees</span><span>{peso(d.eserviceFees)}</span></div>
          <div className="kv-row"><span>Utang Charged</span><span>{peso(d.utangCharged)}</span></div>
          <div className="kv-row"><span>Utang Collected</span><span>{peso(d.utangCollected)}</span></div>
          <div style={{ borderTop: '1px solid var(--border)', margin: '6px 0' }} />
          <div className="kv-row"><span>Cash Sales</span><span>{peso(d.byPayment.cash ?? 0)}</span></div>
          <div className="kv-row"><span>GCash Sales</span><span>{peso(d.byPayment.gcash ?? 0)}</span></div>
          <div className="kv-row"><span>Utang Sales</span><span>{peso(d.byPayment.utang ?? 0)}</span></div>
        </div>

        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: 6 }}>GCash Summary</div>
          <div className="kv-row">
            <span>GCash Purchases (POS · {g.posSalesCount})</span>
            <span className="text-primary">+{peso(g.posSalesTotal)}</span>
          </div>
          <div className="kv-row">
            <span>GCash Cash-Out · Wallet In ({g.cashOutCount})</span>
            <span className="text-primary">+{peso(g.cashOutTotal)}</span>
          </div>
          <div className="kv-row">
            <span>GCash Cash-In · Wallet Out ({g.cashInCount})</span>
            <span className="text-danger">-{peso(g.cashInTotal)}</span>
          </div>
          <div className="kv-row">
            <span>GCash Fees Earned</span>
            <span>{peso(g.gcashFees)}</span>
          </div>
          <div style={{ borderTop: '1px solid var(--border)', margin: '6px 0' }} />
          <div className="kv-row">
            <span>Total Received in GCash</span>
            <span>{peso(g.gcashReceived)}</span>
          </div>
          <div className="kv-row" style={{ fontWeight: 800 }}>
            <span>Net GCash Wallet</span>
            <span className={g.gcashNet >= 0 ? 'text-primary' : 'text-danger'}>
              {g.gcashNet >= 0 ? '+' : ''}
              {peso(g.gcashNet)}
            </span>
          </div>
        </div>

        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Store Stock Summary</div>
          <div className="kv-row">
            <span>Total Stock Units</span>
            <strong>{fmtCount(stockSummary.totalUnits)} units</strong>
          </div>
          <div className="kv-row">
            <span>Active Products</span>
            <span>
              {fmtCount(stockSummary.productCount)} ({fmtCount(stockSummary.inStockCount)} in stock ·{' '}
              {fmtCount(stockSummary.outOfStockCount)} out)
            </span>
          </div>
          <div style={{ borderTop: '1px solid var(--border)', margin: '6px 0' }} />
          <div className="kv-row">
            <span>Inventory Cost (Capital)</span>
            <span>{peso(stockSummary.costValue)}</span>
          </div>
          <div className="kv-row">
            <span>Inventory Retail Value</span>
            <span>{peso(stockSummary.retailValue)}</span>
          </div>
          <div className="kv-row" style={{ fontWeight: 700 }}>
            <span>Potential Gross Profit</span>
            <span className="text-primary">{peso(stockSummary.potentialProfit)}</span>
          </div>
        </div>

        {d.dailyRevenue.length > 0 && (
          <div className="card">
            <div style={{ fontWeight: 700, marginBottom: 8 }}>Daily Revenue</div>
            <DailyBarChart data={d.dailyRevenue} />
          </div>
        )}

        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Top 10 Products</div>
          {d.topProducts.length === 0 ? (
            <div className="text-muted" style={{ fontSize: 13 }}>
              No sales in this period.
            </div>
          ) : (
            d.topProducts.map((p) => (
              <div className="kv-row" key={p.name}>
                <span>
                  {p.name} ({fmtQty(p.qty)})
                </span>
                <strong>{peso(p.revenue)}</strong>
              </div>
            ))
          )}
        </div>

        {Object.keys(d.expenseBreakdown).length > 0 && (
          <div className="card">
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Expense Breakdown</div>
            {Object.entries(d.expenseBreakdown).map(([k, v]) => (
              <div className="kv-row" key={k}>
                <span>{k}</span>
                <strong>{peso(v)}</strong>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
