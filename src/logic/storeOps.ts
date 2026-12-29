import {
  CartLine,
  CashMovementType,
  EServiceKind,
  GCashMovementType,
  PaymentMethod,
  Sale,
  SaleItem,
  StaffUser,
  StockMoveReason,
  StoreState,
  UserRole,
  UtangEntryType,
  WholesaleTier,
} from '../types';
import { hashPin, round2 } from '../utils/format';
import { calcChange, cartTotals, salePaymentSplit } from './pricing';

export class UnauthorizedError extends Error {
  constructor(action: string) {
    super(`Only the owner can ${action}.`);
    this.name = 'UnauthorizedError';
  }
}

export function createEmptyState(): StoreState {
  return {
    app: 'tindapro',
    version: 1,
    nextId: 1,
    settings: {
      storeName: 'TindaPro',
      activeBranchId: 0,
      lockEnabled: false,
      expiryWarnDays: 7,
    },
    branches: [],
    users: [],
    categories: [],
    products: [],
    customers: [],
    sales: [],
    utangEntries: [],
    expenses: [],
    cashSessions: [],
    cashMovements: [],
    gcashMovements: [],
    eservices: [],
    stockMoves: [],
  };
}

function allocId(state: StoreState): number {
  const id = state.nextId;
  state.nextId += 1;
  return id;
}

function requireOwner(user: StaffUser | null, action: string): void {
  if (!user || user.role !== 'owner') {
    throw new UnauthorizedError(action);
  }
}

function clone<T>(x: T): T {
  return structuredClone(x);
}

export function opCompleteOnboarding(
  prev: StoreState,
  params: { storeName: string; branchName: string; ownerName: string; pin?: string },
): { state: StoreState; user: StaffUser } {
  const s = clone(prev);
  const branchId = allocId(s);
  s.branches.push({ id: branchId, name: params.branchName.trim(), address: '' });

  const user: StaffUser = {
    id: allocId(s),
    name: params.ownerName.trim(),
    role: 'owner',
    pinHash: hashPin((params.pin ?? '1234').trim() || '1234'),
    active: true,
  };
  s.users.push(user);

  s.settings.storeName = params.storeName.trim();
  s.settings.activeBranchId = branchId;

  for (const name of [
    'Drinks',
    'Snacks',
    'Canned Goods',
    'Noodles',
    'Toiletries',
    'Household',
    'Rice & Grains',
  ]) {
    s.categories.push({ id: allocId(s), name, parentId: null });
  }
  return { state: s, user };
}

export function opAddCategory(
  prev: StoreState,
  user: StaffUser | null,
  name: string,
  parentId: number | null = null,
): { state: StoreState; id: number } {
  requireOwner(user, 'add categories');
  const s = clone(prev);
  const id = allocId(s);
  s.categories.push({ id, name: name.trim(), parentId });
  return { state: s, id };
}

export function opSaveProduct(
  prev: StoreState,
  user: StaffUser | null,
  params: {
    id?: number;
    name: string;
    barcode?: string;
    categoryId?: number | null;
    unit?: string;
    cost: number;
    price: number;
    stock: number;
    reorderLevel?: number;
    expiryDate?: string | null;
    image?: string | null;
    active?: boolean;
    tiers?: WholesaleTier[];
  },
): { state: StoreState; id: number } {
  requireOwner(user, 'edit products');
  const s = clone(prev);
  const now = new Date().toISOString();
  const branchId = s.settings.activeBranchId;
  const cleanTiers = (params.tiers ?? [])
    .filter((t) => t.minQty > 0 && t.price >= 0)
    .map((t) => ({ minQty: t.minQty, price: round2(t.price) }))
    .sort((a, b) => a.minQty - b.minQty);

  const cleanExpiry = params.expiryDate?.trim() ? params.expiryDate.trim() : null;

  if (params.id === undefined) {
    const id = allocId(s);
    s.products.push({
      id,
      branchId,
      name: params.name.trim(),
      barcode: (params.barcode ?? '').trim(),
      categoryId: params.categoryId ?? null,
      unit: (params.unit ?? '').trim() || 'pc',
      cost: round2(params.cost),
      price: round2(params.price),
      stock: params.stock,
      reorderLevel: params.reorderLevel ?? 0,
      expiryDate: cleanExpiry,
      image: params.image || null,
      active: params.active ?? true,
      createdAt: now,
      tiers: cleanTiers,
    });
    if (params.stock !== 0) {
      s.stockMoves.push({
        id: allocId(s),
        productId: id,
        createdAt: now,
        qtyDelta: params.stock,
        reason: 'restock',
        unitCost: round2(params.cost),
        note: 'Initial stock',
      });
    }
    return { state: s, id };
  }

  const idx = s.products.findIndex((p) => p.id === params.id);
  if (idx < 0) throw new Error('Product not found');
  const existing = s.products[idx];
  s.products[idx] = {
    ...existing,
    name: params.name.trim(),
    barcode: (params.barcode ?? '').trim(),
    categoryId: params.categoryId ?? null,
    unit: (params.unit ?? '').trim() || 'pc',
    cost: round2(params.cost),
    price: round2(params.price),
    stock: params.stock,
    reorderLevel: params.reorderLevel ?? 0,
    expiryDate: cleanExpiry,
    image: params.image !== undefined ? (params.image || null) : (existing.image ?? null),
    active: params.active ?? true,
    tiers: cleanTiers,
  };
  return { state: s, id: params.id };
}

