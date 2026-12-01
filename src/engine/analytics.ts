/**
 * SimpleTri Web v2.2 — Pure Risk Aggregation, KPI, Settlement & Split Engine
 * Uses Float64Array(1000) for < 2ms live aggregation across 000..999.
 */

import { xBonusNo } from './bonus.ts';
import type {
  BetRecord,
  CalcSettings,
  CarryRecord,
  DrawBoard,
  Fighter,
  KpiSummary,
  LuckyNoRecord,
  OverLimitItem,
  Owner,
  PartyHistoryRow,
  PartySettlementRow,
  StagedLine,
  TwoOwnerSplitRow,
} from './types.ts';

export function aggregateDrawBoard(
  bets: BetRecord[],
  carries: CarryRecord[],
  gameDate: string,
  stagedSales: StagedLine[] = [],
  stagedCarry: StagedLine[] = [],
): DrawBoard {
  const betTotals = new Float64Array(1000);
  const carryTotals = new Float64Array(1000);
  const netHeld = new Float64Array(1000);

  let totalSales = 0;
  let totalCarry = 0;

  for (let i = 0; i < bets.length; i++) {
    const b = bets[i];
    if (b.gameDate !== gameDate) continue;
    const idx = parseInt(b.no3D, 10);
    if (idx >= 0 && idx < 1000) {
      betTotals[idx] += b.amount;
      totalSales += b.amount;
    }
  }

  for (let i = 0; i < stagedSales.length; i++) {
    const items = stagedSales[i].items;
    for (let j = 0; j < items.length; j++) {
      const idx = parseInt(items[j].no3D, 10);
      if (idx >= 0 && idx < 1000) {
        betTotals[idx] += items[j].amount;
        totalSales += items[j].amount;
      }
    }
  }

  for (let i = 0; i < carries.length; i++) {
    const c = carries[i];
    if (c.gameDate !== gameDate) continue;
    const idx = parseInt(c.no3D, 10);
    if (idx >= 0 && idx < 1000) {
      carryTotals[idx] += c.amount;
      totalCarry += c.amount;
    }
  }

  for (let i = 0; i < stagedCarry.length; i++) {
    const items = stagedCarry[i].items;
    for (let j = 0; j < items.length; j++) {
      const idx = parseInt(items[j].no3D, 10);
      if (idx >= 0 && idx < 1000) {
        carryTotals[idx] += items[j].amount;
        totalCarry += items[j].amount;
      }
    }
  }

  for (let i = 0; i < 1000; i++) {
    netHeld[i] = betTotals[i] - carryTotals[i];
  }

  return {
    betTotals,
    carryTotals,
    netHeld,
    totalSales,
    totalCarry,
    netSales: totalSales - totalCarry,
  };
}

export function computeOverLimitQueue(board: DrawBoard, limit: number): OverLimitItem[] {
  const items: OverLimitItem[] = [];
  for (let i = 0; i < 1000; i++) {
    const over = board.netHeld[i] - limit;
    if (over > 0) {
      const no3D = String(i).padStart(3, '0');
      items.push({
        id: `ol-${no3D}`,
        rawCodeNo: no3D,
        displayCode: no3D,
        amountExpr: String(over),
        overAmt: over,
        rowTotal: over,
        items: [{ no3D, amount: over }],
        isCompressed: false,
      });
    }
  }
  return items;
}

/**
 * Exact 9-row KPI Table (`gS` on MDIMain)
 */
export function computeKpiSummary(params: {
  board: DrawBoard;
  calc: CalcSettings;
  luckyNo: string | null;
  bonusNos: string[];
}): KpiSummary {
  const { board, calc, luckyNo, bonusNos } = params;
  const times = calc.limit > 0 ? board.netSales / calc.limit : 0;
  const commissionAmount = Math.round((board.netSales / 100) * calc.commission);
  const grossProfit = board.netSales - commissionAmount;

  let dtPayout = 0;
  if (luckyNo && /^\d{3}$/.test(luckyNo)) {
    const winIdx = parseInt(luckyNo, 10);
    dtPayout += board.netHeld[winIdx] * calc.dRate;
    const bList = bonusNos.length > 0 ? bonusNos : xBonusNo(luckyNo);
    for (const b of bList) {
      const bIdx = parseInt(b, 10);
      if (bIdx >= 0 && bIdx < 1000) {
        dtPayout += board.netHeld[bIdx] * calc.tRate;
      }
    }
  }

  const netPL = grossProfit - dtPayout;

  return {
    limit: calc.limit,
    times,
    sales: board.totalSales,
    carry: board.totalCarry,
    netSales: board.netSales,
    commissionAmount,
    grossProfit,
    dtPayout,
    netPL,
  };
}

/**
 * Exact Sales Settlement (`bResult` per Fighter)
 */
