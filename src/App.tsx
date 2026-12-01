import { useEffect, useMemo, useRef, useState } from 'react';
import {
  btbuyTopUp,
  clipboardBetText,
  clipboardCarryText,
  computeBoard,
  computeOverLimit,
  dashboard,
  expandCode,
  expandEntryList,
  nextGroupNo,
  overTopCrop,
  reverseNo,
  roundUpToTen,
} from './shared-vendor/index.ts';
import type { OverLimitRow } from './shared-vendor/index.ts';
import {
  autoDetectAndInitialize,
  dbDelete,
  dbPut,
  dbPutMany,
  importData,
  loadAll,
  loadFixture,
  loadSampleMasterData,
  nowStamp,
  resetToFreshStart,
  sessionFromClock,
  usingMemoryStorage,
  todayISO,
  uid,
} from './lib/db';
import type { AllData, CalcSettings, DetailRow, GroupPack, Lucky, Person, SavedCode, Session } from './lib/db';
import { fmt, makeEntryRow } from './lib/types';
import type { EntryRow } from './lib/types';
import type { SuggestedSplitItem } from './lib/suggestSplits';
import seedJson from './seed.json';
import Board from './pages/Board';
import LuckyPage from './pages/Lucky';
import Reports from './pages/Reports';
import PeoplePage from './pages/People';
import GroupsPage from './pages/Groups';
import BackupPage from './pages/Backup';
import Browse from './pages/Browse';
import Auto from './pages/Auto';
import MenuBar from './components/MenuBar';
import ChatIngestionModal from './components/ChatIngestionModal';
import { useLang } from './i18n';
import type { MenuAction } from './components/MenuBar';
import {
  AboutDialog,
  CalcDialog,
  ChangeDateDialog,
  CloseDaysDialog,
  ConfirmDialog,
  DeleteDialog,
  DeviceStatusDialog,
  HighlightDialog,
  PopupDialog,
} from './components/Dialogs';
import { UnitSalesDialog } from './components/UnitSalesDialog';
import { applyFontScaleToDocument, loadFontScale, saveFontScale } from './lib/fontScale';
import {
  loadSoundEnabled,
  playEntryClickSound,
  playOverLimitAlertSound,
  saveSoundEnabled,
  shouldTriggerOverLimitSound,
} from './lib/soundFeedback';

type Dialog = 'changeDate' | 'delete' | 'unitSales' | 'closeDays' | 'about' | 'highlight' | 'calc' | 'deviceStatus' | null;
type ReportTab = 'current' | 'daily' | 'weekly' | 'range' | 'selected' | 'uptodate';
/** Popups open OVER the main screen — the board stays mounted behind them. */
type PopupKind = 'lucky' | 'people' | 'reports' | 'groups' | 'backup' | 'browse' | 'auto';
type Popup = { kind: PopupKind; focus?: 'fighter' | 'owner' } | null;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      return true;
    } catch {
      return false;
    }
  }
}

/** People order = the original MDB table order (seed.json order), not
 * IndexedDB key order — so the dropdowns list fighters/owners as the
 * original did and default to Fighter 1 / Owner 1. People added later
 * (not in the seed) sort after, by number. */
function sortPeople(list: Person[]): Person[] {
  const rank = (x: Person) => {
    const seed = (x.side === 'fighter' ? seedJson.fighters : seedJson.owners) as { no: string }[];
    const i = seed.findIndex((s) => s.no === x.no);
    return i === -1 ? 1000 : i;
  };
  return [...list].sort((a, b) => rank(a) - rank(b) || a.no.localeCompare(b.no));
}

/** AUTO letter for a date+session (ANALYSIS §4.8): A/B = day 1 (Sunday),
 * C/D = day 2, E/F = day 3, G/H = day 4, I/J = day 5; odd letter = AM. */
function autoLetterFor(betDay: string, session: Session): string | null {
  const dow = new Date(`${betDay}T12:00:00`).getDay(); // 0 = Sunday
  const pairs = ['AB', 'CD', 'EF', 'GH', 'IJ'];
  if (dow < 0 || dow > 4) return null;
  return pairs[dow][session === 'AM' ? 0 : 1];
}