export function opAdjustStock(
  prev: StoreState,
  user: StaffUser | null,
  params: {
    productId: number;
    qtyDelta: number;
    reason: Extract<StockMoveReason, 'restock' | 'adjust' | 'loss'>;
    unitCost?: number;
    note?: string;
  },
): StoreState {
  requireOwner(user, 'adjust stock');
  const s = clone(prev);
  const prod = s.products.find((p) => p.id === params.productId);
  if (!prod) return s;
  const newCost =
    params.reason === 'restock' && params.unitCost !== undefined
      ? round2(params.unitCost)
      : prod.cost;
  prod.stock = Math.round((prod.stock + params.qtyDelta) * 10000) / 10000;
  prod.cost = newCost;
  s.stockMoves.push({
    id: allocId(s),
    productId: prod.id,
    createdAt: new Date().toISOString(),
    qtyDelta: params.qtyDelta,
    reason: params.reason,
    unitCost: newCost,
    note: (params.note ?? '').trim(),
  });
  return s;
}

export function opCheckout(
  prev: StoreState,
  user: StaffUser,
  params: {
    cart: CartLine[];
    paymentMethod: PaymentMethod;
    discount: number;
    cashReceived: number;
    customerId?: number | null;
    dueDate?: string | null;
    note?: string;
    split?: { cashTendered: number; gcashPaid: number };
  },
): { state: StoreState; sale: Sale } {
  if (params.cart.length === 0) throw new Error('Cart is empty');
  const s = clone(prev);
  const now = new Date().toISOString();
  const branchId = s.settings.activeBranchId;
  const totals = cartTotals(params.cart, params.discount);

  let received = 0;
  let change = 0;
  let cashPaid: number | undefined;
  let gcashPaid: number | undefined;
  let utangPaid: number | undefined;
  let saleCustomerId: number | null = null;

  if (params.paymentMethod === 'split') {
    const g = round2(Math.max(0, Math.min(totals.total, params.split?.gcashPaid ?? 0)));
    const remAfterGcash = round2(Math.max(0, totals.total - g));
    const tendered = round2(Math.max(0, params.split?.cashTendered ?? 0));
    const c = round2(Math.min(remAfterGcash, tendered));
    const u = round2(Math.max(0, remAfterGcash - c));
    if (u > 0 && !params.customerId) {
      throw new Error('Select a customer for remaining utang balance');
    }
    change = tendered > remAfterGcash ? round2(tendered - remAfterGcash) : 0;
    received = tendered;
    cashPaid = c;
    gcashPaid = g;
    utangPaid = u;
    saleCustomerId = u > 0 ? (params.customerId ?? null) : null;
  } else if (params.paymentMethod === 'utang') {
    if (!params.customerId) throw new Error('Select a customer for utang');
    saleCustomerId = params.customerId;
  } else if (params.paymentMethod === 'gcash') {
    received = totals.total;
  } else {
    change = calcChange(totals.total, params.cashReceived);
    received = round2(params.cashReceived);
  }

  const saleId = allocId(s);
  const items: SaleItem[] = [];
  for (const line of params.cart) {
    const lineTotal = round2(line.qty * line.unitPrice);
    items.push({
      id: allocId(s),
      saleId,
      productId: line.productId,
      name: line.name,
      qty: line.qty,
      unitPrice: round2(line.unitPrice),
      unitCost: round2(line.unitCost),
      lineTotal,
    });
    if (line.productId !== null) {
      const prod = s.products.find((p) => p.id === line.productId);
      if (prod) {
        prod.stock = Math.round((prod.stock - line.qty) * 10000) / 10000;
      }
      s.stockMoves.push({
        id: allocId(s),
        productId: line.productId,
        createdAt: now,
        qtyDelta: -line.qty,
        reason: 'sale',
        unitCost: round2(line.unitCost),
        note: `Sale #${saleId}`,
      });
    }
  }

  const sale: Sale = {
    id: saleId,
    branchId,
    userId: user.id,
    createdAt: now,
    subtotal: totals.subtotal,
    discount: totals.discount,
    total: totals.total,
    costTotal: totals.costTotal,
    paymentMethod: params.paymentMethod,
    cashReceived: received,
    change,
    customerId: saleCustomerId,
    voided: false,
    items,
    ...(params.paymentMethod === 'split'
      ? { cashPaid, gcashPaid, utangPaid }
      : {}),
  };
  s.sales.push(sale);

  const chargeAmount =
    params.paymentMethod === 'utang'
      ? totals.total
      : params.paymentMethod === 'split'
        ? (utangPaid ?? 0)
        : 0;
  if (chargeAmount > 0 && saleCustomerId) {
    s.utangEntries.push({
      id: allocId(s),
      branchId,
      customerId: saleCustomerId,
      createdAt: now,
      type: 'charge',
      amount: chargeAmount,
      saleId,
      dueDate: params.dueDate?.trim() ? params.dueDate.trim() : null,
      note: params.note?.trim() ? `Sale #${saleId} · ${params.note.trim()}` : `Sale #${saleId}`,
    });
  }

  return { state: s, sale };
}