export function computeSalesSettlement(params: {
  bets: BetRecord[];
  fighters: Fighter[];
  gameDate: string;
  luckyNo: string | null;
  bonusNos?: string[];
}): PartySettlementRow[] {
  const { bets, fighters, gameDate, luckyNo } = params;
  const nameMap = new Map(fighters.map((f) => [f.fighterNo, f.fighterName]));
  const bonusSet = new Set(
    luckyNo && /^\d{3}$/.test(luckyNo)
      ? params.bonusNos && params.bonusNos.length > 0
        ? params.bonusNos
        : xBonusNo(luckyNo)
      : [],
  );

  const grouped = new Map<
    string,
    { amount: number; commission: number; dRate: number; tRate: number; winAmt: number; bonusAmt: number }
  >();

  for (const b of bets) {
    if (b.gameDate !== gameDate) continue;
    const cur = grouped.get(b.customerNo) || {
      amount: 0,
      commission: 0,
      dRate: 0,
      tRate: 0,
      winAmt: 0,
      bonusAmt: 0,
    };
    cur.amount += b.amount;
    if (b.commission > cur.commission) cur.commission = b.commission;
    if (b.dRate > cur.dRate) cur.dRate = b.dRate;
    if (b.tRate > cur.tRate) cur.tRate = b.tRate;
    if (luckyNo && b.no3D === luckyNo) cur.winAmt += b.amount;
    if (bonusSet.has(b.no3D)) cur.bonusAmt += b.amount;
    grouped.set(b.customerNo, cur);
  }

  return Array.from(grouped.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([partyNo, g]) => {
      const commissionAmount = (g.amount / 100) * g.commission;
      const grossWinAmount = g.winAmt * g.dRate;
      const grossBonusAmount = g.bonusAmt * g.tRate;
      const netAmount = g.amount - commissionAmount - grossWinAmount - grossBonusAmount;
      return {
        partyNo,
        partyName: nameMap.get(partyNo) || partyNo,
        amount: g.amount,
        commission: g.commission,
        dRate: g.dRate,
        tRate: g.tRate,
        commissionAmount,
        winAmt: g.winAmt,
        bonusAmt: g.bonusAmt,
        grossWinAmount,
        grossBonusAmount,
        netAmount,
        roundedNetAmount: Math.round(netAmount),
      };
    });
}

/**
 * Exact Carry Settlement (`cResult` per Owner)
 */
export function computeCarrySettlement(params: {
  carries: CarryRecord[];
  owners: Owner[];
  gameDate: string;
  luckyNo: string | null;
  bonusNos?: string[];
}): PartySettlementRow[] {
  const { carries, owners, gameDate, luckyNo } = params;
  const nameMap = new Map(owners.map((o) => [o.ownerNo, o.ownerName]));
  const bonusSet = new Set(
    luckyNo && /^\d{3}$/.test(luckyNo)
      ? params.bonusNos && params.bonusNos.length > 0
        ? params.bonusNos
        : xBonusNo(luckyNo)
      : [],
  );

  const grouped = new Map<
    string,
    { amount: number; commission: number; dRate: number; tRate: number; winAmt: number; bonusAmt: number }
  >();

  for (const c of carries) {
    if (c.gameDate !== gameDate) continue;
    const cur = grouped.get(c.ownerNo) || {
      amount: 0,
      commission: 0,
      dRate: 0,
      tRate: 0,
      winAmt: 0,
      bonusAmt: 0,
    };
    cur.amount += c.amount;
    if (c.commission > cur.commission) cur.commission = c.commission;
    if (c.dRate > cur.dRate) cur.dRate = c.dRate;
    if (c.tRate > cur.tRate) cur.tRate = c.tRate;
    if (luckyNo && c.no3D === luckyNo) cur.winAmt += c.amount;
    if (bonusSet.has(c.no3D)) cur.bonusAmt += c.amount;
    grouped.set(c.ownerNo, cur);
  }

  return Array.from(grouped.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([partyNo, g]) => {
      const commissionAmount = (g.amount / 100) * g.commission;
      const grossWinAmount = g.winAmt * g.dRate;
      const grossBonusAmount = g.bonusAmt * g.tRate;
      const netAmount = g.amount - commissionAmount - grossWinAmount - grossBonusAmount;
      return {
        partyNo,
        partyName: nameMap.get(partyNo) || partyNo,
        amount: g.amount,
        commission: g.commission,
        dRate: g.dRate,
        tRate: g.tRate,
        commissionAmount,
        winAmt: g.winAmt,
        bonusAmt: g.bonusAmt,
        grossWinAmount,
        grossBonusAmount,
        netAmount,
        roundedNetAmount: Math.round(netAmount),
      };
    });
}

/**
 * Combined Grand Total (`rptSalesCarry.rdlc`):
 * House Net Total = Round(sum bResult.NetAmount) - Round(sum cResult.NetAmount)
 */
