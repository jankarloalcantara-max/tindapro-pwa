import { Delete, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../store/StoreContext';

export function LockScreen() {
  const { state, currentUser, loginWithPin } = useStore();
  const activeUsers = state.users.filter((u) => u.active);
  const [selectedId, setSelectedId] = useState<number>(
    currentUser && activeUsers.some((u) => u.id === currentUser.id)
      ? currentUser.id
      : (activeUsers[0]?.id ?? 0),
  );
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeUsers.some((u) => u.id === selectedId) && activeUsers[0]) {
      setSelectedId(activeUsers[0].id);
    }
  }, [activeUsers, selectedId]);

  function tap(digit: string) {
    if (pin.length >= 6) return;
    setPin((p) => p + digit);
    setError('');
  }

  function unlock() {
    const user = activeUsers.find((u) => u.id === selectedId);
    if (!user || pin.length < 4) return;
    const ok = loginWithPin(user, pin);
    if (!ok) {
      setPin('');
      setError('Wrong PIN');
    }
  }

  return (
    <div className="app-shell" style={{ justifyContent: 'center', padding: 20 }}>
      <div className="card" style={{ padding: 22, maxWidth: 380, margin: '0 auto', width: '100%' }}>
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <Store size={48} color="#2e7d32" />
          <h1 style={{ margin: '6px 0 0', fontSize: 22 }}>{state.settings.storeName}</h1>
        </div>

        <div className="field">
          <label>Account</label>
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(Number(e.target.value));
              setPin('');
              setError('');
            }}
          >
            {activeUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.role})
              </option>
            ))}
          </select>
        </div>

        <div className="pin-dots">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`pin-dot${i < pin.length ? ' filled' : ''}`} />
          ))}
        </div>

        <div style={{ height: 20, textAlign: 'center', fontSize: 13 }} className="text-danger">
          {error}
        </div>

        <div className="pin-pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} className="pin-key" onClick={() => tap(d)}>
              {d}
            </button>
          ))}
          <button className="pin-key" style={{ fontSize: 14 }} onClick={() => setPin('')}>
            CLR
          </button>
          <button className="pin-key" onClick={() => tap('0')}>
            0
          </button>
          <button
            className="pin-key"
            onClick={() => {
              setPin((p) => p.slice(0, -1));
              setError('');
            }}
            aria-label="Backspace"
          >
            <Delete size={22} style={{ margin: '0 auto', display: 'block' }} />
          </button>
        </div>

        <button
          className="btn btn-primary btn-block"
          style={{ marginTop: 14 }}
          disabled={pin.length < 4}
          onClick={unlock}
        >
          Unlock
        </button>
      </div>
    </div>
  );
}
