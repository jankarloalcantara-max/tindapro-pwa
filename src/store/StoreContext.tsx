import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { loadStoreState, requestPersistentStorage, saveStoreState } from '../db/storage';
import { computeAlerts, customerBalance, isCustomerOverdue, StoreAlerts } from '../logic/alerts';
import { computeDrawerSummary, DrawerSummary } from '../logic/cash';
import { buildMarketList, MarketListItem } from '../logic/marketList';
import {
  computeGCashSummary,
  computeGCashWallet,
  computeStockSummary,
  GCashSummary,
  GCashWalletSummary,
  getTopSellerIds,
  needsBackupReminder,
  StockSummary,
} from '../logic/qol';
import { computeReport, ReportData } from '../logic/reports';
import {
  createEmptyState,
  opAddBranch,
  opAddCashMovement,
  opAddCategory,
  opAddEService,
  opAddExpense,
  opAddGCashMovement,
  opAddUser,
  opAddUtangEntry,
  opAdjustStock,
  opBulkRestock,
  opCheckout,
  opCloseCashSession,
  opCompleteOnboarding,
  opDeleteCashMovement,
  opDeleteCashSession,
  opDeleteCustomer,
  opDeleteEService,
  opDeleteExpense,
  opDeleteGCashMovement,
  opDeleteProduct,
  opDeleteSale,
  opDeleteStockMove,
  opDeleteUtangEntry,
  opOpenCashSession,
  opParseAndValidateBackup,
  opRenameBranch,
  opSaveCustomer,
  opSaveProduct,
  opSetGCashBalance,
  opSwitchBranch,
  opUpdateSettings,
  opUpdateUser,
  opVoidSale,
} from '../logic/storeOps';
import {
  Branch,
  CartLine,
  CashMovementType,
  Customer,
  EServiceKind,
  GCashMovementType,
  PaymentMethod,
  Product,
  Sale,
  StaffUser,
  StockMoveReason,
  StoreState,
  UserRole,
  UtangEntryType,
  WholesaleTier,
} from '../types';
import { dayKey, hashPin, round2 } from '../utils/format';

export interface CustomerView extends Customer {
  balance: number;
  overdue: boolean;
}

interface StoreContextValue {
  ready: boolean;
  state: StoreState;
  needsOnboarding: boolean;
  locked: boolean;
  currentUser: StaffUser | null;
  isOwner: boolean;
  activeBranch: Branch | null;
  branchId: number;
  branchProducts: Product[];
  branchCustomers: CustomerView[];
  totalUtangOutstanding: number;
  stockSummary: StockSummary;
  alerts: StoreAlerts;
  marketList: MarketListItem[];
  drawerSummary: DrawerSummary;
  todayStats: { revenue: number; profit: number; count: number };
  todayGCash: GCashSummary;
  gcashWallet: GCashWalletSummary;
  topSellerIds: number[];
  backupReminder: { show: boolean; daysAgo: number | null };

  completeOnboarding: (p: {
    storeName: string;
    branchName: string;
    ownerName: string;
    pin?: string;
  }) => Promise<void>;
  loginWithPin: (user: StaffUser, pin: string) => boolean;
  lock: () => void;
  logout: () => void;

  addCategory: (name: string, parentId?: number | null) => number;
  saveProduct: (p: {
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
  }) => number;
  adjustStock: (p: {
    productId: number;
    qtyDelta: number;
    reason: Extract<StockMoveReason, 'restock' | 'adjust' | 'loss'>;
    unitCost?: number;
    note?: string;
  }) => void;
  bulkRestock: (p: {
    items: Array<{ productId: number; qty: number; unitCost: number }>;
    recordExpense?: boolean;
    note?: string;
  }) => void;
  findByBarcode: (code: string) => Product | null;

