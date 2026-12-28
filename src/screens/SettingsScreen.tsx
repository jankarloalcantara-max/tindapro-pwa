import { ArrowLeft, Download, Edit2, Plus, Smartphone, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useStore } from '../store/StoreContext';
import { Branch, StaffUser, UserRole } from '../types';
import { dayKey, fmtDateTime } from '../utils/format';

export function SettingsScreen({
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
    updateSettings,
    addBranch,
    renameBranch,
    switchBranch,
    addUser,
    updateUser,
    exportBackupJson,
    restoreBackupJson,
  } = useStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [storeName, setStoreName] = useState(state.settings.storeName);
  const [warnDays, setWarnDays] = useState(String(state.settings.expiryWarnDays));

  const [branchModal, setBranchModal] = useState<Branch | 'new' | null>(null);
  const [bName, setBName] = useState('');
  const [bAddr, setBAddr] = useState('');

  const [userModal, setUserModal] = useState<StaffUser | 'new' | null>(null);
  const [uName, setUName] = useState('');
  const [uRole, setURole] = useState<UserRole>('cashier');
  const [uPin, setUPin] = useState('');
  const [uActive, setUActive] = useState(true);

  if (!isOwner) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <ArrowLeft size={22} />
          </button>
          <div className="topbar-title">
            <h1>Settings</h1>
          </div>
        </header>
        <div className="empty-state">Owner access required.</div>
      </div>
    );
  }

  async function handleExport() {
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
      onToast('Backup downloaded');
    } catch {
      onToast('Backup export cancelled or failed');
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !window.confirm(
        `Replace ALL current store data with "${file.name}"? This cannot be undone.`,
      )
    ) {
      return;
    }
    try {
      const text = await file.text();
      restoreBackupJson(text);
      onToast('Backup restored successfully');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid backup file');
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Settings &amp; Backup</h1>
        </div>
      </header>

      <main className="page-body">
        <div className="card">
          <div className="field">
            <label>Store Name</label>
            <div className="row">
              <input value={storeName} onChange={(e) => setStoreName(e.target.value)} />
              <button
                className="btn btn-tonal"
                onClick={() => {
                  if (!storeName.trim()) return;
                  updateSettings({ storeName: storeName.trim() });
                  onToast('Store name saved');
                }}
              >
                Save
              </button>
            </div>
          </div>
          <div className="field">
            <label>Expiry Warning Days</label>
            <div className="row">
              <input
                type="number"
                inputMode="numeric"
                value={warnDays}
                onChange={(e) => setWarnDays(e.target.value)}
              />
              <button
                className="btn btn-tonal"
                onClick={() => {
                  const d = Math.max(1, Math.min(90, Number.parseInt(warnDays, 10) || 7));
                  updateSettings({ expiryWarnDays: d });
                  onToast('Alert days saved');
                }}
              >
                Save
              </button>
            </div>
          </div>
          <label className="row" style={{ fontWeight: 600, marginBottom: 10 }}>
            <input
              type="checkbox"
              checked={state.settings.lockEnabled}
              onChange={(e) => updateSettings({ lockEnabled: e.target.checked })}
              style={{ width: 20, height: 20 }}
            />
            Require PIN lock on launch &amp; after 60s background
          </label>
          <label className="row" style={{ fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(state.settings.darkMode)}
              onChange={(e) => updateSettings({ darkMode: e.target.checked })}
              style={{ width: 20, height: 20 }}
            />
            Dark mode
          </label>
        </div>

        <div className="row-between">
          <div className="section-label">Branches</div>
          <button
            className="btn btn-tonal"
            style={{ minHeight: 36, padding: '6px 12px' }}
            onClick={() => {
              setBranchModal('new');
              setBName('');
              setBAddr('');
            }}
          >
            <Plus size={16} /> Add
          </button>
        </div>
        <div>
          {state.branches.map((b) => (
            <div className="list-item" key={b.id}>
              <button
                className="list-main"
                style={{ textAlign: 'left', padding: 0 }}
                onClick={() => {
                  switchBranch(b.id);
                  onToast(`Switched to ${b.name}`);
                }}
              >
                <div className="list-title">
                  {b.id === branchId ? '● ' : '○ '}
                  {b.name}
                </div>
                {b.address && <div className="list-sub">{b.address}</div>}
              </button>
              <button
                className="icon-btn icon-btn-dark"
                onClick={() => {
                  setBranchModal(b);
                  setBName(b.name);
                  setBAddr(b.address);
                }}
              >
                <Edit2 size={18} />
              </button>
            </div>
          ))}
        </div>

        <div className="row-between" style={{ marginTop: 8 }}>
          <div className="section-label">Staff Accounts</div>
          <button
            className="btn btn-tonal"
            style={{ minHeight: 36, padding: '6px 12px' }}
            onClick={() => {
              setUserModal('new');
              setUName('');
              setURole('cashier');
              setUPin('');
              setUActive(true);
            }}
          >
            <Plus size={16} /> Add
          </button>
        </div>
        <div>
          {state.users.map((u) => (
            <div className="list-item" key={u.id}>
              <div className="list-main">
                <div className="list-title">{u.name}</div>
                <div className="list-sub">
                  {u.role.toUpperCase()}
                  {u.active ? '' : ' · Inactive'}
                </div>
              </div>
              <button
                className="icon-btn icon-btn-dark"
                onClick={() => {
                  setUserModal(u);
                  setUName(u.name);
                  setURole(u.role);
                  setUPin('');
                  setUActive(u.active);
                }}
              >
                <Edit2 size={18} />
              </button>
            </div>
          ))}
        </div>

        <div className="section-label">Backup &amp; Restore (Offline)</div>
        <div className="card">
          <div className="row">
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleExport}>
              <Download size={18} /> Export JSON
            </button>
            <button
              className="btn btn-outline"
              style={{ flex: 1 }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={18} /> Restore JSON
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
          <p className="list-sub" style={{ marginBottom: 0, marginTop: 8 }}>
            Last backup:{' '}
            <strong>
              {state.settings.lastBackupAt
                ? fmtDateTime(state.settings.lastBackupAt)
                : 'Never'}
            </strong>
            . Save backups to iCloud Drive, Files, or Google Drive.
          </p>
        </div>

        <div className="card">
          <div className="row" style={{ fontWeight: 700, marginBottom: 6 }}>
            <Smartphone size={18} color="#2e7d32" /> Install on iPhone
          </div>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55 }}>
            <li>Open this app URL in <strong>Safari</strong> (not Chrome).</li>
            <li>Tap the <strong>Share</strong> button (square with arrow up).</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</li>
            <li>Optional (iOS 18+): long-press the icon → <strong>Require Face ID</strong>.</li>
          </ol>
        </div>
      </main>

      {branchModal && (
        <div className="modal-backdrop" onClick={() => setBranchModal(null)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!bName.trim()) return;
              if (branchModal === 'new') addBranch(bName, bAddr);
              else renameBranch(branchModal.id, bName, bAddr);
              setBranchModal(null);
            }}
          >
            <div className="modal-header">
              <h2>{branchModal === 'new' ? 'Add Branch' : 'Edit Branch'}</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setBranchModal(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field">
              <label>Branch Name</label>
              <input value={bName} onChange={(e) => setBName(e.target.value)} required autoFocus />
            </div>
            <div className="field">
              <label>Address (optional)</label>
              <input value={bAddr} onChange={(e) => setBAddr(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Save Branch
            </button>
          </form>
        </div>
      )}

      {userModal && (
        <div className="modal-backdrop" onClick={() => setUserModal(null)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!uName.trim()) return;
              const cleanPin = uPin.trim();
              if (userModal === 'new') {
                if (!/^\d{4,6}$/.test(cleanPin)) {
                  onToast('PIN must be 4 to 6 digits');
                  return;
                }
                addUser({ name: uName, role: uRole, pin: cleanPin });
              } else {
                if (cleanPin && !/^\d{4,6}$/.test(cleanPin)) {
                  onToast('PIN must be 4 to 6 digits');
                  return;
                }
                updateUser({
                  id: userModal.id,
                  name: uName,
                  role: uRole,
                  active: uActive,
                  newPin: cleanPin || undefined,
                });
              }
              setUserModal(null);
            }}
          >
            <div className="modal-header">
              <h2>{userModal === 'new' ? 'Add Staff' : 'Edit Staff'}</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setUserModal(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field">
              <label>Name</label>
              <input value={uName} onChange={(e) => setUName(e.target.value)} required autoFocus />
            </div>
            <div className="field">
              <label>Role</label>
              <select value={uRole} onChange={(e) => setURole(e.target.value as UserRole)}>
                <option value="cashier">Cashier</option>
                <option value="owner">Owner</option>
              </select>
            </div>
            <div className="field">
              <label>{userModal === 'new' ? 'PIN (4–6 digits)' : 'New PIN (optional)'}</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={uPin}
                onChange={(e) => setUPin(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            {userModal !== 'new' && (
              <label className="row" style={{ marginBottom: 12, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={uActive}
                  onChange={(e) => setUActive(e.target.checked)}
                  style={{ width: 20, height: 20 }}
                />
                Active
              </label>
            )}
            <button type="submit" className="btn btn-primary btn-block">
              Save Staff
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
