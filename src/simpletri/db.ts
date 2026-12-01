/**
 * SimpleTri Web v2.2 — Offline-First IndexedDB Persistence Layer (with localStorage fallback)
 */

import { xBonusNo } from '../engine/bonus';
import { xInput } from '../engine/parser';
import type { SimpleTriDbSnapshot } from '../engine/types';

const IDB_NAME = 'SimpleTriWebV22';
const IDB_VERSION = 1;
const IDB_STORE = 'snapshots';
const IDB_KEY = 'primary';
const LS_FALLBACK_KEY = 'simpletri_web_v22_snapshot';

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatLegacyTimestamp(d = new Date()): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function createEmptySnapshot(gameDate = todayISO()): SimpleTriDbSnapshot {
  return {
    version: 22,
    calc: {
      id: 'default',
      gameDate,
      limit: 5000,
      commission: 15,
      dRate: 500,
      tRate: 10,
    },
    nextIds: {
      fighterSno: 1,
      ownerSno: 1,
      betCodeSno: 1,
      betId: 1,
      betGroupId: 1,
      carryCodeSno: 1,
      carryId: 1,
      carryGroupId: 1,
      bonusId: 1,
      hotCodeSno: 1,
      hotNoId: 1,
      fullCodeSno: 1,
      fullNoId: 1,
    },
    fighters: [],
    owners: [],
    betCodes: [],
    bets: [],
    carryCodes: [],
    carries: [],
    luckyNos: [],
    bonusNos: [],
    hotCodes: [],
    hotNos: [],
    fullCodes: [],
    fullNos: [],
  };
}

/**
 * Optional Sample Demo Data generator (triggered ONLY when user clicks "Load Sample Demo Data").
 */
