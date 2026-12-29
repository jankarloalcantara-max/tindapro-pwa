import { describe, expect, it } from 'vitest';
import { computeAlerts, customerBalance } from './alerts';
import { computeDrawerSummary, eserviceDrawerDelta, expectedDrawerCash } from './cash';
import { buildMarketList } from './marketList';
import { calcChange, cartTotals, salePaymentSplit, unitPrice } from './pricing';
import {
  addCashBill,
  calcEServiceFee,
  calcGCashFee,
  categoryColor,
  computeGCashSummary,
  computeGCashWallet,
  computeStockSummary,
  formatClosingReport,
  formatUtangReminder,
  getTopSellerIds,
  needsBackupReminder,
  qtyFromPesoAmount,
} from './qol';
import { fmtCount } from '../utils/format';
import { computeReport } from './reports';
import {
  createEmptyState,
  opAddCashMovement,
  opAddEService,
  opAddExpense,
  opAddGCashMovement,
  opAddUser,
  opAddUtangEntry,
  opAdjustStock,
  opBulkRestock,
  opCheckout,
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
  opSaveCustomer,
  opSaveProduct,
  opSetGCashBalance,
  opVoidSale,
  UnauthorizedError,
} from './storeOps';

describe('pricing', () => {
  it('applies highest qualifying wholesale tier', () => {
    const tiers = [
      { minQty: 6, price: 18 },
      { minQty: 12, price: 16.5 },
    ];
    expect(unitPrice(20, tiers, 1)).toBe(20);
    expect(unitPrice(20, tiers, 5)).toBe(20);
    expect(unitPrice(20, tiers, 6)).toBe(18);
    expect(unitPrice(20, tiers, 12)).toBe(16.5);
  });

  it('computes cart totals, clamps discount, and calculates change', () => {
    const lines = [
      {
        productId: 1,
        name: 'Coke',
        qty: 3,
        unitPrice: 15,
        unitCost: 11,
        retailPrice: 15,
        tiers: [],
        availableStock: 10,
      },
      {
        productId: 2,
        name: 'Noodles',
        qty: 2,
        unitPrice: 14,
        unitCost: 10,
        retailPrice: 14,
        tiers: [],
        availableStock: 10,
      },
    ];
    expect(cartTotals(lines, 5)).toEqual({
      subtotal: 73,
      discount: 5,
      total: 68,
      costTotal: 53,
    });
    expect(calcChange(68, 100)).toBe(32);
    expect(calcChange(68, 50)).toBe(0);
    expect(cartTotals(lines, 999).total).toBe(0);
  });
});

describe('cash drawer math', () => {
  it('calculates eservice deltas accurately', () => {
    expect(eserviceDrawerDelta('gcash_in', 500, 10)).toBe(510);
    expect(eserviceDrawerDelta('gcash_out', 500, 10)).toBe(-490);
    expect(eserviceDrawerDelta('eload', 50, 3)).toBe(53);
    expect(eserviceDrawerDelta('bills', 1200, 20)).toBe(1220);
  });

  it('aggregates expected drawer cash', () => {
    expect(
      expectedDrawerCash({
        openingCash: 1000,
        cashSales: 850.5,
        cashUtangPayments: 200,
        eserviceDelta: 20,
        expenses: 150.25,
        manualIn: 100,
        manualOut: 50,
      }),
    ).toBe(1970.25);
  });
});

