export interface Branch {
  id: number;
  name: string;
  address: string;
}

export type UserRole = 'owner' | 'cashier';

export interface StaffUser {
  id: number;
  name: string;
  role: UserRole;
  pinHash: string;
  active: boolean;
}

export interface Category {
  id: number;
  name: string;
  parentId: number | null;
}

export interface WholesaleTier {
  minQty: number;
  price: number;
}

export interface Product {
  id: number;
  branchId: number;
  name: string;
  barcode: string;
  categoryId: number | null;
  unit: string;
  cost: number;
  price: number;
  stock: number;
  reorderLevel: number;
  expiryDate: string | null; // YYYY-MM-DD
  image?: string | null;
  active: boolean;
  createdAt: string;
  tiers: WholesaleTier[];
}

export interface Customer {
  id: number;
  branchId: number;
  name: string;
  phone: string;
  creditLimit: number | null;
}

export interface CartLine {
  productId: number | null; // null = quick custom item
  name: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
  retailPrice: number;
  tiers: WholesaleTier[];
  availableStock: number | null;
}

export interface SaleItem {
  id: number;
  saleId: number;
  productId: number | null;
  name: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

export type PaymentMethod = 'cash' | 'utang' | 'gcash' | 'split';

export interface Sale {
  id: number;
  branchId: number;
  userId: number;
  createdAt: string;
  subtotal: number;
  discount: number;
  total: number;
  costTotal: number;
  paymentMethod: PaymentMethod;
  cashReceived: number;
  change: number;
  customerId: number | null;
  voided: boolean;
  items: SaleItem[];
  cashPaid?: number;
  gcashPaid?: number;
  utangPaid?: number;
}

export type UtangEntryType = 'charge' | 'payment';

export interface UtangEntry {
  id: number;
  branchId: number;
  customerId: number;
  createdAt: string;
  type: UtangEntryType;
  amount: number;
  saleId: number | null;
  dueDate: string | null;
  note: string;
}

export interface Expense {
  id: number;
  branchId: number;
  createdAt: string;
  category: string;
  amount: number;
  note: string;
  userId: number;
}

export interface CashSession {
  id: number;
  branchId: number;
  openedAt: string;
  openingCash: number;
  closedAt: string | null;
  countedCash: number | null;
  userId: number;
}

export type CashMovementType = 'in' | 'out';

export interface CashMovement {
  id: number;
  branchId: number;
  createdAt: string;
  type: CashMovementType;
  amount: number;
  note: string;
}

export type GCashMovementType = 'topup' | 'withdraw';

export interface GCashMovement {
  id: number;
  branchId: number;
  createdAt: string;
  type: GCashMovementType;
  amount: number;
  note: string;
}

export type EServiceKind = 'gcash_in' | 'gcash_out' | 'eload' | 'bills';

export interface EService {
  id: number;
  branchId: number;
  createdAt: string;
  kind: EServiceKind;
  amount: number;
  fee: number;
  cashReceived: number;
  change: number;
  reference: string;
  note: string;
  userId: number;
}

export type StockMoveReason = 'sale' | 'restock' | 'adjust' | 'loss' | 'void';

export interface StockMove {
  id: number;
  productId: number;
  createdAt: string;
  qtyDelta: number;
  reason: StockMoveReason;
  unitCost: number;
  note: string;
}

export interface HeldCart {
  id: string;
  label: string;
  createdAt: string;
  discount: number;
  lines: CartLine[];
}

export interface StoreSettings {
  storeName: string;
  activeBranchId: number;
  lockEnabled: boolean;
  expiryWarnDays: number;
  lastBackupAt?: string | null;
  darkMode?: boolean;
  gcashOpeningBalance?: number;
  gcashOpeningAt?: string | null;
}

export interface StoreState {
  app: 'tindapro';
  version: 1;
  nextId: number;
  settings: StoreSettings;
  branches: Branch[];
  users: StaffUser[];
  categories: Category[];
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  utangEntries: UtangEntry[];
  expenses: Expense[];
  cashSessions: CashSession[];
  cashMovements: CashMovement[];
  gcashMovements?: GCashMovement[];
  eservices: EService[];
  stockMoves: StockMove[];
}