export function opVoidSale(
  prev: StoreState,
  user: StaffUser | null,
  saleId: number,
): StoreState {
  requireOwner(user, 'void sales');
  const s = clone(prev);
  const sale = s.sales.find((x) => x.id === saleId);
  if (!sale || sale.voided) return s;

  const now = new Date().toISOString();
  sale.voided = true;
  for (const it of sale.items) {
    if (it.productId !== null) {
      const prod = s.products.find((p) => p.id === it.productId);
      if (prod) {
        prod.stock = Math.round((prod.stock + it.qty) * 10000) / 10000;
      }
      s.stockMoves.push({
        id: allocId(s),
        productId: it.productId,
        createdAt: now,
        qtyDelta: it.qty,
        reason: 'void',
        unitCost: it.unitCost,
        note: `Void sale #${saleId}`,
      });
    }
  }
  const utangReversed = salePaymentSplit(sale).utang;
  if (utangReversed > 0 && sale.customerId !== null) {
    s.utangEntries.push({
      id: allocId(s),
      branchId: sale.branchId,
      customerId: sale.customerId,
      createdAt: now,
      type: 'payment',
      amount: utangReversed,
      saleId,
      dueDate: null,
      note: `Void sale #${saleId}`,
    });
  }
  return s;
}

export function opSaveCustomer(
  prev: StoreState,
  params: { id?: number; name: string; phone?: string; creditLimit?: number | null },
): { state: StoreState; id: number } {
  const s = clone(prev);
  if (params.id === undefined) {
    const id = allocId(s);
    s.customers.push({
      id,
      branchId: s.settings.activeBranchId,
      name: params.name.trim(),
      phone: (params.phone ?? '').trim(),
      creditLimit: params.creditLimit ?? null,
    });
    return { state: s, id };
  }
  const c = s.customers.find((x) => x.id === params.id);
  if (!c) throw new Error('Customer not found');
  c.name = params.name.trim();
  c.phone = (params.phone ?? '').trim();
  c.creditLimit = params.creditLimit ?? null;
  return { state: s, id: params.id };
}

