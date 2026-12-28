import {
  BarChart3,
  Bell,
  BookOpen,
  Lock,
  Package,
  PiggyBank,
  Receipt,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Smartphone,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { peso } from '../utils/format';

export type ScreenName =
  | 'home'
  | 'pos'
  | 'products'
  | 'utang'
  | 'eservices'
  | 'expenses'
  | 'drawer'
  | 'sales'
  | 'reports'
  | 'alerts'
  | 'market'
  | 'settings';

export function HomeScreen({ onNavigate }: { onNavigate: (s: ScreenName) => void }) {
  const {
    state,
    activeBranch,
    currentUser,
    isOwner,
    todayStats,
    totalUtangOutstanding,
    drawerSummary,
    alerts,
    marketList,
    logout,
  } = useStore();

  const tiles: Array<{ id: ScreenName; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'products', label: 'Products', icon: <Package size={26} /> },
    { id: 'utang', label: 'Utang', icon: <BookOpen size={26} /> },
    { id: 'eservices', label: 'E-Services', icon: <Smartphone size={26} /> },
    { id: 'market', label: 'Market List', icon: <ShoppingBasket size={26} /> },
    { id: 'drawer', label: 'Drawer', icon: <Wallet size={26} /> },
    { id: 'expenses', label: 'Expenses', icon: <TrendingDown size={26} /> },
    { id: 'sales', label: 'Sales Log', icon: <Receipt size={26} /> },
    { id: 'alerts', label: 'Alerts', icon: <Bell size={26} />, badge: alerts.totalCount },
  ];
  if (isOwner) {
    tiles.push({ id: 'reports', label: 'Reports', icon: <BarChart3 size={26} /> });
    tiles.push({ id: 'settings', label: 'Settings', icon: <Settings size={26} /> });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-title">
          <h1>{state.settings.storeName}</h1>
          <p>
            {activeBranch?.name ?? ''} · {currentUser?.name ?? ''} ({currentUser?.role})
          </p>
        </div>
        <button className="icon-btn" onClick={() => onNavigate('alerts')} aria-label="Alerts">
          <Bell size={22} />
          {alerts.totalCount > 0 && <span className="badge">{alerts.totalCount}</span>}
        </button>
        <button className="icon-btn" onClick={logout} aria-label="Lock">
          <Lock size={20} />
        </button>
      </header>

      <main className="page-body">
        {alerts.totalCount > 0 && (
          <button className="card-alert" onClick={() => onNavigate('alerts')}>
            <Bell size={20} />
            <span style={{ flex: 1 }}>{alerts.summaryText}</span>
          </button>
        )}

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">
              <TrendingUp size={15} color="#2e7d32" /> Today&apos;s Sales
            </div>
            <div className="kpi-val text-primary">{peso(todayStats.revenue)}</div>
          </div>

          {isOwner ? (
            <div className="kpi-card">
              <div className="kpi-label">
                <PiggyBank size={15} color="#00796b" /> Today&apos;s Profit
              </div>
              <div className="kpi-val" style={{ color: '#00796b' }}>
                {peso(todayStats.profit)}
              </div>
            </div>
          ) : (
            <div className="kpi-card">
              <div className="kpi-label">
                <ShoppingBasket size={15} color="#ef6c00" /> Market List
              </div>
              <div className="kpi-val text-warn">{marketList.length} items</div>
            </div>
          )}

          <div className="kpi-card">
            <div className="kpi-label">
              <BookOpen size={15} color="#d84315" /> Utang Balance
            </div>
            <div className="kpi-val" style={{ color: '#d84315' }}>
              {peso(totalUtangOutstanding)}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">
              <Wallet size={15} color="#3949ab" /> Drawer Expected
            </div>
            <div className="kpi-val" style={{ color: '#3949ab' }}>
              {peso(drawerSummary.expected)}
            </div>
          </div>
        </div>

        <button className="btn btn-primary btn-sell" onClick={() => onNavigate('pos')}>
          <ShoppingCart size={24} />
          SELL
        </button>

        <div className="nav-grid">
          {tiles.map((t) => (
            <button key={t.id} className="nav-tile" onClick={() => onNavigate(t.id)}>
              {t.badge && t.badge > 0 ? <span className="badge">{t.badge}</span> : null}
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
