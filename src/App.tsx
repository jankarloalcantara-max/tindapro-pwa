import { useCallback, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { AlertsScreen } from './screens/AlertsScreen';
import { CashDrawerScreen } from './screens/CashDrawerScreen';
import { EServicesScreen } from './screens/EServicesScreen';
import { ExpensesScreen } from './screens/ExpensesScreen';
import { HomeScreen, ScreenName } from './screens/HomeScreen';
import { LockScreen } from './screens/LockScreen';
import { MarketListScreen } from './screens/MarketListScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { PosScreen } from './screens/PosScreen';
import { ProductsScreen } from './screens/ProductsScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { SalesHistoryScreen } from './screens/SalesHistoryScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { UtangScreen } from './screens/UtangScreen';
import { useStore } from './store/StoreContext';

export function App() {
  const { ready, needsOnboarding, locked, currentUser } = useStore();
  const [screen, setScreen] = useState<ScreenName>('home');
  const [toast, setToast] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  if (!ready) {
    return (
      <div className="app-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <p className="text-muted">Loading TindaPro...</p>
      </div>
    );
  }

  let view: React.ReactNode;
  if (needsOnboarding) {
    view = <OnboardingScreen />;
  } else if (locked || !currentUser) {
    view = <LockScreen />;
  } else {
    const goHome = () => setScreen('home');
    switch (screen) {
      case 'pos':
        view = <PosScreen onBack={goHome} onToast={showToast} />;
        break;
      case 'products':
        view = <ProductsScreen onBack={goHome} onToast={showToast} />;
        break;
      case 'utang':
        view = <UtangScreen onBack={goHome} onToast={showToast} />;
        break;
      case 'eservices':
        view = <EServicesScreen onBack={goHome} onToast={showToast} />;
        break;
      case 'expenses':
        view = <ExpensesScreen onBack={goHome} onToast={showToast} />;
        break;
      case 'drawer':
        view = <CashDrawerScreen onBack={goHome} onToast={showToast} />;
        break;
      case 'sales':
        view = <SalesHistoryScreen onBack={goHome} onToast={showToast} />;
        break;
      case 'reports':
        view = <ReportsScreen onBack={goHome} />;
        break;
      case 'alerts':
        view = <AlertsScreen onBack={goHome} />;
        break;
      case 'market':
        view = <MarketListScreen onBack={goHome} onToast={showToast} />;
        break;
      case 'settings':
        view = <SettingsScreen onBack={goHome} onToast={showToast} />;
        break;
      default:
        view = <HomeScreen onNavigate={setScreen} />;
    }
  }

  const showBottomNav = !needsOnboarding && !locked && Boolean(currentUser) && screen !== 'pos';

  return (
    <>
      <div className={showBottomNav ? 'has-bottom-nav' : undefined}>{view}</div>
      {showBottomNav && (
        <BottomNav
          active={screen}
          isOwner={currentUser?.role === 'owner'}
          onNavigate={setScreen}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