export default function App() {
  const [data, setData] = useState<AllData | null>(null);
  const [memMode, setMemMode] = useState(false);
  const [popup, setPopup] = useState<Popup>(null);
  const [betDay, setBetDay] = useState(todayISO());
  const [session, setSession] = useState<Session>(sessionFromClock());
  const [limit, setLimit] = useState(40000);
  const [fighterNo, setFighterNo] = useState('');
  const [ownerNo, setOwnerNo] = useState('');
  const [fighterCom, setFighterCom] = useState(15);
  const [fighterRate, setFighterRate] = useState(80);
  const [ownerCom, setOwnerCom] = useState(14);
  const [ownerRate, setOwnerRate] = useState(80);
  const [fighterRows, setFighterRows] = useState<EntryRow[]>([]);
  const [carryRows, setCarryRows] = useState<EntryRow[]>([]);
  const [lastClipboard, setLastClipboard] = useState('');
  const [toast, setToast] = useState<{ id: number; msg: string; kind: 'ok' | 'err' | 'info' } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pendingSave, setPendingSave] = useState<'bet' | 'carry' | null>(null);
  const [pendingClear, setPendingClear] = useState<'bet' | 'carry' | null>(null);
  const [reportNav, setReportNav] = useState<{
    tab: ReportTab;
    person?: { side: 'bet' | 'carry'; no: string };
    range?: { from: string; to: string; fromSess: Session; toSess: Session };
    viewOnly?: boolean;
  }>({ tab: 'current' });
  const [reportKey, setReportKey] = useState(0);
  const [carryEnabled, setCarryEnabled] = useState(true);
  // Modern soft rose-coral highlight for over-limit cells (editable via System -> Highlight Color)
  const [highlight, setHighlight] = useState('#fecdd3');
  const [fontScale, setFontScale] = useState<number>(() => loadFontScale());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [showChatIngest, setShowChatIngest] = useState(false);
  const fighterCodeRef = useRef<HTMLInputElement>(null);
  const carryCodeRef = useRef<HTMLInputElement>(null);
  const fighterPersonRef = useRef<HTMLInputElement>(null);
  const carryPersonRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    applyFontScaleToDocument(fontScale);
  }, [fontScale]);

  const handleFontScaleChange = (nextPct: number) => {
    const saved = saveFontScale(nextPct);
    setFontScale(saved);
  };

  const handleSoundEnabledChange = (nextEnabled: boolean) => {
    const saved = saveSoundEnabled(nextEnabled);
    setSoundEnabled(saved);
  };

  // Live Device & Viewport Auto-Fit Detector for Desktop Monitors, Laptops & 8"–12" Tablets (iPad / Galaxy Tab)
  const [viewport, setViewport] = useState(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const h = typeof window !== 'undefined' ? window.innerHeight : 900;
    const mode: 'desktop' | 'tablet' | 'mobile' = w >= 1200 ? 'desktop' : w >= 740 ? 'tablet' : 'mobile';
    return {
      width: w,
      height: h,
      mode,
      // Lock to 100dvh zero-scroll fit-all on Desktops, Laptops, Landscape Tablets (w >= 900, h >= 580), and Portrait 8"–12" Tablets (w >= 740, h >= 950)
      lockScreenHeight: (w >= 900 && h >= 580) || (w >= 740 && h >= 950),
    };
  });

  useEffect(() => {
    const updateViewport = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const mode: 'desktop' | 'tablet' | 'mobile' = w >= 1200 ? 'desktop' : w >= 740 ? 'tablet' : 'mobile';
      setViewport({
        width: w,
        height: h,
        mode,
        lockScreenHeight: (w >= 900 && h >= 580) || (w >= 740 && h >= 950),
      });
      document.documentElement.dataset.deviceForm = mode;
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, []);

  const { t, setLang } = useLang();
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);
  const showToast = (msg: string, kind: 'ok' | 'err' | 'info' = 'ok') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastSeqRef.current += 1;
    setToast({ id: toastSeqRef.current, msg, kind });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, kind === 'err' ? 5000 : 3500);
  };

  const hasInitialFocusedRef = useRef(false);

  useEffect(() => {
    (async () => {
      // Auto-detect whether this browser/device is a new user/device (Fresh Start)
      // or a returning operator with existing data (Normal Start).
      let d: AllData;
      let isFresh = false;
      try {
        const boot = await autoDetectAndInitialize();
        isFresh = boot.isFreshStart;
        d = await loadAll();
      } catch {
        d = { people: [], codes: [], details: [], lucky: [], templates: [], groups: [], settings: null };
      }
      setMemMode(usingMemoryStorage());
      setData(d);
      setLimit(d.settings?.limit ?? 40000);
      const f = sortPeople(d.people.filter((x) => x.side === 'fighter'))[0];
      const o = sortPeople(d.people.filter((x) => x.side === 'owner'))[0];
      if (f) {
        setFighterNo(f.no);
        setFighterCom(f.commission);
        setFighterRate(f.rate);
      } else {
        setFighterNo('');
        setFighterCom(15);
        setFighterRate(80);
      }
      if (o) {
        setOwnerNo(o.no);
        setOwnerCom(o.commission);
        setOwnerRate(o.rate);
      } else {
        setOwnerNo('');
        setOwnerCom(14);
        setOwnerRate(80);
      }
      if (isFresh) {
        showToast(t('toast.freshStartDetected'), 'info');
      }
      setTimeout(() => {
        fighterCodeRef.current?.focus();
      }, 0);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (data && !hasInitialFocusedRef.current) {
      hasInitialFocusedRef.current = true;
      fighterCodeRef.current?.focus();
    }
  }, [data]);

  const fighters = useMemo(() => sortPeople((data?.people ?? []).filter((x) => x.side === 'fighter')), [data]);
  const owners = useMemo(() => sortPeople((data?.people ?? []).filter((x) => x.side === 'owner')), [data]);

  const sessionDetails = useMemo(
    () => (data?.details ?? []).filter((d) => d.betDay === betDay && d.session === session),
    [data, betDay, session],
  );
  const savedBet = sessionDetails.filter((d) => d.side === 'bet');
  const savedCarry = sessionDetails.filter((d) => d.side === 'carry');
  const luckyNow = useMemo(
    () => (data?.lucky ?? []).find((l) => l.betDay === betDay && l.session === session) ?? null,
    [data, betDay, session],
  );

  // Saved-only board (used as base for SuggestSplitsModal analysis which adds unsaved rows itself)
  const savedBoard = useMemo(() => {
    const betRows = savedBet.map((d) => ({ no: d.no, amount: d.amount }));
    const carryRowsFlat = savedCarry.map((d) => ({ no: d.no, amount: d.amount }));
    return computeBoard(betRows, carryRowsFlat);
  }, [savedBet, savedCarry]);

  // Live board = saved session details + active unsaved Fighter/Carry entry rows
  // so 00–99 exposure, # Over-Limit, Pass, Back, Tens, BTbuy, and Crop respond immediately.
  const board = useMemo(() => {
    const betRows = [
      ...savedBet.map((d) => ({ no: d.no, amount: d.amount })),
      ...fighterRows.flatMap((r) => r.numbers),
    ];
    const carryRowsFlat = [
      ...savedCarry.map((d) => ({ no: d.no, amount: d.amount })),
      ...carryRows.flatMap((r) => r.numbers),
    ];
    return computeBoard(betRows, carryRowsFlat);
  }, [savedBet, savedCarry, fighterRows, carryRows]);

  const overLimit = useMemo(() => computeOverLimit(board, limit), [board, limit]);
  const prevOverLimitRef = useRef<{ sessionKey: string; items: OverLimitRow[] } | null>(null);

  useEffect(() => {
    if (!data) return;
    const sessionKey = `${betDay}:${session}`;
    if (!prevOverLimitRef.current || prevOverLimitRef.current.sessionKey !== sessionKey) {
      prevOverLimitRef.current = { sessionKey, items: overLimit };
      return;
    }
    if (shouldTriggerOverLimitSound(prevOverLimitRef.current.items, overLimit)) {
      playOverLimitAlertSound(soundEnabled);
    }
    prevOverLimitRef.current = { sessionKey, items: overLimit };
  }, [data, betDay, session, overLimit, soundEnabled]);

  const dash = useMemo(() => {
    const allBet = [
      ...savedBet.map((d) => ({ no: d.no, amount: d.amount })),
      ...fighterRows.flatMap((r) => r.numbers),
    ];
    const allCarry = [
      ...savedCarry.map((d) => ({ no: d.no, amount: d.amount })),
      ...carryRows.flatMap((r) => r.numbers),
    ];
    const betTotal = allBet.reduce((s, d) => s + d.amount, 0);
    const carryTotal = allCarry.reduce((s, d) => s + d.amount, 0);
    const luckyNo = luckyNow?.no ?? null;
    const winSum = (rows: { no: string; amount: number }[]) => {
      if (!luckyNo) return 0;
      return rows.filter((d) => d.no === luckyNo).reduce((s, d) => s + d.amount, 0);
    };
    return dashboard(betTotal, carryTotal, winSum(allBet), winSum(allCarry), {
      limit,
      commission: data?.settings?.commission ?? 16,
      rate: data?.settings?.rate ?? 80,
    });
  }, [savedBet, savedCarry, fighterRows, carryRows, luckyNow, limit, data]);

  const changeFighter = (no: string) => {
    setFighterNo(no);
    const p = fighters.find((x) => x.no === no);
    if (p) {
      setFighterCom(p.commission);
      setFighterRate(p.rate);
    }
  };
  const changeOwner = (no: string) => {
    setOwnerNo(no);
    const p = owners.find((x) => x.no === no);
    if (p) {
      setOwnerCom(p.commission);
      setOwnerRate(p.rate);
    }
  };

  const handleQuickAddPerson = async (side: 'fighter' | 'owner', no: string) => {
    if (!data) return;
    const trimmed = no.trim();
    if (!trimmed) return;
    const existing = data.people.find((x) => x.side === side && x.no === trimmed);
    if (existing) {
      if (side === 'fighter') changeFighter(trimmed);
      else changeOwner(trimmed);
      return;
    }
    const defaultCom =
      side === 'fighter'
        ? fighterCom || data.settings?.commission || 16
        : ownerCom || data.settings?.commission || 14;
    const defaultRate =
      side === 'fighter' ? fighterRate || data.settings?.rate || 80 : ownerRate || data.settings?.rate || 80;
    const rec: Person = {
      id: `${side === 'fighter' ? 'F' : 'O'}:${trimmed}`,
      side,
      no: trimmed,
      name: '',
      commission: defaultCom,
      rate: defaultRate,
      updatedAt: Date.now(),
    };
    await dbPut('people', rec);
    setData((d) => (d ? { ...d, people: [...d.people, rec] } : d));
    if (side === 'fighter') {
      setFighterNo(trimmed);
      setFighterCom(defaultCom);
      setFighterRate(defaultRate);
    } else {
      setOwnerNo(trimmed);
      setOwnerCom(defaultCom);
      setOwnerRate(defaultRate);
    }
    showToast(
      t('toast.personSavedAsNew', {
        side: side === 'fighter' ? t('entry.fighter') : t('entry.owner'),
        no: trimmed,
      }),
    );
  };

  const addEntry = (side: 'bet' | 'carry', code: string, amount: string): boolean => {
    const expanded = expandEntryList(code, amount);
    if (expanded.length === 0) return false;
    const rows = expanded.map((r) => makeEntryRow(r, amount));
    if (side === 'bet') setFighterRows((prev) => [...prev, ...rows]);
    else setCarryRows((prev) => [...prev, ...rows]);
    playEntryClickSound(soundEnabled);
    return true;
  };

  /** Inline row editor (original LoadGroupBox): re-expand the edited code/amount in place. */
  const editEntryRow = (side: 'bet' | 'carry', id: string, code: string, amount: string): boolean => {
    const expanded = expandEntryList(code, amount);
    if (expanded.length === 0) return false;
    const rows = expanded.map((r) => makeEntryRow(r, amount));
    const apply = (prev: EntryRow[]) => {
      const i = prev.findIndex((r) => r.id === id);
      if (i === -1) return prev;
      return [...prev.slice(0, i), ...rows, ...prev.slice(i + 1)];
    };
    if (side === 'bet') setFighterRows(apply);
    else setCarryRows(apply);
    playEntryClickSound(soundEnabled);
    return true;
  };

  /**
   * Save, split in two so the master rates are updated BEFORE the confirm,
   * as in the original (cmdSaveF_Click / cmdSaveO_Click write the fighter /
   * owner master first, then ask "Are You Sure to Save Bet/Carry?").
   * A cancelled save therefore still keeps the updated master rates.
   */
  const requestSave = (side: 'bet' | 'carry') => {
    if (!data) return;
    const rows = side === 'bet' ? fighterRows : carryRows;
    const personNo = side === 'bet' ? fighterNo : ownerNo;
    const commission = side === 'bet' ? fighterCom : ownerCom;
    const rate = side === 'bet' ? fighterRate : ownerRate;
    if (rows.length === 0) {
      showToast(t('toast.nothingToSave'), 'err');
      return;
    }
    if (!personNo) {
      showToast(t('toast.pickPerson'), 'err');
      return;
    }
    const person = (side === 'bet' ? fighters : owners).find((x) => x.no === personNo);
    const now = Date.now();
    if (person) {
      const updated = { ...person, commission, rate, updatedAt: now };
      void dbPut('people', updated);
      setData((d) => (d ? { ...d, people: d.people.map((x) => (x.id === person.id ? updated : x)) } : d));
    } else {
      // On a Fresh Start, if the operator typed a Fighter/Owner number and pressed Save directly,
      // auto-register that person so saving works without friction.
      const personSide = side === 'bet' ? 'fighter' : 'owner';
      const created: Person = {
        id: `${personSide === 'fighter' ? 'F' : 'O'}:${personNo}`,
        side: personSide,
        no: personNo,
        name: '',
        commission,
        rate,
        updatedAt: now,
      };
      void dbPut('people', created);
      setData((d) => (d ? { ...d, people: [...d.people, created] } : d));
    }
    setPendingSave(side);
  };

  const confirmSave = async (side: 'bet' | 'carry') => {
    if (!data) return;
    const rows = side === 'bet' ? fighterRows : carryRows;
    const personNo = side === 'bet' ? fighterNo : ownerNo;
    const commission = side === 'bet' ? fighterCom : ownerCom;
    const rate = side === 'bet' ? fighterRate : ownerRate;
    if (rows.length === 0 || !personNo) return;
    const sideCodes = data.codes.filter((c) => c.side === side);
    const groupId = sideCodes.reduce((m, c) => Math.max(m, c.groupId), 0) + 1;
    let sno = sideCodes.reduce((m, c) => Math.max(m, c.sno), 0);
    const now = Date.now();
    const stamp = nowStamp();
    const codes: SavedCode[] = [];
    const details: DetailRow[] = [];
    rows.forEach((r) => {
      sno += 1;
      codes.push({
        id: uid(),
        side,
        betDay,
        session,
        personNo,
        displayCode: r.displayCode,
        codeNo: r.codeNo,
        amountText: r.amountText,
        rowTotal: r.rowTotal,
        commission,
        rate,
        groupId,
        sno,
        betDateTime: stamp,
        updatedAt: now,
      });
      r.numbers.forEach((n) => {
        details.push({
          id: uid(),
          side,
          betDay,
          session,
          personNo,
          no: n.no,
          amount: n.amount,
          commission,
          rate,
          sno,
          groupId,
          updatedAt: now,
        });
      });
    });
    await dbPutMany('codes', codes);
    await dbPutMany('details', details);
    const total = rows.reduce((s, r) => s + r.rowTotal, 0);
    const clipCodes = rows.map((r) => ({ displayCode: r.displayCode, amountText: r.amountText }));
    const text =
      side === 'bet'
        ? clipboardBetText(clipCodes, total, personNo, betDay, session, nextGroupNo(data.details, personNo, betDay, session))
        : clipboardCarryText(clipCodes, total, personNo, betDay, session, nextGroupNo(data.details, personNo, betDay, session));
    const ok = await copyText(text);
    setLastClipboard(text);
    setData((d) => (d ? { ...d, codes: [...d.codes, ...codes], details: [...d.details, ...details] } : d));
    if (side === 'bet') setFighterRows([]);
    else setCarryRows([]);
    // D3: after a successful save the original resets person / commission /
    // rate to 0 and refocuses the Fighter/Owner dropdown (cboF/cboO).
    if (side === 'bet') {
      setFighterNo('');
      setFighterCom(0);
      setFighterRate(0);
      setTimeout(() => fighterPersonRef.current?.focus(), 0);
    } else {
      setOwnerNo('');
      setOwnerCom(0);
      setOwnerRate(0);
      setTimeout(() => carryPersonRef.current?.focus(), 0);
    }
    showToast(
      ok
        ? t(side === 'bet' ? 'toast.betSaved' : 'toast.carrySaved')
        : t(side === 'bet' ? 'toast.betSavedNoClip' : 'toast.carrySavedNoClip'),
      ok ? 'ok' : 'err',
    );
  };

  const handleApplyChatBets = (rows: EntryRow[], targetFighterNo?: string) => {
    if (targetFighterNo && targetFighterNo !== fighterNo) {
      setFighterNo(targetFighterNo);
      const person = data?.people.find((p) => p.side === 'fighter' && p.no === targetFighterNo);
      if (person) {
        setFighterCom(person.commission);
        setFighterRate(person.rate);
      }
    }
    setFighterRows((prev) => [...prev, ...rows]);
    showToast(`Imported ${rows.length} bet lines from chat!`, 'ok');
  };

  const handleDirectSaveChatBets = async (rows: EntryRow[], targetFighterNo: string, receiptText: string) => {
    if (!data || rows.length === 0) return;
    const cleanFighterNo = targetFighterNo.trim();
    if (!cleanFighterNo) return;

    const existingPerson = data.people.find((p) => p.side === 'fighter' && p.no === cleanFighterNo);
    const com = existingPerson ? existingPerson.commission : fighterCom;
    const rt = existingPerson ? existingPerson.rate : fighterRate;
    const now = Date.now();
    const stamp = nowStamp();

    // Auto-register missing fighter so Reports/Browse/Entry stay consistent
    let createdPerson: Person | null = null;
    if (!existingPerson) {
      createdPerson = {
        id: uid(),
        side: 'fighter',
        no: cleanFighterNo,
        name: cleanFighterNo,
        commission: com,
        rate: rt,
        updatedAt: now,
      };
      await dbPut('people', createdPerson);
    }

    // Use globally unique groupId and incrementing sno matching confirmSave (prevents Browse edit/delete collisions)
    const betCodes = data.codes.filter((c) => c.side === 'bet');
    const groupId = betCodes.reduce((m, c) => Math.max(m, c.groupId), 0) + 1;
    let sno = betCodes.reduce((m, c) => Math.max(m, c.sno), 0);

    const codes: SavedCode[] = [];
    const details: DetailRow[] = [];

    rows.forEach((r) => {
      sno += 1;
      codes.push({
        id: uid(),
        side: 'bet',
        betDay,
        session,
        personNo: cleanFighterNo,
        displayCode: r.displayCode,
        codeNo: r.codeNo,
        amountText: r.amountText,
        rowTotal: r.rowTotal,
        commission: com,
        rate: rt,
        groupId,
        sno,
        betDateTime: stamp,
        updatedAt: now,
      });
      r.numbers.forEach((n) => {
        details.push({
          id: uid(),
          side: 'bet',
          betDay,
          session,
          personNo: cleanFighterNo,
          no: n.no,
          amount: n.amount,
          commission: com,
          rate: rt,
          sno,
          groupId,
          updatedAt: now,
        });
      });
    });

    await dbPutMany('codes', codes);
    await dbPutMany('details', details);
    await copyText(receiptText);
    setLastClipboard(receiptText);
    setData((d) =>
      d
        ? {
            ...d,
            people: createdPerson ? [...d.people, createdPerson] : d.people,
            codes: [...d.codes, ...codes],
            details: [...d.details, ...details],
          }
        : d,
    );
    showToast(`Saved ${rows.length} chat bet lines for Fighter ${cleanFighterNo} & copied receipt!`, 'ok');
  };

  // --- Over-limit pass-up (§6) ---
  const overRowToEntryRows = (row: OverLimitRow, round: boolean): EntryRow[] => {
    const amt = (n: number) => (round ? roundUpToTen(n) : n);
    if (row.no.endsWith(' R')) {
      const nn = row.no.slice(0, 2);
      const per = amt(row.rowTotal / 2);
      const e = expandCode(`${nn}+`, String(per));
      return e ? [makeEntryRow(e, String(per), true)] : [];
    }
    if (typeof row.over === 'string' && row.over.includes('/')) {
      const [a, b] = row.over.split('/').map(Number);
      const nn = row.no;
      const rev = reverseNo(nn);
      const ea = expandCode(nn, String(amt(a)));
      const eb = expandCode(rev, String(amt(b)));
      const out: EntryRow[] = [];
      if (ea) out.push(makeEntryRow(ea, String(amt(a)), true));
      if (eb) out.push(makeEntryRow(eb, String(amt(b)), true));
      return out;
    }
    const e = expandCode(row.no, String(amt(Number(row.over))));
    return e ? [makeEntryRow(e, String(amt(Number(row.over))), true)] : [];
  };

  const passRows = (rows: OverLimitRow[], round: boolean, fallbackSingleOnly = false) => {
    if (rows.length > 0) {
      let out: EntryRow[] = [];
      if (round) {
        rows.forEach((r) => {
          if (typeof r.over === 'string' && r.over.includes('/')) {
            const [a, b] = r.over.split('/').map(Number);
            const ra = roundUpToTen(a);
            const rb = roundUpToTen(b);
            if (ra === rb) {
              const e = expandCode(`${r.no}+`, String(ra));
              if (e) out.push(makeEntryRow(e, String(ra), true));
              return;
            }
          }
          out.push(...overRowToEntryRows(r, true));
        });
      } else {
        out = rows.flatMap((r) => overRowToEntryRows(r, false));
      }
      if (out.length > 0) {
        setCarryRows((prev) => [...prev, ...out]);
        showToast(t('toast.movedToCarry'), 'ok');
        return;
      }
    }

    // Fallback when no numbers exceed the limit yet, but the operator has unsaved Fighter rows
    // and clicks Pass (>), Pass All (>>), or Pass Tens (>>>) to move Fighter rows to Carry:
    if (fighterRows.length > 0) {
      const targetFighter = fallbackSingleOnly ? [fighterRows[0]] : fighterRows;
      const movedIds = new Set(targetFighter.map((r) => r.id));
      const converted: EntryRow[] = targetFighter.map((r) => {
        if (!round) return { ...r, id: uid(), fromLimit: true };
        const numAmt = roundUpToTen(Number(r.amountText) || 0);
        const amtStr = numAmt > 0 ? String(numAmt) : r.amountText;
        const e = expandCode(r.codeNo, amtStr);
        return e ? makeEntryRow(e, amtStr, true) : { ...r, id: uid(), fromLimit: true };
      });
      setFighterRows((prev) => prev.filter((r) => !movedIds.has(r.id)));
      setCarryRows((prev) => [...prev, ...converted]);
      showToast(t('toast.movedToCarry'), 'ok');
      return;
    }

    showToast(t('board.overEmpty'), 'info');
  };

  const handleBackOne = () => {
    if (carryRows.length === 0) {
      showToast(t('toast.nothingToSave'), 'info');
      return;
    }
    setCarryRows((prev) => {
      const limitIdx = prev.map((r) => Boolean(r.fromLimit)).lastIndexOf(true);
      const targetIdx = limitIdx !== -1 ? limitIdx : prev.length - 1;
      return prev.filter((_, i) => i !== targetIdx);
    });
    showToast(`${t('board.backOne')} — 1`, 'info');
  };

  const handleBackAll = () => {
    if (carryRows.length === 0) {
      showToast(t('toast.nothingToSave'), 'info');
      return;
    }
    const hasFromLimit = carryRows.some((r) => r.fromLimit);
    const removedCount = hasFromLimit ? carryRows.filter((r) => r.fromLimit).length : carryRows.length;
    setCarryRows((prev) => (prev.some((r) => r.fromLimit) ? prev.filter((r) => !r.fromLimit) : []));
    showToast(`${t('board.backAll')} (${removedCount})`, 'info');
  };

  /** BTbuy: top every below-limit number up to the limit, into the Fighter entry. */
  const handleBTbuy = () => {
    const rows = btbuyTopUp(board, limit);
    if (rows.length === 0) {
      showToast(t('toast.nothingToTopUp'), 'info');
      return;
    }
    const entryRows: EntryRow[] = [];
    rows.forEach((r) => {
      const e = expandCode(r.no, String(r.amount));
      if (e) entryRows.push(makeEntryRow(e, String(r.amount)));
    });
    setFighterRows((prev) => [...prev, ...entryRows]);
    showToast(t('toast.btbuyAdded', { n: entryRows.length }));
  };

  /** OverTopCrop: move the over-limit excess of every number into the Carry entry. */
  const handleCrop = () => {
    const rows = overTopCrop(board, limit);
    if (rows.length === 0) {
      showToast(t('toast.nothingToCrop'), 'info');
      return;
    }
    const entryRows: EntryRow[] = [];
    rows.forEach((r) => {
      const e = expandCode(r.no, String(r.amount));
      if (e) entryRows.push(makeEntryRow(e, String(r.amount), true));
    });
    setCarryRows((prev) => [...prev, ...entryRows]);
    showToast(t('toast.cropAdded', { n: entryRows.length }));
  };

  /**
   * ကာငွေအကြံပြုချက် (Suggest Splits): One-click conversion of near-limit / over-limit
   * numbers into balanced Fighter (ထိုးငွေ) and Owner Carry (ပို့ငွေ / ကာငွေ) splits.
   */
  const handleApplySuggestedSplits = (items: SuggestedSplitItem[]) => {
    if (items.length === 0) return;

    const splitByNo = new Map(items.map((it) => [it.no, it]));
    const newCarryRows: EntryRow[] = [];

    items.forEach((it) => {
      if (it.ownerSplit > 0) {
        const e = expandCode(it.no, String(it.ownerSplit));
        if (e) newCarryRows.push(makeEntryRow(e, String(it.ownerSplit), true));
      }
    });

    // If any of the split numbers came from unsaved Fighter rows, convert those
    // unsaved Fighter rows into their balanced `fighterSplit` portion.
    const hasUnsavedSplits = items.some((it) => it.unsavedFighterExposure > 0);
    if (hasUnsavedSplits) {
      setFighterRows((prev) => {
        const keptRows: EntryRow[] = [];
        for (const row of prev) {
          const remainingNums = row.numbers.filter((n) => !splitByNo.has(n.no));
          if (remainingNums.length === row.numbers.length) {
            keptRows.push(row);
          } else {
            for (const rem of remainingNums) {
              const e = expandCode(rem.no, String(rem.amount));
              if (e) keptRows.push(makeEntryRow(e, String(rem.amount)));
            }
          }
        }
        for (const it of items) {
          if (it.unsavedFighterExposure > 0 && it.fighterSplit > 0) {
            const fighterTargetForUnsaved = Math.max(0, it.fighterSplit - it.savedExposure);
            if (fighterTargetForUnsaved > 0) {
              const e = expandCode(it.no, String(fighterTargetForUnsaved));
              if (e) keptRows.push(makeEntryRow(e, String(fighterTargetForUnsaved)));
            }
          }
        }
        return keptRows;
      });
    }

    if (newCarryRows.length > 0) {
      setCarryRows((prev) => [...prev, ...newCarryRows]);
    }

    const totalF = items.reduce((s, x) => s + x.fighterSplit, 0);
    const totalO = items.reduce((s, x) => s + x.ownerSplit, 0);
    showToast(
      `ကာငွေအကြံပြုချက်အတိုင်း ဂဏန်း ${items.length} လုံး (ဖိုက်တာ ${fmt(totalF)} / ဒိုင်ကာငွေ ${fmt(totalO)}) ခွဲထုတ်ပြီးပါပြီ။`,
    );
  };

  const reload = async () => setData(await loadAll());

  const saveLucky = async (no: string, targetDay = betDay, targetSession: Session = session, oldKey?: string) => {
    if (!data) return;
    const newKey = `${targetDay}|${targetSession}`;
    if (oldKey && oldKey !== newKey) {
      await dbDelete('lucky', oldKey);
    }
    const rec: Lucky = {
      key: newKey,
      betDay: targetDay,
      session: targetSession,
      no,
      noR: reverseNo(no),
      updatedAt: Date.now(),
    };
    await dbPut('lucky', rec);
    setData((prev) =>
      prev
        ? {
            ...prev,
            lucky: [...prev.lucky.filter((l) => l.key !== rec.key && l.key !== oldKey), rec],
          }
        : prev,
    );
    if (oldKey) {
      showToast(t('lucky.updated', { day: targetDay, session: targetSession }));
    }
  };

  const deleteLucky = async (key: string) => {
    if (!data) return;
    await dbDelete('lucky', key);
    setData((prev) => (prev ? { ...prev, lucky: prev.lucky.filter((l) => l.key !== key) } : prev));
    showToast(t('lucky.deleted'), 'info');
  };

  const oldNumbers = (amount: string) => {
    if (!data) return;
    const nums = [...new Set(data.lucky.map((l) => l.no))].sort();
    if (nums.length === 0) {
      showToast(t('toast.noPastDraws'), 'info');
      return;
    }
    const rows: EntryRow[] = [];
    nums.forEach((nn) => {
      const twin = nn[0] === nn[1];
      const e = expandCode(twin ? nn : `${nn}+`, amount);
      if (e) rows.push(makeEntryRow(e, amount));
    });
    setFighterRows((prev) => [...prev, ...rows]);
    showToast(t('toast.oldNumbersCopied', { n: nums.length }));
  };

  /** D9: group replay uses each row's STORED amount and clears the grid first. */
  const replayGroup = (g: GroupPack) => {
    const rows: EntryRow[] = [];
    g.rows.forEach((r) => {
      const e = expandCode(r.code, r.amount);
      if (e) rows.push(makeEntryRow(e, r.amount));
    });
    setFighterRows(rows);
    setPopup(null);
    showToast(t('toast.groupReplayed', { name: g.name, n: rows.length }));
    setTimeout(() => fighterCodeRef.current?.focus(), 0);
  };

  /** AUTO materialise: expand each {no, amount} into entry rows via the expansion helpers.
   * When Auto materialised a specific fighter's rules, switch the Fighter entry to that fighter first. */
  const materialiseAuto = (items: Array<{ no: string; amount: number }>, fighter: string) => {
    if (fighter && fighter !== '__all__') changeFighter(fighter);
    const rows: EntryRow[] = [];
    items.forEach((it) => {
      const e = expandCode(it.no, String(it.amount));
      if (e) rows.push(makeEntryRow(e, String(it.amount)));
    });
    if (rows.length > 0) setFighterRows((prev) => [...prev, ...rows]);
    setPopup(null);
    showToast(rows.length > 0 ? t('toast.autoMaterialised', { n: rows.length }) : t('toast.nothingToMaterialise'), rows.length > 0 ? 'ok' : 'info');
    setTimeout(() => fighterCodeRef.current?.focus(), 0);
  };

  const savePerson = async (p: Person) => {
    if (!data) return;
    const rec = { ...p, updatedAt: Date.now() };
    await dbPut('people', rec);
    setData({ ...data, people: data.people.map((x) => (x.id === rec.id ? rec : x)) });
  };

  const addPerson = (side: 'fighter' | 'owner', no: string, commission: number, rate: number): string | null => {
    if (!data) return t('toast.stillLoading');
    if (!no) return t('toast.enterNumber');
    if (data.people.some((x) => x.side === side && x.no === no)) return t('toast.personExists', { side: side === 'fighter' ? t('entry.fighter') : t('entry.owner') });
    const rec: Person = { id: `${side === 'fighter' ? 'F' : 'O'}:${no}`, side, no, name: '', commission, rate, updatedAt: Date.now() };
    void dbPut('people', rec).then(() => setData((d) => (d ? { ...d, people: [...d.people, rec] } : d)));
    return null;
  };

  const deletePerson = async (id: string) => {
    if (!data) return;
    await dbDelete('people', id);
    setData({ ...data, people: data.people.filter((x) => x.id !== id) });
  };

  const exportJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `easy2d-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('toast.backupDownloaded'));
  };

  const importFile = async (f: File) => {
    const parsed = JSON.parse(await f.text()) as AllData;
    const r = await importData(parsed);
    await reload();
    return r;
  };

  const loadFixtureClick = async () => {
    await loadFixture();
    await reload();
    setBetDay('2024-04-11');
    showToast(t('toast.fixtureLoaded'));
  };

  const handleLoadSampleMaster = async () => {
    await loadSampleMasterData();
    const d = await loadAll();
    setData(d);
    const f = sortPeople(d.people.filter((x) => x.side === 'fighter'))[0];
    const o = sortPeople(d.people.filter((x) => x.side === 'owner'))[0];
    if (f && !fighterNo) {
      setFighterNo(f.no);
      setFighterCom(f.commission);
      setFighterRate(f.rate);
    }
    if (o && !ownerNo) {
      setOwnerNo(o.no);
      setOwnerCom(o.commission);
      setOwnerRate(o.rate);
    }
    showToast(t('toast.sampleMasterLoaded'));
  };

  const handleResetFreshStart = async () => {
    await resetToFreshStart('manual_reset');
    const d = await loadAll();
    setData(d);
    setLimit(d.settings?.limit ?? 40000);
    setFighterNo('');
    setOwnerNo('');
    setFighterCom(15);
    setFighterRate(80);
    setOwnerCom(14);
    setOwnerRate(80);
    setFighterRows([]);
    setCarryRows([]);
    setLastClipboard('');
    setBetDay(todayISO());
    setSession(sessionFromClock());
    showToast(t('toast.freshResetDone'), 'info');
  };

  /** D12/D13: persist the Calc row (limit / commission / rate) from the popup. */
  const saveCalc = async (limitV: number, commissionV: number, rateV: number) => {
    setLimit(limitV);
    const s: CalcSettings = { key: 'calc', limit: limitV, commission: commissionV, rate: rateV, updatedAt: Date.now() };
    await dbPut('settings', s);
    setData((d) => (d ? { ...d, settings: s } : d));
    showToast(t('toast.calcSaved'));
  };

  // --- Navigation helpers (menu bar + shortcuts) ---
  const openReports = (tab: ReportTab, extra?: Partial<typeof reportNav>) => {
    setReportNav({ tab, ...extra });
    setReportKey((k) => k + 1);
    setPopup({ kind: 'reports' });
    setDialog(null);
  };

  const openSelectedFor = (side: 'bet' | 'carry', no: string) => {
    openReports('selected', { person: { side, no } });
  };

  const onMenuAction = async (action: MenuAction['kind']) => {
    switch (action) {
      case 'lucky':
        setPopup({ kind: 'lucky' });
        break;
      case 'fighter':
        setPopup({ kind: 'people', focus: 'fighter' });
        break;
      case 'owner':
        setPopup({ kind: 'people', focus: 'owner' });
        break;
      case 'delete':
        setDialog('delete');
        break;
      case 'changeDate':
        setDialog('changeDate');
        break;
      case 'unitSales':
        setDialog('unitSales');
        break;
      case 'closeDays':
        setDialog('closeDays');
        break;
      case 'about':
        setDialog('about');
        break;
      case 'highlight':
        setDialog('highlight');
        break;
      case 'backup':
        setPopup({ kind: 'backup' });
        break;
      case 'deviceStatus':
        setDialog('deviceStatus');
        break;
      case 'browseBets':
        setPopup({ kind: 'browse' });
        break;
      case 'reportCurrent':
        openReports('current');
        break;
      case 'reportDaily':
        openReports('daily');
        break;
      case 'reportWeekly':
        openReports('weekly');
        break;
      case 'reportRange':
        openReports('range', { range: { from: betDay, to: betDay, fromSess: 'AM', toSess: 'PM' } });
        break;
      case 'reportRangeAMPM':
        openReports('range');
        break;
      case 'reportSelected':
        openReports('selected');
        break;
      case 'reportSelectedViewOnly':
        openReports('selected', { viewOnly: true });
        break;
      case 'reportUpToDate':
        openReports('uptodate');
        break;
      case 'auto':
        setPopup({ kind: 'auto' });
        break;
      case 'template':
        setPopup({ kind: 'groups' });
        break;
      case 'okThanks':
        await copyText('OK Thanks');
        showToast(t('toast.okThanksCopied'));
        break;
      case 'tEquals':
        await copyText('T=');
        showToast(t('toast.tEqualsCopied'));
        break;
      case 'close':
        if (popup) setPopup(null);
        else if (dialog) setDialog(null);
        break;
      case 'langMy':
        setLang('my');
        break;
      case 'langEn':
        setLang('en');
        break;
      case 'chatIngest':
        setShowChatIngest(true);
        break;
    }
  };

  // --- Keyboard shortcuts (original function keys) ---
  // MDIMain_KeyDown: F3 (114) -> cboF focus, F6 (117) -> cboO focus.
  // Function keys and Ctrl combos work WHILE focus is in any input — the
  // old early return for INPUT/TEXTAREA/SELECT is gone for them. Ordinary
  // typing keys are untouched. Esc is handled by the topmost dialog/popup
  // (Dialogs.tsx stack), so it closes a popup before anything behind it.
  // Note: F3/F6 (and ".") pressed in a code box are intercepted by the
  // EntryPanel, which saves instead (txtNoF/txtNoO KeyDown) and stops the
  // event reaching this handler.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === 'l') {
          e.preventDefault();
          setPopup({ kind: 'lucky' });
        } else if (k === 'f') {
          e.preventDefault();
          setPopup({ kind: 'people', focus: 'fighter' });
        } else if (k === 'o') {
          e.preventDefault();
          setPopup({ kind: 'people', focus: 'owner' });
        } else if (k === 'd') {
          e.preventDefault();
          setDialog('delete');
        } else if (k === 't') {
          e.preventDefault();
          setDialog('changeDate');
        } else if (k === 'i') {
          e.preventDefault();
          setShowChatIngest(true);
        } else if (e.key === 'F4') {
          e.preventDefault();
          openReports('selected', { viewOnly: true });
        }
        return;
      }
      switch (e.key) {
        case 'F2':
          e.preventDefault();
          if (document.activeElement === fighterCodeRef.current) {
            fighterCodeRef.current?.blur();
          } else {
            fighterCodeRef.current?.focus();
            fighterCodeRef.current?.select();
          }
          break;
        case 'F3':
          e.preventDefault();
          fighterPersonRef.current?.focus();
          break;
        case 'F6':
          e.preventDefault();
          carryPersonRef.current?.focus();
          break;
        case 'F9':
          e.preventDefault();
          openReports('current');
          break;
        case 'F10':
          e.preventDefault();
          openReports('daily');
          break;
        case 'F11':
          e.preventDefault();
          openReports('weekly');
          break;
        case 'F12':
          e.preventDefault();
          openReports('range', { range: { from: betDay, to: betDay, fromSess: 'AM', toSess: 'PM' } });
          break;
        case 'F4':
          e.preventDefault();
          openReports('selected');
          break;
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [betDay, session]);

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
        {t('app.loading')}
      </div>
    );
  }


  const copyFighterToCarry = () => {
    if (fighterRows.length === 0) {
      showToast(t('toast.nothingToCopy'), 'err');
      return;
    }
    setCarryRows((prev) => [...prev, ...fighterRows.map((r) => ({ ...r, id: uid() }))]);
    showToast(t('toast.fighterRowsCopied', { n: fighterRows.length }));
  };

  const popupTitle =
    popup?.kind === 'lucky'
      ? t('app.popup.lucky')
      : popup?.kind === 'people'
        ? popup.focus === 'owner'
          ? t('app.popup.owner')
          : t('app.popup.fighter')
        : popup?.kind === 'reports'
          ? t('app.popup.reports')
          : popup?.kind === 'groups'
            ? t('app.popup.groups')
            : popup?.kind === 'backup'
              ? t('app.popup.backup')
              : popup?.kind === 'browse'
                ? t('app.popup.browse')
                : popup?.kind === 'auto'
                  ? t('app.popup.auto')
                  : '';

  return (
    <div
      data-viewport-mode={viewport.mode}
      className={`flex w-full flex-col bg-[#eef2f6] text-slate-900 ${
        viewport.lockScreenHeight ? 'h-full flex-1 min-h-0 overflow-hidden' : 'min-h-dvh'
      }`}
    >
      {memMode && (
        <p className="no-print shrink-0 bg-amber-100 px-3 py-1 text-center text-xs font-medium text-amber-900">
          {t('app.memNotice')}
        </p>
      )}
      <MenuBar
        onAction={(a) => void onMenuAction(a)}
        dateLabel={`${betDay} · ${session}`}
        deviceProfile={data.deviceProfile}
        right={
          <>
            <input
              type="date"
              className="h-8 rounded-lg border border-slate-700 bg-slate-800 px-2.5 font-mono text-xs font-bold text-slate-100 focus:border-indigo-400 focus:outline-none"
              value={betDay}
              onChange={(e) => e.target.value && setBetDay(e.target.value)}
              aria-label={t('menu.changeDateLabel')}
              title={t('menu.changeDateTitle')}
            />
            <div className="flex h-8 overflow-hidden rounded-lg border border-slate-700 bg-slate-800 p-0.5">
              {(['AM', 'PM'] as Session[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSession(s)}
                  className={`inline-flex items-center justify-center rounded-md px-2.5 font-mono text-xs font-extrabold transition-colors ${
                    session === s
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </>
        }
      />

      <main
        className={`flex w-full max-w-7xl mx-auto flex-1 flex-col px-1.5 sm:px-2 py-1 ${
          viewport.lockScreenHeight ? 'min-h-0 overflow-hidden' : ''
        }`}
      >
        {/* The board is always mounted; popups render over it. */}
        <Board
          betDay={betDay}
          session={session}
          limit={limit}
          onOpenCalc={() => setDialog('calc')}
          dash={dash}
          board={board}
          savedBoard={savedBoard}
          overLimit={overLimit}
          savedBetCount={savedBet.length}
          savedCarryCount={savedCarry.length}
          fighters={fighters}
          owners={owners}
          fighterNo={fighterNo}
          ownerNo={ownerNo}
          onFighterChange={changeFighter}
          onOwnerChange={changeOwner}
          onAddPerson={handleQuickAddPerson}
          fighterCom={fighterCom}
          fighterRate={fighterRate}
          ownerCom={ownerCom}
          ownerRate={ownerRate}
          onFighterCom={setFighterCom}
          onFighterRate={setFighterRate}
          onOwnerCom={setOwnerCom}
          onOwnerRate={setOwnerRate}
          fighterRows={fighterRows}
          carryRows={carryRows}
          onAddFighter={(c, a) => addEntry('bet', c, a)}
          onAddCarry={(c, a) => addEntry('carry', c, a)}
          onDeleteFighterRow={(id) => setFighterRows((prev) => prev.filter((r) => r.id !== id))}
          onDeleteCarryRow={(id) => setCarryRows((prev) => prev.filter((r) => r.id !== id))}
          onEditFighterRow={(id, c, a) => editEntryRow('bet', id, c, a)}
          onEditCarryRow={(id, c, a) => editEntryRow('carry', id, c, a)}
          onClearFighter={() => {
            if (fighterRows.length > 0) setPendingClear('bet');
          }}
          onClearCarry={() => {
            if (carryRows.length > 0) setPendingClear('carry');
          }}
          onSaveBet={() => requestSave('bet')}
          onSaveCarry={() => requestSave('carry')}
          onPassAll={() => passRows(overLimit, false, false)}
          onPassOne={(r) => passRows([r], false, true)}
          onPassSelected={(rows) => passRows(rows, false, true)}
          onPassTens={(rows) => passRows(rows && rows.length > 0 ? rows : overLimit, true, false)}
          onBTbuy={handleBTbuy}
          onCrop={handleCrop}
          onBack={handleBackAll}
          onBackOne={handleBackOne}
          lastClipboard={lastClipboard}
          onCopyLastClipboard={async () => {
            if (lastClipboard && (await copyText(lastClipboard))) showToast(t('board.lastSaveCopied'));
          }}
          savedDetails={sessionDetails}
          onRefr={() => void reload().then(() => showToast(t('toast.reloaded')))}
          highlight={highlight}
          autoLetter={autoLetterFor(betDay, session)}
          commissionPct={data.settings?.commission ?? 16}
          rate={data.settings?.rate ?? 80}
          carryEnabled={carryEnabled}
          onCarryEnabledChange={setCarryEnabled}
          onOldNumbers={oldNumbers}
          onUnitSales={() => setDialog('unitSales')}
          onBrowseFighter={() => openSelectedFor('bet', fighterNo)}
          onBrowseCarry={() => openSelectedFor('carry', ownerNo)}
          onCopyFighterToCarry={copyFighterToCarry}
          fighterCodeRef={fighterCodeRef}
          carryCodeRef={carryCodeRef}
          fighterPersonRef={fighterPersonRef}
          carryPersonRef={carryPersonRef}
          onOpenChatIngest={() => setShowChatIngest(true)}
          onApplySuggestedSplits={handleApplySuggestedSplits}
        />
      </main>

      {/* ---- Popups over the board ---- */}
      {popup && (
        <PopupDialog title={popupTitle} onClose={() => setPopup(null)} wide={true}>
          {popup.kind === 'lucky' && (
            <LuckyPage
              betDay={betDay}
              session={session}
              current={luckyNow}
              all={data.lucky}
              onSave={(no, d, s, oldKey) => void saveLucky(no, d, s, oldKey)}
              onDelete={(key) => void deleteLucky(key)}
              onOldNumbers={oldNumbers}
            />
          )}
          {popup.kind === 'people' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-600">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-indigo-500" />
                {popup.focus === 'owner' ? t('app.popup.ownerHint') : t('app.popup.fighterHint')}
              </div>
              <PeoplePage people={data.people} focus={popup.focus} onSave={(p) => void savePerson(p)} onAdd={addPerson} onDelete={(id) => void deletePerson(id)} />
            </div>
          )}
          {popup.kind === 'reports' && (
            <Reports
              key={reportKey}
              betDay={betDay}
              session={session}
              details={data.details}
              codes={data.codes}
              lucky={data.lucky}
              people={data.people}
              initialTab={reportNav.tab}
              initialPerson={reportNav.person}
              initialRange={reportNav.range}
              viewOnly={reportNav.viewOnly}
            />
          )}
          {popup.kind === 'groups' && (
            <GroupsPage
              templates={data.templates}
              groups={data.groups}
              onCopyTemplate={async (text) => {
                await copyText(text);
                showToast(t('toast.templateCopied'));
              }}
              onReplayGroup={replayGroup}
            />
          )}
          {popup.kind === 'backup' && (
            <BackupPage
              data={data}
              onExport={exportJson}
              onImportFile={importFile}
              onLoadFixture={() => void loadFixtureClick()}
              onLoadSampleMaster={() => void handleLoadSampleMaster()}
              onResetFreshStart={handleResetFreshStart}
            />
          )}
          {popup.kind === 'browse' && (
            <Browse data={data} betDay={betDay} session={session} onChanged={() => void reload()} onClose={() => setPopup(null)} />
          )}
          {popup.kind === 'auto' && (
            <Auto data={data} betDay={betDay} session={session} onMaterialise={materialiseAuto} onClose={() => setPopup(null)} />
          )}
        </PopupDialog>
      )}

      {dialog === 'changeDate' && (
        <ChangeDateDialog
          betDay={betDay}
          session={session}
          onApply={(d, s) => {
            setBetDay(d);
            setSession(s);
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <DeleteDialog
          betDay={betDay}
          onDone={(msg) => {
            void reload();
            showToast(msg);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'unitSales' && (
        <UnitSalesDialog data={data} betDay={betDay} session={session} onClose={() => setDialog(null)} onSaved={() => void reload()} />
      )}
      {dialog === 'calc' && (
        <CalcDialog
          limit={limit}
          commission={data.settings?.commission ?? 16}
          rate={data.settings?.rate ?? 80}
          fontScale={fontScale}
          onFontScaleChange={handleFontScaleChange}
          soundEnabled={soundEnabled}
          onSoundEnabledChange={handleSoundEnabledChange}
          onApply={(l, c, r) => void saveCalc(l, c, r)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'closeDays' && <CloseDaysDialog onClose={() => setDialog(null)} />}
      {dialog === 'about' && (
        <AboutDialog
          fontScale={fontScale}
          onFontScaleChange={handleFontScaleChange}
          soundEnabled={soundEnabled}
          onSoundEnabledChange={handleSoundEnabledChange}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'highlight' && <HighlightDialog color={highlight} onApply={setHighlight} onClose={() => setDialog(null)} />}
      {dialog === 'deviceStatus' && (
        <DeviceStatusDialog
          profile={data.deviceProfile ?? null}
          counts={{
            codes: data.codes.length,
            details: data.details.length,
            lucky: data.lucky.length,
            people: data.people.length,
          }}
          onCopyDeviceId={async (id) => {
            if (await copyText(id)) showToast(t('toast.deviceIdCopied'));
          }}
          onResetFreshStart={handleResetFreshStart}
          onClose={() => setDialog(null)}
        />
      )}

      {pendingSave && (
        <ConfirmDialog
          title={t('dialog.saveConfirmTitle')}
          message={pendingSave === 'bet' ? t('dialog.saveBetMsg') : t('dialog.saveCarryMsg')}
          confirmLabel={t('dialog.yesSave')}
          onCancel={() => setPendingSave(null)}
          onConfirm={() => {
            const s = pendingSave;
            setPendingSave(null);
            void confirmSave(s);
          }}
        />
      )}

      {pendingClear && (() => {
        const rows = pendingClear === 'bet' ? fighterRows : carryRows;
        const total = rows.reduce((sum, r) => sum + r.rowTotal, 0);
        return (
          <ConfirmDialog
            title={t('dialog.clearConfirmTitle')}
            message={t(pendingClear === 'bet' ? 'dialog.clearFighterMsg' : 'dialog.clearCarryMsg', {
              n: rows.length,
              total: fmt(total),
            })}
            confirmLabel={t('dialog.yesClear')}
            danger
            onCancel={() => setPendingClear(null)}
            onConfirm={() => {
              if (pendingClear === 'bet') {
                setFighterRows([]);
              } else {
                setCarryRows([]);
              }
              setPendingClear(null);
            }}
          />
        );
      })()}

      {showChatIngest && data && (
        <ChatIngestionModal
          isOpen={showChatIngest}
          onClose={() => setShowChatIngest(false)}
          people={data.people}
          currentFighterNo={fighterNo || (data.people.find((p) => p.side === 'fighter')?.no ?? '1')}
          onApplyToFighterGrid={handleApplyChatBets}
          onDirectSave={handleDirectSaveChatBets}
        />
      )}

      {toast && (
        <div className="no-print pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2">
          <div
            key={toast.id}
            role="status"
            className={`toast-slide-in pointer-events-auto rounded-full px-5 py-3 text-sm font-bold text-white shadow-lg ${
              toast.kind === 'err' ? 'bg-red-600' : toast.kind === 'info' ? 'bg-slate-900' : 'bg-emerald-700'
            }`}
          >
            {toast.msg}
          </div>
        </div>
      )}

    </div>
  );
}