export function opAddUtangEntry(
  prev: StoreState,
  params: {
    customerId: number;
    type: UtangEntryType;
    amount: number;
    dueDate?: string | null;
    note?: string;
  },
): StoreState {
  const s = clone(prev);
  s.utangEntries.push({
    id: allocId(s),
    branchId: s.settings.activeBranchId,
    customerId: params.customerId,
    createdAt: new Date().toISOString(),
    type: params.type,
    amount: round2(params.amount),
    saleId: null,
    dueDate: params.dueDate?.trim() ? params.dueDate.trim() : null,
    note: (params.note ?? '').trim(),
  });
  return s;
}

export function opAddEService(
  prev: StoreState,
  user: StaffUser,
  params: {
    kind: EServiceKind;
    amount: number;
    fee: number;
    cashReceived: number;
    reference?: string;
    note?: string;
  },
): StoreState {
  const s = clone(prev);
  const due = params.kind === 'gcash_out' ? 0 : round2(params.amount + params.fee);
  const change = params.kind === 'gcash_out' ? 0 : calcChange(due, params.cashReceived);
  s.eservices.push({
    id: allocId(s),
    branchId: s.settings.activeBranchId,
    createdAt: new Date().toISOString(),
    kind: params.kind,
    amount: round2(params.amount),
    fee: round2(params.fee),
    cashReceived: params.kind === 'gcash_out' ? 0 : round2(params.cashReceived),
    change,
    reference: (params.reference ?? '').trim(),
    note: (params.note ?? '').trim(),
    userId: user.id,
  });
  return s;
}

export function opAddExpense(
  prev: StoreState,
  user: StaffUser,
  params: { category: string; amount: number; note?: string },
): StoreState {
  const s = clone(prev);
  s.expenses.push({
    id: allocId(s),
    branchId: s.settings.activeBranchId,
    createdAt: new Date().toISOString(),
    category: params.category.trim(),
    amount: round2(params.amount),
    note: (params.note ?? '').trim(),
    userId: user.id,
  });
  return s;
}

export function opOpenCashSession(
  prev: StoreState,
  user: StaffUser,
  openingCash: number,
): StoreState {
  const s = clone(prev);
  s.cashSessions.push({
    id: allocId(s),
    branchId: s.settings.activeBranchId,
    openedAt: new Date().toISOString(),
    openingCash: round2(openingCash),
    closedAt: null,
    countedCash: null,
    userId: user.id,
  });
  return s;
}

export function opCloseCashSession(
  prev: StoreState,
  sessionId: number,
  countedCash: number,
): StoreState {
  const s = clone(prev);
  const sess = s.cashSessions.find((x) => x.id === sessionId);
  if (!sess) return s;
  sess.closedAt = new Date().toISOString();
  sess.countedCash = round2(countedCash);
  return s;
}

export function opAddCashMovement(
  prev: StoreState,
  params: { type: CashMovementType; amount: number; note?: string },
): StoreState {
  const s = clone(prev);
  s.cashMovements.push({
    id: allocId(s),
    branchId: s.settings.activeBranchId,
    createdAt: new Date().toISOString(),
    type: params.type,
    amount: round2(params.amount),
    note: (params.note ?? '').trim(),
  });
  return s;
}

export function opAddBranch(
  prev: StoreState,
  user: StaffUser | null,
  name: string,
  address = '',
): StoreState {
  requireOwner(user, 'add branches');
  const s = clone(prev);
  s.branches.push({ id: allocId(s), name: name.trim(), address: address.trim() });
  return s;
}

export function opRenameBranch(
  prev: StoreState,
  user: StaffUser | null,
  id: number,
  name: string,
  address = '',
): StoreState {
  requireOwner(user, 'edit branches');
  const s = clone(prev);
  const b = s.branches.find((x) => x.id === id);
  if (b) {
    b.name = name.trim();
    b.address = address.trim();
  }
  return s;
}

export function opSwitchBranch(prev: StoreState, branchId: number): StoreState {
  const s = clone(prev);
  if (s.branches.some((b) => b.id === branchId)) {
    s.settings.activeBranchId = branchId;
  }
  return s;
}

export function opAddUser(
  prev: StoreState,
  actor: StaffUser | null,
  params: { name: string; role: UserRole; pin: string },
): StoreState {
  requireOwner(actor, 'manage users');
  const s = clone(prev);
  s.users.push({
    id: allocId(s),
    name: params.name.trim(),
    role: params.role,
    pinHash: hashPin(params.pin.trim()),
    active: true,
  });
  return s;
}

