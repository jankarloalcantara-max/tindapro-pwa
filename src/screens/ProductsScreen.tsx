import { ArrowLeft, Camera, Image as ImageIcon, Package, PackagePlus, Plus, ScanLine, Trash2, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { BulkRestockModal } from '../components/BulkRestockModal';
import { useStore } from '../store/StoreContext';
import { Product, StockMoveReason, WholesaleTier } from '../types';
import { dayKey, fmtDateTime, fmtQty, peso } from '../utils/format';
import { compressProductImage } from '../utils/image';

export function ProductsScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const {
    state,
    branchProducts,
    isOwner,
    saveProduct,
    deleteProduct,
    adjustStock,
    deleteStockMove,
    addCategory,
  } = useStore();
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'out' | 'expiring' | number>('all');
  const [showBulkRestock, setShowBulkRestock] = useState(false);
  const [scannerTarget, setScannerTarget] = useState<'filter' | 'form' | null>(null);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [stockProd, setStockProd] = useState<Product | null>(null);

  // Product form fields
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [unit, setUnit] = useState('pc');
  const [cost, setCost] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('0');
  const [reorder, setReorder] = useState('0');
  const [expiry, setExpiry] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [active, setActive] = useState(true);
  const [tiers, setTiers] = useState<WholesaleTier[]>([]);
  const [newTierQty, setNewTierQty] = useState('');
  const [newTierPrice, setNewTierPrice] = useState('');
  const [newCatName, setNewCatName] = useState('');

  // Stock move dialog
  const [moveReason, setMoveReason] = useState<Extract<StockMoveReason, 'restock' | 'adjust' | 'loss'>>('restock');
  const [moveQty, setMoveQty] = useState('');
  const [moveCost, setMoveCost] = useState('');
  const [moveNote, setMoveNote] = useState('');

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c.name])),
    [state.categories],
  );

  const warnUntilKey = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return dayKey(new Date(today.getTime() + state.settings.expiryWarnDays * 86400000));
  }, [state.settings.expiryWarnDays]);

  const counts = useMemo(() => {
    let low = 0;
    let out = 0;
    let exp = 0;
    for (const p of branchProducts) {
      if (!p.active) continue;
      if (p.stock <= 0) out += 1;
      if (p.reorderLevel > 0 && p.stock <= p.reorderLevel) low += 1;
      if (p.expiryDate && p.expiryDate <= warnUntilKey) exp += 1;
    }
    return { low, out, exp };
  }, [branchProducts, warnUntilKey]);

  const topLevelCategories = useMemo(
    () => state.categories.filter((c) => c.parentId === null),
    [state.categories],
  );

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchProducts.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !p.barcode.toLowerCase().includes(q)) {
        return false;
      }
      if (filterMode === 'all') return true;
      if (filterMode === 'low') return p.active && p.reorderLevel > 0 && p.stock <= p.reorderLevel;
      if (filterMode === 'out') return p.active && p.stock <= 0;
      if (filterMode === 'expiring') {
        return p.active && Boolean(p.expiryDate && p.expiryDate <= warnUntilKey);
      }
      const cat = state.categories.find((c) => c.id === p.categoryId);
      return p.categoryId === filterMode || cat?.parentId === filterMode;
    });
  }, [branchProducts, search, filterMode, warnUntilKey, state.categories]);

  function openForm(p: Product | 'new') {
    setEditing(p);
    if (p === 'new') {
      setName('');
      setBarcode('');
      setCategoryId('');
      setUnit('pc');
      setCost('');
      setPrice('');
      setStock('0');
      setReorder('0');
      setExpiry('');
      setImage(null);
      setActive(true);
      setTiers([]);
    } else {
      setName(p.name);
      setBarcode(p.barcode);
      setCategoryId(p.categoryId ?? '');
      setUnit(p.unit);
      setCost(p.cost.toFixed(2));
      setPrice(p.price.toFixed(2));
      setStock(fmtQty(p.stock));
      setReorder(fmtQty(p.reorderLevel));
      setExpiry(p.expiryDate ?? '');
      setImage(p.image ?? null);
      setActive(p.active);
      setTiers([...p.tiers]);
    }
  }

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageBusy(true);
    try {
      const dataUrl = await compressProductImage(file);
      setImage(dataUrl);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to process image');
    } finally {
      setImageBusy(false);
    }
  }

  function submitProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    saveProduct({
      id: editing && editing !== 'new' ? editing.id : undefined,
      name,
      barcode,
      categoryId: categoryId === '' ? null : Number(categoryId),
      unit,
      cost: Number.parseFloat(cost) || 0,
      price: Number.parseFloat(price) || 0,
      stock: Number.parseFloat(stock) || 0,
      reorderLevel: Number.parseFloat(reorder) || 0,
      expiryDate: expiry || null,
      image,
      active,
      tiers,
    });
    setEditing(null);
    onToast('Product saved');
  }

  function submitMove(e: React.FormEvent) {
    e.preventDefault();
    if (!stockProd) return;
    let delta = Number.parseFloat(moveQty) || 0;
    if (delta === 0) return;
    if (moveReason === 'loss' && delta > 0) delta = -delta;
    if (moveReason === 'restock' && delta < 0) delta = -delta;
    adjustStock({
      productId: stockProd.id,
      qtyDelta: delta,
      reason: moveReason,
      unitCost: moveReason === 'restock' ? Number.parseFloat(moveCost) || stockProd.cost : undefined,
      note: moveNote,
    });
    setMoveQty('');
    setMoveNote('');
    onToast('Stock updated');
  }

  const liveStockProd = stockProd
    ? branchProducts.find((p) => p.id === stockProd.id) ?? stockProd
    : null;
  const moves = liveStockProd
    ? state.stockMoves
        .filter((m) => m.productId === liveStockProd.id)
        .sort((a, b) => b.id - a.id)
    : [];

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Products &amp; Inventory</h1>
        </div>
        {isOwner && (
          <button
            className="icon-btn"
            onClick={() => setShowBulkRestock(true)}
            aria-label="Bulk restock"
            title="Bulk Restock"
          >
            <PackagePlus size={22} />
          </button>
        )}
        <button
          className="icon-btn"
          onClick={() => setScannerTarget('filter')}
          aria-label="Scan"
        >
          <ScanLine size={22} />
        </button>
      </header>

      <main className="page-body has-fab">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or barcode..."
          style={{ marginBottom: 6 }}
        />

        <div className="chip-row" style={{ paddingTop: 2 }}>
          <button
            type="button"
            className={`chip${filterMode === 'all' ? ' active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            All
          </button>
          <button
            type="button"
            className={`chip${filterMode === 'low' ? ' active' : ''}`}
            onClick={() => setFilterMode('low')}
          >
            Low Stock ({counts.low})
          </button>
          <button
            type="button"
            className={`chip${filterMode === 'out' ? ' active' : ''}`}
            onClick={() => setFilterMode('out')}
          >
            Out of Stock ({counts.out})
          </button>
          <button
            type="button"
            className={`chip${filterMode === 'expiring' ? ' active' : ''}`}
            onClick={() => setFilterMode('expiring')}
          >
            Expiring ({counts.exp})
          </button>
          {topLevelCategories.map((c) => (
            <button
              type="button"
              key={c.id}
              className={`chip${filterMode === c.id ? ' active' : ''}`}
              onClick={() => setFilterMode(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>

        {list.length === 0 ? (
          <div className="empty-state">No products yet.</div>
        ) : (
          <div>
            {list.map((p) => {
              const low = p.reorderLevel > 0 && p.stock <= p.reorderLevel;
              return (
                <div className="list-item" key={p.id}>
                  {p.image && (
                    <img
                      className="product-list-thumb"
                      src={p.image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  <button
                    className="list-main"
                    style={{ textAlign: 'left', padding: 0 }}
                    onClick={() => isOwner && openForm(p)}
                  >
                    <div className={`list-title${p.active ? '' : ' strike'}`}>{p.name}</div>
                    <div className="list-sub">
                      {[
                        p.categoryId ? catMap.get(p.categoryId) : '',
                        `Stock: ${fmtQty(p.stock)} ${p.unit}`,
                        isOwner ? `Cost: ${peso(p.cost)}` : '',
                        p.expiryDate ? `Exp: ${p.expiryDate}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </button>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700 }}>{peso(p.price)}</div>
                    {low && (
                      <div className="text-danger" style={{ fontSize: 10, fontWeight: 800 }}>
                        LOW
                      </div>
                    )}
                  </div>
                  {isOwner && (
                    <button
                      className="icon-btn icon-btn-dark"
                      onClick={() => {
                        setStockProd(p);
                        setMoveCost(p.cost.toFixed(2));
                      }}
                      aria-label="Stock"
                    >
                      <Package size={20} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {isOwner && (
        <button className="fab" onClick={() => openForm('new')}>
          <Plus size={20} /> Add Product
        </button>
      )}

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitProduct}
          >
            <div className="modal-header">
              <h2>{editing === 'new' ? 'Add Product' : 'Edit Product'}</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setEditing(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field">
              <label>Product Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="field">
              <label>Product Photo (optional)</label>
              <div className="row" style={{ alignItems: 'center' }}>
                {image ? (
                  <img className="product-photo-preview" src={image} alt="Product preview" />
                ) : (
                  <div className="product-photo-preview">
                    <ImageIcon size={24} color="var(--muted)" />
                  </div>
                )}
                <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-tonal"
                    style={{ minHeight: 38, padding: '6px 12px', fontSize: 13 }}
                    disabled={imageBusy}
                    onClick={() => cameraInputRef.current?.click()}
                  >
                    <Camera size={16} />
                    {imageBusy ? 'Processing...' : 'Take Photo'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ minHeight: 38, padding: '6px 12px', fontSize: 13 }}
                    disabled={imageBusy}
                    onClick={() => galleryInputRef.current?.click()}
                  >
                    <ImageIcon size={16} />
                    Choose Photo
                  </button>
                  {image && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ minHeight: 38, padding: '6px 12px', fontSize: 13 }}
                      onClick={() => setImage(null)}
                    >
                      <Trash2 size={15} />
                      Remove
                    </button>
                  )}
                </div>
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={handleImagePick}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleImagePick}
                />
              </div>
            </div>
            <div className="field">
              <label>Barcode (optional)</label>
              <div className="row">
                <input value={barcode} onChange={(e) => setBarcode(e.target.value)} />
                <button
                  type="button"
                  className="btn btn-tonal"
                  onClick={() => setScannerTarget('form')}
                >
                  <ScanLine size={18} />
                </button>
              </div>
            </div>
            <div className="field">
              <label>Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">None</option>
                {state.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parentId ? `${catMap.get(c.parentId) ?? ''} › ${c.name}` : c.name}
                  </option>
                ))}
              </select>
              <div className="row" style={{ marginTop: 6 }}>
                <input
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category name..."
                />
                <button
                  type="button"
                  className="btn btn-tonal"
                  onClick={() => {
                    if (!newCatName.trim()) return;
                    const id = addCategory(
                      newCatName,
                      categoryId === '' ? null : Number(categoryId),
                    );
                    setCategoryId(id);
                    setNewCatName('');
                  }}
                >
                  + Add
                </button>
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Cost (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Selling Price (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.7fr', gap: 8 }}>
              <div className="field">
                <label>Stock</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Reorder At</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={reorder}
                  onChange={(e) => setReorder(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Unit</label>
                <input value={unit} onChange={(e) => setUnit(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label>Expiry Date (optional)</label>
              <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </div>

            <div className="field">
              <label>Wholesale Tiers</label>
              {tiers.map((t, i) => (
                <div className="row-between" key={i} style={{ marginBottom: 4 }}>
                  <span>
                    {fmtQty(t.minQty)}+ {unit} → {peso(t.price)} each
                  </span>
                  <button
                    type="button"
                    className="icon-btn icon-btn-dark"
                    onClick={() => setTiers((prev) => prev.filter((_, idx) => idx !== i))}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <div className="row">
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="Min qty"
                  value={newTierQty}
                  onChange={(e) => setNewTierQty(e.target.value)}
                />
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Unit ₱"
                  value={newTierPrice}
                  onChange={(e) => setNewTierPrice(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-tonal"
                  onClick={() => {
                    const q = Number.parseFloat(newTierQty) || 0;
                    const pr = Number.parseFloat(newTierPrice) || -1;
                    if (q > 0 && pr >= 0) {
                      setTiers((prev) =>
                        [...prev, { minQty: q, price: pr }].sort((a, b) => a.minQty - b.minQty),
                      );
                      setNewTierQty('');
                      setNewTierPrice('');
                    }
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <label className="row" style={{ marginBottom: 14, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                style={{ width: 20, height: 20 }}
              />
              Active (shown in POS)
            </label>

            <button type="submit" className="btn btn-primary btn-block">
              Save Product
            </button>
            {editing !== 'new' && (
              <button
                type="button"
                className="btn btn-danger btn-block"
                style={{ marginTop: 8 }}
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete "${editing.name}"? Past sales history will be kept.`,
                    )
                  ) {
                    deleteProduct(editing.id);
                    setEditing(null);
                    onToast('Product deleted');
                  }
                }}
              >
                <Trash2 size={17} />
                Delete Product
              </button>
            )}
          </form>
        </div>
      )}

      {liveStockProd && (
        <div className="modal-backdrop" onClick={() => setStockProd(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{liveStockProd.name}</h2>
              <button className="icon-btn icon-btn-dark" onClick={() => setStockProd(null)}>
                <X size={20} />
              </button>
            </div>
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 28, fontWeight: 800 }}>
                {fmtQty(liveStockProd.stock)} {liveStockProd.unit}
              </div>
              <div className="text-muted">Unit cost: {peso(liveStockProd.cost)}</div>
            </div>

            <form onSubmit={submitMove} className="card" style={{ background: '#f4f7f4' }}>
              <div className="seg-group">
                {(['restock', 'adjust', 'loss'] as const).map((r) => (
                  <button
                    type="button"
                    key={r}
                    className={`seg-btn${moveReason === r ? ' active' : ''}`}
                    onClick={() => setMoveReason(r)}
                  >
                    {r === 'restock' ? 'Restock' : r === 'adjust' ? 'Adjust' : 'Loss'}
                  </button>
                ))}
              </div>
              <div className="field-row">
                <div className="field">
                  <label>{moveReason === 'adjust' ? 'Delta (+/-)' : 'Qty'}</label>
                  <input
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={moveQty}
                    onChange={(e) => setMoveQty(e.target.value)}
                    required
                  />
                </div>
                {moveReason === 'restock' && (
                  <div className="field">
                    <label>Unit Cost (₱)</label>
                    <input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      value={moveCost}
                      onChange={(e) => setMoveCost(e.target.value)}
                    />
                  </div>
                )}
              </div>
              <div className="field">
                <label>Note (optional)</label>
                <input value={moveNote} onChange={(e) => setMoveNote(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary btn-block">
                Apply Stock Update
              </button>
            </form>

            <div className="section-label">History</div>
            {moves.length === 0 ? (
              <div className="text-muted" style={{ fontSize: 13 }}>
                No stock movements yet.
              </div>
            ) : (
              moves.map((m) => (
                <div className="row-between" key={m.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>
                      {m.qtyDelta >= 0 ? '+' : ''}
                      {fmtQty(m.qtyDelta)} ({m.reason})
                    </div>
                    <div className="list-sub">
                      {fmtDateTime(m.createdAt)}
                      {m.note ? ` · ${m.note}` : ''}
                    </div>
                  </div>
                  <span>{peso(m.unitCost)}</span>
                  {isOwner && m.reason !== 'sale' && m.reason !== 'void' && (
                    <button
                      type="button"
                      className="icon-btn icon-btn-dark"
                      aria-label="Delete stock entry"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Remove this ${m.reason} entry (${m.qtyDelta >= 0 ? '+' : ''}${fmtQty(m.qtyDelta)}) and reverse stock?`,
                          )
                        ) {
                          deleteStockMove(m.id);
                          onToast('Stock entry removed');
                        }
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {scannerTarget && (
        <BarcodeScannerModal
          onScan={(code) => {
            if (scannerTarget === 'filter') {
              setSearch(code);
            } else {
              setBarcode(code);
              const editingId = editing && editing !== 'new' ? editing.id : null;
              const dup = branchProducts.find((p) => p.barcode === code && p.id !== editingId);
              onToast(
                dup ? `Barcode ${code} (already used by ${dup.name})` : `Scanned: ${code}`,
              );
            }
            setScannerTarget(null);
          }}
          onClose={() => setScannerTarget(null)}
        />
      )}

      {showBulkRestock && (
        <BulkRestockModal
          onClose={() => setShowBulkRestock(false)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
