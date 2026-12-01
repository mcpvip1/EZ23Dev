import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  aggregateDrawBoard,
  computeKpiSummary,
  computeOverLimitQueue,
} from '../engine/analytics';
import { xBonusNo } from '../engine/bonus';
import { expandCodeNumbers, normalizeBurmeseDigits3D, xInput } from '../engine/parser';
import { useLang } from '../i18n';
import {
  loadSoundEnabled,
  playEntryClickSound,
  playOverLimitAlertSound,
  saveSoundEnabled,
} from '../lib/soundFeedback';
import type {
  CalcSettings,
  DrawBoard,
  Fighter,
  KpiSummary,
  OverLimitItem,
  Owner,
  PurgeDateMode,
  PurgeOption,
  SimpleTriDbSnapshot,
  StagedLine,
} from '../engine/types';
import {
  buildSampleDemoSnapshot,
  createEmptySnapshot,
  formatLegacyTimestamp,
  loadSnapshot,
  saveSnapshot,
  todayISO,
  validateImportedSnapshot,
} from './db';

export type SimpleTriTab = 'desk' | 'bets' | 'carries' | 'ledger' | 'reports' | 'setup';

export type PrintRequest =
  | { type: 'betCode'; gameDate: string; partyNo: string }
  | { type: 'carryCode'; gameDate: string; partyNo: string }
  | { type: 'sales'; gameDate: string; luckyNoOverride?: string | null }
  | { type: 'carry'; gameDate: string; luckyNoOverride?: string | null }
  | { type: 'salesCarry'; gameDate: string; luckyNoOverride?: string | null }
  | { type: 'tmpCReport'; ownerNo: string; lines: StagedLine[]; gameDate: string }
  | { type: 'tmpLReport'; title: string; values: Float64Array; limit: number; gameDate: string }
  | null;

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface SimpleTriContextValue {
  db: SimpleTriDbSnapshot;
  loading: boolean;
  storageMode: 'indexeddb' | 'localstorage';
  activeTab: SimpleTriTab;
  setActiveTab: (tab: SimpleTriTab) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  playClick: () => void;

  // Live computed data for active GameDate (includes live unsaved staged sales & carry, matching 2D)
  board: DrawBoard;
  rawOverLimit: OverLimitItem[];
  activeLuckyNo: string | null;
  activeBonusNos: string[];
  hotSet: Set<string>;
  fullSet: Set<string>;
  kpi: KpiSummary;

  // Shared Staging queues (live risk updates + Copy to Carry from Bet History -> Trading Desk gO)
  stagedSales: StagedLine[];
  setStagedSales: React.Dispatch<React.SetStateAction<StagedLine[]>>;
  stagedCarry: StagedLine[];
  setStagedCarry: React.Dispatch<React.SetStateAction<StagedLine[]>>;
  sendLinesToCarryStaging: (lines: StagedLine[]) => void;

  // Print modal / print-sheet trigger
  printRequest: PrintRequest;
  triggerPrint: (req: PrintRequest) => void;
  clearPrint: () => void;

  // Toast feedback
  toasts: ToastItem[];
  notify: (message: string, tone?: ToastItem['tone']) => void;

  // Mutations
  updateCalc: (patch: Partial<CalcSettings>) => void;
  changeDrawDate: (fromDate: string, toDate: string) => number;
  upsertFighter: (fighter: Omit<Fighter, 'sno'> & { sno?: number }) => Fighter;
  deleteFighter: (sno: number) => void;
  upsertOwner: (owner: Omit<Owner, 'sno'> & { sno?: number }) => Owner;
  deleteOwner: (sno: number) => void;

  saveBetSlip: (params: {
    customerNo: string;
    commission: number;
    dRate: number;
    tRate: number;
    lines: StagedLine[];
  }) => { groupId: number; betDateTime: string; total: number } | null;

  saveCarrySlip: (params: {
    ownerNo: string;
    commission: number;
    dRate: number;
    tRate: number;
    lines: StagedLine[];
  }) => { groupId: number; betDateTime: string; total: number } | null;

  editBetCodeRow: (sno: number, newRawNo: string, newRawAmt: string) => boolean;
  editCarryCodeRow: (sno: number, newRawNo: string, newRawAmt: string) => boolean;

  deleteBetRows: (mode: 'row' | 'group' | 'party', target: { sno?: number; groupId?: number; partyNo?: string; gameDate: string }) => void;
  deleteCarryRows: (mode: 'row' | 'group' | 'party', target: { sno?: number; groupId?: number; partyNo?: string; gameDate: string }) => void;

  saveLuckyNo: (gameDate: string, no3D: string) => boolean;
  deleteLuckyNo: (gameDate: string) => void;

  addHotCode: (rawExpr: string) => boolean;
  deleteHotCode: (sno: number) => void;
  clearHotCodes: () => void;

  addFullCode: (rawExpr: string) => boolean;
  deleteFullCode: (sno: number) => void;
  clearFullCodes: () => void;

  purgeData: (option: PurgeOption, mode: PurgeDateMode, targetDate: string) => string;
  loadDemoData: () => void;
  importJsonSnapshot: (raw: unknown) => boolean;
  resetAllEmpty: () => void;
}