export function opUpdateUser(
  prev: StoreState,
  actor: StaffUser | null,
  params: { id: number; name: string; role: UserRole; active: boolean; newPin?: string },
): StoreState {
  requireOwner(actor, 'manage users');
  const s = clone(prev);
  const u = s.users.find((x) => x.id === params.id);
  if (!u) return s;
  u.name = params.name.trim();
  u.role = params.role;
  u.active = params.active;
  if (params.newPin && params.newPin.trim().length > 0) {
    u.pinHash = hashPin(params.newPin.trim());
  }
  return s;
}

export function opUpdateSettings(
  prev: StoreState,
  actor: StaffUser | null,
  patch: Partial<StoreState['settings']>,
): StoreState {
  requireOwner(actor, 'update settings');
  const s = clone(prev);
  s.settings = { ...s.settings, ...patch };
  return s;
}

export function opDeleteProduct(
  prev: StoreState,
  actor: StaffUser | null,
  productId: number,
): StoreState {
  requireOwner(actor, 'delete products');
  const s = clone(prev);
  s.products = s.products.filter((p) => p.id !== productId);
  s.stockMoves = s.stockMoves.filter((m) => m.productId !== productId);
  for (const sale of s.sales) {
    for (const it of sale.items) {
      if (it.productId === productId) it.productId = null;
    }
  }
  return s;
}

export function opDeleteStockMove(
  prev: StoreState,
  actor: StaffUser | null,
  moveId: number,
): StoreState {
  requireOwner(actor, 'delete stock entries');
  const s = clone(prev);
  const move = s.stockMoves.find((m) => m.id === moveId);
  if (!move || move.reason === 'sale' || move.reason === 'void') return s;
  const prod = s.products.find((p) => p.id === move.productId);
  if (prod) {
    prod.stock = Math.round((prod.stock - move.qtyDelta) * 10000) / 10000;
  }
  s.stockMoves = s.stockMoves.filter((m) => m.id !== moveId);
  return s;
}

export function opDeleteSale(
  prev: StoreState,
  actor: StaffUser | null,
  saleId: number,
): StoreState {
  requireOwner(actor, 'delete sales');
  const s = clone(prev);
  const sale = s.sales.find((x) => x.id === saleId);
  if (!sale) return s;
  if (!sale.voided) {
    for (const it of sale.items) {
      if (it.productId !== null) {
        const prod = s.products.find((p) => p.id === it.productId);
        if (prod) {
          prod.stock = Math.round((prod.stock + it.qty) * 10000) / 10000;
        }
      }
    }
  }
  const saleNote = `Sale #${saleId}`;
  const voidNote = `Void sale #${saleId}`;
  s.stockMoves = s.stockMoves.filter((m) => m.note !== saleNote && m.note !== voidNote);
  s.utangEntries = s.utangEntries.filter((e) => e.saleId !== saleId);
  s.sales = s.sales.filter((x) => x.id !== saleId);
  return s;
}

export function opDeleteCustomer(
  prev: StoreState,
  actor: StaffUser | null,
  customerId: number,
): StoreState {
  requireOwner(actor, 'delete customers');
  const s = clone(prev);
  s.customers = s.customers.filter((c) => c.id !== customerId);
  s.utangEntries = s.utangEntries.filter((e) => e.customerId !== customerId);
  for (const sale of s.sales) {
    if (sale.customerId === customerId) sale.customerId = null;
  }
  return s;
}

export function opDeleteUtangEntry(
  prev: StoreState,
  actor: StaffUser | null,
  entryId: number,
): StoreState {
  requireOwner(actor, 'delete utang entries');
  const s = clone(prev);
  s.utangEntries = s.utangEntries.filter((e) => e.id !== entryId);
  return s;
}

export function opDeleteExpense(
  prev: StoreState,
  actor: StaffUser | null,
  expenseId: number,
): StoreState {
  requireOwner(actor, 'delete expenses');
  const s = clone(prev);
  s.expenses = s.expenses.filter((e) => e.id !== expenseId);
  return s;
}

export function opDeleteEService(
  prev: StoreState,
  actor: StaffUser | null,
  eserviceId: number,
): StoreState {
  requireOwner(actor, 'delete e-service logs');
  const s = clone(prev);
  s.eservices = s.eservices.filter((e) => e.id !== eserviceId);
  return s;
}

