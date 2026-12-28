import { CashSession, StoreState } from '../types';
import { round2 } from '../utils/format';

export function eserviceDrawerDelta(kind: string, amount: number, fee: number): number {
  const principal = kind === 'gcash_out' ? -amount : amount;
  return round2(principal + fee);
}

export function expectedDrawerCash(params: {
  openingCash: number;
  cashSales: number;
  cashUtangPayments: number;
  eserviceDelta: number;
  expenses: number;
  manualIn: number;
  manualOut: number;
}): number {
  return round2(
    params.openingCash +
      params.cashSales +
      params.cashUtangPayments +
      params.eserviceDelta -
      params.expenses +
      params.manualIn -
      params.manualOut,
  );
}

export interface DrawerSummary {
  session: CashSession | null;
  openingCash: number;
  cashSales: number;
  cashUtangPayments: number;
  eserviceDelta: number;
  expenses: number;
  manualIn: number;
  manualOut: number;
  expected: number;
}

export function computeDrawerSummary(state: StoreState, branchId: number): DrawerSummary {
  const openSessions = state.cashSessions
    .filter((s) => s.branchId === branchId && s.closedAt === null)
    .sort((a, b) => b.id - a.id);
  const session = openSessions[0] ?? null;

  const now = new Date();
  const startIso = session
    ? session.openedAt
    : new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const openingCash = session ? session.openingCash : 0;

  const cashSales = round2(
    state.sales
      .filter(
        (s) =>
          s.branchId === branchId &&
          !s.voided &&
          s.paymentMethod === 'cash' &&
          s.createdAt >= startIso,
      )
      .reduce((acc, s) => acc + s.total, 0),
  );

  // Exclude reversing entries created when voiding an utang sale (saleId !== null).
  const cashUtangPayments = round2(
    state.utangEntries
      .filter(
        (e) =>
          e.branchId === branchId &&
          e.type === 'payment' &&
          e.saleId === null &&
          e.createdAt >= startIso,
      )
      .reduce((acc, e) => acc + e.amount, 0),
  );

  const eserviceDelta = round2(
    state.eservices
      .filter((e) => e.branchId === branchId && e.createdAt >= startIso)
      .reduce((acc, e) => acc + eserviceDrawerDelta(e.kind, e.amount, e.fee), 0),
  );

  const expenses = round2(
    state.expenses
      .filter((e) => e.branchId === branchId && e.createdAt >= startIso)
      .reduce((acc, e) => acc + e.amount, 0),
  );

  let manualIn = 0;
  let manualOut = 0;
  for (const m of state.cashMovements) {
    if (m.branchId !== branchId || m.createdAt < startIso) continue;
    if (m.type === 'in') manualIn += m.amount;
    if (m.type === 'out') manualOut += m.amount;
  }
  manualIn = round2(manualIn);
  manualOut = round2(manualOut);

  return {
    session,
    openingCash,
    cashSales,
    cashUtangPayments,
    eserviceDelta,
    expenses,
    manualIn,
    manualOut,
    expected: expectedDrawerCash({
      openingCash,
      cashSales,
      cashUtangPayments,
      eserviceDelta,
      expenses,
      manualIn,
      manualOut,
    }),
  };
}
