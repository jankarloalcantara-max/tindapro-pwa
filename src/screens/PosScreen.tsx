import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  PauseCircle,
  Play,
  Plus,
  PlusSquare,
  Printer,
  ScanLine,
  Search,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { calcChange, cartTotals, salePaymentSplit, unitPrice } from '../logic/pricing';
import { addCashBill, categoryColor, qtyFromPesoAmount } from '../logic/qol';
import { formatReceiptText, printReceiptWindow, shareText } from '../logic/receipt';
import { useStore } from '../store/StoreContext';
import { CartLine, HeldCart, PaymentMethod, Product, Sale } from '../types';
import { dayKey, fmtQty, peso, round2 } from '../utils/format';

const HELD_KEY = 'tindapro_held_carts_v1';
const PAGE_SIZE = 80;

function loadHeldCarts(branchId: number): HeldCart[] {
  try {
    const raw = localStorage.getItem(HELD_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as Record<string, HeldCart[]>;
    return all[String(branchId)] ?? [];
  } catch {
    return [];
  }
}

function saveHeldCarts(branchId: number, list: HeldCart[]) {
  try {
    const raw = localStorage.getItem(HELD_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, HeldCart[]>) : {};
    all[String(branchId)] = list;
    localStorage.setItem(HELD_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

export function PosScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const {
    state,
    branchId,
    activeBranch,
    branchProducts,
    branchCustomers,
    topSellerIds,
    isOwner,
    findByBarcode,
    checkout,
    saveCustomer,
    saveProduct,
  } = useStore();

  const [search, setSearch] = useState('');
  // -1 = Top Sellers, null = All, >0 = categoryId
  const [catFilter, setCatFilter] = useState<number | null>(
    topSellerIds.length > 0 ? -1 : null,
  );
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountStr, setDiscountStr] = useState('');
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>(() => loadHeldCarts(branchId));
  const [showHeld, setShowHeld] = useState(false);

  const [showScanner, setShowScanner] = useState(false);
  const [lastScanned, setLastScanned] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [doneSale, setDoneSale] = useState<{ sale: Sale; customerName: string | null } | null>(
    null,
  );

  // Tingi / decimal / peso-worth qty editor
  const [qtyEditIdx, setQtyEditIdx] = useState<number | null>(null);
  const [qtyMode, setQtyMode] = useState<'qty' | 'peso'>('qty');
  const [qtyInput, setQtyInput] = useState('');

  // Quick custom item form
  const [cName, setCName] = useState('');
  const [cPrice, setCPrice] = useState('');
  const [cQty, setCQty] = useState('1');

  // Checkout state
  const [payment, setPayment] = useState<PaymentMethod>('cash');
  const [cashStr, setCashStr] = useState('');
  const [splitCashStr, setSplitCashStr] = useState('');
  const [splitGcashStr, setSplitGcashStr] = useState('');
  const [customerId, setCustomerId] = useState<number | ''>('');
  const [dueDate, setDueDate] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [showNewCust, setShowNewCust] = useState(false);

  useEffect(() => {
    setHeldCarts(loadHeldCarts(branchId));
  }, [branchId]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [search, catFilter]);

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories],
  );

  const getCatName = (id: number | null): string => {
    if (!id) return '';
    const cat = catMap.get(id);
    if (!cat) return '';
    if (cat.parentId) {
      const parent = catMap.get(cat.parentId);
      return parent ? parent.name : cat.name;
    }
    return cat.name;
  };

  const topSet = useMemo(() => new Map(topSellerIds.map((id, i) => [id, i])), [topSellerIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = branchProducts.filter((p) => {
      if (!p.active) return false;
      if (q) {
        return p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q);
      }
      if (catFilter === -1) {
        return topSet.has(p.id);
      }
      if (catFilter !== null) {
        const c = catMap.get(p.categoryId ?? -1);
        return p.categoryId === catFilter || c?.parentId === catFilter;
      }
      return true;
    });
    if (!q && catFilter === -1) {
      list.sort((a, b) => (topSet.get(a.id) ?? 999) - (topSet.get(b.id) ?? 999));
    }
    return list;
  }, [branchProducts, search, catFilter, topSet, catMap]);

  const shownProducts = filtered.slice(0, visibleLimit);
  const remaining = Math.max(0, filtered.length - shownProducts.length);

  const topLevelCategories = useMemo(
    () => state.categories.filter((c) => c.parentId === null),
    [state.categories],
  );

  const discount = Number.parseFloat(discountStr) || 0;
  const totals = cartTotals(cart, discount);
  const cartQty = round2(cart.reduce((s, l) => s + l.qty, 0));

  function addProduct(p: Product, delta = 1) {
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.productId === p.id);
      if (idx >= 0) {
        const nextQty = Math.round((prev[idx].qty + delta) * 1000) / 1000;
        if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
        const up = unitPrice(p.price, p.tiers, nextQty);
        return prev.map((l, i) => (i === idx ? { ...l, qty: nextQty, unitPrice: up } : l));
      }
      if (delta <= 0) return prev;
      const up = unitPrice(p.price, p.tiers, delta);
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          qty: delta,
          unitPrice: up,
          unitCost: p.cost,
          retailPrice: p.price,
          tiers: p.tiers,
          availableStock: p.stock,
        },
      ];
    });
  }

  function setLineQty(index: number, nextQty: number) {
    const clean = Math.round(nextQty * 1000) / 1000;
    setCart((prev) => {
      if (clean <= 0) return prev.filter((_, i) => i !== index);
      const line = prev[index];
      const up =
        line.productId === null
          ? line.unitPrice
          : unitPrice(line.retailPrice, line.tiers, clean);
      return prev.map((l, i) => (i === index ? { ...l, qty: clean, unitPrice: up } : l));
    });
  }

  function updateQty(index: number, delta: number) {
    const line = cart[index];
    if (!line) return;
    setLineQty(index, line.qty + delta);
  }

  function holdCurrentCart() {
    if (cart.length === 0) return;
    const defaultLabel = `Customer #${heldCarts.length + 1}`;
    const label = window.prompt('Label for held cart (optional):', defaultLabel);
    if (label === null) return;
    const entry: HeldCart = {
      id: `${Date.now()}`,
      label: label.trim() || defaultLabel,
      createdAt: new Date().toISOString(),
      discount,
      lines: cart,
    };
    const next = [entry, ...heldCarts];
    setHeldCarts(next);
    saveHeldCarts(branchId, next);
    setCart([]);
    setDiscountStr('');
    setShowCheckout(false);
    onToast(`Held "${entry.label}"`);
  }

  function resumeHeldCart(held: HeldCart) {
    let nextHeld = heldCarts.filter((h) => h.id !== held.id);
    if (cart.length > 0) {
      const parked: HeldCart = {
        id: `${Date.now()}`,
        label: `Parked (${cart.length} items)`,
        createdAt: new Date().toISOString(),
        discount,
        lines: cart,
      };
      nextHeld = [parked, ...nextHeld];
    }
    setHeldCarts(nextHeld);
    saveHeldCarts(branchId, nextHeld);
    setCart(held.lines);
    setDiscountStr(held.discount > 0 ? held.discount.toFixed(2) : '');
    setShowHeld(false);
    setShowCheckout(true);
    onToast(`Resumed "${held.label}"`);
  }

  function deleteHeldCart(id: string) {
    const next = heldCarts.filter((h) => h.id !== id);
    setHeldCarts(next);
    saveHeldCarts(branchId, next);
  }

  function handleBarcode(code: string, keepOpen: boolean) {
    if (!keepOpen) setShowScanner(false);
    const prod = findByBarcode(code);
    if (prod) {
      addProduct(prod);
      setLastScanned(prod.name);
      onToast(`Added ${prod.name}`);
      return;
    }
    setShowScanner(false);
    if (!isOwner) {
      onToast(`Unknown barcode: ${code}`);
      return;
    }
    const wantAdd = window.confirm(`Barcode "${code}" not found. Add quick product?`);
    if (wantAdd) {
      const name = window.prompt('Product name:');
      const priceStr = name ? window.prompt('Selling price (₱):') : null;
      const price = Number.parseFloat(priceStr ?? '') || 0;
      if (name && price >= 0) {
        saveProduct({ name, barcode: code, cost: 0, price, stock: 1 });
        onToast(`Added ${name}`);
      }
    }
  }

  function submitCustomItem(e: React.FormEvent) {
    e.preventDefault();
    const price = Number.parseFloat(cPrice) || 0;
    const qty = Number.parseFloat(cQty) || 1;
    if (!cName.trim() || price <= 0 || qty <= 0) return;
    setCart((prev) => [
      ...prev,
      {
        productId: null,
        name: cName.trim(),
        qty,
        unitPrice: round2(price),
        unitCost: 0,
        retailPrice: round2(price),
        tiers: [],
        availableStock: null,
      },
    ]);
    setCName('');
    setCPrice('');
    setCQty('1');
    setShowCustom(false);
  }

  function handleCompleteSale() {
    if (cart.length === 0) return;
    const gcashAmtSplit = round2(Math.max(0, Math.min(totals.total, Number.parseFloat(splitGcashStr) || 0)));
    const remAfterGcash = round2(Math.max(0, totals.total - gcashAmtSplit));
    const cashTenderedSplit = round2(Math.max(0, Number.parseFloat(splitCashStr) || 0));
    const cashPaidSplit = round2(Math.min(remAfterGcash, cashTenderedSplit));
    const utangAmtSplit = round2(Math.max(0, remAfterGcash - cashPaidSplit));
    const neededUtang =
      payment === 'utang' ? totals.total : payment === 'split' ? utangAmtSplit : 0;

    if (neededUtang > 0 && !customerId) {
      onToast(
        payment === 'split'
          ? 'Select a customer for remaining utang balance'
          : 'Select a customer for utang',
      );
      return;
    }
    const shorts = cart.filter((l) => l.availableStock !== null && l.qty > l.availableStock);
    if (shorts.length > 0) {
      const msg = shorts
        .map((l) => `${l.name}: ${fmtQty(l.qty)} > ${fmtQty(l.availableStock ?? 0)}`)
        .join('\n');
      if (!window.confirm(`Insufficient stock:\n${msg}\n\nSell anyway?`)) return;
    }

    let custName: string | null = null;
    if (neededUtang > 0 && customerId) {
      const c = branchCustomers.find((x) => x.id === Number(customerId));
      if (c) {
        custName = c.name;
        if (c.creditLimit && c.balance + neededUtang > c.creditLimit) {
          if (
            !window.confirm(
              `${c.name} will reach ${peso(c.balance + neededUtang)} (limit ${peso(c.creditLimit)}). Proceed?`,
            )
          ) {
            return;
          }
        }
      }
    }

    const cashVal = cashStr.trim() ? Number.parseFloat(cashStr) || 0 : totals.total;
    if (payment === 'cash' && cashVal < totals.total) {
      onToast('Cash received is less than total');
      return;
    }

    const sale = checkout({
      cart,
      paymentMethod: payment,
      discount,
      cashReceived: payment === 'split' ? cashTenderedSplit : cashVal,
      customerId: neededUtang > 0 ? Number(customerId) : null,
      dueDate: neededUtang > 0 && dueDate ? dueDate : null,
      split:
        payment === 'split'
          ? { cashTendered: cashTenderedSplit, gcashPaid: gcashAmtSplit }
          : undefined,
    });
    setCart([]);
    setDiscountStr('');
    setCashStr('');
    setSplitCashStr('');
    setSplitGcashStr('');
    setPayment('cash');
    setShowCheckout(false);
    setDoneSale({ sale, customerName: custName });
  }

  const cashVal = cashStr.trim() ? Number.parseFloat(cashStr) || 0 : totals.total;
  const change = calcChange(totals.total, cashVal);
  const splitGcash = round2(Math.max(0, Math.min(totals.total, Number.parseFloat(splitGcashStr) || 0)));
  const splitRem = round2(Math.max(0, totals.total - splitGcash));
  const splitCashTendered = round2(Math.max(0, Number.parseFloat(splitCashStr) || 0));
  const splitCashPaid = round2(Math.min(splitRem, splitCashTendered));
  const splitUtang = round2(Math.max(0, splitRem - splitCashPaid));
  const splitChange = splitCashTendered > splitRem ? round2(splitCashTendered - splitRem) : 0;
  const editingLine = qtyEditIdx !== null ? cart[qtyEditIdx] : null;
  const previewQty =
    editingLine && qtyMode === 'peso'
      ? qtyFromPesoAmount(Number.parseFloat(qtyInput) || 0, editingLine.retailPrice)
      : Number.parseFloat(qtyInput) || 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Point of Sale</h1>
        </div>
        {heldCarts.length > 0 && (
          <button
            className="held-pill"
            onClick={() => setShowHeld(true)}
            aria-label="Held carts"
          >
            <PauseCircle size={15} />
            {heldCarts.length}
          </button>
        )}
        <button className="icon-btn" onClick={() => setShowCustom(true)} aria-label="Custom item">
          <PlusSquare size={22} />
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            setLastScanned('');
            setShowScanner(true);
          }}
          aria-label="Scan"
        >
          <ScanLine size={22} />
        </button>
      </header>

      <main className="page-body">
        <div className="row" style={{ marginBottom: 4 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={16}
              color="var(--muted)"
              style={{ position: 'absolute', left: 11, top: 14 }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${branchProducts.filter((p) => p.active).length} products or barcode...`}
              style={{ paddingLeft: 35 }}
            />
          </div>
          {search && (
            <button className="icon-btn icon-btn-dark" onClick={() => setSearch('')}>
              <X size={18} />
            </button>
          )}
        </div>

        <div className="chip-row">
          {topSellerIds.length > 0 && (
            <button
              className={`chip${catFilter === -1 ? ' active' : ''}`}
              onClick={() => setCatFilter(-1)}
            >
              <Star size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              Top Sellers
            </button>
          )}
          <button
            className={`chip${catFilter === null ? ' active' : ''}`}
            onClick={() => setCatFilter(null)}
          >
            All
          </button>
          {topLevelCategories.map((c) => {
            const accent = categoryColor(c.name);
            const isSel = catFilter === c.id;
            return (
              <button
                key={c.id}
                className={`chip${isSel ? ' active' : ''}`}
                onClick={() => setCatFilter(c.id)}
              >
                <span
                  className="chip-dot"
                  style={{ background: isSel ? '#fff' : accent.border }}
                />
                {c.name}
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">No products found.</div>
        ) : (
          <>
            <div className="product-grid">
              {shownProducts.map((p) => {
                const qty = round2(
                  cart.filter((l) => l.productId === p.id).reduce((s, l) => s + l.qty, 0),
                );
                const low = p.reorderLevel > 0 && p.stock <= p.reorderLevel;
                const catName = getCatName(p.categoryId);
                const accent = categoryColor(catName);
                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    className={`product-tile${qty > 0 ? ' in-cart' : ''}`}
                    style={{ borderLeft: `4px solid ${accent.border}` }}
                    onClick={() => addProduct(p)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        addProduct(p);
                      }
                    }}
                  >
                    <div>
                      {p.image && (
                        <img
                          className="product-tile-img"
                          src={p.image}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                        />
                      )}
                      {catName && (
                        <span
                          className="cat-tag"
                          style={{ background: accent.bg, color: accent.fg }}
                        >
                          {catName}
                        </span>
                      )}
                      <div className="product-tile-name">{p.name}</div>
                    </div>
                    <div>
                      <div className="product-tile-price">{peso(p.price)}</div>
                      <div className={`product-tile-stock${low ? ' low' : ''}`}>
                        Stock: {fmtQty(p.stock)} {p.unit}
                      </div>
                      {qty > 0 && (
                        <div
                          className="tile-stepper"
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="tile-step-btn"
                            aria-label={`Remove one ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              addProduct(p, -1);
                            }}
                          >
                            <Minus size={16} />
                          </button>
                          <span className="tile-step-qty">{fmtQty(qty)}</span>
                          <button
                            type="button"
                            className="tile-step-btn"
                            aria-label={`Add one ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              addProduct(p, 1);
                            }}
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {remaining > 0 && (
              <button
                className="btn btn-tonal btn-block"
                style={{ marginTop: 12 }}
                onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
              >
                Show more ({remaining} remaining)
              </button>
            )}
          </>
        )}
      </main>

      {cart.length > 0 && (
        <div className="sticky-footer">
          <button className="btn btn-primary btn-block" onClick={() => setShowCheckout(true)}>
            <span style={{ flex: 1, textAlign: 'left' }}>
              Cart ({fmtQty(cartQty)} items)
            </span>
            <span style={{ fontWeight: 800 }}>CHECKOUT {peso(totals.total)}</span>
          </button>
        </div>
      )}

      {showScanner && (
        <BarcodeScannerModal
          allowContinuous
          scannedCount={cartQty}
          lastScannedLabel={lastScanned}
          onScan={handleBarcode}
          onClose={() => setShowScanner(false)}
        />
      )}

      {showHeld && (
        <div className="modal-backdrop" onClick={() => setShowHeld(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Held Carts ({heldCarts.length})</h2>
              <button className="icon-btn icon-btn-dark" onClick={() => setShowHeld(false)}>
                <X size={20} />
              </button>
            </div>
            {heldCarts.length === 0 ? (
              <div className="empty-state">No held carts.</div>
            ) : (
              heldCarts.map((h) => {
                const t = cartTotals(h.lines, h.discount);
                return (
                  <div className="list-item" key={h.id}>
                    <div className="list-main">
                      <div className="list-title">{h.label}</div>
                      <div className="list-sub">
                        {h.lines.length} line(s) · {peso(t.total)}
                      </div>
                    </div>
                    <button
                      className="btn btn-tonal"
                      style={{ minHeight: 38, padding: '6px 12px' }}
                      onClick={() => resumeHeldCart(h)}
                    >
                      <Play size={14} /> Resume
                    </button>
                    <button
                      className="icon-btn icon-btn-dark"
                      onClick={() => deleteHeldCart(h.id)}
                      aria-label="Delete held cart"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {showCustom && (
        <div className="modal-backdrop" onClick={() => setShowCustom(false)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitCustomItem}
          >
            <div className="modal-header">
              <h2>Quick Custom Item</h2>
              <button
                type="button"
                className="icon-btn icon-btn-dark"
                onClick={() => setShowCustom(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="field">
              <label>Item Name</label>
              <input value={cName} onChange={(e) => setCName(e.target.value)} required autoFocus />
            </div>
            <div className="field-row">
              <div className="field">
                <label>Price (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={cPrice}
                  onChange={(e) => setCPrice(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Qty</label>
                <input
                  type="number"
                  step="0.001"
                  inputMode="decimal"
                  value={cQty}
                  onChange={(e) => setCQty(e.target.value)}
                  required
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Add to Cart
            </button>
          </form>
        </div>
      )}

      {showCheckout && (
        <div className="modal-backdrop" onClick={() => setShowCheckout(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Cart &amp; Checkout</h2>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ minHeight: 36, padding: '6px 10px', fontSize: 13 }}
                  onClick={() => {
                    if (window.confirm('Clear all items in this cart?')) {
                      setCart([]);
                      setDiscountStr('');
                      setCashStr('');
                      setShowCheckout(false);
                      onToast('Cart cleared');
                    }
                  }}
                >
                  <Trash2 size={15} /> Clear
                </button>
                <button
                  type="button"
                  className="btn btn-tonal"
                  style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                  onClick={holdCurrentCart}
                >
                  <PauseCircle size={15} /> Hold
                </button>
                <button className="icon-btn icon-btn-dark" onClick={() => setShowCheckout(false)}>
                  <X size={20} />
                </button>
              </div>
            </div>

            {cart.map((line, i) => (
              <div
                className="row-between"
                key={`${line.productId ?? 'c'}-${i}`}
                style={{ padding: '7px 0', borderBottom: '1px solid var(--border)' }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{line.name}</div>
                  <div className="list-sub">
                    {peso(line.unitPrice)}
                    {line.unitPrice < line.retailPrice ? ' (wholesale)' : ''} ·{' '}
                    <strong>{peso(round2(line.qty * line.unitPrice))}</strong>
                  </div>
                </div>
                <div className="row">
                  <button
                    className="icon-btn icon-btn-dark"
                    onClick={() => updateQty(i, -1)}
                    aria-label="Decrease"
                  >
                    <Minus size={18} />
                  </button>
                  <button
                    className="qty-tap-btn"
                    onClick={() => {
                      setQtyEditIdx(i);
                      setQtyMode('qty');
                      setQtyInput(String(line.qty));
                    }}
                    title="Tap for decimal or ₱ amount"
                  >
                    {fmtQty(line.qty)}
                  </button>
                  <button
                    className="icon-btn icon-btn-dark"
                    onClick={() => updateQty(i, 1)}
                    aria-label="Increase"
                  >
                    <Plus size={18} />
                  </button>
                </div>
              </div>
            ))}
            <div className="list-sub" style={{ marginTop: 6, marginBottom: 10 }}>
              Tip: tap any quantity number to enter decimal (0.25) or peso worth (₱20).
            </div>

            <div className="field">
              <label>Discount (₱)</label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={discountStr}
                onChange={(e) => setDiscountStr(e.target.value)}
                placeholder="0.00"
              />
            </div>

            <div className="kv-row">
              <span>Subtotal</span>
              <span>{peso(totals.subtotal)}</span>
            </div>
            <div className="kv-row" style={{ fontSize: 19, fontWeight: 800 }}>
              <span>TOTAL</span>
              <span className="text-primary">{peso(totals.total)}</span>
            </div>

            <div className="seg-group" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 10 }}>
              {(['cash', 'gcash', 'utang', 'split'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  className={`seg-btn${payment === m ? ' active' : ''}`}
                  style={{ fontSize: 13, padding: '10px 4px' }}
                  onClick={() => setPayment(m)}
                >
                  {m === 'gcash'
                    ? 'GCash'
                    : m === 'utang'
                      ? 'Utang'
                      : m === 'split'
                        ? 'Split'
                        : 'Cash'}
                </button>
              ))}
            </div>

            {payment === 'cash' && (
              <>
                <div className="field">
                  <label>Cash Received (default {peso(totals.total)})</label>
                  <div className="row">
                    <input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      value={cashStr}
                      onChange={(e) => setCashStr(e.target.value)}
                      placeholder={totals.total.toFixed(2)}
                    />
                    {cashStr.trim().length > 0 && (
                      <button
                        type="button"
                        className="btn btn-tonal"
                        onClick={() => setCashStr('')}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="chip-row" style={{ paddingTop: 0 }}>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => setCashStr(String(round2(totals.total)))}
                  >
                    Exact
                  </button>
                  {[10, 20, 50, 100, 200, 500, 1000].map((amt) => (
                    <button
                      type="button"
                      key={amt}
                      className="chip"
                      onClick={() => setCashStr((prev) => addCashBill(prev, amt))}
                    >
                      +₱{amt}
                    </button>
                  ))}
                </div>
                <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 12 }}>
                  Change: {peso(change)}
                </div>
              </>
            )}

            {payment === 'split' && (
              <div className="card" style={{ background: 'var(--bg)', padding: 12 }}>
                <div className="field-row">
                  <div className="field" style={{ marginBottom: 6 }}>
                    <label>Cash Paid (₱)</label>
                    <input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      value={splitCashStr}
                      onChange={(e) => setSplitCashStr(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 6 }}>
                    <label>GCash Paid (₱)</label>
                    <input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      value={splitGcashStr}
                      onChange={(e) => setSplitGcashStr(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                </div>
                <div className="kv-row" style={{ fontSize: 13 }}>
                  <span>Remaining Utang</span>
                  <strong className={splitUtang > 0 ? 'text-danger' : 'text-primary'}>
                    {peso(splitUtang)}
                  </strong>
                </div>
                {splitChange > 0 && (
                  <div className="kv-row" style={{ fontSize: 13 }}>
                    <span>Cash Change</span>
                    <strong className="text-primary">{peso(splitChange)}</strong>
                  </div>
                )}
              </div>
            )}

            {(payment === 'utang' || (payment === 'split' && splitUtang > 0)) && (
              <>
                <div className="row" style={{ marginBottom: 10 }}>
                  <select
                    value={customerId}
                    onChange={(e) =>
                      setCustomerId(e.target.value ? Number(e.target.value) : '')
                    }
                    style={{ flex: 1 }}
                  >
                    <option value="">Select customer...</option>
                    {branchCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({peso(c.balance)})
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn btn-tonal"
                    onClick={() => setShowNewCust((v) => !v)}
                  >
                    + New
                  </button>
                </div>
                {showNewCust && (
                  <div className="row" style={{ marginBottom: 10 }}>
                    <input
                      value={newCustName}
                      onChange={(e) => setNewCustName(e.target.value)}
                      placeholder="New customer name"
                    />
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        if (!newCustName.trim()) return;
                        const id = saveCustomer({ name: newCustName });
                        setCustomerId(id);
                        setNewCustName('');
                        setShowNewCust(false);
                      }}
                    >
                      Save
                    </button>
                  </div>
                )}
                <div className="field">
                  <label>Due Date (optional)</label>
                  <input
                    type="date"
                    value={dueDate}
                    min={dayKey(new Date())}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
              </>
            )}

            <button className="btn btn-primary btn-block" onClick={handleCompleteSale}>
              Complete Sale {peso(totals.total)}
            </button>
          </div>
        </div>
      )}

      {editingLine && qtyEditIdx !== null && (
        <div className="modal-backdrop" onClick={() => setQtyEditIdx(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingLine.name}</h2>
              <button className="icon-btn icon-btn-dark" onClick={() => setQtyEditIdx(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="seg-group" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <button
                type="button"
                className={`seg-btn${qtyMode === 'qty' ? ' active' : ''}`}
                onClick={() => {
                  setQtyMode('qty');
                  setQtyInput(String(editingLine.qty));
                }}
              >
                Exact Qty
              </button>
              <button
                type="button"
                className={`seg-btn${qtyMode === 'peso' ? ' active' : ''}`}
                onClick={() => {
                  setQtyMode('peso');
                  setQtyInput(String(round2(editingLine.qty * editingLine.retailPrice)));
                }}
              >
                By Peso Worth (₱)
              </button>
            </div>
            <div className="field">
              <label>
                {qtyMode === 'qty'
                  ? 'Quantity (decimals allowed, e.g. 0.25)'
                  : `Amount worth at ${peso(editingLine.retailPrice)} each`}
              </label>
              <input
                type="number"
                step="0.001"
                inputMode="decimal"
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
                autoFocus
              />
            </div>
            {qtyMode === 'qty' ? (
              <div className="chip-row" style={{ paddingTop: 0 }}>
                {[0.25, 0.5, 1, 2, 6, 12].map((q) => (
                  <button key={q} className="chip" onClick={() => setQtyInput(String(q))}>
                    {q}
                  </button>
                ))}
              </div>
            ) : (
              <div className="chip-row" style={{ paddingTop: 0 }}>
                {[10, 20, 30, 50, 100].map((amt) => (
                  <button key={amt} className="chip" onClick={() => setQtyInput(String(amt))}>
                    ₱{amt}
                  </button>
                ))}
              </div>
            )}
            <div className="card" style={{ background: 'var(--bg)' }}>
              <div className="kv-row">
                <span>Computed Qty</span>
                <strong>{previewQty}</strong>
              </div>
              <div className="kv-row">
                <span>Line Total</span>
                <strong>
                  {peso(
                    round2(
                      previewQty *
                        unitPrice(editingLine.retailPrice, editingLine.tiers, previewQty),
                    ),
                  )}
                </strong>
              </div>
            </div>
            <button
              className="btn btn-primary btn-block"
              onClick={() => {
                setLineQty(qtyEditIdx, previewQty);
                setQtyEditIdx(null);
              }}
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {doneSale && (
        <div className="modal-backdrop" onClick={() => setDoneSale(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ marginBottom: 10 }}>
              <CheckCircle2 size={28} color="#2e7d32" />
              <h2 style={{ margin: 0 }}>Sale #{doneSale.sale.id} Saved</h2>
            </div>
            <div className="kv-row" style={{ fontSize: 18, fontWeight: 800 }}>
              <span>Total</span>
              <span>{peso(doneSale.sale.total)}</span>
            </div>
            <div className="kv-row">
              <span>Payment</span>
              <span>{doneSale.sale.paymentMethod.toUpperCase()}</span>
            </div>
            {doneSale.customerName && (
              <div className="kv-row">
                <span>Customer</span>
                <span>{doneSale.customerName}</span>
              </div>
            )}
            {doneSale.sale.paymentMethod === 'cash' && (
              <>
                <div className="kv-row">
                  <span>Cash</span>
                  <span>{peso(doneSale.sale.cashReceived)}</span>
                </div>
                <div className="kv-row" style={{ fontWeight: 700, fontSize: 16 }}>
                  <span>Change</span>
                  <span>{peso(doneSale.sale.change)}</span>
                </div>
              </>
            )}
            {doneSale.sale.paymentMethod === 'split' && (() => {
              const sp = salePaymentSplit(doneSale.sale);
              return (
                <>
                  {sp.cash > 0 && (
                    <div className="kv-row">
                      <span>Cash Paid</span>
                      <span>{peso(sp.cash)}</span>
                    </div>
                  )}
                  {sp.gcash > 0 && (
                    <div className="kv-row">
                      <span>GCash Paid</span>
                      <span>{peso(sp.gcash)}</span>
                    </div>
                  )}
                  {sp.utang > 0 && (
                    <div className="kv-row">
                      <span>Utang Balance</span>
                      <span className="text-danger">{peso(sp.utang)}</span>
                    </div>
                  )}
                  {doneSale.sale.change > 0 && (
                    <div className="kv-row" style={{ fontWeight: 700, fontSize: 16 }}>
                      <span>Change</span>
                      <span>{peso(doneSale.sale.change)}</span>
                    </div>
                  )}
                </>
              );
            })()}

            <div className="row" style={{ marginTop: 14 }}>
              <button
                className="btn btn-tonal"
                style={{ flex: 1 }}
                onClick={async () => {
                  const text = formatReceiptText({
                    storeName: state.settings.storeName,
                    branchName: activeBranch?.name ?? '',
                    sale: doneSale.sale,
                    customerName: doneSale.customerName,
                  });
                  const res = await shareText(`Receipt #${doneSale.sale.id}`, text);
                  if (res === 'copied') onToast('Receipt copied to clipboard');
                }}
              >
                <Share2 size={18} /> Share
              </button>
              <button
                className="btn btn-outline"
                style={{ flex: 1 }}
                onClick={() => {
                  const text = formatReceiptText({
                    storeName: state.settings.storeName,
                    branchName: activeBranch?.name ?? '',
                    sale: doneSale.sale,
                    customerName: doneSale.customerName,
                  });
                  printReceiptWindow(text, `Receipt #${doneSale.sale.id}`);
                }}
              >
                <Printer size={18} /> Print
              </button>
            </div>
            <button
              className="btn btn-primary btn-block"
              style={{ marginTop: 8 }}
              onClick={() => setDoneSale(null)}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