export function opDeleteCashMovement(
  prev: StoreState,
  actor: StaffUser | null,
  movementId: number,
): StoreState {
  requireOwner(actor, 'delete cash movements');
  const s = clone(prev);
  s.cashMovements = s.cashMovements.filter((m) => m.id !== movementId);
  return s;
}

export function opDeleteCashSession(
  prev: StoreState,
  actor: StaffUser | null,
  sessionId: number,
): StoreState {
  requireOwner(actor, 'delete cash shifts');
  const s = clone(prev);
  s.cashSessions = s.cashSessions.filter((cs) => cs.id !== sessionId);
  return s;
}

export function opSetGCashBalance(
  prev: StoreState,
  actor: StaffUser | null,
  balance: number,
): StoreState {
  requireOwner(actor, 'update GCash balance');
  const s = clone(prev);
  s.settings.gcashOpeningBalance = round2(balance);
  s.settings.gcashOpeningAt = new Date().toISOString();
  return s;
}

export function opAddGCashMovement(
  prev: StoreState,
  actor: StaffUser | null,
  params: { type: GCashMovementType; amount: number; note?: string },
): StoreState {
  requireOwner(actor, 'manage GCash wallet');
  const s = clone(prev);
  const list = s.gcashMovements ?? [];
  list.push({
    id: allocId(s),
    branchId: s.settings.activeBranchId,
    createdAt: new Date().toISOString(),
    type: params.type,
    amount: round2(params.amount),
    note: (params.note ?? '').trim(),
  });
  s.gcashMovements = list;
  return s;
}

export function opDeleteGCashMovement(
  prev: StoreState,
  actor: StaffUser | null,
  id: number,
): StoreState {
  requireOwner(actor, 'manage GCash wallet');
  const s = clone(prev);
  s.gcashMovements = (s.gcashMovements ?? []).filter((m) => m.id !== id);
  return s;
}

export function opBulkRestock(
  prev: StoreState,
  actor: StaffUser | null,
  params: {
    items: Array<{ productId: number; qty: number; unitCost: number }>;
    recordExpense?: boolean;
    note?: string;
  },
): StoreState {
  requireOwner(actor, 'adjust stock');
  const s = clone(prev);
  const now = new Date().toISOString();
  let totalCost = 0;
  let appliedCount = 0;
  const noteText = params.note?.trim() || 'Bulk restock';

  for (const item of params.items) {
    const qty = Number(item.qty) || 0;
    if (qty <= 0) continue;
    const prod = s.products.find((p) => p.id === item.productId);
    if (!prod) continue;
    const unitCost = round2(Number.isFinite(item.unitCost) ? item.unitCost : prod.cost);
    prod.stock = Math.round((prod.stock + qty) * 10000) / 10000;
    prod.cost = unitCost;
    s.stockMoves.push({
      id: allocId(s),
      productId: prod.id,
      createdAt: now,
      qtyDelta: qty,
      reason: 'restock',
      unitCost,
      note: noteText,
    });
    totalCost += qty * unitCost;
    appliedCount += 1;
  }

  const roundedTotal = round2(totalCost);
  if (params.recordExpense && roundedTotal > 0 && actor) {
    s.expenses.push({
      id: allocId(s),
      branchId: s.settings.activeBranchId,
      createdAt: now,
      category: 'Restock / Supplies',
      amount: roundedTotal,
      note: params.note?.trim() || `Bulk restock (${appliedCount} items)`,
      userId: actor.id,
    });
  }
  return s;
}

const REQUIRED_ARRAY_KEYS: Array<keyof StoreState> = [
  'branches',
  'users',
  'categories',
  'products',
  'customers',
  'sales',
  'utangEntries',
  'expenses',
  'cashSessions',
  'cashMovements',
  'eservices',
  'stockMoves',
];

export function opParseAndValidateBackup(jsonText: string): StoreState {
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file is not a valid JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'tindapro' || obj.version !== 1) {
    throw new Error('Backup file is not a valid TindaPro v1 backup.');
  }
  if (!obj.settings || typeof obj.settings !== 'object' || typeof obj.nextId !== 'number') {
    throw new Error('Backup file is missing required store metadata.');
  }
  for (const key of REQUIRED_ARRAY_KEYS) {
    if (!Array.isArray(obj[key])) {
      throw new Error(`Backup file is missing "${key}" list.`);
    }
  }
  return parsed as StoreState;
}
