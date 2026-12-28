import { Check, Store } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../store/StoreContext';

export function OnboardingScreen() {
  const { completeOnboarding } = useStore();
  const [storeName, setStoreName] = useState('My Sari-Sari Store');
  const [branchName, setBranchName] = useState('Main Branch');
  const [ownerName, setOwnerName] = useState('Owner');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!storeName.trim() || !branchName.trim() || !ownerName.trim()) {
      setError('Please fill out all store fields.');
      return;
    }
    if (!/^\d{4,6}$/.test(pin.trim())) {
      setError('PIN must be 4 to 6 digits.');
      return;
    }
    if (pin.trim() !== pin2.trim()) {
      setError('PINs do not match.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await completeOnboarding({ storeName, branchName, ownerName, pin });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="app-shell" style={{ justifyContent: 'center', padding: 20 }}>
      <form className="card" onSubmit={onSubmit} style={{ padding: 20 }}>
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <Store size={56} color="#2e7d32" />
          <h1 style={{ margin: '8px 0 4px', fontSize: 24 }}>Welcome to TindaPro</h1>
          <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>
            Offline sari-sari store POS. All data stays safely on your iPhone.
          </p>
        </div>

        <div className="field">
          <label>Store Name</label>
          <input value={storeName} onChange={(e) => setStoreName(e.target.value)} required />
        </div>
        <div className="field">
          <label>First Branch Name</label>
          <input value={branchName} onChange={(e) => setBranchName(e.target.value)} required />
        </div>
        <div className="field">
          <label>Owner Name</label>
          <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
        </div>
        <div className="field-row">
          <div className="field">
            <label>PIN (4–6 digits)</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              required
            />
          </div>
          <div className="field">
            <label>Confirm PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin2}
              onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              required
            />
          </div>
        </div>

        {error && (
          <p className="text-danger" style={{ fontSize: 13, margin: '0 0 12px' }}>
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
          <Check size={18} />
          {saving ? 'Setting up...' : 'Start Selling'}
        </button>
      </form>
    </div>
  );
}