describe('market list and alerts', () => {
  it('flags low stock and computes suggested qty/cost', () => {
    const list = buildMarketList([
      {
        id: 1,
        branchId: 1,
        name: 'Sardines',
        barcode: '',
        categoryId: null,
        unit: 'can',
        cost: 20,
        price: 25,
        stock: 3,
        reorderLevel: 5,
        expiryDate: null,
        active: true,
        createdAt: '2026-01-01',
        tiers: [],
      },
      {
        id: 2,
        branchId: 1,
        name: 'Candy',
        barcode: '',
        categoryId: null,
        unit: 'pc',
        cost: 1,
        price: 2,
        stock: 0,
        reorderLevel: 0,
        expiryDate: null,
        active: true,
        createdAt: '2026-01-01',
        tiers: [],
      },
    ]);
    expect(list).toHaveLength(1);
    expect(list[0].suggestedQty).toBe(7);
    expect(list[0].estimatedCost).toBe(140);
  });

  it('computes low stock, expiring, and overdue utang alerts', () => {
    const alerts = computeAlerts({
      products: [
        {
          id: 1,
          branchId: 1,
          name: 'Milk',
          barcode: '',
          categoryId: null,
          unit: 'pack',
          cost: 30,
          price: 40,
          stock: 2,
          reorderLevel: 3,
          expiryDate: '2026-06-15',
          active: true,
          createdAt: '2026-01-01',
          tiers: [],
        },
      ],
      customers: [{ id: 10, branchId: 1, name: 'Ate Nena', phone: '', creditLimit: null }],
      entries: [
        {
          id: 1,
          branchId: 1,
          customerId: 10,
          createdAt: '2026-05-01',
          type: 'charge',
          amount: 150,
          saleId: null,
          dueDate: '2026-06-01',
          note: '',
        },
      ],
      expiryWarnDays: 7,
      now: new Date(2026, 5, 10),
    });
    expect(alerts.totalCount).toBe(3);
    expect(alerts.summaryText).toBe('1 low stock · 1 expiring · 1 utang overdue');
  });
});

describe('full store workflow', () => {
  it('handles onboarding, checkout, utang, void, drawer, reports, role guards, and backup', () => {
    const { state: s1, user: owner } = opCompleteOnboarding(createEmptyState(), {
      storeName: 'Aling Rosa Store',
      branchName: 'Main',
      ownerName: 'Rosa',
      pin: '1234',
    });

    const { state: s2, id: pid } = opSaveProduct(s1, owner, {
      name: 'Coke Mismo',
      barcode: '4801981110011',
      cost: 11,
      price: 15,
      stock: 20,
      reorderLevel: 5,
      tiers: [{ minQty: 6, price: 13 }],
    });

    const s3 = opOpenCashSession(s2, owner, 500);
    const prod = s3.products[0];
    const wp = unitPrice(prod.price, prod.tiers, 6);
    expect(wp).toBe(13);

    const { state: s4 } = opCheckout(s3, owner, {
      cart: [
        {
          productId: pid,
          name: prod.name,
          qty: 6,
          unitPrice: wp,
          unitCost: prod.cost,
          retailPrice: prod.price,
          tiers: prod.tiers,
          availableStock: prod.stock,
        },
      ],
      paymentMethod: 'cash',
      discount: 0,
      cashReceived: 100,
    });
    expect(s4.products[0].stock).toBe(14);

    const { state: s5, id: cid } = opSaveCustomer(s4, { name: 'Mang Juan', creditLimit: 200 });
    const { state: s6, sale: utangSale } = opCheckout(s5, owner, {
      cart: [
        {
          productId: pid,
          name: prod.name,
          qty: 2,
          unitPrice: 15,
          unitCost: 11,
          retailPrice: 15,
          tiers: [],
          availableStock: 14,
        },
      ],
      paymentMethod: 'utang',
      discount: 0,
      cashReceived: 0,
      customerId: cid,
    });
    expect(s6.products[0].stock).toBe(12);
    expect(customerBalance(cid, s6.utangEntries)).toBe(30);

    // Voiding restores stock and zeroes balance
    const s7 = opVoidSale(s6, owner, utangSale.id);
    expect(s7.products[0].stock).toBe(14);
    expect(customerBalance(cid, s7.utangEntries)).toBe(0);

    // Manual utang payment + eservice + expense
    const s8 = opAddUtangEntry(s7, { customerId: cid, type: 'payment', amount: 20 });
    const s9 = opAddEService(s8, owner, {
      kind: 'gcash_in',
      amount: 100,
      fee: 10,
      cashReceived: 110,
    });
    const s10 = opAddExpense(s9, owner, { category: 'Utilities', amount: 25 });

    const drawer = computeDrawerSummary(s10, s10.settings.activeBranchId);
    // 500 open + 78 cashSale + 20 utangPay + 110 gcash_in - 25 expense = 683
    expect(drawer.expected).toBe(683);

    const rep = computeReport(
      s10,
      s10.settings.activeBranchId,
      '2020-01-01T00:00:00.000Z',
      '2099-01-01T00:00:00.000Z',
    );
    expect(rep.saleCount).toBe(1); // voided excluded
    expect(rep.revenue).toBe(78);
    expect(rep.grossProfit).toBe(12);
    expect(rep.eserviceFees).toBe(10);
    expect(rep.netProfit).toBe(-3); // 12 + 10 - 25

    // Cashier guard check
    const s11 = opAddUser(s10, owner, { name: 'Ben', role: 'cashier', pin: '0000' });
    const cashier = s11.users.find((u) => u.name === 'Ben')!;
    expect(() => opVoidSale(s11, cashier, s11.sales[0].id)).toThrow(UnauthorizedError);
    expect(() =>
      opSaveProduct(s11, cashier, { name: 'X', cost: 1, price: 2, stock: 1 }),
    ).toThrow(UnauthorizedError);

    // Backup round-trip validation
    const json = JSON.stringify(s11);
    const parsed = opParseAndValidateBackup(json);
    expect(parsed.products).toHaveLength(1);
    expect(() => opParseAndValidateBackup('{"foo":"bar"}')).toThrow();
  });
});