  checkout: (p: {
    cart: CartLine[];
    paymentMethod: PaymentMethod;
    discount: number;
    cashReceived: number;
    customerId?: number | null;
    dueDate?: string | null;
    note?: string;
    split?: { cashTendered: number; gcashPaid: number };
  }) => Sale;
  voidSale: (saleId: number) => void;
  deleteProduct: (productId: number) => void;
  deleteStockMove: (moveId: number) => void;
  deleteSale: (saleId: number) => void;
  deleteCustomer: (customerId: number) => void;
  deleteUtangEntry: (entryId: number) => void;
  deleteExpense: (expenseId: number) => void;
  deleteEService: (eserviceId: number) => void;
  deleteCashMovement: (movementId: number) => void;
  deleteCashSession: (sessionId: number) => void;

  saveCustomer: (p: {
    id?: number;
    name: string;
    phone?: string;
    creditLimit?: number | null;
  }) => number;
  addUtangEntry: (p: {
    customerId: number;
    type: UtangEntryType;
    amount: number;
    dueDate?: string | null;
    note?: string;
  }) => void;

  addEService: (p: {
    kind: EServiceKind;
    amount: number;
    fee: number;
    cashReceived: number;
    reference?: string;
    note?: string;
  }) => void;
  addExpense: (p: { category: string; amount: number; note?: string }) => void;

  openCashSession: (openingCash: number) => void;
  closeCashSession: (sessionId: number, countedCash: number) => void;
  addCashMovement: (p: { type: CashMovementType; amount: number; note?: string }) => void;
  setGCashBalance: (balance: number) => void;
  addGCashMovement: (p: { type: GCashMovementType; amount: number; note?: string }) => void;
  deleteGCashMovement: (id: number) => void;

  getReport: (fromIso: string, toIso: string) => ReportData;
  getGCashSummary: (fromIso: string, toIso: string) => GCashSummary;

  addBranch: (name: string, address?: string) => void;
  renameBranch: (id: number, name: string, address?: string) => void;
  switchBranch: (branchId: number) => void;
  addUser: (p: { name: string; role: UserRole; pin: string }) => void;
  updateUser: (p: {
    id: number;
    name: string;
    role: UserRole;
    active: boolean;
    newPin?: string;
  }) => void;
  updateSettings: (patch: Partial<StoreState['settings']>) => void;

