/**
 * SimpleTri Web v2.2 — Core Domain & Database Types
 * Exact parity with SimpleTri.dat (Access) & Typed DataSet schema.
 */

export interface CalcSettings {
  id: 'default';
  gameDate: string; // ISO date "YYYY-MM-DD"
  limit: number; // House break/risk cap per 3D number
  commission: number; // Default house/reference commission %
  dRate: number; // Default Direct ("D") payout multiplier
  tRate: number; // Default Toot/Bonus ("T") payout multiplier
}

export interface Fighter {
  sno: number;
  fighterNo: string;
  fighterName: string;
  commission: number;
  dRate: number;
  tRate: number;
}

export interface Owner {
  sno: number;
  ownerNo: string;
  ownerName: string;
  commission: number;
  dRate: number;
  tRate: number;
}

export interface BetCodeRecord {
  sno: number;
  gameDate: string;
  betDay: string;
  betDateTime: string;
  customerNo: string;
  code3D: string;
  amount: string;
  commission: number;
  dRate: number;
  tRate: number;
  codeNo: string;
  rowTotal: number;
  groupId: number;
  edited: 0 | 1;
}

export interface BetRecord {
  id: number;
  gameDate: string;
  betDay: string;
  betDateTime: string;
  customerNo: string;
  no3D: string;
  amount: number;
  commission: number;
  dRate: number;
  tRate: number;
  codeNo: string;
  code3D: string;
  sno: number;
  groupId: number;
  edited: 0 | 1;
}

export interface CarryCodeRecord {
  sno: number;
  gameDate: string;
  betDay: string;
  betDateTime: string;
  ownerNo: string;
  code3D: string;
  amount: string;
  commission: number;
  dRate: number;
  tRate: number;
  codeNo: string;
  rowTotal: number;
  groupId: number;
  edited: 0 | 1;
}

export interface CarryRecord {
  id: number;
  gameDate: string;
  betDay: string;
  betDateTime: string;
  ownerNo: string;
  no3D: string;
  amount: number;
  commission: number;
  dRate: number;
  tRate: number;
  codeNo: string;
  code3D: string;
  sno: number;
  groupId: number;
  edited: 0 | 1;
}

export interface LuckyNoRecord {
  gameDate: string;
  no3D: string;
}

export interface BonusNoRecord {
  id: number;
  gameDate: string;
  no3D: string;
}

export interface HotCodeRecord {
  sno: number;
  gameDate: string;
  hotNo: string;
  hotCode: string;
}

export interface HotNoRecord {
  id: number;
  gameDate: string;
  no3D: string;
  hotNo: string;
}

export interface FullCodeRecord {
  sno: number;
  gameDate: string;
  fullNo: string;
  fullCode: string;
}

export interface FullNoRecord {
  id: number;
  gameDate: string;
  no3D: string;
  fullNo: string;
}

export interface ParsedItem {
  no3D: string;
  amount: number;
}

export interface ParsedEntry {
  displayCode: string;
  rawCodeNo: string;
  rawAmountExpr: string;
  items: ParsedItem[];
  rowTotal: number;
  ruleTag: string;
}

export interface StagedLine {
  tempId: string;
  rawCodeNo: string;
  displayCode: string;
  amountExpr: string;
  rowTotal: number;
  items: ParsedItem[];
  ruleTag: string;
}

export interface OverLimitItem {
  id: string;
  rawCodeNo: string;
  displayCode: string;
  amountExpr: string;
  overAmt: number;
  rowTotal: number;
  items: ParsedItem[];
  isCompressed?: boolean;
}

export interface DrawBoard {
  betTotals: Float64Array; // length 1000
  carryTotals: Float64Array; // length 1000
  netHeld: Float64Array; // length 1000 (betTotals - carryTotals)
  totalSales: number;
  totalCarry: number;
  netSales: number;
}

export interface KpiSummary {
  limit: number;
  times: number;
  sales: number;
  carry: number;
  netSales: number;
  commissionAmount: number;
  grossProfit: number;
  dtPayout: number;
  netPL: number;
}

export interface PartySettlementRow {
  partyNo: string;
  partyName: string;
  amount: number;
  commission: number;
  dRate: number;
  tRate: number;
  commissionAmount: number;
  winAmt: number;
  bonusAmt: number;
  grossWinAmount: number;
  grossBonusAmount: number;
  netAmount: number;
  roundedNetAmount: number;
}

export interface TwoOwnerSplitRow {
  no3D: string;
  overLimit: number;
  owner1Amt: number;
  bal1: number;
  owner2Amt: number;
  finalBalance: number;
}

export interface PartyHistoryRow {
  gameDate: string;
  betDay: string;
  amount: number;
  commission: number;
  dRate: number;
  tRate: number;
  winNo: string;
  winAmt: number;
  bonusAmt: number;
  winPrice: number;
  netAmount: number;
}

export interface SimpleTriDbSnapshot {
  version: number;
  calc: CalcSettings;
  nextIds: {
    fighterSno: number;
    ownerSno: number;
    betCodeSno: number;
    betId: number;
    betGroupId: number;
    carryCodeSno: number;
    carryId: number;
    carryGroupId: number;
    bonusId: number;
    hotCodeSno: number;
    hotNoId: number;
    fullCodeSno: number;
    fullNoId: number;
  };
  fighters: Fighter[];
  owners: Owner[];
  betCodes: BetCodeRecord[];
  bets: BetRecord[];
  carryCodes: CarryCodeRecord[];
  carries: CarryRecord[];
  luckyNos: LuckyNoRecord[];
  bonusNos: BonusNoRecord[];
  hotCodes: HotCodeRecord[];
  hotNos: HotNoRecord[];
  fullCodes: FullCodeRecord[];
  fullNos: FullNoRecord[];
}

export type PurgeOption =
  | 'sales'
  | 'carry'
  | 'sales_carry_lucky'
  | 'lucky'
  | 'fighter'
  | 'owner'
  | 'all';

export type PurgeDateMode = 'at' | 'upto';

export interface SelfTestResult {
  id: number;
  name: string;
  passed: boolean;
  details: string;
}
