import {
  BarChart3,
  Bell,
  BookOpen,
  Download,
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
import { dayKey, peso } from '../utils/format';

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
    { id: 'products', label: 'Products', icon: <Package size={22} />, tint: '#2e7d32', bg: '#e8f5e9' },
    { id: 'utang', label: 'Utang', icon: <BookOpen size={22} />, tint: '#d84315', bg: '#fbe9e7' },
    { id: 'eservices', label: 'E-Services', icon: <Smartphone size={22} />, tint: '#1565c0', bg: '#e3f2fd' },
    { id: 'market', label: 'Market List', icon: <ShoppingBasket size={22} />, tint: '#ef6c00', bg: '#fff3e0' },
    { id: 'drawer', label: 'Drawer', icon: <Wallet size={22} />, tint: '#283593', bg: '#e8eaf6' },
    { id: 'expenses', label: 'Expenses', icon: <TrendingDown size={22} />, tint: '#c62828', bg: '#fdecea' },
    { id: 'sales', label: 'Sales Log', icon: <Receipt size={22} />, tint: '#00695c', bg: '#e0f2f1' },
    {
      id: 'alerts',
      label: 'Alerts',
      icon: <Bell size={22} />,
      tint: '#ad1457',
      bg: '#fce4ec',
      badge: alerts.totalCount,
    },
  ];
  if (isOwner) {
    tiles.push({
      id: 'reports',
      label: 'Reports',
      icon: <BarChart3 size={22} />,
      tint: '#6a1b9a',
      bg: '#f3e5f5',
    });
    tiles.push({
      id: 'settings',
      label: 'Settings',
      icon: <Settings size={22} />,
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

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">
              <span className="kpi-icon" style={{ background: '#e8f5e9', color: '#2e7d32' }}>
                <TrendingUp size={14} />
              </span>
              Today&apos;s Sales
            </div>
            <div className="kpi-val text-primary tabular">{peso(todayStats.revenue)}</div>
          </div>

          {isOwner ? (
            <div className="kpi-card">
              <div className="kpi-label">
                <span className="kpi-icon" style={{ background: '#e0f2f1', color: '#00796b' }}>
                  <PiggyBank size={14} />
                </span>
                Today&apos;s Profit
              </div>
              <div className="kpi-val tabular" style={{ color: '#00796b' }}>
                {peso(todayStats.profit)}
              </div>
            </div>
          ) : (
            <div className="kpi-card">
              <div className="kpi-label">
                <span className="kpi-icon" style={{ background: '#fff3e0', color: '#ef6c00' }}>
                  <ShoppingBasket size={14} />
                </span>
                Market List
              </div>
              <div className="kpi-val text-warn tabular">{marketList.length} items</div>
            </div>
          )}

          <div className="kpi-card">
            <div className="kpi-label">
              <span className="kpi-icon" style={{ background: '#fbe9e7', color: '#d84315' }}>
                <BookOpen size={14} />
              </span>
              Utang Balance
            </div>
            <div className="kpi-val tabular" style={{ color: '#d84315' }}>
              {peso(totalUtangOutstanding)}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">
              <span className="kpi-icon" style={{ background: '#e8eaf6', color: '#3949ab' }}>
                <Wallet size={14} />
              </span>
              Drawer Expected
            </div>
            <div className="kpi-val tabular" style={{ color: '#3949ab' }}>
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