export function computeCombinedHouseNet(
  salesRows: PartySettlementRow[],
  carryRows: PartySettlementRow[],
): {
  salesNetSum: number;
  carryNetSum: number;
  houseNetTotal: number;
} {
  const salesNetSum = Math.round(salesRows.reduce((s, r) => s + r.netAmount, 0));
  const carryNetSum = Math.round(carryRows.reduce((s, r) => s + r.netAmount, 0));
  return {
    salesNetSum,
    carryNetSum,
    houseNetTotal: salesNetSum - carryNetSum,
  };
}

/**
 * 2-Owner Split Carry (`TwoLimitPercent` — % / %)
 */
export function computeTwoOwnerSplit(
  overLimitRows: { no3D: string; overAmt: number }[],
  owner1Pct: number,
  owner2Pct: number,
): TwoOwnerSplitRow[] {
  const p1 = Math.max(0, Math.min(100, owner1Pct));
  const p2 = Math.max(0, Math.min(100, owner2Pct));

  return overLimitRows
    .filter((r) => r.overAmt > 0)
    .map((r) => {
      const owner1Amt = Math.round((r.overAmt * p1) / 100);
      const bal1 = Math.max(0, r.overAmt - owner1Amt);
      const rawOwner2 = Math.round((r.overAmt * p2) / 100);
      const owner2Amt = Math.min(bal1, rawOwner2);
      const finalBalance = Math.max(0, bal1 - owner2Amt);
      return {
        no3D: r.no3D,
        overLimit: r.overAmt,
        owner1Amt,
        bal1,
        owner2Amt,
        finalBalance,
      };
    });
}

/**
 * Cash Ledger 3-Tab Splitter:
 * Cash 1 = min(NetHeld, threshold), Cash 2 = max(0, NetHeld - threshold), Balance = NetHeld - Cash 1 - Cash 2 (or NetHeld <= 0)
 */
export function computeCashLedgerSplit(
  netHeld: Float64Array,
  threshold: number,
): {
  cash1: Float64Array;
  cash2: Float64Array;
  balance: Float64Array;
  totalCash1: number;
  totalCash2: number;
  totalBalance: number;
} {
  const t = Math.max(0, threshold);
  const cash1 = new Float64Array(1000);
  const cash2 = new Float64Array(1000);
  const balance = new Float64Array(1000);
  let totalCash1 = 0;
  let totalCash2 = 0;
  let totalBalance = 0;

  for (let i = 0; i < 1000; i++) {
    const net = netHeld[i];
    if (net > 0) {
      const c1 = Math.min(net, t);
      const c2 = Math.max(0, net - t);
      cash1[i] = c1;
      cash2[i] = c2;
      balance[i] = net - c1;
      totalCash1 += c1;
      totalCash2 += c2;
      totalBalance += balance[i];
    } else {
      balance[i] = net;
      totalBalance += net;
    }
  }

  return { cash1, cash2, balance, totalCash1, totalCash2, totalBalance };
}

/**
 * Multi-draw Party History (`viewSelected`)
 */
export function computePartyHistory(params: {
  kind: 'fighter' | 'owner';
  partyNo: string;
  bets: BetRecord[];
  carries: CarryRecord[];
  luckyNos: LuckyNoRecord[];
}): PartyHistoryRow[] {
  const { kind, partyNo, bets, carries, luckyNos } = params;
  const luckyMap = new Map(luckyNos.map((l) => [l.gameDate, l.no3D]));

  const byDate = new Map<
    string,
    { betDay: string; amount: number; commission: number; dRate: number; tRate: number; winAmt: number; bonusAmt: number }
  >();

  const rows =
    kind === 'fighter'
      ? bets.filter((b) => b.customerNo === partyNo)
      : carries.filter((c) => c.ownerNo === partyNo);

  for (const r of rows) {
    const cur = byDate.get(r.gameDate) || {
      betDay: r.betDay,
      amount: 0,
      commission: 0,
      dRate: 0,
      tRate: 0,
      winAmt: 0,
      bonusAmt: 0,
    };
    cur.amount += r.amount;
    if (r.commission > cur.commission) cur.commission = r.commission;
    if (r.dRate > cur.dRate) cur.dRate = r.dRate;
    if (r.tRate > cur.tRate) cur.tRate = r.tRate;

    const winNo = luckyMap.get(r.gameDate) || '';
    if (winNo) {
      if (r.no3D === winNo) cur.winAmt += r.amount;
      else if (xBonusNo(winNo).includes(r.no3D)) cur.bonusAmt += r.amount;
    }
    byDate.set(r.gameDate, cur);
  }

  return Array.from(byDate.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([gameDate, g]) => {
      const comAmt = (g.amount / 100) * g.commission;
      const winPrice = g.winAmt * g.dRate + g.bonusAmt * g.tRate;
      const netAmount = Math.round(g.amount - comAmt - winPrice);
      return {
        gameDate,
        betDay: g.betDay,
        amount: g.amount,
        commission: g.commission,
        dRate: g.dRate,
        tRate: g.tRate,
        winNo: luckyMap.get(gameDate) || '---',
        winAmt: g.winAmt,
        bonusAmt: g.bonusAmt,
        winPrice,
        netAmount,
      };
    });
}
