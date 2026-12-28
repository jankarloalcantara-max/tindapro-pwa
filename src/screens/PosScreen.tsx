import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  PlusSquare,
  Printer,
  ScanLine,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { calcChange, cartTotals, unitPrice } from '../logic/pricing';
import { formatReceiptText, printReceiptWindow, shareText } from '../logic/receipt';
import { useStore } from '../store/StoreContext';
import { CartLine, PaymentMethod, Product, Sale } from '../types';
import { dayKey, fmtQty, peso, round2 } from '../utils/format';

export function PosScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const {
    state,
    activeBranch,
    branchProducts,
    branchCustomers,
    isOwner,
    findByBarcode,
    checkout,
    saveCustomer,
    saveProduct,
  } = useStore();

  const [search, setSearch] = useState('');
  const [catId, setCatId] = useState<number | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountStr, setDiscountStr] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [doneSale, setDoneSale] = useState<{ sale: Sale; customerName: string | null } | null>(
    null,
  );

  // Quick custom item form
  const [cName, setCName] = useState('');
  const [cPrice, setCPrice] = useState('');
  const [cQty, setCQty] = useState('1');

  // Checkout state
  const [payment, setPayment] = useState<PaymentMethod>('cash');
  const [cashStr, setCashStr] = useState('');
  const [customerId, setCustomerId] = useState<number | ''>('');
  const [dueDate, setDueDate] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [showNewCust, setShowNewCust] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchProducts.filter((p) => {
      if (!p.active) return false;
      if (catId !== null && p.categoryId !== catId) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.barcode.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [branchProducts, search, catId]);

  const discount = Number.parseFloat(discountStr) || 0;
  const totals = cartTotals(cart, discount);
  const cartQty = cart.reduce((s, l) => s + l.qty, 0);

  function addProduct(p: Product, delta = 1) {
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.productId === p.id);
      if (idx >= 0) {
        const nextQty = prev[idx].qty + delta;
        if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
        const up = unitPrice(p.price, p.tiers, nextQty);
        return prev.map((l, i) =>
          i === idx ? { ...l, qty: nextQty, unitPrice: up } : l,
        );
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

  function updateQty(index: number, delta: number) {
    setCart((prev) => {
      const line = prev[index];
      const nextQty = line.qty + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== index);
      const up =
        line.productId === null
          ? line.unitPrice
          : unitPrice(line.retailPrice, line.tiers, nextQty);
      return prev.map((l, i) =>
        i === index ? { ...l, qty: nextQty, unitPrice: up } : l,
      );
    });
  }

  function handleBarcode(code: string) {
    setShowScanner(false);
    const prod = findByBarcode(code);
    if (prod) {
      addProduct(prod);
      onToast(`Added ${prod.name}`);
      return;
    }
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
    if (payment === 'utang' && !customerId) {
      onToast('Select a customer for utang');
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
    if (payment === 'utang' && customerId) {
      const c = branchCustomers.find((x) => x.id === Number(customerId));
      if (c) {
        custName = c.name;
        if (c.creditLimit && c.balance + totals.total > c.creditLimit) {
          if (
            !window.confirm(
              `${c.name} will reach ${peso(c.balance + totals.total)} (limit ${peso(c.creditLimit)}). Proceed?`,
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
      cashReceived: cashVal,
      customerId: payment === 'utang' ? Number(customerId) : null,
      dueDate: payment === 'utang' && dueDate ? dueDate : null,
    });
    setCart([]);
    setDiscountStr('');
    setCashStr('');
    setPayment('cash');
    setShowCheckout(false);
    setDoneSale({ sale, customerName: custName });
  }

  const cashVal = cashStr.trim() ? Number.parseFloat(cashStr) || 0 : totals.total;
  const change = calcChange(totals.total, cashVal);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <div className="topbar-title">
          <h1>Point of Sale</h1>
        </div>
        <button className="icon-btn" onClick={() => setShowCustom(true)} aria-label="Custom item">
          <PlusSquare size={22} />
        </button>
        <button className="icon-btn" onClick={() => setShowScanner(true)} aria-label="Scan">
          <ScanLine size={22} />
        </button>
      </header>

      <main className="page-body">
        <div className="row" style={{ marginBottom: 4 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={16}
              color="#617064"
              style={{ position: 'absolute', left: 10, top: 13 }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product or barcode..."
              style={{ paddingLeft: 34 }}
            />
          </div>
          {search && (
            <button className="icon-btn icon-btn-dark" onClick={() => setSearch('')}>
              <X size={18} />
            </button>
          )}
        </div>

        <div className="chip-row">
          <button
            className={`chip${catId === null ? ' active' : ''}`}
            onClick={() => setCatId(null)}
          >
            All
          </button>
          {state.categories.map((c) => (
            <button
              key={c.id}
              className={`chip${catId === c.id ? ' active' : ''}`}
              onClick={() => setCatId(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">No products found.</div>
        ) : (
          <div className="product-grid">
            {filtered.map((p) => {
              const qty = cart
                .filter((l) => l.productId === p.id)
                .reduce((s, l) => s + l.qty, 0);
              const low = p.reorderLevel > 0 && p.stock <= p.reorderLevel;
              return (
                <button
                  key={p.id}
                  className={`product-tile${qty > 0 ? ' in-cart' : ''}`}
                  onClick={() => addProduct(p)}
                >
                  {qty > 0 && <span className="qty-pill">{fmtQty(qty)}</span>}
                  <div className="product-tile-name">{p.name}</div>
                  <div>
                    <div className="product-tile-price">{peso(p.price)}</div>
                    <div className={`product-tile-stock${low ? ' low' : ''}`}>
                      Stock: {fmtQty(p.stock)} {p.unit}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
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
        <BarcodeScannerModal onScan={handleBarcode} onClose={() => setShowScanner(false)} />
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
                  step="0.01"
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
              <button className="icon-btn icon-btn-dark" onClick={() => setShowCheckout(false)}>
                <X size={20} />
              </button>
            </div>

            {cart.map((line, i) => (
              <div className="row-between" key={`${line.productId ?? 'c'}-${i}`} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{line.name}</div>
                  <div className="list-sub">
                    {peso(line.unitPrice)}
                    {line.unitPrice < line.retailPrice ? ' (wholesale)' : ''} ·{' '}
                    {peso(round2(line.qty * line.unitPrice))}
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
                  <strong style={{ minWidth: 24, textAlign: 'center' }}>{fmtQty(line.qty)}</strong>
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

            <div className="field" style={{ marginTop: 12 }}>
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
            <div className="kv-row" style={{ fontSize: 18, fontWeight: 800 }}>
              <span>TOTAL</span>
              <span>{peso(totals.total)}</span>
            </div>

            <div className="seg-group" style={{ marginTop: 10 }}>
              {(['cash', 'gcash', 'utang'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  className={`seg-btn${payment === m ? ' active' : ''}`}
                  onClick={() => setPayment(m)}
                >
                  {m === 'gcash' ? 'GCash' : m === 'utang' ? 'Utang' : 'Cash'}
                </button>
              ))}
            </div>

            {payment === 'cash' && (
              <>
                <div className="field">
                  <label>Cash Received (default {peso(totals.total)})</label>
                  <input
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={cashStr}
                    onChange={(e) => setCashStr(e.target.value)}
                    placeholder={totals.total.toFixed(2)}
                  />
                </div>
                <div className="chip-row" style={{ paddingTop: 0 }}>
                  {[20, 50, 100, 200, 500, 1000].map((amt) => (
                    <button key={amt} className="chip" onClick={() => setCashStr(String(amt))}>
                      ₱{amt}
                    </button>
                  ))}
                </div>
                <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 12 }}>
                  Change: {peso(change)}
                </div>
              </>
            )}

            {payment === 'utang' && (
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
