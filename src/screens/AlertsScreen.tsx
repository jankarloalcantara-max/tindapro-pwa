import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Package } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { fmtQty, peso } from '../utils/format';

export function AlertsScreen({ onBack }: { onBack: () => void }) {
  const { alerts } = useStore();

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Store Alerts</h1>
        </div>
      </header>

      <main className="page-body">
        {alerts.totalCount === 0 ? (
          <div className="empty-state">
            <CheckCircle2 size={48} color="#2e7d32" />
            <p>All clear! No alerts right now.</p>
          </div>
        ) : (
          <>
            {alerts.lowStock.length > 0 && (
              <>
                <div className="section-label">Low Stock ({alerts.lowStock.length})</div>
                {alerts.lowStock.map((p) => (
                  <div className="list-item" key={p.id}>
                    <Package size={20} color="#c62828" />
                    <div className="list-main">
                      <div className="list-title">{p.name}</div>
                      <div className="list-sub">
                        Stock: {fmtQty(p.stock)} {p.unit} (reorder at {fmtQty(p.reorderLevel)})
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}

            {alerts.expiring.length > 0 && (
              <>
                <div className="section-label">Expiring / Expired ({alerts.expiring.length})</div>
                {alerts.expiring.map((p) => (
                  <div className="list-item" key={p.id}>
                    <CalendarClock size={20} color="#ef6c00" />
                    <div className="list-main">
                      <div className="list-title">{p.name}</div>
                      <div className="list-sub">
                        Expiry: {p.expiryDate} · Stock: {fmtQty(p.stock)} {p.unit}
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}

            {alerts.overdueUtang.length > 0 && (
              <>
                <div className="section-label">Overdue Utang ({alerts.overdueUtang.length})</div>
                {alerts.overdueUtang.map(({ customer, balance }) => (
                  <div className="list-item" key={customer.id}>
                    <AlertTriangle size={20} color="#c62828" />
                    <div className="list-main">
                      <div className="list-title">{customer.name}</div>
                      <div className="list-sub">{customer.phone || 'No phone'}</div>
                    </div>
                    <strong className="text-danger">{peso(balance)}</strong>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