  exportBackupJson: () => string;
  restoreBackupJson: (jsonText: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function pickDefaultUser(users: StaffUser[]): StaffUser | null {
  return users.find((u) => u.active && u.role === 'owner') ?? users.find((u) => u.active) ?? null;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<StoreState>(() => createEmptyState());
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let active = true;
    loadStoreState()
      .then((loaded) => {
        if (!active) return;
        setState(loaded);
        const onboarded = loaded.branches.length > 0 && loaded.users.length > 0;
        if (onboarded) {
          setCurrentUser(pickDefaultUser(loaded.users));
        }
        setLocked(false);
        setReady(true);
        void requestPersistentStorage();
      })
      .catch(() => {
        if (!active) return;
        setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.darkMode ? 'dark' : 'light';
  }, [state.settings.darkMode]);

  const commit = useCallback((next: StoreState) => {
    setState(next);
    void saveStoreState(next);
  }, []);

  const needsOnboarding = state.branches.length === 0 || state.users.length === 0;
  const activeBranch = useMemo(
    () =>
      state.branches.find((b) => b.id === state.settings.activeBranchId) ??
      state.branches[0] ??
      null,
    [state.branches, state.settings.activeBranchId],
  );
  const branchId = activeBranch?.id ?? 0;

  const branchProducts = useMemo(
    () =>
      state.products
        .filter((p) => p.branchId === branchId)
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
    [state.products, branchId],
  );

  const branchUtang = useMemo(
    () => state.utangEntries.filter((e) => e.branchId === branchId),
    [state.utangEntries, branchId],
  );

  const branchCustomers: CustomerView[] = useMemo(() => {
    const today = dayKey(new Date());
    return state.customers
      .filter((c) => c.branchId === branchId)
      .map((c) => ({
        ...c,
        balance: customerBalance(c.id, branchUtang),
        overdue: isCustomerOverdue(c.id, branchUtang, today),
      }))
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }, [state.customers, branchId, branchUtang]);

  const totalUtangOutstanding = useMemo(
    () =>
      round2(
        branchCustomers.filter((c) => c.balance > 0).reduce((s, c) => s + c.balance, 0),
      ),
    [branchCustomers],
  );

  const alerts = useMemo(
    () =>
      computeAlerts({
        products: branchProducts,
        customers: state.customers.filter((c) => c.branchId === branchId),
        entries: branchUtang,
        expiryWarnDays: state.settings.expiryWarnDays,
      }),
    [branchProducts, state.customers, branchId, branchUtang, state.settings.expiryWarnDays],
  );

  const stockSummary = useMemo(() => computeStockSummary(branchProducts), [branchProducts]);

  const marketList = useMemo(() => buildMarketList(branchProducts), [branchProducts]);
  const drawerSummary = useMemo(() => computeDrawerSummary(state, branchId), [state, branchId]);
  const topSellerIds = useMemo(
    () => getTopSellerIds(state.sales, branchId, 30),
    [state.sales, branchId],
  );
  const backupReminder = useMemo(
    () => needsBackupReminder(state.settings.lastBackupAt, state.sales.length),
    [state.settings.lastBackupAt, state.sales.length],
  );

  const todayStats = useMemo(() => {
    const now = new Date();
    const startIso = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const todaySales = state.sales.filter(
      (s) => s.branchId === branchId && !s.voided && s.createdAt >= startIso,
    );
    const revenue = round2(todaySales.reduce((acc, s) => acc + s.total, 0));
    const profit = round2(todaySales.reduce((acc, s) => acc + (s.total - s.costTotal), 0));
    return { revenue, profit, count: todaySales.length };
  }, [state.sales, branchId]);

  const todayGCash = useMemo(() => {
    const now = new Date();
    const startIso = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const endIso = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
    return computeGCashSummary(state, branchId, startIso, endIso);
  }, [state, branchId]);

  const gcashWallet = useMemo(() => computeGCashWallet(state, branchId), [state, branchId]);

  const value: StoreContextValue = {
    ready,
    state,
    needsOnboarding,
    locked,
    currentUser,
    isOwner: currentUser?.role === 'owner',
    activeBranch,
    branchId,
    branchProducts,
    branchCustomers,
    totalUtangOutstanding,
    stockSummary,
    alerts,
    marketList,
    drawerSummary,
    todayStats,
    todayGCash,
    gcashWallet,
    topSellerIds,
    backupReminder,

    completeOnboarding: async (p) => {
      const { state: next, user } = opCompleteOnboarding(state, p);
      commit(next);
      setCurrentUser(user);
      setLocked(false);
    },
    loginWithPin: (user, pin) => {
      if (!user.active || user.pinHash !== hashPin(pin.trim())) return false;
      setCurrentUser(user);
      setLocked(false);
      return true;
    },
    lock: () => {
      if (!needsOnboarding) setLocked(true);
    },
    logout: () => {
      setCurrentUser(null);
      setLocked(true);
    },

    addCategory: (name, parentId = null) => {
      const { state: next, id } = opAddCategory(state, currentUser, name, parentId);
      commit(next);
      return id;
    },
    saveProduct: (p) => {
      const { state: next, id } = opSaveProduct(state, currentUser, p);
      commit(next);
      return id;
    },
    adjustStock: (p) => commit(opAdjustStock(state, currentUser, p)),
    bulkRestock: (p) => commit(opBulkRestock(state, currentUser, p)),
    findByBarcode: (code) => {
      const clean = code.trim();
      if (!clean) return null;
      return branchProducts.find((p) => p.active && p.barcode === clean) ?? null;
    },

    checkout: (p) => {
      if (!currentUser) throw new Error('Not signed in');
      const { state: next, sale } = opCheckout(state, currentUser, p);
      commit(next);
      return sale;
    },
    voidSale: (saleId) => commit(opVoidSale(state, currentUser, saleId)),
    deleteProduct: (productId) => commit(opDeleteProduct(state, currentUser, productId)),
    deleteStockMove: (moveId) => commit(opDeleteStockMove(state, currentUser, moveId)),
    deleteSale: (saleId) => commit(opDeleteSale(state, currentUser, saleId)),
    deleteCustomer: (customerId) => commit(opDeleteCustomer(state, currentUser, customerId)),
    deleteUtangEntry: (entryId) => commit(opDeleteUtangEntry(state, currentUser, entryId)),
    deleteExpense: (expenseId) => commit(opDeleteExpense(state, currentUser, expenseId)),
    deleteEService: (eserviceId) => commit(opDeleteEService(state, currentUser, eserviceId)),
    deleteCashMovement: (movementId) =>
      commit(opDeleteCashMovement(state, currentUser, movementId)),
    deleteCashSession: (sessionId) => commit(opDeleteCashSession(state, currentUser, sessionId)),

    saveCustomer: (p) => {
      const { state: next, id } = opSaveCustomer(state, p);
      commit(next);
      return id;
    },
    addUtangEntry: (p) => commit(opAddUtangEntry(state, p)),

    addEService: (p) => {
      if (!currentUser) return;
      commit(opAddEService(state, currentUser, p));
    },
    addExpense: (p) => {
      if (!currentUser) return;
      commit(opAddExpense(state, currentUser, p));
    },

    openCashSession: (openingCash) => {
      if (!currentUser) return;
      commit(opOpenCashSession(state, currentUser, openingCash));
    },
    closeCashSession: (sessionId, countedCash) =>
      commit(opCloseCashSession(state, sessionId, countedCash)),
    addCashMovement: (p) => commit(opAddCashMovement(state, p)),
    setGCashBalance: (balance) => commit(opSetGCashBalance(state, currentUser, balance)),
    addGCashMovement: (p) => commit(opAddGCashMovement(state, currentUser, p)),
    deleteGCashMovement: (id) => commit(opDeleteGCashMovement(state, currentUser, id)),

    getReport: (fromIso, toIso) => computeReport(state, branchId, fromIso, toIso),
    getGCashSummary: (fromIso, toIso) => computeGCashSummary(state, branchId, fromIso, toIso),

    addBranch: (name, address) => commit(opAddBranch(state, currentUser, name, address)),
    renameBranch: (id, name, address) =>
      commit(opRenameBranch(state, currentUser, id, name, address)),
    switchBranch: (id) => commit(opSwitchBranch(state, id)),
    addUser: (p) => commit(opAddUser(state, currentUser, p)),
    updateUser: (p) => {
      const next = opUpdateUser(state, currentUser, p);
      commit(next);
      if (currentUser && currentUser.id === p.id) {
        const updated = next.users.find((u) => u.id === p.id);
        setCurrentUser(updated && updated.active ? updated : null);
      }
    },
    updateSettings: (patch) => commit(opUpdateSettings(state, currentUser, patch)),

    exportBackupJson: () => {
      if (currentUser?.role !== 'owner') {
        throw new Error('Only the owner can export backups.');
      }
      const nowIso = new Date().toISOString();
      const stamped: StoreState = {
        ...state,
        settings: { ...state.settings, lastBackupAt: nowIso },
      };
      commit(stamped);
      return JSON.stringify(stamped, null, 2);
    },
    restoreBackupJson: (jsonText) => {
      if (currentUser?.role !== 'owner') {
        throw new Error('Only the owner can restore backups.');
      }
      const restored = opParseAndValidateBackup(jsonText);
      commit(restored);
      setCurrentUser(pickDefaultUser(restored.users));
      setLocked(false);
    },
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