export function buildSampleDemoSnapshot(baseDate = todayISO()): SimpleTriDbSnapshot {
  const snap = createEmptySnapshot(baseDate);
  const nowStr = formatLegacyTimestamp();

  snap.fighters = [
    { sno: 1, fighterNo: 'F01', fighterName: 'Ko Aung (Yangon)', commission: 15, dRate: 500, tRate: 10 },
    { sno: 2, fighterNo: 'F02', fighterName: 'Ma Hla (Mandalay)', commission: 15, dRate: 500, tRate: 10 },
    { sno: 3, fighterNo: 'F03', fighterName: 'U Kyaw Desk', commission: 18, dRate: 550, tRate: 10 },
  ];
  snap.owners = [
    { sno: 1, ownerNo: 'O01', ownerName: 'Master Main Desk', commission: 18, dRate: 550, tRate: 10 },
    { sno: 2, ownerNo: 'O02', ownerName: 'Shwe Upper House', commission: 16, dRate: 520, tRate: 10 },
  ];
  snap.nextIds.fighterSno = 4;
  snap.nextIds.ownerSno = 3;

  const addBetSlip = (fighterNo: string, entries: [string, string][]) => {
    const f = snap.fighters.find((x) => x.fighterNo === fighterNo)!;
    const groupId = snap.nextIds.betGroupId++;
    for (const [rawNo, rawAmt] of entries) {
      const parsed = xInput(rawNo, rawAmt);
      if (!parsed) continue;
      const sno = snap.nextIds.betCodeSno++;
      snap.betCodes.push({
        sno,
        gameDate: baseDate,
        betDay: baseDate,
        betDateTime: nowStr,
        customerNo: f.fighterNo,
        code3D: parsed.displayCode,
        amount: parsed.rawAmountExpr,
        commission: f.commission,
        dRate: f.dRate,
        tRate: f.tRate,
        codeNo: parsed.rawCodeNo,
        rowTotal: parsed.rowTotal,
        groupId,
        edited: 0,
      });
      for (const it of parsed.items) {
        snap.bets.push({
          id: snap.nextIds.betId++,
          gameDate: baseDate,
          betDay: baseDate,
          betDateTime: nowStr,
          customerNo: f.fighterNo,
          no3D: it.no3D,
          amount: it.amount,
          commission: f.commission,
          dRate: f.dRate,
          tRate: f.tRate,
          codeNo: parsed.rawCodeNo,
          code3D: parsed.displayCode,
          sno,
          groupId,
          edited: 0,
        });
      }
    }
  };

  const addCarrySlip = (ownerNo: string, entries: [string, string][]) => {
    const o = snap.owners.find((x) => x.ownerNo === ownerNo)!;
    const groupId = snap.nextIds.carryGroupId++;
    for (const [rawNo, rawAmt] of entries) {
      const parsed = xInput(rawNo, rawAmt);
      if (!parsed) continue;
      const sno = snap.nextIds.carryCodeSno++;
      snap.carryCodes.push({
        sno,
        gameDate: baseDate,
        betDay: baseDate,
        betDateTime: nowStr,
        ownerNo: o.ownerNo,
        code3D: parsed.displayCode,
        amount: parsed.rawAmountExpr,
        commission: o.commission,
        dRate: o.dRate,
        tRate: o.tRate,
        codeNo: parsed.rawCodeNo,
        rowTotal: parsed.rowTotal,
        groupId,
        edited: 0,
      });
      for (const it of parsed.items) {
        snap.carries.push({
          id: snap.nextIds.carryId++,
          gameDate: baseDate,
          betDay: baseDate,
          betDateTime: nowStr,
          ownerNo: o.ownerNo,
          no3D: it.no3D,
          amount: it.amount,
          commission: o.commission,
          dRate: o.dRate,
          tRate: o.tRate,
          codeNo: parsed.rawCodeNo,
          code3D: parsed.displayCode,
          sno,
          groupId,
          edited: 0,
        });
      }
    }
  };

  addBetSlip('F01', [
    ['123+', '2000'],
    ['0*', '100'],
    ['456', '7500'],
    ['///', '600'],
  ]);
  addBetSlip('F02', [
    ['123', '4500/2000'],
    ['5//', '500'],
    ['789+', '1500'],
  ]);
  addBetSlip('F03', [
    ['456/654', '3000/1500'],
    ['///', '5000'],
  ]);

  addCarrySlip('O01', [
    ['123', '2500'],
    ['456', '3500'],
  ]);

  // Hot & Full examples
  snap.hotCodes.push({ sno: 1, gameDate: baseDate, hotNo: '123 R', hotCode: '123+' });
  snap.nextIds.hotCodeSno = 2;
  for (const no3D of ['123', '132', '213', '231', '312', '321']) {
    snap.hotNos.push({ id: snap.nextIds.hotNoId++, gameDate: baseDate, no3D, hotNo: '123 R' });
  }

  snap.fullCodes.push({ sno: 1, gameDate: baseDate, fullNo: '999', fullCode: '999' });
  snap.nextIds.fullCodeSno = 2;
  snap.fullNos.push({ id: snap.nextIds.fullNoId++, gameDate: baseDate, no3D: '999', fullNo: '999' });

  // Sample LuckyNo on previous draw date so Party History has multi-draw data
  const prev = new Date();
  prev.setDate(prev.getDate() - 15);
  const prevDate = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-${String(prev.getDate()).padStart(2, '0')}`;
  snap.luckyNos.push({ gameDate: prevDate, no3D: '384' });
  for (const b of xBonusNo('384')) {
    snap.bonusNos.push({ id: snap.nextIds.bonusId++, gameDate: prevDate, no3D: b });
  }

  return snap;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function loadSnapshot(): Promise<{ snapshot: SimpleTriDbSnapshot; storage: 'indexeddb' | 'localstorage' }> {
  try {
    const db = await openIdb();
    const data = await new Promise<SimpleTriDbSnapshot | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve(req.result as SimpleTriDbSnapshot | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (data && data.calc && Array.isArray(data.bets)) {
      return { snapshot: data, storage: 'indexeddb' };
    }
  } catch {
    // fallback to localStorage below
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SimpleTriDbSnapshot;
      if (parsed && parsed.calc && Array.isArray(parsed.bets)) {
        return { snapshot: parsed, storage: 'localstorage' };
      }
    }
  } catch {
    // ignore storage errors
  }

  return { snapshot: createEmptySnapshot(), storage: 'indexeddb' };
}

export async function saveSnapshot(snapshot: SimpleTriDbSnapshot): Promise<'indexeddb' | 'localstorage'> {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }

  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(snapshot, IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
    return 'indexeddb';
  } catch {
    return 'localstorage';
  }
}

export function validateImportedSnapshot(raw: unknown): SimpleTriDbSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SimpleTriDbSnapshot>;
  if (!obj.calc || typeof obj.calc.gameDate !== 'string') return null;
  if (!Array.isArray(obj.fighters) || !Array.isArray(obj.owners)) return null;
  if (!Array.isArray(obj.betCodes) || !Array.isArray(obj.bets)) return null;
  if (!Array.isArray(obj.carryCodes) || !Array.isArray(obj.carries)) return null;

  const base = createEmptySnapshot(obj.calc.gameDate);
  return {
    ...base,
    ...obj,
    calc: { ...base.calc, ...obj.calc, id: 'default' },
    nextIds: { ...base.nextIds, ...(obj.nextIds || {}) },
    luckyNos: Array.isArray(obj.luckyNos) ? obj.luckyNos : [],
    bonusNos: Array.isArray(obj.bonusNos) ? obj.bonusNos : [],
    hotCodes: Array.isArray(obj.hotCodes) ? obj.hotCodes : [],
    hotNos: Array.isArray(obj.hotNos) ? obj.hotNos : [],
    fullCodes: Array.isArray(obj.fullCodes) ? obj.fullCodes : [],
    fullNos: Array.isArray(obj.fullNos) ? obj.fullNos : [],
  };
}