describe('qol helpers', () => {
  it('computes fractional qty from peso amount', () => {
    expect(qtyFromPesoAmount(20, 55)).toBe(0.364);
    expect(qtyFromPesoAmount(50, 100)).toBe(0.5);
    expect(qtyFromPesoAmount(0, 55)).toBe(0);
    expect(qtyFromPesoAmount(20, 0)).toBe(0);
  });

  it('ranks top sellers ignoring voided sales', () => {
    const { state: s1, user: owner } = opCompleteOnboarding(createEmptyState(), {
      storeName: 'Store',
      branchName: 'Main',
      ownerName: 'Owner',
      pin: '1234',
    });
    const { state: s2, id: p1 } = opSaveProduct(s1, owner, { name: 'A', cost: 5, price: 10, stock: 50 });
    const { state: s3, id: p2 } = opSaveProduct(s2, owner, { name: 'B', cost: 5, price: 10, stock: 50 });
    const { state: s4 } = opCheckout(s3, owner, {
      cart: [{ productId: p1, name: 'A', qty: 2, unitPrice: 10, unitCost: 5, retailPrice: 10, tiers: [], availableStock: 50 }],
      paymentMethod: 'cash',
      discount: 0,
      cashReceived: 20,
    });
    const { state: s5 } = opCheckout(s4, owner, {
      cart: [{ productId: p2, name: 'B', qty: 5, unitPrice: 10, unitCost: 5, retailPrice: 10, tiers: [], availableStock: 50 }],
      paymentMethod: 'cash',
      discount: 0,
      cashReceived: 50,
    });
    const { state: s6, sale: voided } = opCheckout(s5, owner, {
      cart: [{ productId: p1, name: 'A', qty: 20, unitPrice: 10, unitCost: 5, retailPrice: 10, tiers: [], availableStock: 48 }],
      paymentMethod: 'cash',
      discount: 0,
      cashReceived: 200,
    });
    const s7 = opVoidSale(s6, owner, voided.id);
    expect(getTopSellerIds(s7.sales, s7.settings.activeBranchId, 10)).toEqual([p2, p1]);
  });

  it('formats polite utang reminder and detects backup nudges', () => {
    const msg = formatUtangReminder({
      storeName: 'Kobins Store',
      customerName: 'Ate Chit',
      balance: 763,
      dateLabel: 'Dec 28, 2026',
      unpaidItemsSummary: ['2× Noodles (₱30.00)'],
    });
    expect(msg).toContain('Ate Chit');
    expect(msg).toContain('Kobins Store');
    expect(msg).toContain('763.00');
    expect(msg).toContain('2× Noodles');

    const now = new Date('2026-12-28T12:00:00Z');
    expect(needsBackupReminder(null, 0, now).show).toBe(false);
    expect(needsBackupReminder(null, 5, now).show).toBe(true);
    expect(needsBackupReminder('2026-12-25T12:00:00Z', 5, now)).toEqual({ show: false, daysAgo: 3 });
    expect(needsBackupReminder('2026-12-18T12:00:00Z', 5, now)).toEqual({ show: true, daysAgo: 10 });

    expect(categoryColor('Beverages').fg).toBe('#1565c0');
    expect(categoryColor('Snacks').fg).toBe('#ef6c00');
    expect(categoryColor('Food').fg).toBe('#2e7d32');
  });

  it('accumulates cash bill taps additively', () => {
    expect(addCashBill('', 50)).toBe('50');
    expect(addCashBill('50', 20)).toBe('70');
    expect(addCashBill('70', 10)).toBe('80');
    expect(addCashBill('12.5', 20)).toBe('32.5');
    expect(addCashBill('abc', 20)).toBe('20');
  });

  it('persists, preserves, and clears optional product image across backup', () => {
    const { state: s1, user: owner } = opCompleteOnboarding(createEmptyState(), {
      storeName: 'Store',
      branchName: 'Main',
      ownerName: 'Owner',
    });
    const sampleImg = 'data:image/jpeg;base64,/9j/4AAQ';
    const { state: s2, id: pid } = opSaveProduct(s1, owner, {
      name: 'Biscuit',
      cost: 5,
      price: 8,
      stock: 10,
      image: sampleImg,
    });
    expect(s2.products[0].image).toBe(sampleImg);

    // Omitting image on update preserves the existing photo.
    const { state: s3 } = opSaveProduct(s2, owner, {
      id: pid,
      name: 'Biscuit Updated',
      cost: 5,
      price: 9,
      stock: 10,
    });
    expect(s3.products[0].image).toBe(sampleImg);

    const parsed = opParseAndValidateBackup(JSON.stringify(s3));
    expect(parsed.products[0].image).toBe(sampleImg);

    // Explicit null removes the photo.
    const { state: s4 } = opSaveProduct(s3, owner, {
      id: pid,
      name: 'Biscuit Updated',
      cost: 5,
      price: 9,
      stock: 10,
      image: null,
    });
    expect(s4.products[0].image).toBeNull();
  });

  it('computes store stock summary ignoring inactive and clamping negative stock', () => {
    const summary = computeStockSummary([
      {
        id: 1,
        branchId: 1,
        name: 'Rice',
        barcode: '',
        categoryId: null,
        unit: 'kg',
        cost: 40,
        price: 55,
        stock: 10.5,
        reorderLevel: 2,
        expiryDate: null,
        active: true,
        createdAt: '2026-01-01',
        tiers: [],
      },
      {
        id: 2,
        branchId: 1,
        name: 'Sardines',
        barcode: '',
        categoryId: null,
        unit: 'can',
        cost: 20,
        price: 25,
        stock: 0,
        reorderLevel: 3,
        expiryDate: null,
        active: true,
        createdAt: '2026-01-01',
        tiers: [],
      },
      {
        id: 3,
        branchId: 1,
        name: 'Oversold Item',
        barcode: '',
        categoryId: null,
        unit: 'pc',
        cost: 5,
        price: 10,
        stock: -2,
        reorderLevel: 0,
        expiryDate: null,
        active: true,
        createdAt: '2026-01-01',
        tiers: [],
      },
      {
        id: 4,
        branchId: 1,
        name: 'Archived Item',
        barcode: '',
        categoryId: null,
        unit: 'pc',
        cost: 100,
        price: 200,
        stock: 50,
        reorderLevel: 0,
        expiryDate: null,
        active: false,
        createdAt: '2026-01-01',
        tiers: [],
      },
    ]);
    expect(summary).toEqual({
      productCount: 3,
      inStockCount: 1,
      outOfStockCount: 2,
      totalUnits: 10.5,
      costValue: 420,
      retailValue: 577.5,
      potentialProfit: 157.5,
    });
    expect(fmtCount(12698)).toBe('12,698');
  });

  it('safely deletes erroneous records while keeping stock, utang, and sales consistent', () => {
    const { state: s1, user: owner } = opCompleteOnboarding(createEmptyState(), {
      storeName: 'Store',
      branchName: 'Main',
      ownerName: 'Owner',
    });
    const { state: s2, id: pid } = opSaveProduct(s1, owner, {
      name: 'Coke',
      cost: 10,
      price: 15,
      stock: 10,
    });
    // Manual restock +5 => stock 15, then delete it => back to 10
    const s3 = opAdjustStock(s2, owner, {
      productId: pid,
      qtyDelta: 5,
      reason: 'restock',
      note: 'Typo',
    });
    expect(s3.products[0].stock).toBe(15);
    const restockMove = s3.stockMoves.find((m) => m.reason === 'restock' && m.note === 'Typo')!;
    const s4 = opDeleteStockMove(s3, owner, restockMove.id);
    expect(s4.products[0].stock).toBe(10);

    // Create utang sale of 2 => stock 8
    const { state: s5, id: cid } = opSaveCustomer(s4, { name: 'Juan' });
    const { state: s6, sale: activeSale } = opCheckout(s5, owner, {
      cart: [
        {
          productId: pid,
          name: 'Coke',
          qty: 2,
          unitPrice: 15,
          unitCost: 10,
          retailPrice: 15,
          tiers: [],
          availableStock: 10,
        },
      ],
      paymentMethod: 'utang',
      discount: 0,
      cashReceived: 0,
      customerId: cid,
    });
    expect(s6.products[0].stock).toBe(8);
    expect(s6.utangEntries).toHaveLength(1);

    // Deleting a sale-generated stock move is ignored
    const saleMove = s6.stockMoves.find((m) => m.reason === 'sale')!;
    expect(opDeleteStockMove(s6, owner, saleMove.id).stockMoves).toHaveLength(s6.stockMoves.length);

    // Deleting an active sale restores stock and removes linked utang entry
    const s7 = opDeleteSale(s6, owner, activeSale.id);
    expect(s7.sales).toHaveLength(0);
    expect(s7.utangEntries).toHaveLength(0);
    expect(s7.products[0].stock).toBe(10);

    // Voided sale deletion does NOT double-restore stock
    const { state: s8, sale: toVoid } = opCheckout(s7, owner, {
      cart: [
        {
          productId: pid,
          name: 'Coke',
          qty: 3,
          unitPrice: 15,
          unitCost: 10,
          retailPrice: 15,
          tiers: [],
          availableStock: 10,
        },
      ],
      paymentMethod: 'cash',
      discount: 0,
      cashReceived: 50,
    });
    const s9 = opVoidSale(s8, owner, toVoid.id);
    expect(s9.products[0].stock).toBe(10);
    const s10 = opDeleteSale(s9, owner, toVoid.id);
    expect(s10.sales).toHaveLength(0);
    expect(s10.products[0].stock).toBe(10);

    // Deleting a product keeps past sales history with nulled productId
    const { state: s11 } = opCheckout(s10, owner, {
      cart: [
        {
          productId: pid,
          name: 'Coke',
          qty: 1,
          unitPrice: 15,
          unitCost: 10,
          retailPrice: 15,
          tiers: [],
          availableStock: 10,
        },
      ],
      paymentMethod: 'utang',
      discount: 0,
      cashReceived: 0,
      customerId: cid,
    });
    const s12 = opDeleteProduct(s11, owner, pid);
    expect(s12.products).toHaveLength(0);
    expect(s12.sales[0].items[0].productId).toBeNull();
    expect(s12.stockMoves).toHaveLength(0);

    // Deleting customer removes utang entries and nulls sale.customerId
    const s13 = opAddUtangEntry(s12, { customerId: cid, type: 'payment', amount: 5 });
    const payId = s13.utangEntries.find((e) => e.type === 'payment')!.id;
    const s14 = opDeleteUtangEntry(s13, owner, payId);
    expect(s14.utangEntries.some((e) => e.id === payId)).toBe(false);
    const s15 = opDeleteCustomer(s14, owner, cid);
    expect(s15.customers).toHaveLength(0);
    expect(s15.utangEntries).toHaveLength(0);
    expect(s15.sales[0].customerId).toBeNull();

    // Expenses, e-services, cash movements, cash sessions + cashier guard
    const s16 = opAddExpense(s15, owner, { category: 'Other', amount: 50 });
    const s17 = opAddEService(s16, owner, { kind: 'eload', amount: 20, fee: 3, cashReceived: 23 });
    const s18 = opAddCashMovement(s17, { type: 'in', amount: 100 });
    const s19 = opOpenCashSession(s18, owner, 500);
    const s20 = opAddUser(s19, owner, { name: 'Ben', role: 'cashier', pin: '0000' });
    const cashier = s20.users.find((u) => u.name === 'Ben')!;
    expect(() => opDeleteExpense(s20, cashier, s20.expenses[0].id)).toThrow(UnauthorizedError);

    expect(opDeleteExpense(s20, owner, s20.expenses[0].id).expenses).toHaveLength(0);
    expect(opDeleteEService(s20, owner, s20.eservices[0].id).eservices).toHaveLength(0);
    expect(opDeleteCashMovement(s20, owner, s20.cashMovements[0].id).cashMovements).toHaveLength(0);
    expect(opDeleteCashSession(s20, owner, s20.cashSessions[0].id).cashSessions).toHaveLength(0);
  });

  it('includes GCash POS purchases in E-Services and separate GCash summary without affecting cash drawer', () => {
    const { state: s1, user: owner } = opCompleteOnboarding(createEmptyState(), {
      storeName: 'Store',
      branchName: 'Main',
      ownerName: 'Owner',
    });
    const { state: s2, id: pid } = opSaveProduct(s1, owner, {
      name: 'Rice',
      cost: 40,
      price: 55,
      stock: 20,
    });
    const s3 = opOpenCashSession(s2, owner, 500);
    const { state: s4 } = opCheckout(s3, owner, {
      cart: [
        {
          productId: pid,
          name: 'Rice',
          qty: 2,
          unitPrice: 55,
          unitCost: 40,
          retailPrice: 55,
          tiers: [],
          availableStock: 20,
        },
      ],
      paymentMethod: 'gcash',
      discount: 0,
      cashReceived: 110,
    });
    const { state: s5, sale: voidedGcash } = opCheckout(s4, owner, {
      cart: [
        {
          productId: pid,
          name: 'Rice',
          qty: 1,
          unitPrice: 55,
          unitCost: 40,
          retailPrice: 55,
          tiers: [],
          availableStock: 18,
        },
      ],
      paymentMethod: 'gcash',
      discount: 0,
      cashReceived: 55,
    });
    const s6 = opVoidSale(s5, owner, voidedGcash.id);
    const { state: s7 } = opCheckout(s6, owner, {
      cart: [
        {
          productId: pid,
          name: 'Rice',
          qty: 1,
          unitPrice: 55,
          unitCost: 40,
          retailPrice: 55,
          tiers: [],
          availableStock: 18,
        },
      ],
      paymentMethod: 'cash',
      discount: 0,
      cashReceived: 100,
    });
    const s8 = opAddEService(s7, owner, {
      kind: 'gcash_in',
      amount: 200,
      fee: 10,
      cashReceived: 210,
    });
    const s9 = opAddEService(s8, owner, {
      kind: 'gcash_out',
      amount: 150,
      fee: 10,
      cashReceived: 0,
    });
    const s10 = opAddEService(s9, owner, {
      kind: 'eload',
      amount: 50,
      fee: 3,
      cashReceived: 53,
    });

    const g = computeGCashSummary(
      s10,
      s10.settings.activeBranchId,
      '2020-01-01T00:00:00.000Z',
      '2099-01-01T00:00:00.000Z',
    );
    expect(g).toEqual({
      posSalesTotal: 110,
      posSalesCount: 1,
      cashOutTotal: 150,
      cashOutFees: 10,
      cashOutCount: 1,
      cashInTotal: 200,
      cashInFees: 10,
      cashInCount: 1,
      otherVolume: 50,
      otherFees: 3,
      otherCount: 1,
      gcashReceived: 260,
      gcashSent: 200,
      gcashNet: 60,
      gcashFees: 20,
      totalEServiceVolume: 510,
      totalEServiceFees: 23,
    });

    // Cash drawer: 500 open + 55 cash sale + (210 gcash_in - 140 gcash_out + 53 eload) = 678
    // GCash POS purchase of 110 must NOT be added to physical cash drawer.
    expect(computeDrawerSummary(s10, s10.settings.activeBranchId).expected).toBe(678);
  });

  it('records custom note on product-based utang checkout and reverses stock on delete', () => {
    const { state: s1, user: owner } = opCompleteOnboarding(createEmptyState(), {
      storeName: 'Store',
      branchName: 'Main',
      ownerName: 'Owner',
    });
    const { state: s2, id: pid } = opSaveProduct(s1, owner, {
      name: 'Noodles',
      cost: 10,
      price: 15,
      stock: 10,
    });
    const { state: s3, id: cid } = opSaveCustomer(s2, { name: 'Ate Rose' });
    const { state: s4, sale } = opCheckout(s3, owner, {
      cart: [
        {
          productId: pid,
          name: 'Noodles',
          qty: 2,
          unitPrice: 15,
          unitCost: 10,
          retailPrice: 15,
          tiers: [],
          availableStock: 10,
        },
      ],
      paymentMethod: 'utang',
      discount: 0,
      cashReceived: 0,
      customerId: cid,
      note: 'Bukas bayad',
    });
    expect(s4.products[0].stock).toBe(8);
    expect(s4.utangEntries[0].note).toBe(`Sale #${sale.id} · Bukas bayad`);
    expect(s4.utangEntries[0].saleId).toBe(sale.id);

    const s5 = opDeleteSale(s4, owner, sale.id);
    expect(s5.products[0].stock).toBe(10);
    expect(s5.utangEntries).toHaveLength(0);
  });

  it('calculates automatic GCash fee per PHP 250 bracket', () => {
    expect(calcGCashFee(0)).toBe(0);
    expect(calcGCashFee(-10)).toBe(0);
    expect(calcGCashFee(1)).toBe(5);
    expect(calcGCashFee(250)).toBe(5);
    expect(calcGCashFee(250.5)).toBe(10);
    expect(calcGCashFee(251)).toBe(10);
    expect(calcGCashFee(500)).toBe(10);
    expect(calcGCashFee(501)).toBe(15);
    expect(calcGCashFee(750)).toBe(15);
    expect(calcGCashFee(751)).toBe(20);
    expect(calcGCashFee(1000)).toBe(20);
    expect(calcGCashFee(2500)).toBe(50);
    expect(calcGCashFee(5000)).toBe(100);
    expect(calcGCashFee(5001)).toBe(105);
    expect(calcGCashFee(9751)).toBe(200);
    expect(calcGCashFee(10000)).toBe(200);
    expect(calcGCashFee(10250)).toBe(205);

    expect(calcEServiceFee('eload', 0)).toBe(0);
    expect(calcEServiceFee('eload', -10)).toBe(0);
    expect(calcEServiceFee('eload', 15)).toBe(5);
    expect(calcEServiceFee('eload', 100)).toBe(5);
    expect(calcEServiceFee('eload', 1000)).toBe(5);
    expect(calcEServiceFee('bills', 500)).toBe(0);
    expect(calcEServiceFee('gcash_in', 500)).toBe(10);
    expect(calcEServiceFee('gcash_out', 501)).toBe(15);
  });

  it('handles split payments across drawer, GCash, utang, reports, void, and delete', () => {
    const { state: s1, user: owner } = opCompleteOnboarding(createEmptyState(), {
      storeName: 'Kobins Store',
      branchName: 'Main',
      ownerName: 'Owner',
    });
    const { state: s2, id: pid } = opSaveProduct(s1, owner, {
      name: 'Cooking Oil',
      cost: 70,
      price: 100,
      stock: 10,
    });
    const { state: s3, id: cid } = opSaveCustomer(s2, { name: 'Aling Nena' });
    const s4 = opOpenCashSession(s3, owner, 500);

    // Total 200: 100 GCash + 60 Cash + 40 Utang
    const { state: s5, sale: splitSale } = opCheckout(s4, owner, {
      cart: [
        {
          productId: pid,
          name: 'Cooking Oil',
          qty: 2,
          unitPrice: 100,
          unitCost: 70,
          retailPrice: 100,
          tiers: [],
          availableStock: 10,
        },
      ],
      paymentMethod: 'split',
      discount: 0,
      cashReceived: 60,
      customerId: cid,
      split: { cashTendered: 60, gcashPaid: 100 },
    });
    expect(salePaymentSplit(splitSale)).toEqual({ cash: 60, gcash: 100, utang: 40 });
    expect(splitSale.change).toBe(0);
    expect(computeDrawerSummary(s5, s5.settings.activeBranchId).expected).toBe(560);
    expect(customerBalance(cid, s5.utangEntries)).toBe(40);

    const g5 = computeGCashSummary(
      s5,
      s5.settings.activeBranchId,
      '2020-01-01T00:00:00.000Z',
      '2099-01-01T00:00:00.000Z',
    );
    expect(g5.posSalesTotal).toBe(100);
    expect(g5.posSalesCount).toBe(1);

    const rep5 = computeReport(
      s5,
      s5.settings.activeBranchId,
      '2020-01-01T00:00:00.000Z',
      '2099-01-01T00:00:00.000Z',
    );
    expect(rep5.byPayment).toEqual({ cash: 60, gcash: 100, utang: 40 });
    expect(rep5.utangCharged).toBe(40);

    // Void reverses only the 40 utang portion
    const s6 = opVoidSale(s5, owner, splitSale.id);
    expect(customerBalance(cid, s6.utangEntries)).toBe(0);
    expect(s6.products[0].stock).toBe(10);

    // Cash + GCash split with change
    const { state: s7, sale: splitChange } = opCheckout(s6, owner, {
      cart: [
        {
          productId: pid,
          name: 'Cooking Oil',
          qty: 1,
          unitPrice: 100,
          unitCost: 70,
          retailPrice: 100,
          tiers: [],
          availableStock: 10,
        },
      ],
      paymentMethod: 'split',
      discount: 0,
      cashReceived: 100,
      split: { cashTendered: 100, gcashPaid: 40 },
    });
    expect(salePaymentSplit(splitChange)).toEqual({ cash: 60, gcash: 40, utang: 0 });
    expect(splitChange.change).toBe(40);
    const s8 = opDeleteSale(s7, owner, splitChange.id);
    expect(s8.products[0].stock).toBe(10);
  });

  it('tracks GCash wallet balance, bulk restock, and formats closing report', () => {
    const { state: s1, user: owner } = opCompleteOnboarding(createEmptyState(), {
      storeName: 'Kobins Store',
      branchName: 'Main',
      ownerName: 'Owner',
    });
    const { state: s2, id: p1 } = opSaveProduct(s1, owner, {
      name: 'Coffee',
      cost: 10,
      price: 15,
      stock: 5,
    });
    const { state: s3, id: p2 } = opSaveProduct(s2, owner, {
      name: 'Milk',
      cost: 20,
      price: 25,
      stock: 2,
    });

    const s4 = opSetGCashBalance(s3, owner, 5000);
    const s5 = opAddGCashMovement(s4, owner, { type: 'topup', amount: 1000, note: 'BDO' });
    const s6 = opAddGCashMovement(s5, owner, { type: 'withdraw', amount: 500, note: 'Bank' });
    const s7 = opAddEService(s6, owner, { kind: 'gcash_out', amount: 300, fee: 10, cashReceived: 0 });
    const s8 = opAddEService(s7, owner, { kind: 'gcash_in', amount: 200, fee: 5, cashReceived: 205 });

    const w = computeGCashWallet(s8, s8.settings.activeBranchId);
    // 5000 + 1000 - 500 + 300 - 200 = 5600
    expect(w.configured).toBe(true);
    expect(w.expectedBalance).toBe(5600);

    const withdrawId = s8.gcashMovements!.find((m) => m.type === 'withdraw')!.id;
    const s9 = opDeleteGCashMovement(s8, owner, withdrawId);
    expect(computeGCashWallet(s9, s9.settings.activeBranchId).expectedBalance).toBe(6100);

    // Bulk restock updates stock & cost and records one expense
    const s10 = opBulkRestock(s9, owner, {
      items: [
        { productId: p1, qty: 10, unitCost: 11 },
        { productId: p2, qty: 5, unitCost: 22 },
      ],
      recordExpense: true,
      note: 'Palengke run',
    });
    expect(s10.products.find((p) => p.id === p1)!.stock).toBe(15);
    expect(s10.products.find((p) => p.id === p1)!.cost).toBe(11);
    expect(s10.products.find((p) => p.id === p2)!.stock).toBe(7);
    expect(s10.expenses).toHaveLength(1);
    expect(s10.expenses[0].amount).toBe(220);

    const reportText = formatClosingReport({
      storeName: 'Kobins Store',
      branchName: 'Main',
      dateLabel: 'Dec 29, 2026',
      report: computeReport(s10, s10.settings.activeBranchId, '2020-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z'),
      drawer: computeDrawerSummary(s10, s10.settings.activeBranchId),
      gcashToday: computeGCashSummary(s10, s10.settings.activeBranchId, '2020-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z'),
      gcashWallet: computeGCashWallet(s10, s10.settings.activeBranchId),
      totalUtangOutstanding: 0,
      stockSummary: computeStockSummary(s10.products),
    });
    expect(reportText).toContain('End-of-Day Closing Report');
    expect(reportText).toContain('Expected GCash Balance');
    expect(reportText).toContain('Total Store Stock: 22 units');
  });
});
