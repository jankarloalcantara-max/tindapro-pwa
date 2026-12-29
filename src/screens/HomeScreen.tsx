import {
  BarChart3,
  Bell,
  BookOpen,
  ChevronRight,
  Download,
  Lock,
  Package,
  Receipt,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Smartphone,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { dayKey, fmtCount, peso } from '../utils/format';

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
    todayGCash,
    gcashWallet,
    totalUtangOutstanding,
    stockSummary,
    drawerSummary,
    alerts,
    marketList,
    backupReminder,
    exportBackupJson,
    logout,
  } = useStore();

  async function quickBackup() {
    try {
      const json = exportBackupJson();
      const filename = `tindapro_backup_${dayKey(new Date())}.json`;
      const file = new File([json], filename, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: 'TindaPro Backup' });
        return;
      }
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // User cancelled share sheet
    }
  }

  const tiles: Array<{
    id: ScreenName;
    label: string;
    icon: React.ReactNode;
    tint: string;
    bg: string;
    badge?: number;
  }> = [
    { id: 'eservices', label: 'E-Services', icon: <Smartphone size={21} />, tint: '#1565c0', bg: '#e3f2fd' },
    { id: 'market', label: 'Market', icon: <ShoppingBasket size={21} />, tint: '#ef6c00', bg: '#fff3e0' },
    { id: 'drawer', label: 'Drawer', icon: <Wallet size={21} />, tint: '#283593', bg: '#e8eaf6' },
    { id: 'expenses', label: 'Expenses', icon: <TrendingDown size={21} />, tint: '#c62828', bg: '#fdecea' },
    { id: 'sales', label: 'Sales Log', icon: <Receipt size={21} />, tint: '#00695c', bg: '#e0f2f1' },
    {
      id: 'alerts',
      label: 'Alerts',
      icon: <Bell size={21} />,
      tint: '#ad1457',
      bg: '#fce4ec',
      badge: alerts.totalCount,
    },
  ];
  if (isOwner) {
    tiles.push({
      id: 'reports',
      label: 'Summary',
      icon: <BarChart3 size={21} />,
      tint: '#6a1b9a',
      bg: '#f3e5f5',
    });
    tiles.push({
      id: 'settings',
      label: 'Settings',
      icon: <Settings size={21} />,
      tint: '#37474f',
      bg: '#eceff1',
    });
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
        {isOwner && backupReminder.show && (
          <div className="card-backup">
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Weekly Backup Reminder</div>
              <div style={{ fontSize: 12, opacity: 0.85 }}>
                {backupReminder.daysAgo === null
                  ? 'No backup exported yet. Keep a safe copy!'
                  : `Last backup was ${backupReminder.daysAgo} days ago.`}
              </div>
            </div>
            <button
              className="btn btn-primary"
              style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
              onClick={quickBackup}
            >
              <Download size={14} /> Back up
            </button>
          </div>
        )}

        {alerts.totalCount > 0 && (
          <button className="card-alert" onClick={() => onNavigate('alerts')}>
            <Bell size={18} />
            <span style={{ flex: 1 }}>{alerts.summaryText}</span>
          </button>
        )}

        <section className="hero-card" aria-label="Today's summary">
          <div className="hero-top">
            <div>
              <div className="hero-eyebrow">Today&apos;s Sales</div>
              <div className="hero-amount tabular">{peso(todayStats.revenue)}</div>
            </div>
            <span className="hero-pill tabular">{todayStats.count} sales</span>
          </div>
          <div className="hero-stats">
            {isOwner ? (
              <div className="hero-stat">
                <span className="hero-stat-label">Today&apos;s Profit</span>
                <span className="hero-stat-val tabular">{peso(todayStats.profit)}</span>
              </div>
            ) : (
              <button
                type="button"
                className="hero-stat"
                onClick={() => onNavigate('market')}
              >
                <span className="hero-stat-label">Market List</span>
                <span className="hero-stat-val tabular">{marketList.length} items</span>
              </button>
            )}
            <button
              type="button"
              className="hero-stat"
              onClick={() => onNavigate('drawer')}
            >
              <span className="hero-stat-label">Drawer Expected</span>
              <span className="hero-stat-val tabular">{peso(drawerSummary.expected)}</span>
            </button>
          </div>
        </section>

        <div className="kpi-grid">
          <button
            type="button"
            className="kpi-card kpi-tap"
            onClick={() => onNavigate('utang')}
          >
            <div className="kpi-label">
              <span className="kpi-icon" style={{ background: '#fbe9e7', color: '#d84315' }}>
                <BookOpen size={14} />
              </span>
              Utang Balance
            </div>
            <div className="kpi-val tabular" style={{ color: '#d84315' }}>
              {peso(totalUtangOutstanding)}
            </div>
            <div className="kpi-sub">Tap to view ledger</div>
          </button>

          <button
            type="button"
            className="kpi-card kpi-tap"
            onClick={() => onNavigate('products')}
          >
            <div className="kpi-label">
              <span className="kpi-icon" style={{ background: '#e8f5e9', color: '#2e7d32' }}>
                <Package size={14} />
              </span>
              Total Stock
            </div>
            <div className="kpi-val text-primary tabular">
              {fmtCount(stockSummary.totalUnits)} units
            </div>
            <div className="kpi-sub">
              {fmtCount(stockSummary.productCount)} items
              {stockSummary.outOfStockCount > 0 ? (
                <span className="text-danger"> · {stockSummary.outOfStockCount} out</span>
              ) : null}
            </div>
          </button>
        </div>

        {isOwner && (
          <button
            type="button"
            className="stock-card"
            onClick={() => onNavigate('products')}
          >
            <div className="stock-card-head">
              <span>Store Stock Value</span>
              <span className="stock-card-link">
                Inventory <ChevronRight size={15} />
              </span>
            </div>
            <div className="stock-card-grid">
              <div>
                <div className="stock-card-label">Capital (Cost)</div>
                <div className="stock-card-val tabular">{peso(stockSummary.costValue)}</div>
              </div>
              <div>
                <div className="stock-card-label">Retail Value</div>
                <div className="stock-card-val text-primary tabular">
                  {peso(stockSummary.retailValue)}
                </div>
              </div>
            </div>
          </button>
        )}

        <button
          type="button"
          className="stock-card"
          onClick={() => onNavigate('eservices')}
        >
          <div className="stock-card-head">
            <span>GCash Summary (Today)</span>
            <span className="stock-card-link">
              E-Services <ChevronRight size={15} />
            </span>
          </div>
          <div className="stock-card-grid">
            <div>
              <div className="stock-card-label">
                {gcashWallet.configured ? 'Expected Balance' : 'POS + Cash-Out'}
              </div>
              <div className="stock-card-val tabular">
                {peso(gcashWallet.configured ? gcashWallet.expectedBalance : todayGCash.gcashReceived)}
              </div>
            </div>
            <div>
              <div className="stock-card-label">Today Net</div>
              <div
                className={`stock-card-val tabular ${todayGCash.gcashNet >= 0 ? 'text-primary' : 'text-danger'}`}
              >
                {todayGCash.gcashNet >= 0 ? '+' : ''}
                {peso(todayGCash.gcashNet)}
              </div>
            </div>
          </div>
        </button>

        <button className="btn btn-primary btn-sell" onClick={() => onNavigate('pos')}>
          <ShoppingCart size={22} />
          Start Selling
        </button>

        <div className="section-label" style={{ marginTop: 4 }}>
          Quick Tools
        </div>
        <div className="nav-grid">
          {tiles.map((t) => (
            <button key={t.id} className="nav-tile" onClick={() => onNavigate(t.id)}>
              {t.badge && t.badge > 0 ? <span className="badge">{t.badge}</span> : null}
              <span className="nav-icon" style={{ background: t.bg, color: t.tint }}>
                {t.icon}
              </span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