const SimpleTriContext = createContext<SimpleTriContextValue | null>(null);

export function SimpleTriProvider({ children }: { children: React.ReactNode }) {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const [db, setDb] = useState<SimpleTriDbSnapshot>(() => createEmptySnapshot());
  const [loading, setLoading] = useState(true);
  const [storageMode, setStorageMode] = useState<'indexeddb' | 'localstorage'>('indexeddb');
  const [activeTab, setActiveTab] = useState<SimpleTriTab>('desk');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem('ez3d-theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [stagedSales, setStagedSales] = useState<StagedLine[]>([]);
  const [stagedCarry, setStagedCarry] = useState<StagedLine[]>([]);
  const [printRequest, setPrintRequest] = useState<PrintRequest>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadSnapshot().then(({ snapshot, storage }) => {
      if (!mounted) return;
      setDb(snapshot);
      setStorageMode(storage);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const commit = useCallback((updater: (prev: SimpleTriDbSnapshot) => SimpleTriDbSnapshot) => {
    setDb((prev) => {
      const next = updater(prev);
      void saveSnapshot(next).then((mode) => setStorageMode(mode));
      return next;
    });
  }, []);

  const activeDate = db.calc.gameDate;

  const board = useMemo(
    () => aggregateDrawBoard(db.bets, db.carries, activeDate, stagedSales, stagedCarry),
    [db.bets, db.carries, activeDate, stagedSales, stagedCarry],
  );

  const rawOverLimit = useMemo(
    () => computeOverLimitQueue(board, db.calc.limit),
    [board, db.calc.limit],
  );

  // Over-limit alert chime when live excess increases (matching 2D audio feedback)
  const prevOverTotalRef = useRef<number | null>(null);
  useEffect(() => {
    const totalExcess = rawOverLimit.reduce((s, r) => s + r.overAmt, 0);
    if (prevOverTotalRef.current !== null && totalExcess > prevOverTotalRef.current) {
      playOverLimitAlertSound(soundEnabled);
    }
    prevOverTotalRef.current = totalExcess;
  }, [rawOverLimit, soundEnabled]);

  const activeLuckyNo = useMemo(() => {
    const rec = db.luckyNos.find((l) => l.gameDate === activeDate);
    return rec ? rec.no3D : null;
  }, [db.luckyNos, activeDate]);

  const activeBonusNos = useMemo(() => {
    const list = db.bonusNos.filter((b) => b.gameDate === activeDate).map((b) => b.no3D);
    if (list.length > 0) return list;
    return activeLuckyNo ? xBonusNo(activeLuckyNo) : [];
  }, [db.bonusNos, activeDate, activeLuckyNo]);

  const hotSet = useMemo(() => {
    const s = new Set<string>();
    for (const h of db.hotNos) {
      if (h.gameDate === activeDate) s.add(h.no3D);
    }
    return s;
  }, [db.hotNos, activeDate]);

  const fullSet = useMemo(() => {
    const s = new Set<string>();
    for (const f of db.fullNos) {
      if (f.gameDate === activeDate) s.add(f.no3D);
    }
    return s;
  }, [db.fullNos, activeDate]);

  const kpi = useMemo(
    () => computeKpiSummary({ board, calc: db.calc, luckyNo: activeLuckyNo, bonusNos: activeBonusNos }),
    [board, db.calc, activeLuckyNo, activeBonusNos],
  );

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem('ez3d-theme', next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      if (next) playEntryClickSound(true);
      return next;
    });
  }, []);

  const playClick = useCallback(() => {
    playEntryClickSound(soundEnabled);
  }, [soundEnabled]);

  const sendLinesToCarryStaging = useCallback(
    (lines: StagedLine[]) => {
      if (lines.length === 0) return;
      setStagedCarry((prev) => [...prev, ...lines]);
      setActiveTab('desk');
      notify(
        isMy
          ? `ကာစာရင်းထဲသို့ ${lines.length} ကြောင်း ကူးထည့်ပြီးပါပြီ။`
          : `Copied ${lines.length} line(s) into Carry staging`,
        'success',
      );
    },
    [isMy, notify],
  );

  const triggerPrint = useCallback((req: PrintRequest) => {
    setPrintRequest(req);
    if (req) {
      window.setTimeout(() => window.print(), 120);
    }
  }, []);

  const clearPrint = useCallback(() => setPrintRequest(null), []);

  const updateCalc = useCallback(
    (patch: Partial<CalcSettings>) => {
      commit((prev) => ({
        ...prev,
        calc: { ...prev.calc, ...patch, id: 'default' },
      }));
    },
    [commit],
  );

  const changeDrawDate = useCallback(
    (fromDate: string, toDate: string) => {
      if (!fromDate || !toDate || fromDate === toDate) return 0;
      let moved = 0;
      commit((prev) => {
        const move = <T extends { gameDate: string }>(arr: T[]) =>
          arr.map((row) => {
            if (row.gameDate === fromDate) {
              moved += 1;
              return { ...row, gameDate: toDate };
            }
            return row;
          });
        return {
          ...prev,
          calc: prev.calc.gameDate === fromDate ? { ...prev.calc, gameDate: toDate } : prev.calc,
          betCodes: move(prev.betCodes),
          bets: move(prev.bets),
          carryCodes: move(prev.carryCodes),
          carries: move(prev.carries),
          luckyNos: move(prev.luckyNos),
          bonusNos: move(prev.bonusNos),
          hotCodes: move(prev.hotCodes),
          hotNos: move(prev.hotNos),
          fullCodes: move(prev.fullCodes),
          fullNos: move(prev.fullNos),
        };
      });
      notify(
        isMy
          ? `ထွက်ရက် ${fromDate} မှ ${toDate} သို့ ပြောင်းလဲပြီးပါပြီ။`
          : `Draw date ${fromDate} updated to ${toDate}`,
        'success',
      );
      return moved;
    },
    [commit, isMy, notify],
  );

  const upsertFighter = useCallback(
    (input: Omit<Fighter, 'sno'> & { sno?: number }): Fighter => {
      let saved: Fighter = {
        sno: input.sno ?? db.nextIds.fighterSno,
        fighterNo: input.fighterNo.trim(),
        fighterName: input.fighterName.trim() || input.fighterNo.trim(),
        commission: Number(input.commission) || 0,
        dRate: Number(input.dRate) || 500,
        tRate: Number(input.tRate) || 10,
      };
      commit((prev) => {
        const existsBySno = input.sno !== undefined && prev.fighters.some((f) => f.sno === input.sno);
        if (existsBySno) {
          return {
            ...prev,
            fighters: prev.fighters.map((f) => (f.sno === saved.sno ? saved : f)),
          };
        }
        const existsByNo = prev.fighters.find(
          (f) => f.fighterNo.toLowerCase() === saved.fighterNo.toLowerCase(),
        );
        if (existsByNo) {
          saved = { ...saved, sno: existsByNo.sno };
          return {
            ...prev,
            fighters: prev.fighters.map((f) => (f.sno === existsByNo.sno ? saved : f)),
          };
        }
        const sno = prev.nextIds.fighterSno;
        saved = { ...saved, sno };
        return {
          ...prev,
          nextIds: { ...prev.nextIds, fighterSno: sno + 1 },
          fighters: [...prev.fighters, saved],
        };
      });
      return saved;
    },
    [commit, db.nextIds.fighterSno],
  );

  const deleteFighter = useCallback(
    (sno: number) => {
      commit((prev) => ({
        ...prev,
        fighters: prev.fighters.filter((f) => f.sno !== sno),
      }));
    },
    [commit],
  );

  const upsertOwner = useCallback(
    (input: Omit<Owner, 'sno'> & { sno?: number }): Owner => {
      let saved: Owner = {
        sno: input.sno ?? db.nextIds.ownerSno,
        ownerNo: input.ownerNo.trim(),
        ownerName: input.ownerName.trim() || input.ownerNo.trim(),
        commission: Number(input.commission) || 0,
        dRate: Number(input.dRate) || 550,
        tRate: Number(input.tRate) || 10,
      };
      commit((prev) => {
        const existsBySno = input.sno !== undefined && prev.owners.some((o) => o.sno === input.sno);
        if (existsBySno) {
          return {
            ...prev,
            owners: prev.owners.map((o) => (o.sno === saved.sno ? saved : o)),
          };
        }
        const existsByNo = prev.owners.find(
          (o) => o.ownerNo.toLowerCase() === saved.ownerNo.toLowerCase(),
        );
        if (existsByNo) {
          saved = { ...saved, sno: existsByNo.sno };
          return {
            ...prev,
            owners: prev.owners.map((o) => (o.sno === existsByNo.sno ? saved : o)),
          };
        }
        const sno = prev.nextIds.ownerSno;
        saved = { ...saved, sno };
        return {
          ...prev,
          nextIds: { ...prev.nextIds, ownerSno: sno + 1 },
          owners: [...prev.owners, saved],
        };
      });
      return saved;
    },
    [commit, db.nextIds.ownerSno],
  );

  const deleteOwner = useCallback(
    (sno: number) => {
      commit((prev) => ({
        ...prev,
        owners: prev.owners.filter((o) => o.sno !== sno),
      }));
    },
    [commit],
  );

  const saveBetSlip = useCallback(
    (params: {
      customerNo: string;
      commission: number;
      dRate: number;
      tRate: number;
      lines: StagedLine[];
    }) => {
      const party = params.customerNo.trim();
      if (!party || params.lines.length === 0) return null;

      const betDay = todayISO();
      const betDateTime = formatLegacyTimestamp();
      let assignedGroupId = db.nextIds.betGroupId;
      const total = params.lines.reduce((s, l) => s + l.rowTotal, 0);

      commit((prev) => {
        let betCodeSno = prev.nextIds.betCodeSno;
        let betId = prev.nextIds.betId;
        const groupId = prev.nextIds.betGroupId;
        assignedGroupId = groupId;

        const newBetCodes = [...prev.betCodes];
        const newBets = [...prev.bets];

        // Auto-register Fighter if new
        let nextFighterSno = prev.nextIds.fighterSno;
        const fighters = [...prev.fighters];
        if (!fighters.some((f) => f.fighterNo.toLowerCase() === party.toLowerCase())) {
          fighters.push({
            sno: nextFighterSno++,
            fighterNo: party,
            fighterName: party,
            commission: params.commission,
            dRate: params.dRate,
            tRate: params.tRate,
          });
        }

        for (const line of params.lines) {
          const sno = betCodeSno++;
          newBetCodes.push({
            sno,
            gameDate: prev.calc.gameDate,
            betDay,
            betDateTime,
            customerNo: party,
            code3D: line.displayCode,
            amount: line.amountExpr,
            commission: params.commission,
            dRate: params.dRate,
            tRate: params.tRate,
            codeNo: line.rawCodeNo,
            rowTotal: line.rowTotal,
            groupId,
            edited: 0,
          });
          for (const it of line.items) {
            newBets.push({
              id: betId++,
              gameDate: prev.calc.gameDate,
              betDay,
              betDateTime,
              customerNo: party,
              no3D: it.no3D,
              amount: it.amount,
              commission: params.commission,
              dRate: params.dRate,
              tRate: params.tRate,
              codeNo: line.rawCodeNo,
              code3D: line.displayCode,
              sno,
              groupId,
              edited: 0,
            });
          }
        }

        return {
          ...prev,
          fighters,
          betCodes: newBetCodes,
          bets: newBets,
          nextIds: {
            ...prev.nextIds,
            fighterSno: nextFighterSno,
            betCodeSno,
            betId,
            betGroupId: groupId + 1,
          },
        };
      });

      return { groupId: assignedGroupId, betDateTime, total };
    },
    [commit, db.nextIds.betGroupId],
  );

  const saveCarrySlip = useCallback(
    (params: {
      ownerNo: string;
      commission: number;
      dRate: number;
      tRate: number;
      lines: StagedLine[];
    }) => {
      const party = params.ownerNo.trim();
      if (!party || params.lines.length === 0) return null;

      const betDay = todayISO();
      const betDateTime = formatLegacyTimestamp();
      let assignedGroupId = db.nextIds.carryGroupId;
      const total = params.lines.reduce((s, l) => s + l.rowTotal, 0);

      commit((prev) => {
        let carryCodeSno = prev.nextIds.carryCodeSno;
        let carryId = prev.nextIds.carryId;
        const groupId = prev.nextIds.carryGroupId;
        assignedGroupId = groupId;

        const newCarryCodes = [...prev.carryCodes];
        const newCarries = [...prev.carries];

        let nextOwnerSno = prev.nextIds.ownerSno;
        const owners = [...prev.owners];
        if (!owners.some((o) => o.ownerNo.toLowerCase() === party.toLowerCase())) {
          owners.push({
            sno: nextOwnerSno++,
            ownerNo: party,
            ownerName: party,
            commission: params.commission,
            dRate: params.dRate,
            tRate: params.tRate,
          });
        }

        for (const line of params.lines) {
          const sno = carryCodeSno++;
          newCarryCodes.push({
            sno,
            gameDate: prev.calc.gameDate,
            betDay,
            betDateTime,
            ownerNo: party,
            code3D: line.displayCode,
            amount: line.amountExpr,
            commission: params.commission,
            dRate: params.dRate,
            tRate: params.tRate,
            codeNo: line.rawCodeNo,
            rowTotal: line.rowTotal,
            groupId,
            edited: 0,
          });
          for (const it of line.items) {
            newCarries.push({
              id: carryId++,
              gameDate: prev.calc.gameDate,
              betDay,
              betDateTime,
              ownerNo: party,
              no3D: it.no3D,
              amount: it.amount,
              commission: params.commission,
              dRate: params.dRate,
              tRate: params.tRate,
              codeNo: line.rawCodeNo,
              code3D: line.displayCode,
              sno,
              groupId,
              edited: 0,
            });
          }
        }

        return {
          ...prev,
          owners,
          carryCodes: newCarryCodes,
          carries: newCarries,
          nextIds: {
            ...prev.nextIds,
            ownerSno: nextOwnerSno,
            carryCodeSno,
            carryId,
            carryGroupId: groupId + 1,
          },
        };
      });

      return { groupId: assignedGroupId, betDateTime, total };
    },
    [commit, db.nextIds.carryGroupId],
  );

  const editBetCodeRow = useCallback(
    (sno: number, newRawNo: string, newRawAmt: string): boolean => {
      const parsed = xInput(newRawNo, newRawAmt);
      if (!parsed) return false;

      commit((prev) => {
        const target = prev.betCodes.find((r) => r.sno === sno);
        if (!target) return prev;
        let nextBetId = prev.nextIds.betId;
        const updatedBetCodes = prev.betCodes.map((r) =>
          r.sno === sno
            ? {
                ...r,
                codeNo: parsed.rawCodeNo,
                code3D: parsed.displayCode,
                amount: parsed.rawAmountExpr,
                rowTotal: parsed.rowTotal,
                edited: 1 as const,
              }
            : r,
        );
        const remainingBets = prev.bets.filter((b) => b.sno !== sno);
        const replacementBets = parsed.items.map((it) => ({
          id: nextBetId++,
          gameDate: target.gameDate,
          betDay: target.betDay,
          betDateTime: target.betDateTime,
          customerNo: target.customerNo,
          no3D: it.no3D,
          amount: it.amount,
          commission: target.commission,
          dRate: target.dRate,
          tRate: target.tRate,
          codeNo: parsed.rawCodeNo,
          code3D: parsed.displayCode,
          sno,
          groupId: target.groupId,
          edited: 1 as const,
        }));

        return {
          ...prev,
          betCodes: updatedBetCodes,
          bets: [...remainingBets, ...replacementBets],
          nextIds: { ...prev.nextIds, betId: nextBetId },
        };
      });
      return true;
    },
    [commit],
  );

  const editCarryCodeRow = useCallback(
    (sno: number, newRawNo: string, newRawAmt: string): boolean => {
      const parsed = xInput(newRawNo, newRawAmt);
      if (!parsed) return false;

      commit((prev) => {
        const target = prev.carryCodes.find((r) => r.sno === sno);
        if (!target) return prev;
        let nextCarryId = prev.nextIds.carryId;
        const updatedCarryCodes = prev.carryCodes.map((r) =>
          r.sno === sno
            ? {
                ...r,
                codeNo: parsed.rawCodeNo,
                code3D: parsed.displayCode,
                amount: parsed.rawAmountExpr,
                rowTotal: parsed.rowTotal,
                edited: 1 as const,
              }
            : r,
        );
        const remainingCarries = prev.carries.filter((c) => c.sno !== sno);
        const replacementCarries = parsed.items.map((it) => ({
          id: nextCarryId++,
          gameDate: target.gameDate,
          betDay: target.betDay,
          betDateTime: target.betDateTime,
          ownerNo: target.ownerNo,
          no3D: it.no3D,
          amount: it.amount,
          commission: target.commission,
          dRate: target.dRate,
          tRate: target.tRate,
          codeNo: parsed.rawCodeNo,
          code3D: parsed.displayCode,
          sno,
          groupId: target.groupId,
          edited: 1 as const,
        }));

        return {
          ...prev,
          carryCodes: updatedCarryCodes,
          carries: [...remainingCarries, ...replacementCarries],
          nextIds: { ...prev.nextIds, carryId: nextCarryId },
        };
      });
      return true;
    },
    [commit],
  );

  const deleteBetRows = useCallback(
    (
      mode: 'row' | 'group' | 'party',
      target: { sno?: number; groupId?: number; partyNo?: string; gameDate: string },
    ) => {
      commit((prev) => {
        if (mode === 'row' && target.sno !== undefined) {
          return {
            ...prev,
            betCodes: prev.betCodes.filter((r) => r.sno !== target.sno),
            bets: prev.bets.filter((b) => b.sno !== target.sno),
          };
        }
        if (mode === 'group' && target.groupId !== undefined) {
          return {
            ...prev,
            betCodes: prev.betCodes.filter(
              (r) => !(r.groupId === target.groupId && r.gameDate === target.gameDate),
            ),
            bets: prev.bets.filter(
              (b) => !(b.groupId === target.groupId && b.gameDate === target.gameDate),
            ),
          };
        }
        if (mode === 'party' && target.partyNo) {
          return {
            ...prev,
            betCodes: prev.betCodes.filter(
              (r) => !(r.customerNo === target.partyNo && r.gameDate === target.gameDate),
            ),
            bets: prev.bets.filter(
              (b) => !(b.customerNo === target.partyNo && b.gameDate === target.gameDate),
            ),
          };
        }
        return prev;
      });
    },
    [commit],
  );

  const deleteCarryRows = useCallback(
    (
      mode: 'row' | 'group' | 'party',
      target: { sno?: number; groupId?: number; partyNo?: string; gameDate: string },
    ) => {
      commit((prev) => {
        if (mode === 'row' && target.sno !== undefined) {
          return {
            ...prev,
            carryCodes: prev.carryCodes.filter((r) => r.sno !== target.sno),
            carries: prev.carries.filter((c) => c.sno !== target.sno),
          };
        }
        if (mode === 'group' && target.groupId !== undefined) {
          return {
            ...prev,
            carryCodes: prev.carryCodes.filter(
              (r) => !(r.groupId === target.groupId && r.gameDate === target.gameDate),
            ),
            carries: prev.carries.filter(
              (c) => !(c.groupId === target.groupId && c.gameDate === target.gameDate),
            ),
          };
        }
        if (mode === 'party' && target.partyNo) {
          return {
            ...prev,
            carryCodes: prev.carryCodes.filter(
              (r) => !(r.ownerNo === target.partyNo && r.gameDate === target.gameDate),
            ),
            carries: prev.carries.filter(
              (c) => !(c.ownerNo === target.partyNo && c.gameDate === target.gameDate),
            ),
          };
        }
        return prev;
      });
    },
    [commit],
  );

  const saveLuckyNo = useCallback(
    (gameDate: string, no3D: string): boolean => {
      const clean = normalizeBurmeseDigits3D(no3D).trim();
      if (!/^\d{3}$/.test(clean)) return false;
      const bonuses = xBonusNo(clean);

      commit((prev) => {
        let nextBonusId = prev.nextIds.bonusId;
        const luckyNos = [
          ...prev.luckyNos.filter((l) => l.gameDate !== gameDate),
          { gameDate, no3D: clean },
        ].sort((a, b) => b.gameDate.localeCompare(a.gameDate));

        const bonusNos = [
          ...prev.bonusNos.filter((b) => b.gameDate !== gameDate),
          ...bonuses.map((n) => ({ id: nextBonusId++, gameDate, no3D: n })),
        ];

        return {
          ...prev,
          luckyNos,
          bonusNos,
          nextIds: { ...prev.nextIds, bonusId: nextBonusId },
        };
      });
      return true;
    },
    [commit],
  );

  const deleteLuckyNo = useCallback(
    (gameDate: string) => {
      commit((prev) => ({
        ...prev,
        luckyNos: prev.luckyNos.filter((l) => l.gameDate !== gameDate),
        bonusNos: prev.bonusNos.filter((b) => b.gameDate !== gameDate),
      }));
    },
    [commit],
  );

  const addHotCode = useCallback(
    (rawExpr: string): boolean => {
      const normalized = normalizeBurmeseDigits3D(rawExpr).trim();
      const expanded = expandCodeNumbers(normalized);
      if (!expanded || expanded.numbers.length === 0) return false;
      commit((prev) => {
        const sno = prev.nextIds.hotCodeSno;
        let id = prev.nextIds.hotNoId;
        const gDate = prev.calc.gameDate;
        return {
          ...prev,
          hotCodes: [
            ...prev.hotCodes,
            { sno, gameDate: gDate, hotNo: expanded.displayCode, hotCode: normalized },
          ],
          hotNos: [
            ...prev.hotNos,
            ...expanded.numbers.map((no3D) => ({
              id: id++,
              gameDate: gDate,
              no3D,
              hotNo: expanded.displayCode,
            })),
          ],
          nextIds: { ...prev.nextIds, hotCodeSno: sno + 1, hotNoId: id },
        };
      });
      return true;
    },
    [commit],
  );

  const deleteHotCode = useCallback(
    (sno: number) => {
      commit((prev) => {
        const target = prev.hotCodes.find((h) => h.sno === sno);
        if (!target) return prev;
        const remainingCodes = prev.hotCodes.filter((h) => h.sno !== sno);
        // Rebuild hotNos for active gameDate from remaining hotCodes to avoid deleting shared numbers
        let id = prev.nextIds.hotNoId;
        const otherDates = prev.hotNos.filter((n) => n.gameDate !== target.gameDate);
        const rebuilt: typeof prev.hotNos = [];
        for (const hc of remainingCodes.filter((c) => c.gameDate === target.gameDate)) {
          const exp = expandCodeNumbers(hc.hotCode);
          if (!exp) continue;
          for (const no3D of exp.numbers) {
            rebuilt.push({ id: id++, gameDate: target.gameDate, no3D, hotNo: hc.hotNo });
          }
        }
        return {
          ...prev,
          hotCodes: remainingCodes,
          hotNos: [...otherDates, ...rebuilt],
          nextIds: { ...prev.nextIds, hotNoId: id },
        };
      });
    },
    [commit],
  );

  const clearHotCodes = useCallback(() => {
    commit((prev) => ({
      ...prev,
      hotCodes: prev.hotCodes.filter((h) => h.gameDate !== prev.calc.gameDate),
      hotNos: prev.hotNos.filter((h) => h.gameDate !== prev.calc.gameDate),
    }));
  }, [commit]);

  const addFullCode = useCallback(
    (rawExpr: string): boolean => {
      const normalized = normalizeBurmeseDigits3D(rawExpr).trim();
      const expanded = expandCodeNumbers(normalized);
      if (!expanded || expanded.numbers.length === 0) return false;
      commit((prev) => {
        const sno = prev.nextIds.fullCodeSno;
        let id = prev.nextIds.fullNoId;
        const gDate = prev.calc.gameDate;
        return {
          ...prev,
          fullCodes: [
            ...prev.fullCodes,
            { sno, gameDate: gDate, fullNo: expanded.displayCode, fullCode: normalized },
          ],
          fullNos: [
            ...prev.fullNos,
            ...expanded.numbers.map((no3D) => ({
              id: id++,
              gameDate: gDate,
              no3D,
              fullNo: expanded.displayCode,
            })),
          ],
          nextIds: { ...prev.nextIds, fullCodeSno: sno + 1, fullNoId: id },
        };
      });
      return true;
    },
    [commit],
  );

  const deleteFullCode = useCallback(
    (sno: number) => {
      commit((prev) => {
        const target = prev.fullCodes.find((f) => f.sno === sno);
        if (!target) return prev;
        const remainingCodes = prev.fullCodes.filter((f) => f.sno !== sno);
        let id = prev.nextIds.fullNoId;
        const otherDates = prev.fullNos.filter((n) => n.gameDate !== target.gameDate);
        const rebuilt: typeof prev.fullNos = [];
        for (const fc of remainingCodes.filter((c) => c.gameDate === target.gameDate)) {
          const exp = expandCodeNumbers(fc.fullCode);
          if (!exp) continue;
          for (const no3D of exp.numbers) {
            rebuilt.push({ id: id++, gameDate: target.gameDate, no3D, fullNo: fc.fullNo });
          }
        }
        return {
          ...prev,
          fullCodes: remainingCodes,
          fullNos: [...otherDates, ...rebuilt],
          nextIds: { ...prev.nextIds, fullNoId: id },
        };
      });
    },
    [commit],
  );

  const clearFullCodes = useCallback(() => {
    commit((prev) => ({
      ...prev,
      fullCodes: prev.fullCodes.filter((f) => f.gameDate !== prev.calc.gameDate),
      fullNos: prev.fullNos.filter((f) => f.gameDate !== prev.calc.gameDate),
    }));
  }, [commit]);

  const purgeData = useCallback(
    (option: PurgeOption, mode: PurgeDateMode, targetDate: string): string => {
      const matches = (d: string) => (mode === 'at' ? d === targetDate : d <= targetDate);
      commit((prev) => {
        switch (option) {
          case 'sales':
            return {
              ...prev,
              betCodes: prev.betCodes.filter((r) => !matches(r.gameDate)),
              bets: prev.bets.filter((r) => !matches(r.gameDate)),
            };
          case 'carry':
            return {
              ...prev,
              carryCodes: prev.carryCodes.filter((r) => !matches(r.gameDate)),
              carries: prev.carries.filter((r) => !matches(r.gameDate)),
            };
          case 'sales_carry_lucky':
            return {
              ...prev,
              betCodes: prev.betCodes.filter((r) => !matches(r.gameDate)),
              bets: prev.bets.filter((r) => !matches(r.gameDate)),
              carryCodes: prev.carryCodes.filter((r) => !matches(r.gameDate)),
              carries: prev.carries.filter((r) => !matches(r.gameDate)),
              luckyNos: prev.luckyNos.filter((r) => !matches(r.gameDate)),
              bonusNos: prev.bonusNos.filter((r) => !matches(r.gameDate)),
              hotCodes: prev.hotCodes.filter((r) => !matches(r.gameDate)),
              hotNos: prev.hotNos.filter((r) => !matches(r.gameDate)),
              fullCodes: prev.fullCodes.filter((r) => !matches(r.gameDate)),
              fullNos: prev.fullNos.filter((r) => !matches(r.gameDate)),
            };
          case 'lucky':
            return {
              ...prev,
              luckyNos: prev.luckyNos.filter((r) => !matches(r.gameDate)),
              bonusNos: prev.bonusNos.filter((r) => !matches(r.gameDate)),
            };
          case 'fighter':
            return { ...prev, fighters: [] };
          case 'owner':
            return { ...prev, owners: [] };
          case 'all':
            return createEmptySnapshot(prev.calc.gameDate);
        }
      });
      const optionLabelMy: Record<PurgeOption, string> = {
        sales: 'အရောင်း',
        carry: 'ကာစာရင်း',
        sales_carry_lucky: 'အရောင်း + ကာ + ပေါက်ဂဏန်း',
        lucky: 'ပေါက်ဂဏန်း',
        fighter: 'Fighter စာရင်း',
        owner: 'Owner စာရင်း',
        all: 'ဒေတာအားလုံး',
      };
      const label = isMy
        ? `ဒေတာ ဖျက်သိမ်းပြီးပါပြီ (${optionLabelMy[option]} · ${mode === 'at' ? 'ရက်အတိအကျ' : 'ရက်အထိ'} ${targetDate})`
        : `Purge completed (${option} · ${mode === 'at' ? 'At' : 'Up To'} ${targetDate})`;
      notify(label, 'warning');
      return label;
    },
    [commit, isMy, notify],
  );

  const loadDemoData = useCallback(() => {
    const demo = buildSampleDemoSnapshot(db.calc.gameDate);
    commit(() => demo);
    notify(
      isMy ? 'လက်ရှိထွက်ရက်အတွက် နမူနာဒေတာ ထည့်သွင်းပြီးပါပြီ။' : 'Sample demo data loaded for current draw date',
      'success',
    );
  }, [commit, db.calc.gameDate, isMy, notify]);

  const importJsonSnapshot = useCallback(
    (raw: unknown): boolean => {
      const valid = validateImportedSnapshot(raw);
      if (!valid) {
        notify(
          isMy ? 'EZ3D JSON အရန်သိမ်းဖိုင် မမှန်ကန်ပါ။' : 'Invalid EZ3D JSON backup file',
          'error',
        );
        return false;
      }
      commit(() => valid);
      notify(
        isMy ? 'JSON အရန်သိမ်းဖိုင်မှ ဒေတာ ပြန်လည်ထည့်သွင်းပြီးပါပြီ။' : 'Database restored from JSON backup',
        'success',
      );
      return true;
    },
    [commit, isMy, notify],
  );

  const resetAllEmpty = useCallback(() => {
    commit((prev) => createEmptySnapshot(prev.calc.gameDate));
    notify(
      isMy ? '3D ဒေတာအားလုံးကို ရှင်းလင်းပြီးပါပြီ။' : 'All 3D database records cleared',
      'warning',
    );
  }, [commit, isMy, notify]);

  const value: SimpleTriContextValue = {
    db,
    loading,
    storageMode,
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    soundEnabled,
    toggleSound,
    playClick,
    board,
    rawOverLimit,
    activeLuckyNo,
    activeBonusNos,
    hotSet,
    fullSet,
    kpi,
    stagedSales,
    setStagedSales,
    stagedCarry,
    setStagedCarry,
    sendLinesToCarryStaging,
    printRequest,
    triggerPrint,
    clearPrint,
    toasts,
    notify,
    updateCalc,
    changeDrawDate,
    upsertFighter,
    deleteFighter,
    upsertOwner,
    deleteOwner,
    saveBetSlip,
    saveCarrySlip,
    editBetCodeRow,
    editCarryCodeRow,
    deleteBetRows,
    deleteCarryRows,
    saveLuckyNo,
    deleteLuckyNo,
    addHotCode,
    deleteHotCode,
    clearHotCodes,
    addFullCode,
    deleteFullCode,
    clearFullCodes,
    purgeData,
    loadDemoData,
    importJsonSnapshot,
    resetAllEmpty,
  };

  return <SimpleTriContext.Provider value={value}>{children}</SimpleTriContext.Provider>;
}

export function useSimpleTri() {
  const ctx = useContext(SimpleTriContext);
  if (!ctx) throw new Error('useSimpleTri must be used inside SimpleTriProvider');
  return ctx;
}
