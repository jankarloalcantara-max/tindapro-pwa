import { BarChart3, BookOpen, Home, Package, Receipt, ShoppingCart } from 'lucide-react';
import { ScreenName } from '../screens/HomeScreen';

interface Props {
  active: ScreenName;
  isOwner: boolean;
  onNavigate: (s: ScreenName) => void;
}

export function BottomNav({ active, isOwner, onNavigate }: Props) {
  const lastTab: { id: ScreenName; label: string; icon: React.ReactNode } = isOwner
    ? { id: 'reports', label: 'Summary', icon: <BarChart3 size={20} /> }
    : { id: 'sales', label: 'Sales', icon: <Receipt size={20} /> };

  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <button
        type="button"
        className={`bottom-nav-item${active === 'home' ? ' active' : ''}`}
        aria-current={active === 'home' ? 'page' : undefined}
        onClick={() => onNavigate('home')}
      >
        <Home size={20} />
        <span>Home</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-item${active === 'products' ? ' active' : ''}`}
        aria-current={active === 'products' ? 'page' : undefined}
        onClick={() => onNavigate('products')}
      >
        <Package size={20} />
        <span>Products</span>
      </button>

      <button
        type="button"
        className="bottom-nav-item bottom-nav-sell-wrap"
        onClick={() => onNavigate('pos')}
        aria-label="Sell"
      >
        <span className="bottom-nav-sell">
          <ShoppingCart size={22} />
        </span>
        <span>Sell</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-item${active === 'utang' ? ' active' : ''}`}
        aria-current={active === 'utang' ? 'page' : undefined}
        onClick={() => onNavigate('utang')}
      >
        <BookOpen size={20} />
        <span>Utang</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-item${active === lastTab.id ? ' active' : ''}`}
        aria-current={active === lastTab.id ? 'page' : undefined}
        onClick={() => onNavigate(lastTab.id)}
      >
        {lastTab.icon}
        <span>{lastTab.label}</span>
      </button>
    </nav>
  );
}
