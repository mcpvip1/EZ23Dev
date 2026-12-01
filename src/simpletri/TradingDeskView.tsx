import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardPaste,
  Flame,
  HelpCircle,
  History,
  Percent,
  Printer,
  Save,
  Search,
  ShieldBan,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useLang } from '../i18n';
import {
  excludeFullNumbersFromParsed,
  expandCodeNumbers,
  formatMessageCopy,
  formatNumber,
  normalizeBurmeseDigits3D,
  parseMessagePaste,
  roundOverLimitItem,
  xInput,
  xLimitNo2Code,
} from '../engine/parser';
import { getDynamic3DKeyBarItems, type Dynamic3DKeyItem } from '../engine/smartEntry3d';
import type { OverLimitItem, StagedLine } from '../engine/types';
import { copyTextSafe } from '../lib/clipboard';
import { useSimpleTri } from './SimpleTriContext';
import TwoOwnerSplitModal from './TwoOwnerSplitModal';

export default function TradingDeskView() {
  const { lang } = useLang();
  const isMy = lang === 'my';

  const {
    db,
    board,
    rawOverLimit,
    hotSet,
    fullSet,
    kpi,
    stagedSales,
    setStagedSales,
    stagedCarry,
    setStagedCarry,
    setActiveTab,
    updateCalc,
    upsertFighter,
    upsertOwner,
    saveBetSlip,
    saveCarrySlip,
    addHotCode,
    deleteHotCode,
    clearHotCodes,
    addFullCode,
    deleteFullCode,
    clearFullCodes,
    triggerPrint,
    notify,
    theme,
    playClick,
  } = useSimpleTri();

  const isDark = theme === 'dark';

  // ==================== ZONE 1: FIGHTER SALES ENTRY (gF) ====================
  const [fighterNo, setFighterNo] = useState(db.fighters[0]?.fighterNo || '');
  const [fCom, setFCom] = useState(db.fighters[0]?.commission ?? db.calc.commission);
  const [fDRate, setFDRate] = useState(db.fighters[0]?.dRate ?? db.calc.dRate);
  const [fTRate, setFTRate] = useState(db.fighters[0]?.tRate ?? db.calc.tRate);
  const [txtNoF, setTxtNoF] = useState('');
  const [txtAmtF, setTxtAmtF] = useState('');
  const [salesActiveField, setSalesActiveField] = useState<'code' | 'amount'>('code');
  const [salesInvalid, setSalesInvalid] = useState(false);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

  const fighterRef = useRef<HTMLInputElement>(null);
  const fComRef = useRef<HTMLInputElement>(null);
  const fDRateRef = useRef<HTMLInputElement>(null);
  const fTRateRef = useRef<HTMLInputElement>(null);
  const noFRef = useRef<HTMLInputElement>(null);
  const amtFRef = useRef<HTMLInputElement>(null);
  const lastValidFighterRef = useRef(db.fighters[0]?.fighterNo || '');

  if (db.fighters.some((x) => x.fighterNo.toLowerCase() === fighterNo.trim().toLowerCase() && fighterNo.trim() !== '')) {
    lastValidFighterRef.current = fighterNo.trim();
  }

  useEffect(() => {
    if (!fighterNo && db.fighters.length > 0) {
      const f = db.fighters[0];
      setFighterNo(f.fighterNo);
      setFCom(f.commission);
      setFDRate(f.dRate);
      setFTRate(f.tRate);
      lastValidFighterRef.current = f.fighterNo;
    }
  }, [db.fighters, fighterNo]);

  // ==================== ZONE 2: OVER-LIMIT QUEUE (gL) ====================
  const [olCompressed, setOlCompressed] = useState(false);
  const [olRoundStep, setOlRoundStep] = useState<number>(0);
  const [transferredIds, setTransferredIds] = useState<Set<string>>(new Set());
  const [selectedOlId, setSelectedOlId] = useState<string | null>(null);
  const [showSplitModal, setShowSplitModal] = useState(false);

  useEffect(() => {
    setTransferredIds(new Set());
  }, [rawOverLimit]);

  const overLimitQueue: OverLimitItem[] = useMemo(() => {
    let list: OverLimitItem[] = olCompressed
      ? xLimitNo2Code(rawOverLimit.map((r) => ({ no3D: r.displayCode, overAmt: r.overAmt })))
      : rawOverLimit;
    if (olRoundStep > 0) {
      list = list.map((item) => roundOverLimitItem(item, olRoundStep));
    }
    return list.filter((it) => !transferredIds.has(it.id));
  }, [rawOverLimit, olCompressed, olRoundStep, transferredIds]);

  const totalOverLimit = useMemo(
    () => overLimitQueue.reduce((s, it) => s + it.rowTotal, 0),
    [overLimitQueue],
  );

  // ==================== ZONE 3: OWNER CARRY ENTRY (gO) ====================
  const [ownerNo, setOwnerNo] = useState(db.owners[0]?.ownerNo || '');
  const [oCom, setOCom] = useState(db.owners[0]?.commission ?? db.calc.commission);
  const [oDRate, setODRate] = useState(db.owners[0]?.dRate ?? db.calc.dRate);
  const [oTRate, setOTRate] = useState(db.owners[0]?.tRate ?? db.calc.tRate);
  const [txtNoO, setTxtNoO] = useState('');
  const [txtAmtO, setTxtAmtO] = useState('');
  const [carryActiveField, setCarryActiveField] = useState<'code' | 'amount'>('code');
  const [carryInvalid, setCarryInvalid] = useState(false);
  const [editingCarryId, setEditingCarryId] = useState<string | null>(null);
  const [selectedCarryId, setSelectedCarryId] = useState<string | null>(null);

  const ownerRef = useRef<HTMLInputElement>(null);
  const oComRef = useRef<HTMLInputElement>(null);
  const oDRateRef = useRef<HTMLInputElement>(null);
  const oTRateRef = useRef<HTMLInputElement>(null);
  const noORef = useRef<HTMLInputElement>(null);
  const amtORef = useRef<HTMLInputElement>(null);
  const lastValidOwnerRef = useRef(db.owners[0]?.ownerNo || '');

  if (db.owners.some((x) => x.ownerNo.toLowerCase() === ownerNo.trim().toLowerCase() && ownerNo.trim() !== '')) {
    lastValidOwnerRef.current = ownerNo.trim();
  }

  useEffect(() => {
    if (!ownerNo && db.owners.length > 0) {
      const o = db.owners[0];
      setOwnerNo(o.ownerNo);
      setOCom(o.commission);
      setODRate(o.dRate);
      setOTRate(o.tRate);
      lastValidOwnerRef.current = o.ownerNo;
    }
  }, [db.owners, ownerNo]);

  // ==================== MODALS: MISSING PARTY, SAVE/CLEAR CONFIRM, FULL NO, PASTE, QUICK-ADD ====================
  const [askNewParty, setAskNewParty] = useState<{
    kind: 'fighter' | 'owner';
    no: string;
    name: string;
    com: number;
    dRate: number;
    tRate: number;
    afterAdd: 'focusNo' | 'stageAndFocus' | 'saveSlip';
  } | null>(null);

  const [pendingSave, setPendingSave] = useState<'sales' | 'carry' | null>(null);
  const [pendingClear, setPendingClear] = useState<'sales' | 'carry' | null>(null);

  const [fullNoConfirm, setFullNoConfirm] = useState<{
    side: 'sales' | 'carry';
    matchedFullNos: string[];
    parsed: ReturnType<typeof xInput>;
  } | null>(null);

  const [pasteModal, setPasteModal] = useState<{
    side: 'sales' | 'carry';
    text: string;
    errorSummary: string | null;
  } | null>(null);

  const [quickAddParty, setQuickAddParty] = useState<{
    kind: 'fighter' | 'owner';
    no: string;
    name: string;
    com: number;
    dRate: number;
    tRate: number;
  } | null>(null);

  const confirmNewPartyBtnRef = useRef<HTMLButtonElement>(null);
  const confirmSaveBtnRef = useRef<HTMLButtonElement>(null);
  const confirmClearBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (askNewParty) confirmNewPartyBtnRef.current?.focus();
  }, [askNewParty]);

  useEffect(() => {
    if (pendingSave) confirmSaveBtnRef.current?.focus();
  }, [pendingSave]);

  useEffect(() => {
    if (pendingClear) confirmClearBtnRef.current?.focus();
  }, [pendingClear]);

  // ==================== ZONE 4: INSPECTOR & HOT/FULL ====================
  const [inspectAllNo, setInspectAllNo] = useState('');
  const [inspectCarryMode, setInspectCarryMode] = useState(false);
  const [inspectPartyNo, setInspectPartyNo] = useState('');
  const [inspectParty3D, setInspectParty3D] = useState('');
  const [txtHotNo, setTxtHotNo] = useState('');
  const [txtFullNo, setTxtFullNo] = useState('');

  // Live preview for Sales input
  const salesPreview = useMemo(() => {
    if (!txtNoF.trim()) return null;
    if (txtAmtF.trim()) {
      const parsed = xInput(txtNoF, txtAmtF);
      if (parsed) {
        const hotHits = parsed.items.filter((i) => hotSet.has(i.no3D)).map((i) => i.no3D);
        const fullHits = parsed.items.filter((i) => fullSet.has(i.no3D)).map((i) => i.no3D);
        return { ...parsed, hotHits, fullHits, partial: false };
      }
    }
    const exp = expandCodeNumbers(txtNoF);
    if (!exp) return null;
    const hotHits = exp.numbers.filter((n) => hotSet.has(n));
    const fullHits = exp.numbers.filter((n) => fullSet.has(n));
    return {
      displayCode: exp.displayCode,
      rawCodeNo: txtNoF,
      rawAmountExpr: '',
      items: exp.numbers.map((no3D) => ({ no3D, amount: 0 })),
      rowTotal: 0,
      ruleTag: exp.ruleTag,
      hotHits,
      fullHits,
      partial: true,
    };
  }, [txtNoF, txtAmtF, hotSet, fullSet]);

  // Live preview for Carry input
  const carryPreview = useMemo(() => {
    if (!txtNoO.trim()) return null;
    if (txtAmtO.trim()) {
      const parsed = xInput(txtNoO, txtAmtO);
      if (parsed) {
        const hotHits = parsed.items.filter((i) => hotSet.has(i.no3D)).map((i) => i.no3D);
        const fullHits = parsed.items.filter((i) => fullSet.has(i.no3D)).map((i) => i.no3D);
        return { ...parsed, hotHits, fullHits, partial: false };
      }
    }
    const exp = expandCodeNumbers(txtNoO);
    if (!exp) return null;
    const hotHits = exp.numbers.filter((n) => hotSet.has(n));
    const fullHits = exp.numbers.filter((n) => fullSet.has(n));
    return {
      displayCode: exp.displayCode,
      rawCodeNo: txtNoO,
      rawAmountExpr: '',
      items: exp.numbers.map((no3D) => ({ no3D, amount: 0 })),
      rowTotal: 0,
      ruleTag: exp.ruleTag,
      hotHits,
      fullHits,
      partial: true,
    };
  }, [txtNoO, txtAmtO, hotSet, fullSet]);

  const totalSalesStaged = useMemo(
    () => stagedSales.reduce((s, l) => s + l.rowTotal, 0),
    [stagedSales],
  );
  const totalCarryStaged = useMemo(
    () => stagedCarry.reduce((s, l) => s + l.rowTotal, 0),
    [stagedCarry],
  );

  // ==================== FOCUS HELPERS ====================
  const focusSalesNo = () => {
    setSalesActiveField('code');
    noFRef.current?.focus();
    noFRef.current?.select();
  };
  const focusSalesAmt = () => {
    setSalesActiveField('amount');
    amtFRef.current?.focus();
    amtFRef.current?.select();
  };
  const focusCarryNo = () => {
    setCarryActiveField('code');
    noORef.current?.focus();
    noORef.current?.select();
  };
  const focusCarryAmt = () => {
    setCarryActiveField('amount');
    amtORef.current?.focus();
    amtORef.current?.select();
  };

  // ==================== PARTY SELECTION & MISSING-PARTY CHECK (MATCHING 2D) ====================
  const fighterExists = (code: string) =>
    db.fighters.some((x) => x.fighterNo.toLowerCase() === code.trim().toLowerCase());

  const ownerExists = (code: string) =>
    db.owners.some((x) => x.ownerNo.toLowerCase() === code.trim().toLowerCase());

  const handleSelectFighter = (val: string) => {
    setFighterNo(val);
    setSalesInvalid(false);
    const f = db.fighters.find((x) => x.fighterNo.toLowerCase() === val.trim().toLowerCase());
    if (f) {
      setFCom(f.commission);
      setFDRate(f.dRate);
      setFTRate(f.tRate);
    }
  };

  const handleSelectOwner = (val: string) => {
    setOwnerNo(val);
    setCarryInvalid(false);
    const o = db.owners.find((x) => x.ownerNo.toLowerCase() === val.trim().toLowerCase());
    if (o) {
      setOCom(o.commission);
      setODRate(o.dRate);
      setOTRate(o.tRate);
    }
  };

  const promptAddMissingParty = (
    kind: 'fighter' | 'owner',
    code: string,
    afterAdd: 'focusNo' | 'stageAndFocus' | 'saveSlip',
  ) => {
    setAskNewParty({
      kind,
      no: code.trim(),
      name: '',
      com: kind === 'fighter' ? fCom : oCom,
      dRate: kind === 'fighter' ? fDRate : oDRate,
      tRate: kind === 'fighter' ? fTRate : oTRate,
      afterAdd,
    });
  };

  // ==================== ENTRY STAGING & CONTEXT-AWARE DYNAMIC 3D KEY BAR ====================
  const applyDynamicKey = (side: 'sales' | 'carry', item: Dynamic3DKeyItem) => {
    playClick();
    if (side === 'sales') {
      setSalesInvalid(false);
      if (item.targetField === 'amount') {
        setTxtAmtF(item.nextValue);
      } else {
        setTxtNoF(item.nextValue);
      }
      if (item.moveFocusTo === 'amount') {
        setSalesActiveField('amount');
        window.setTimeout(() => {
          amtFRef.current?.focus();
          if (item.targetField === 'code') amtFRef.current?.select();
        }, 0);
      } else {
        setSalesActiveField('code');
        window.setTimeout(() => {
          noFRef.current?.focus();
        }, 0);
      }
    } else {
      setCarryInvalid(false);
      if (item.targetField === 'amount') {
        setTxtAmtO(item.nextValue);
      } else {
        setTxtNoO(item.nextValue);
      }
      if (item.moveFocusTo === 'amount') {
        setCarryActiveField('amount');
        window.setTimeout(() => {
          amtORef.current?.focus();
          if (item.targetField === 'code') amtORef.current?.select();
        }, 0);
      } else {
        setCarryActiveField('code');
        window.setTimeout(() => {
          noORef.current?.focus();
        }, 0);
      }
    }
  };

  const commitStagedEntry = (side: 'sales' | 'carry', parsed: NonNullable<ReturnType<typeof xInput>>) => {
    const newLine: StagedLine = {
      tempId: `${side}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rawCodeNo: parsed.rawCodeNo,
      displayCode: parsed.displayCode,
      amountExpr: parsed.rawAmountExpr,
      rowTotal: parsed.rowTotal,
      items: parsed.items,
      ruleTag: parsed.ruleTag,
    };

    playClick();

    if (side === 'sales') {
      if (editingSaleId) {
        setStagedSales((prev) =>
          prev.map((l) => (l.tempId === editingSaleId ? { ...newLine, tempId: editingSaleId } : l)),
        );
        setEditingSaleId(null);
      } else {
        setStagedSales((prev) => [...prev, newLine]);
      }
      setSalesInvalid(false);
      setTxtNoF('');
      setTxtAmtF('');
      focusSalesNo();
    } else {
      if (editingCarryId) {
        setStagedCarry((prev) =>
          prev.map((l) => (l.tempId === editingCarryId ? { ...newLine, tempId: editingCarryId } : l)),
        );
        setEditingCarryId(null);
      } else {
        setStagedCarry((prev) => [...prev, newLine]);
      }
      setCarryInvalid(false);
      setTxtNoO('');
      setTxtAmtO('');
      focusCarryNo();
    }
  };

  const tryStageEntry = (side: 'sales' | 'carry', skipPartyCheck = false) => {
    const partyVal = (side === 'sales' ? fighterNo : ownerNo).trim();
    if (!skipPartyCheck && partyVal) {
      const exists = side === 'sales' ? fighterExists(partyVal) : ownerExists(partyVal);
      if (!exists) {
        promptAddMissingParty(side === 'sales' ? 'fighter' : 'owner', partyVal, 'stageAndFocus');
        return;
      }
    }

    const rawNo = side === 'sales' ? txtNoF : txtNoO;
    const rawAmt = side === 'sales' ? txtAmtF : txtAmtO;

    if (!rawNo.trim()) {
      if (side === 'sales') focusSalesNo();
      else focusCarryNo();
      return;
    }
    if (!rawAmt.trim() || rawAmt.trim() === '0') {
      if (side === 'sales') focusSalesAmt();
      else focusCarryAmt();
      return;
    }

    const parsed = xInput(rawNo, rawAmt);
    if (!parsed) {
      if (side === 'sales') {
        setSalesInvalid(true);
        focusSalesNo();
      } else {
        setCarryInvalid(true);
        focusCarryNo();
      }
      notify(
        isMy ? 'ဂဏန်းပုံစံ သို့မဟုတ် ငွေပမာဏ မှားယွင်းနေပါသည်။' : 'Invalid 3D pattern or amount expression.',
        'error',
      );
      return;
    }

    // Check Full No warning (exact VB.NET prompt: "This is Full No! Are You Sure?")
    const fullHits = parsed.items.filter((i) => fullSet.has(i.no3D)).map((i) => i.no3D);
    if (fullHits.length > 0) {
      setFullNoConfirm({ side, matchedFullNos: fullHits, parsed });
      return;
    }

    commitStagedEntry(side, parsed);
  };

  // ==================== SAVE & CLEAR CONFIRMATION FLOWS (MATCHING 2D) ====================
  const executeSaveSalesSlip = () => {
    const res = saveBetSlip({
      customerNo: fighterNo.trim(),
      commission: fCom,
      dRate: fDRate,
      tRate: fTRate,
      lines: stagedSales,
    });
    if (res) {
      playClick();
      const msg = formatMessageCopy(stagedSales, 'bet');
      void copyTextSafe(msg);
      setStagedSales([]);
      setEditingSaleId(null);
      notify(
        isMy
          ? `အရောင်း #${res.groupId} (${formatNumber(res.total)}) သိမ်းဆည်းပြီး Copy ကူးပြီးပါပြီ။`
          : `Saved Sales #${res.groupId} (${formatNumber(res.total)}) & copied slip!`,
        'success',
      );
      window.setTimeout(() => focusSalesNo(), 40);
    }
  };

  const executeSaveCarrySlip = () => {
    const res = saveCarrySlip({
      ownerNo: ownerNo.trim(),
      commission: oCom,
      dRate: oDRate,
      tRate: oTRate,
      lines: stagedCarry,
    });
    if (res) {
      playClick();
      const msg = formatMessageCopy(stagedCarry, 'carry');
      void copyTextSafe(msg);
      setStagedCarry([]);
      setEditingCarryId(null);
      notify(
        isMy
          ? `ကာစာရင်း #${res.groupId} (${formatNumber(res.total)}) သိမ်းဆည်းပြီး Copy ကူးပြီးပါပြီ။`
          : `Saved Carry #${res.groupId} (${formatNumber(res.total)}) & copied slip!`,
        'success',
      );
      window.setTimeout(() => focusCarryNo(), 40);
    }
  };

  const requestSaveSalesSlip = () => {
    const party = fighterNo.trim();
    if (!party) {
      notify(isMy ? 'Fighter အမည် ရွေးချယ်ပါ (F3)။' : 'Please select or enter a Fighter before saving (F3).', 'warning');
      fighterRef.current?.focus();
      return;
    }
    if (!fighterExists(party)) {
      promptAddMissingParty('fighter', party, 'saveSlip');
      return;
    }
    if (stagedSales.length === 0) {
      notify(isMy ? 'သိမ်းဆည်းရန် အရောင်းစာရင်း မရှိသေးပါ။' : 'Sales staging grid is empty.', 'warning');
      focusSalesNo();
      return;
    }
    setPendingSave('sales');
  };

  const requestSaveCarrySlip = () => {
    const party = ownerNo.trim();
    if (!party) {
      notify(isMy ? 'Owner အမည် ရွေးချယ်ပါ (F6)။' : 'Please select or enter an Owner before saving Carry (F6).', 'warning');
      ownerRef.current?.focus();
      return;
    }
    if (!ownerExists(party)) {
      promptAddMissingParty('owner', party, 'saveSlip');
      return;
    }
    if (stagedCarry.length === 0) {
      notify(isMy ? 'သိမ်းဆည်းရန် ကာစာရင်း မရှိသေးပါ။' : 'Carry staging grid is empty.', 'warning');
      focusCarryNo();
      return;
    }
    setPendingSave('carry');
  };

  const handleConfirmAddNewParty = () => {
    if (!askNewParty) return;
    const trimmedNo = askNewParty.no.trim();
    if (!trimmedNo) return;

    playClick();
    if (askNewParty.kind === 'fighter') {
      const saved = upsertFighter({
        fighterNo: trimmedNo,
        fighterName: askNewParty.name.trim() || trimmedNo,
        commission: askNewParty.com,
        dRate: askNewParty.dRate,
        tRate: askNewParty.tRate,
      });
      setFighterNo(saved.fighterNo);
      setFCom(saved.commission);
      setFDRate(saved.dRate);
      setFTRate(saved.tRate);
      lastValidFighterRef.current = saved.fighterNo;
      notify(
        isMy ? `Fighter အသစ် "${saved.fighterNo}" ထည့်သွင်းပြီးပါပြီ။` : `Added new Fighter "${saved.fighterNo}"`,
        'success',
      );
      const nextAction = askNewParty.afterAdd;
      setAskNewParty(null);
      if (nextAction === 'stageAndFocus') {
        window.setTimeout(() => tryStageEntry('sales', true), 40);
      } else if (nextAction === 'saveSlip') {
        if (stagedSales.length > 0) setPendingSave('sales');
        else window.setTimeout(() => focusSalesNo(), 40);
      } else {
        window.setTimeout(() => focusSalesNo(), 40);
      }
    } else {
      const saved = upsertOwner({
        ownerNo: trimmedNo,
        ownerName: askNewParty.name.trim() || trimmedNo,
        commission: askNewParty.com,
        dRate: askNewParty.dRate,
        tRate: askNewParty.tRate,
      });
      setOwnerNo(saved.ownerNo);
      setOCom(saved.commission);
      setODRate(saved.dRate);
      setOTRate(saved.tRate);
      lastValidOwnerRef.current = saved.ownerNo;
      notify(
        isMy ? `Owner အသစ် "${saved.ownerNo}" ထည့်သွင်းပြီးပါပြီ။` : `Added new Owner "${saved.ownerNo}"`,
        'success',
      );
      const nextAction = askNewParty.afterAdd;
      setAskNewParty(null);
      if (nextAction === 'stageAndFocus') {
        window.setTimeout(() => tryStageEntry('carry', true), 40);
      } else if (nextAction === 'saveSlip') {
        if (stagedCarry.length > 0) setPendingSave('carry');
        else window.setTimeout(() => focusCarryNo(), 40);
      } else {
        window.setTimeout(() => focusCarryNo(), 40);
      }
    }
  };

  const handleCancelAddNewParty = () => {
    if (!askNewParty) return;
    const kind = askNewParty.kind;
    setAskNewParty(null);
    if (kind === 'fighter') {
      setFighterNo(lastValidFighterRef.current);
      window.setTimeout(() => {
        fighterRef.current?.focus();
        fighterRef.current?.select();
      }, 40);
    } else {
      setOwnerNo(lastValidOwnerRef.current);
      window.setTimeout(() => {
        ownerRef.current?.focus();
        ownerRef.current?.select();
      }, 40);
    }
  };

  // Global keyboard shortcuts: F3 Save Sales, F6 Save Carry, Escape closes top modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (askNewParty) {
          e.preventDefault();
          handleCancelAddNewParty();
        } else if (pendingSave) {
          e.preventDefault();
          setPendingSave(null);
        } else if (pendingClear) {
          e.preventDefault();
          setPendingClear(null);
        } else if (fullNoConfirm) {
          e.preventDefault();
          setFullNoConfirm(null);
        } else if (pasteModal) {
          e.preventDefault();
          setPasteModal(null);
        } else if (quickAddParty) {
          e.preventDefault();
          setQuickAddParty(null);
        } else if (showSplitModal) {
          e.preventDefault();
          setShowSplitModal(false);
        }
        return;
      }

      if (askNewParty || pendingSave || pendingClear || fullNoConfirm || pasteModal || quickAddParty || showSplitModal) {
        return;
      }

      if (e.key === 'F3') {
        e.preventDefault();
        requestSaveSalesSlip();
      } else if (e.key === 'F6') {
        e.preventDefault();
        requestSaveCarrySlip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Over-Limit Transfer controls: >, >>, >>>, <, <<
  const toStagedLine = (item: OverLimitItem): StagedLine => ({
    tempId: `ol-tr-${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    rawCodeNo: item.rawCodeNo,
    displayCode: item.displayCode,
    amountExpr: item.amountExpr,
    rowTotal: item.rowTotal,
    items: item.items,
    ruleTag: item.isCompressed ? 'Compressed OL' : 'Over-Limit',
  });

  const transferOneToCarry = () => {
    const target = overLimitQueue.find((it) => it.id === selectedOlId) || overLimitQueue[0];
    if (!target) return;
    playClick();
    setStagedCarry((prev) => [...prev, toStagedLine(target)]);
    setTransferredIds((prev) => new Set(prev).add(target.id));
    setSelectedOlId(null);
  };

  const transferAllToCarry = (roundToTens: boolean) => {
    if (overLimitQueue.length === 0) return;
    playClick();
    const prepared = roundToTens
      ? overLimitQueue.map((it) => roundOverLimitItem(it, 10))
      : overLimitQueue;
    setStagedCarry((prev) => [...prev, ...prepared.map(toStagedLine)]);
    setTransferredIds((prev) => {
      const next = new Set(prev);
      overLimitQueue.forEach((it) => next.add(it.id));
      return next;
    });
    notify(
      roundToTens
        ? isMy
          ? `ကျော်ဂဏန်း ${prepared.length} ကြောင်းကို ၁၀ ကျပ်ဖြတ်၍ ကာစာရင်းသို့ ပို့ပြီးပါပြီ။`
          : `Transferred ${prepared.length} lines rounded to 10s into Carry`
        : isMy
          ? `ကျော်ဂဏန်း ${prepared.length} ကြောင်းလုံးကို ကာစာရင်းသို့ ပို့ပြီးပါပြီ။`
          : `Transferred all ${prepared.length} over-limit lines into Carry`,
      'info',
    );
  };

  const transferOneBackFromCarry = () => {
    if (stagedCarry.length === 0) return;
    playClick();
    const target = stagedCarry.find((l) => l.tempId === selectedCarryId) || stagedCarry[stagedCarry.length - 1];
    setStagedCarry((prev) => prev.filter((l) => l.tempId !== target.tempId));
    setTransferredIds(new Set());
    setSelectedCarryId(null);
  };

  const transferAllBackFromCarry = () => {
    if (stagedCarry.length === 0) return;
    playClick();
    setStagedCarry([]);
    setTransferredIds(new Set());
    setSelectedCarryId(null);
  };

  // MessagePaste submit
  const handleConfirmPaste = () => {
    if (!pasteModal) return;
    const res = parseMessagePaste(pasteModal.text);
    if (res.valid.length > 0) {
      playClick();
      if (pasteModal.side === 'sales') {
        setStagedSales((prev) => [...prev, ...res.valid]);
      } else {
        setStagedCarry((prev) => [...prev, ...res.valid]);
      }
    }
    if (res.errors.length > 0) {
      setPasteModal({
        ...pasteModal,
        errorSummary: isMy
          ? `စာသားပုံစံ မှားယွင်းနေပါသည်! မှန်ကန်သော ${res.valid.length} ကြောင်း ထည့်သွင်းပြီး၊ မမှန်သော ${res.errors.length} ကြောင်း ကျန်ခဲ့သည်: ${res.errors
              .slice(0, 3)
              .map((e) => `လိုင်း ${e.lineNo}: "${e.raw}"`)
              .join(', ')}`
          : `Wrong Message! ${res.valid.length} valid line(s) imported; ${res.errors.length} unrecognized line(s): ${res.errors
              .slice(0, 3)
              .map((e) => `L${e.lineNo}: "${e.raw}"`)
              .join(', ')}`,
      });
      notify(
        isMy
          ? `စာသားမမှန်ပါ! ${res.valid.length} ကြောင်း ထည့်ပြီး၊ ${res.errors.length} ကြောင်း ကျော်ခဲ့သည်။`
          : `Wrong Message! Imported ${res.valid.length}, skipped ${res.errors.length}.`,
        'warning',
      );
    } else {
      notify(
        isMy
          ? `စာရင်း ${res.valid.length} ကြောင်းကို အောင်မြင်စွာ ကူးထည့်ပြီးပါပြီ။`
          : `Pasted ${res.valid.length} line(s) cleanly.`,
        'success',
      );
      setPasteModal(null);
    }
  };

  // Quick Number Inspector computation (`All No` -> Sales, Balance, Take, gB)
  const inspectedAll = useMemo(() => {
    const exp = expandCodeNumbers(inspectAllNo);
    if (!exp) return null;
    const rows = exp.numbers.slice(0, 24).map((no3D) => {
      const idx = parseInt(no3D, 10);
      const sales = board.betTotals[idx];
      const balance = board.netHeld[idx];
      const take = db.calc.limit - balance;
      return { no3D, sales, balance, take };
    });
    const totalSales = exp.numbers.reduce((s, n) => s + board.betTotals[parseInt(n, 10)], 0);
    const totalBal = exp.numbers.reduce((s, n) => s + board.netHeld[parseInt(n, 10)], 0);
    const primaryTake = rows[0] ? rows[0].take : 0;
    return { displayCode: exp.displayCode, count: exp.numbers.length, totalSales, totalBal, primaryTake, rows };
  }, [inspectAllNo, board, db.calc.limit]);

  // Quick Party Inspector computation
  const inspectedPartyAmt = useMemo(() => {
    const pNo = inspectPartyNo.trim().toLowerCase();
    const n3 = inspectParty3D.trim();
    if (!pNo || !/^\d{3}$/.test(n3)) return null;
    if (inspectCarryMode) {
      return db.carries
        .filter((c) => c.gameDate === db.calc.gameDate && c.ownerNo.toLowerCase() === pNo && c.no3D === n3)
        .reduce((s, c) => s + c.amount, 0);
    }
    return db.bets
      .filter((b) => b.gameDate === db.calc.gameDate && b.customerNo.toLowerCase() === pNo && b.no3D === n3)
      .reduce((s, b) => s + b.amount, 0);
  }, [inspectCarryMode, inspectPartyNo, inspectParty3D, db.bets, db.carries, db.calc.gameDate]);

  const activeHotCodes = useMemo(
    () => db.hotCodes.filter((h) => h.gameDate === db.calc.gameDate),
    [db.hotCodes, db.calc.gameDate],
  );
  const activeFullCodes = useMemo(
    () => db.fullCodes.filter((f) => f.gameDate === db.calc.gameDate),
    [db.fullCodes, db.calc.gameDate],
  );

  // ==================== 2D-MATCHED THEME CLASSES WITH SUBTLE 3D AMBER / TEAL IDENTITY ====================
  const cardCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100 shadow-sm'
    : 'card border-slate-300 bg-white text-slate-900';

  const borderMuted = isDark ? 'border-slate-800' : 'border-slate-200';
  const divideMuted = isDark ? 'divide-slate-800/60' : 'divide-slate-100';

  const subCls = isDark
    ? 'border-slate-800 bg-slate-900/75 text-slate-300'
    : 'border-slate-200 bg-slate-50/90 text-slate-700';

  // Command input (warm 2D .input-yellow in light mode; high-contrast amber-tinted dark input in dark mode)
  const cmdInpCls = isDark
    ? 'rounded-md border border-amber-500/50 bg-slate-900 px-2 py-1 text-[13px] font-bold text-amber-100 placeholder:text-slate-500 focus:border-amber-400 focus:bg-slate-950 focus:outline-none'
    : 'input-yellow h-7 px-2 text-[13.5px] font-extrabold';

  // Regular metadata input
  const inpCls = isDark
    ? 'rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none'
    : 'input h-7 px-2 py-0 text-xs font-bold text-slate-900';

  const btnSubtle = isDark
    ? 'inline-flex items-center justify-center rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors'
    : 'btn btn-outline btn-sm h-7 min-h-0 px-2 text-xs font-bold';

  const theadCls = isDark
    ? 'sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-slate-400'
    : 'sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-slate-700 backdrop-blur-xs';

  const salesDynamicKeys = useMemo(
    () => getDynamic3DKeyBarItems(txtNoF, salesActiveField, txtAmtF, isMy),
    [txtNoF, salesActiveField, txtAmtF, isMy],
  );
  const carryDynamicKeys = useMemo(
    () => getDynamic3DKeyBarItems(txtNoO, carryActiveField, txtAmtO, isMy),
    [txtNoO, carryActiveField, txtAmtO, isMy],
  );

  return (
    <div className="space-y-2.5">
      {/* ==================== TOP 3-COLUMN COCKPIT (ZONES 1, 2, 3) ==================== */}
      <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-12 items-stretch">
        {/* ==================== ZONE 1: FIGHTER SALES ENTRY (gF) — AMBER 3D ACCENT ==================== */}
        <section className={`flex flex-col overflow-hidden xl:col-span-4 ${cardCls}`}>
          {/* Top Fighter Selector & Actions Bar (Matching 2D EntryPanel layout) */}
          <div
            className={`flex shrink-0 items-center gap-1.5 border-b px-2 py-1.5 ${
              isDark
                ? 'border-amber-500/20 bg-gradient-to-r from-amber-950/40 via-slate-900 to-[#111b2e]'
                : 'border-amber-200/80 bg-gradient-to-r from-amber-50/90 via-slate-50 to-white'
            }`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-xs bg-amber-600" aria-hidden="true" />
            <input
              ref={fighterRef}
              list="simpletri-fighters"
              value={fighterNo}
              onChange={(e) => handleSelectFighter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const trimmed = fighterNo.trim();
                  if (!trimmed) {
                    focusSalesNo();
                    return;
                  }
                  if (fighterExists(trimmed)) {
                    handleSelectFighter(trimmed);
                    focusSalesNo();
                  } else {
                    promptAddMissingParty('fighter', trimmed, 'focusNo');
                  }
                }
              }}
              onBlur={() => {
                if (!fighterNo.trim() && lastValidFighterRef.current) {
                  setFighterNo(lastValidFighterRef.current);
                }
              }}
              placeholder={isMy ? 'Fighter အမည် / No.' : 'Fighter No.'}
              data-testid="desk-fighter-input"
              aria-label="Fighter No"
              className={`${cmdInpCls} min-w-0 flex-1 font-mono`}
            />
            <datalist id="simpletri-fighters">
              {db.fighters.map((f) => (
                <option key={f.sno} value={f.fighterNo}>
                  {f.fighterNo}
                  {f.fighterName && f.fighterName !== f.fighterNo ? ` — ${f.fighterName}` : ''}
                </option>
              ))}
            </datalist>
            <button
              type="button"
              onClick={() =>
                setQuickAddParty({
                  kind: 'fighter',
                  no: fighterNo,
                  name: '',
                  com: db.calc.commission,
                  dRate: db.calc.dRate,
                  tRate: db.calc.tRate,
                })
              }
              title={isMy ? 'Fighter အသစ်ထည့်ရန်' : 'Quick-Add Fighter'}
              className={`shrink-0 inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                isDark
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                  : 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPasteModal({ side: 'sales', text: '', errorSummary: null })}
              className="btn btn-amber btn-sm h-7 min-h-0 shrink-0 gap-1 px-2 text-xs font-bold whitespace-nowrap"
              title={isMy ? 'မက်ဆေ့ချ်မှ စာရင်းကူးထည့်ရန် (Viber/Messenger/SMS)' : 'MessagePaste (Viber/Messenger/SMS)'}
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>{isMy ? 'ကူးထည့်' : 'Paste'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bets')}
              className={`${btnSubtle} shrink-0 gap-1 whitespace-nowrap`}
              title={isMy ? 'အရောင်းစာရင်းကြည့်ရန်' : 'Open Bet History (...)'}
            >
              <History className="h-3.5 w-3.5" />
              <span>...</span>
            </button>
          </div>

          {/* Commission / D-Rate / T-Rate Metadata Row (Enter chains into No box, matching 2D) */}
          <div
            className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-2 py-1 ${
              isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50/70'
            }`}
          >
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-xs font-bold">
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>%</span>
                <input
                  ref={fComRef}
                  type="number"
                  value={fCom}
                  onChange={(e) => setFCom(Number(e.target.value) || 0)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      fDRateRef.current?.focus();
                      fDRateRef.current?.select();
                    }
                  }}
                  title={isMy ? 'ကော်မရှင် %' : 'Commission %'}
                  className={`${inpCls} h-6 w-12 px-1 text-right font-mono`}
                />
              </label>
              <label className="flex items-center gap-1 text-xs font-bold">
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>D</span>
                <input
                  ref={fDRateRef}
                  type="number"
                  value={fDRate}
                  onChange={(e) => setFDRate(Number(e.target.value) || 0)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      fTRateRef.current?.focus();
                      fTRateRef.current?.select();
                    }
                  }}
                  title={isMy ? 'တိုက်ရိုက် ပေါက်ဆ' : 'Direct Rate'}
                  className={`${inpCls} h-6 w-14 px-1 text-right font-mono`}
                />
              </label>
              <label className="flex items-center gap-1 text-xs font-bold">
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>T</span>
                <input
                  ref={fTRateRef}
                  type="number"
                  value={fTRate}
                  onChange={(e) => setFTRate(Number(e.target.value) || 0)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      focusSalesNo();
                    }
                  }}
                  title={isMy ? 'တွတ် ပေါက်ဆ' : 'Toot/Bonus Rate'}
                  className={`${inpCls} h-6 w-12 px-1 text-right font-mono`}
                />
              </label>
            </div>
            <span className={`text-xs font-extrabold tracking-tight ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
              {isMy ? 'အရောင်း' : 'Fighter Sales'}
            </span>
          </div>

          {/* Code + Amount Operator Command Bar (Yellow inputs matching 2D EntryPanel) */}
          <div className={`flex shrink-0 items-center gap-1.5 px-2 py-1.5 ${isDark ? 'bg-[#111b2e]' : 'bg-white'}`}>
            <input
              ref={noFRef}
              value={txtNoF}
              onFocus={() => setSalesActiveField('code')}
              onChange={(e) => {
                setTxtNoF(normalizeBurmeseDigits3D(e.target.value));
                setSalesInvalid(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setTxtNoF((v) => `${v}+`);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (!txtNoF.trim()) return;
                  if (!txtAmtF.trim()) {
                    focusSalesAmt();
                    return;
                  }
                  tryStageEntry('sales');
                } else if (e.key === '.' && !txtNoF.trim()) {
                  e.preventDefault();
                  requestSaveSalesSlip();
                }
              }}
              placeholder={isMy ? 'ဂဏန်း (123+, 0*, ///)' : 'No (123+, 0*, ///)'}
              data-testid="desk-sales-no"
              aria-label="Sales 3D Number"
              className={`${cmdInpCls} min-w-0 flex-1 font-mono uppercase`}
            />
            <input
              ref={amtFRef}
              value={txtAmtF}
              onFocus={() => setSalesActiveField('amount')}
              onChange={(e) => {
                setTxtAmtF(normalizeBurmeseDigits3D(e.target.value));
                setSalesInvalid(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  tryStageEntry('sales');
                } else if (e.key === '.') {
                  e.preventDefault();
                  focusSalesNo();
                }
              }}
              placeholder={isMy ? 'ငွေ (100, 200/100)' : 'Amt (100 / split)'}
              data-testid="desk-sales-amt"
              aria-label="Sales Amount"
              className={`${cmdInpCls} w-28 text-right font-mono tabular-nums`}
            />
            <button
              type="button"
              onClick={() => tryStageEntry('sales')}
              data-testid="desk-sales-add"
              className="btn btn-amber btn-sm h-7 min-h-0 px-2.5 text-xs font-extrabold whitespace-nowrap"
            >
              {editingSaleId ? (isMy ? 'ပြင်' : 'Upd') : isMy ? '+ ထည့်' : '+ Add'}
            </button>
          </div>

          {/* Live Green Preview Bar (matching 2D EntryPanel) */}
          {salesPreview && (
            <div
              data-testid="desk-sales-live-preview"
              className={`flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-t px-2 py-1 text-[11.5px] font-bold ${
                isDark
                  ? 'border-emerald-500/30 bg-emerald-950/50 text-emerald-200'
                  : 'border-emerald-200 bg-emerald-50/95 text-emerald-900'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5 font-mono">
                <span className={isDark ? 'font-extrabold text-emerald-300' : 'font-extrabold text-emerald-700'}>
                  {salesPreview.displayCode}
                </span>
                <span className="opacity-75">
                  ({salesPreview.items.length} {isMy ? 'ကွက်' : 'nos'} · {salesPreview.ruleTag})
                </span>
                {!salesPreview.partial && (
                  <span className={isDark ? 'font-extrabold text-white' : 'font-extrabold text-emerald-800'}>
                    = {formatNumber(salesPreview.rowTotal)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {salesPreview.hotHits.length > 0 && (
                  <span className={`inline-flex items-center gap-0.5 font-extrabold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    <Flame className="h-3 w-3" /> {isMy ? 'ဟော့' : 'HOT'} ({salesPreview.hotHits.length})
                  </span>
                )}
                {salesPreview.fullHits.length > 0 && (
                  <span className={`inline-flex items-center gap-0.5 font-extrabold ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                    <ShieldBan className="h-3 w-3" /> {isMy ? 'ပိတ်' : 'FULL'} ({salesPreview.fullHits.length})
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Context-Aware Single-Line Dynamic 3D Key Bar (adapts to typed digits like 2D) */}
          <div
            data-testid="desk-sales-keybar"
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            className={`flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-t px-2 py-1 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              isDark ? 'border-slate-800 bg-slate-900/75' : 'border-slate-200/80 bg-slate-50/90'
            }`}
          >
            {salesDynamicKeys.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`sales-key-${item.id}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyDynamicKey('sales', item)}
                className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] leading-tight font-bold transition-colors ${
                  item.active
                    ? 'border-amber-700 bg-amber-700 text-white shadow-xs'
                    : isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:border-amber-500/60 hover:bg-amber-600/20 hover:text-amber-200'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-800'
                }`}
              >
                <span
                  className={`font-mono font-extrabold ${
                    item.active ? 'text-white' : isDark ? 'text-amber-300' : 'text-amber-700'
                  }`}
                >
                  {item.codeToken}
                </span>
                {item.label && <span className={item.active ? 'text-white' : undefined}>{item.label}</span>}
                {item.count !== undefined && (
                  <span
                    className={`font-mono text-[10px] ${
                      item.active ? 'text-amber-100' : isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    ({item.count})
                  </span>
                )}
              </button>
            ))}
            <span className={`hidden 2xl:inline ml-auto pl-2 text-[10.5px] font-medium ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
              Enter → {isMy ? 'ငွေ' : 'Amt'} · ↓ = + · F3
            </span>
          </div>

          {salesInvalid && (
            <p className="shrink-0 px-2.5 py-0.5 text-xs font-bold text-rose-600">
              {isMy ? 'ဂဏန်းပုံစံ မမှန်ပါ — ဥပမာ 123+, 0*, ///' : 'Invalid 3D pattern — e.g. 123+, 0*, ///'}
            </p>
          )}

          {/* Staging Grid gF */}
          <div
            className={`flex-1 min-h-52 max-h-72 overflow-auto border-t ${borderMuted}`}
            onContextMenu={(e) => {
              e.preventDefault();
              setPasteModal({ side: 'sales', text: '', errorSummary: null });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Delete' && selectedSaleId) {
                setStagedSales((prev) => prev.filter((l) => l.tempId !== selectedSaleId));
                setSelectedSaleId(null);
              }
            }}
            tabIndex={0}
          >
            <table className="w-full border-collapse text-[13px]">
              <thead className={theadCls}>
                <tr className="text-[12px] font-extrabold">
                  <th className="py-1 px-2 text-left w-8">#</th>
                  <th className="py-1 px-2 text-left">{isMy ? 'ဂဏန်း' : 'No'}</th>
                  <th className="py-1 px-2 text-right">{isMy ? 'ထိုးငွေ' : 'Amount'}</th>
                  <th className="py-1 px-2 text-right">{isMy ? 'စုစုပေါင်း' : 'Total'}</th>
                  <th className="py-1 px-1 w-7" />
                </tr>
              </thead>
              <tbody className={`divide-y font-mono tabular-nums ${divideMuted}`}>
                {stagedSales.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center font-sans text-xs text-slate-500">
                      {isMy
                        ? 'အရောင်းစာရင်း မရှိသေးပါ — အပေါ်တွင် ရိုက်ထည့်ပါ သို့မဟုတ် Right-Click နှိပ်၍ ကူးထည့်ပါ။'
                        : 'No staged sales lines. Type above or right-click to Paste.'}
                    </td>
                  </tr>
                ) : (
                  stagedSales.map((line, i) => (
                    <tr
                      key={line.tempId}
                      onClick={() => setSelectedSaleId(line.tempId)}
                      onDoubleClick={() => {
                        setEditingSaleId(line.tempId);
                        setTxtNoF(line.rawCodeNo);
                        setTxtAmtF(line.amountExpr);
                        focusSalesNo();
                      }}
                      className={`cursor-pointer transition-colors ${
                        selectedSaleId === line.tempId
                          ? isDark
                            ? 'bg-amber-600/25'
                            : 'bg-amber-50 font-semibold'
                          : isDark
                            ? 'hover:bg-slate-800/60'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-1 px-2 text-slate-500 text-xs">{i + 1}</td>
                      <td className="py-1 px-2 font-bold">{line.displayCode}</td>
                      <td className="py-1 px-2 text-right">{line.amountExpr}</td>
                      <td className={`py-1 px-2 text-right font-extrabold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {formatNumber(line.rowTotal)}
                      </td>
                      <td className="py-1 px-1 text-center">
                        <button
                          type="button"
                          aria-label="Remove line"
                          onClick={(e) => {
                            e.stopPropagation();
                            setStagedSales((prev) => prev.filter((x) => x.tempId !== line.tempId));
                          }}
                          className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Zone 1 Footer (Matching 2D EntryPanel total & button bar) */}
          <div className={`mt-auto shrink-0 border-t px-2.5 py-1.5 ${subCls}`}>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-xs font-bold">
                {isMy ? 'စုစုပေါင်း' : 'Total'} ({stagedSales.length})
              </span>
              <span
                className={`font-mono text-[15px] font-black tabular-nums ${
                  isDark ? 'text-emerald-400' : 'text-slate-900'
                }`}
                data-testid="desk-sales-total"
              >
                {formatNumber(totalSalesStaged)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={requestSaveSalesSlip}
                data-testid="desk-save-sales"
                className="btn btn-amber btn-sm h-7.5 min-h-0 flex-1 gap-1.5 text-xs font-extrabold"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isMy ? 'အရောင်းသိမ်းမည် (F3)' : 'Save Sales (F3)'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (stagedSales.length > 0) setPendingClear('sales');
                }}
                data-testid="desk-clear-sales"
                className={`${btnSubtle} h-7.5 px-3`}
              >
                {isMy ? 'ရှင်း' : 'Clear'}
              </button>
            </div>
          </div>
        </section>

        {/* ==================== ZONE 2: OVER-LIMIT RISK QUEUE (gL) + VERTICAL TRANSFER RAIL ==================== */}
        <section className={`flex flex-col overflow-hidden xl:col-span-4 ${cardCls}`}>
          <div
            className={`flex flex-wrap items-center justify-between gap-1.5 border-b px-2.5 py-1.5 ${
              isDark
                ? 'border-rose-500/20 bg-gradient-to-r from-rose-950/35 via-slate-900 to-[#111b2e]'
                : 'border-rose-200/70 bg-gradient-to-r from-rose-50/80 via-slate-50 to-white'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-600" aria-hidden="true" />
              <h2 className="text-xs font-extrabold uppercase tracking-wide">
                {isMy ? `ကျော်ဂဏန်း (${overLimitQueue.length})` : `Over-Limit (${overLimitQueue.length})`}
              </h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setOlCompressed((v) => !v)}
                data-testid="desk-ol-sort"
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-bold transition-colors ${
                  olCompressed
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
                title={isMy ? 'ကျော်ဂဏန်းများကို အတိုကောက် စုစည်းရန် (TRI, R, ခွဲ)' : 'Smart Compress (TRI, 123 R, Split)'}
              >
                <ArrowDownUp className="h-3 w-3" />
                {isMy ? 'စုစည်း' : 'Sort'}
              </button>
              <button
                type="button"
                onClick={() => setOlRoundStep((s) => (s === 0 ? 50 : s === 50 ? 100 : 0))}
                data-testid="desk-ol-round"
                className={`h-7 rounded-md border px-2 text-xs font-bold transition-colors ${
                  olRoundStep > 0
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
                title={isMy ? 'ငွေဖြတ်နှုန်း ပြောင်းရန်: ပိတ် -> 50 -> 100' : 'Cycle Round step: Off -> 50 -> 100'}
              >
                {isMy ? 'ဖြတ်' : 'Round'}
                {olRoundStep > 0 ? ` (${olRoundStep})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setShowSplitModal(true)}
                data-testid="desk-ol-split"
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-bold transition-colors ${
                  isDark
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
                title={isMy ? 'Owner ၂ ဦး ခွဲကာမည် (% / %)' : '2-Owner Split Carry (% / %)'}
              >
                <Percent className="h-3 w-3" />
                % / %
              </button>
            </div>
          </div>

          <div className="flex flex-1 min-h-0">
            {/* Over-Limit Grid gL */}
            <div className="flex-1 min-h-56 max-h-88 overflow-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead className={theadCls}>
                  <tr className="text-[12px] font-extrabold">
                    <th className="py-1 px-2 text-left w-8">#</th>
                    <th className="py-1 px-2 text-left">{isMy ? 'ဂဏန်း' : '3D No'}</th>
                    <th className="py-1 px-2 text-right">{isMy ? 'ကျော်ငွေ' : 'Over'}</th>
                    <th className="py-1 px-2 text-right">{isMy ? 'စုစုပေါင်း' : 'Total'}</th>
                  </tr>
                </thead>
                <tbody className={`divide-y font-mono tabular-nums ${divideMuted}`}>
                  {overLimitQueue.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center font-sans text-xs text-slate-500">
                        {isMy
                          ? `ဂဏန်း ၁,၀၀၀ လုံး ကန့်သတ်ငွေ (${formatNumber(db.calc.limit)}) အတွင်း ရှိပါသည်။`
                          : `All 1,000 numbers are within Limit (${formatNumber(db.calc.limit)}).`}
                      </td>
                    </tr>
                  ) : (
                    overLimitQueue.map((item, i) => (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedOlId(item.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedOlId === item.id
                            ? isDark
                              ? 'bg-rose-500/25'
                              : 'bg-rose-50 font-semibold'
                            : isDark
                              ? 'hover:bg-slate-800/60'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-1 px-2 text-slate-500 text-xs">{i + 1}</td>
                        <td className="py-1 px-2 font-bold">
                          {item.displayCode}
                          {item.isCompressed && (
                            <span className={`ml-1 text-[10px] font-sans ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                              {isMy ? 'စု' : 'cmp'}
                            </span>
                          )}
                        </td>
                        <td className={`py-1 px-2 text-right font-extrabold ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
                          {item.amountExpr}
                        </td>
                        <td className="py-1 px-2 text-right font-bold">{formatNumber(item.rowTotal)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Vertical Transfer Rail: >, >>, >>>, <, << */}
            <div className={`flex flex-col items-center justify-center gap-1.5 border-l px-1.5 py-2 ${subCls}`}>
              <button
                type="button"
                onClick={transferOneToCarry}
                title={isMy ? 'ရွေးထားသော ၁ ကြောင်းကို ကာစာရင်းသို့ ပို့မည် (>)' : 'Move selected / top line to Carry (>)'}
                data-testid="desk-tr-one"
                className={`flex h-8 w-9 items-center justify-center rounded-md border font-bold transition-colors ${
                  isDark
                    ? 'border-teal-500/40 bg-teal-600/20 text-teal-300 hover:bg-teal-600 hover:text-white'
                    : 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-600 hover:text-white'
                }`}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => transferAllToCarry(false)}
                title={isMy ? 'ကျော်ဂဏန်းအားလုံးကို ကာစာရင်းသို့ ပို့မည် (>>)' : 'Move ALL Over-Limit lines to Carry (>>)'}
                data-testid="desk-tr-all"
                className={`flex h-8 w-9 items-center justify-center rounded-md border font-bold transition-colors ${
                  isDark
                    ? 'border-teal-500/40 bg-teal-600/20 text-teal-300 hover:bg-teal-600 hover:text-white'
                    : 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-600 hover:text-white'
                }`}
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => transferAllToCarry(true)}
                title={isMy ? 'ကျော်ဂဏန်းအားလုံးကို ၁၀ ကျပ်ဖြတ်ပြီး ကာစာရင်းသို့ ပို့မည် (>>>)' : 'Move ALL Over-Limit rounded to 10s (>>>)'}
                data-testid="desk-tr-tens"
                className={`flex h-8 w-9 items-center justify-center rounded-md border font-mono text-[11px] font-black transition-colors ${
                  isDark
                    ? 'border-amber-500/40 bg-amber-600/20 text-amber-300 hover:bg-amber-600 hover:text-white'
                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white'
                }`}
              >
                &gt;&gt;&gt;
              </button>
              <div className={`my-1 h-px w-6 ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`} />
              <button
                type="button"
                onClick={transferOneBackFromCarry}
                title={isMy ? 'ကာစာရင်းမှ ၁ ကြောင်း ပြန်ထုတ်မည် (<)' : 'Return 1 Carry line (<)'}
                className={`flex h-8 w-9 items-center justify-center rounded-md border transition-colors ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={transferAllBackFromCarry}
                title={isMy ? 'ကာစာရင်းအားလုံး ပြန်ထုတ်မည် (<<)' : 'Return ALL Carry lines (<<)'}
                className={`flex h-8 w-9 items-center justify-center rounded-md border transition-colors ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Zone 2 Footer */}
          <div className={`mt-auto flex items-center justify-between border-t px-3 py-2 text-xs font-bold ${subCls}`}>
            <span>{isMy ? 'ကျော်ငွေ စုစုပေါင်း' : 'Over-Limit Total'}</span>
            <span
              className={`font-mono text-[15px] font-black tabular-nums ${isDark ? 'text-rose-400' : 'text-rose-700'}`}
              data-testid="desk-ol-total"
            >
              {formatNumber(totalOverLimit)}
            </span>
          </div>
        </section>

        {/* ==================== ZONE 3: OWNER CARRY ENTRY (gO) — TEAL 3D ACCENT ==================== */}
        <section className={`flex flex-col overflow-hidden xl:col-span-4 ${cardCls}`}>
          {/* Top Owner Selector & Actions Bar */}
          <div
            className={`flex shrink-0 items-center gap-1.5 border-b px-2 py-1.5 ${
              isDark
                ? 'border-teal-500/20 bg-gradient-to-r from-teal-950/40 via-slate-900 to-[#111b2e]'
                : 'border-teal-200/80 bg-gradient-to-r from-teal-50/90 via-slate-50 to-white'
            }`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-xs bg-teal-600" aria-hidden="true" />
            <input
              ref={ownerRef}
              list="simpletri-owners"
              value={ownerNo}
              onChange={(e) => handleSelectOwner(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const trimmed = ownerNo.trim();
                  if (!trimmed) {
                    focusCarryNo();
                    return;
                  }
                  if (ownerExists(trimmed)) {
                    handleSelectOwner(trimmed);
                    focusCarryNo();
                  } else {
                    promptAddMissingParty('owner', trimmed, 'focusNo');
                  }
                }
              }}
              onBlur={() => {
                if (!ownerNo.trim() && lastValidOwnerRef.current) {
                  setOwnerNo(lastValidOwnerRef.current);
                }
              }}
              placeholder={isMy ? 'Owner အမည် / No.' : 'Owner No.'}
              data-testid="desk-owner-input"
              aria-label="Owner No"
              className={`${cmdInpCls} min-w-0 flex-1 font-mono`}
            />
            <datalist id="simpletri-owners">
              {db.owners.map((o) => (
                <option key={o.sno} value={o.ownerNo}>
                  {o.ownerNo}
                  {o.ownerName && o.ownerName !== o.ownerNo ? ` — ${o.ownerName}` : ''}
                </option>
              ))}
            </datalist>
            <button
              type="button"
              onClick={() =>
                setQuickAddParty({
                  kind: 'owner',
                  no: ownerNo,
                  name: '',
                  com: db.calc.commission,
                  dRate: db.calc.dRate,
                  tRate: db.calc.tRate,
                })
              }
              title={isMy ? 'Owner အသစ်ထည့်ရန်' : 'Quick-Add Owner'}
              className={`shrink-0 inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                isDark
                  ? 'border-teal-500/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25'
                  : 'border-teal-300 bg-teal-50 text-teal-700 hover:bg-teal-100'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPasteModal({ side: 'carry', text: '', errorSummary: null })}
              className="btn btn-teal btn-sm h-7 min-h-0 shrink-0 gap-1 px-2 text-xs font-bold whitespace-nowrap"
              title={isMy ? 'ကာစာရင်းထဲသို့ မက်ဆေ့ချ်ကူးထည့်ရန်' : 'Paste into Carry'}
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>{isMy ? 'ကူးထည့်' : 'Paste'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerPrint({
                  type: 'tmpCReport',
                  ownerNo: ownerNo || 'Carry',
                  lines: stagedCarry,
                  gameDate: db.calc.gameDate,
                })
              }
              disabled={stagedCarry.length === 0}
              className={`${btnSubtle} shrink-0 disabled:opacity-40`}
              title={isMy ? 'ကာစာရင်း ပရင့်ထုတ်ရန်' : 'Print Staged Carry'}
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('carries')}
              className={`${btnSubtle} shrink-0 gap-1 whitespace-nowrap`}
              title={isMy ? 'ကာစာရင်းကြည့်ရန်' : 'Open Carry History (...)'}
            >
              <History className="h-3.5 w-3.5" />
              <span>...</span>
            </button>
          </div>

          {/* Owner Commission / D-Rate / T-Rate Row */}
          <div
            className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-2 py-1 ${
              isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50/70'
            }`}
          >
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-xs font-bold">
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>%</span>
                <input
                  ref={oComRef}
                  type="number"
                  value={oCom}
                  onChange={(e) => setOCom(Number(e.target.value) || 0)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      oDRateRef.current?.focus();
                      oDRateRef.current?.select();
                    }
                  }}
                  title={isMy ? 'Owner ကော်မရှင် %' : 'Owner Commission %'}
                  className={`${inpCls} h-6 w-12 px-1 text-right font-mono`}
                />
              </label>
              <label className="flex items-center gap-1 text-xs font-bold">
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>D</span>
                <input
                  ref={oDRateRef}
                  type="number"
                  value={oDRate}
                  onChange={(e) => setODRate(Number(e.target.value) || 0)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      oTRateRef.current?.focus();
                      oTRateRef.current?.select();
                    }
                  }}
                  title={isMy ? 'Owner တိုက်ရိုက် ပေါက်ဆ' : 'Owner Direct Rate'}
                  className={`${inpCls} h-6 w-14 px-1 text-right font-mono`}
                />
              </label>
              <label className="flex items-center gap-1 text-xs font-bold">
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>T</span>
                <input
                  ref={oTRateRef}
                  type="number"
                  value={oTRate}
                  onChange={(e) => setOTRate(Number(e.target.value) || 0)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      focusCarryNo();
                    }
                  }}
                  title={isMy ? 'Owner တွတ် ပေါက်ဆ' : 'Owner Toot Rate'}
                  className={`${inpCls} h-6 w-12 px-1 text-right font-mono`}
                />
              </label>
            </div>
            <span className={`text-xs font-extrabold tracking-tight ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
              {isMy ? 'ကာစာရင်း' : 'Owner Carry'}
            </span>
          </div>

          {/* Carry Code + Amount Command Bar */}
          <div className={`flex shrink-0 items-center gap-1.5 px-2 py-1.5 ${isDark ? 'bg-[#111b2e]' : 'bg-white'}`}>
            <input
              ref={noORef}
              value={txtNoO}
              onFocus={() => setCarryActiveField('code')}
              onChange={(e) => {
                setTxtNoO(normalizeBurmeseDigits3D(e.target.value));
                setCarryInvalid(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setTxtNoO((v) => `${v}+`);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (!txtNoO.trim()) return;
                  if (!txtAmtO.trim()) {
                    focusCarryAmt();
                    return;
                  }
                  tryStageEntry('carry');
                } else if (e.key === '.' && !txtNoO.trim()) {
                  e.preventDefault();
                  requestSaveCarrySlip();
                }
              }}
              placeholder={isMy ? 'ကာဂဏန်း (123+, ///)' : 'Carry No (shorthand)'}
              data-testid="desk-carry-no"
              aria-label="Carry 3D Number"
              className={`${cmdInpCls} min-w-0 flex-1 font-mono uppercase`}
            />
            <input
              ref={amtORef}
              value={txtAmtO}
              onFocus={() => setCarryActiveField('amount')}
              onChange={(e) => {
                setTxtAmtO(normalizeBurmeseDigits3D(e.target.value));
                setCarryInvalid(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  tryStageEntry('carry');
                } else if (e.key === '.') {
                  e.preventDefault();
                  focusCarryNo();
                }
              }}
              placeholder={isMy ? 'ကာငွေ' : 'Carry Amt'}
              data-testid="desk-carry-amt"
              aria-label="Carry Amount"
              className={`${cmdInpCls} w-28 text-right font-mono tabular-nums`}
            />
            <button
              type="button"
              onClick={() => tryStageEntry('carry')}
              data-testid="desk-carry-add"
              className="btn btn-teal btn-sm h-7 min-h-0 px-2.5 text-xs font-extrabold whitespace-nowrap"
            >
              {editingCarryId ? (isMy ? 'ပြင်' : 'Upd') : isMy ? '+ ထည့်' : '+ Add'}
            </button>
          </div>

          {/* Carry Live Green Preview Bar */}
          {carryPreview && (
            <div
              data-testid="desk-carry-live-preview"
              className={`flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-t px-2 py-1 text-[11.5px] font-bold ${
                isDark
                  ? 'border-emerald-500/30 bg-emerald-950/50 text-emerald-200'
                  : 'border-emerald-200 bg-emerald-50/95 text-emerald-900'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5 font-mono">
                <span className={isDark ? 'font-extrabold text-teal-300' : 'font-extrabold text-teal-800'}>
                  {carryPreview.displayCode}
                </span>
                <span className="opacity-75">
                  ({carryPreview.items.length} {isMy ? 'ကွက်' : 'nos'})
                </span>
                {!carryPreview.partial && (
                  <span className={isDark ? 'font-extrabold text-emerald-300' : 'font-extrabold text-emerald-800'}>
                    = {formatNumber(carryPreview.rowTotal)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Carry Context-Aware Dynamic 3D Key Bar */}
          <div
            data-testid="desk-carry-keybar"
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            className={`flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-t px-2 py-1 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              isDark ? 'border-slate-800 bg-slate-900/75' : 'border-slate-200/80 bg-slate-50/90'
            }`}
          >
            {carryDynamicKeys.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`carry-key-${item.id}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyDynamicKey('carry', item)}
                className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] leading-tight font-bold transition-colors ${
                  item.active
                    ? 'border-teal-700 bg-teal-700 text-white shadow-xs'
                    : isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:border-teal-500/60 hover:bg-teal-600/20 hover:text-teal-200'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800'
                }`}
              >
                <span
                  className={`font-mono font-extrabold ${
                    item.active ? 'text-white' : isDark ? 'text-teal-300' : 'text-teal-700'
                  }`}
                >
                  {item.codeToken}
                </span>
                {item.label && <span className={item.active ? 'text-white' : undefined}>{item.label}</span>}
                {item.count !== undefined && (
                  <span
                    className={`font-mono text-[10px] ${
                      item.active ? 'text-teal-100' : isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    ({item.count})
                  </span>
                )}
              </button>
            ))}
            <span className={`hidden 2xl:inline ml-auto pl-2 text-[10.5px] font-medium ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
              &gt;/&gt;&gt;/&gt;&gt;&gt; · F6
            </span>
          </div>

          {carryInvalid && (
            <p className="shrink-0 px-2.5 py-0.5 text-xs font-bold text-rose-600">
              {isMy ? 'ကာဂဏန်းပုံစံ မမှန်ပါ။' : 'Invalid Carry 3D pattern.'}
            </p>
          )}

          {/* Staging Grid gO */}
          <div
            className={`flex-1 min-h-52 max-h-72 overflow-auto border-t ${borderMuted}`}
            onContextMenu={(e) => {
              e.preventDefault();
              setPasteModal({ side: 'carry', text: '', errorSummary: null });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Delete' && selectedCarryId) {
                setStagedCarry((prev) => prev.filter((l) => l.tempId !== selectedCarryId));
                setSelectedCarryId(null);
              }
            }}
            tabIndex={0}
          >
            <table className="w-full border-collapse text-[13px]">
              <thead className={theadCls}>
                <tr className="text-[12px] font-extrabold">
                  <th className="py-1 px-2 text-left w-8">#</th>
                  <th className="py-1 px-2 text-left">{isMy ? 'ဂဏန်း' : 'No'}</th>
                  <th className="py-1 px-2 text-right">{isMy ? 'ကာငွေ' : 'Amount'}</th>
                  <th className="py-1 px-2 text-right">{isMy ? 'စုစုပေါင်း' : 'Total'}</th>
                  <th className="py-1 px-1 w-7" />
                </tr>
              </thead>
              <tbody className={`divide-y font-mono tabular-nums ${divideMuted}`}>
                {stagedCarry.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center font-sans text-xs text-slate-500">
                      {isMy ? 'ကာစာရင်း မရှိသေးပါ။' : 'No staged carry lines.'}
                    </td>
                  </tr>
                ) : (
                  stagedCarry.map((line, i) => (
                    <tr
                      key={line.tempId}
                      onClick={() => setSelectedCarryId(line.tempId)}
                      onDoubleClick={() => {
                        setEditingCarryId(line.tempId);
                        setTxtNoO(line.rawCodeNo);
                        setTxtAmtO(line.amountExpr);
                        focusCarryNo();
                      }}
                      className={`cursor-pointer transition-colors ${
                        selectedCarryId === line.tempId
                          ? isDark
                            ? 'bg-teal-600/25'
                            : 'bg-teal-50 font-semibold'
                          : isDark
                            ? 'hover:bg-slate-800/60'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-1 px-2 text-slate-500 text-xs">{i + 1}</td>
                      <td className="py-1 px-2 font-bold">{line.displayCode}</td>
                      <td className="py-1 px-2 text-right">{line.amountExpr}</td>
                      <td className={`py-1 px-2 text-right font-extrabold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
                        {formatNumber(line.rowTotal)}
                      </td>
                      <td className="py-1 px-1 text-center">
                        <button
                          type="button"
                          aria-label="Remove carry line"
                          onClick={(e) => {
                            e.stopPropagation();
                            setStagedCarry((prev) => prev.filter((x) => x.tempId !== line.tempId));
                          }}
                          className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Zone 3 Footer */}
          <div className={`mt-auto shrink-0 border-t px-2.5 py-1.5 ${subCls}`}>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-xs font-bold">
                {isMy ? 'စုစုပေါင်း' : 'Total'} ({stagedCarry.length})
              </span>
              <span
                className={`font-mono text-[15px] font-black tabular-nums ${
                  isDark ? 'text-teal-300' : 'text-slate-900'
                }`}
                data-testid="desk-carry-total"
              >
                {formatNumber(totalCarryStaged)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={requestSaveCarrySlip}
                data-testid="desk-save-carry"
                className="btn btn-teal btn-sm h-7.5 min-h-0 flex-1 gap-1.5 text-xs font-extrabold"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isMy ? 'ကာစာရင်းသိမ်းမည် (F6)' : 'Save Carry (F6)'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (stagedCarry.length > 0) setPendingClear('carry');
                }}
                data-testid="desk-clear-carry"
                className={`${btnSubtle} h-7.5 px-3`}
              >
                {isMy ? 'ရှင်း' : 'Clear'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* ==================== ZONE 4: KPI gS + INSPECTOR + HOT/FULL ==================== */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
        {/* 9-Row KPI & Limit Panel (gS) */}
        <section className={`p-3 lg:col-span-4 ${cardCls}`} data-testid="desk-kpi-gs">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide">
              {isMy ? 'အကျဉ်းချုပ် နှင့် ကန့်သတ်ငွေ' : 'KPI & House Limit'}
            </h3>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <label className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                {isMy ? 'ကန့်သတ်ငွေ' : 'Limit'}
              </label>
              <input
                type="number"
                value={db.calc.limit}
                onChange={(e) => updateCalc({ limit: Math.max(0, Number(e.target.value)) })}
                data-testid="desk-limit-input"
                className={`${cmdInpCls} h-6.5 w-22 text-right font-mono text-xs`}
              />
              <label className={isDark ? 'text-slate-400' : 'text-slate-600'}>%</label>
              <input
                type="number"
                value={db.calc.commission}
                onChange={(e) => updateCalc({ commission: Number(e.target.value) })}
                className={`${inpCls} h-6.5 w-14 px-1.5 text-right font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-xs font-mono tabular-nums">
            {[
              { label: isMy ? '၁. ကန့်သတ်ငွေ' : '1. Limit', val: formatNumber(kpi.limit) },
              { label: isMy ? '၂. အဆ' : '2. Times', val: kpi.times.toFixed(2) },
              { label: isMy ? '၃. အရောင်း' : '3. Sales', val: formatNumber(kpi.sales) },
              { label: isMy ? '၄. ကာငွေ' : '4. Carry', val: formatNumber(kpi.carry) },
              { label: isMy ? '၅. အသားတင်' : '5. Net Sales', val: formatNumber(kpi.netSales) },
              { label: isMy ? `၆. ကော် (${db.calc.commission}%)` : `6. % (${db.calc.commission}%)`, val: formatNumber(kpi.commissionAmount) },
              { label: isMy ? '၇. အမြတ်ကြမ်း' : '7. Gross Profit', val: formatNumber(kpi.grossProfit) },
              { label: isMy ? `၈. ပေါက်ကြေး (${db.calc.dRate}/${db.calc.tRate})` : `8. D/T (${db.calc.dRate}/${db.calc.tRate})`, val: formatNumber(kpi.dtPayout) },
              {
                label: isMy ? '၉. အရှုံး/အမြတ်' : '9. Net P/L',
                val: formatNumber(kpi.netPL),
                tone:
                  kpi.netPL < 0
                    ? isDark
                      ? 'text-rose-400'
                      : 'text-rose-700'
                    : isDark
                      ? 'text-emerald-400'
                      : 'text-emerald-700',
              },
            ].map((row) => (
              <div key={row.label} className={`rounded-lg border px-2 py-1.5 ${subCls}`}>
                <div className={`font-sans text-[10.5px] font-semibold truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {row.label}
                </div>
                <div className={`text-xs font-extrabold ${row.tone || ''}`}>{row.val}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Quick Number & Party Inspector */}
        <section className={`p-3 lg:col-span-4 space-y-2.5 ${cardCls}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5">
              <Search className={`h-3.5 w-3.5 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
              {isMy ? 'ဂဏန်း နှင့် လူစာရင်း စစ်ဆေးရန်' : 'Quick Number & Party Inspector'}
            </h3>
          </div>

          {/* All No Inspector */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={inspectAllNo}
                onChange={(e) => setInspectAllNo(normalizeBurmeseDigits3D(e.target.value))}
                placeholder={isMy ? 'ဂဏန်းစစ်ရန် (123, 123+)' : 'All No (123 or 123+)'}
                className={`${inpCls} w-52 font-mono font-bold`}
              />
              {inspectedAll && (
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                  <span>
                    {isMy ? 'ရောင်း:' : 'Sales:'} <strong>{formatNumber(inspectedAll.totalSales)}</strong>
                  </span>
                  <span>
                    {isMy ? 'ကျန်:' : 'Bal:'}{' '}
                    <strong className={isDark ? 'text-amber-300' : 'text-amber-700'}>
                      {formatNumber(inspectedAll.totalBal)}
                    </strong>
                  </span>
                  <span>
                    {isMy ? 'ထပ်ယူနိုင်:' : 'Take:'}{' '}
                    <strong
                      className={
                        inspectedAll.primaryTake < 0
                          ? isDark
                            ? 'text-rose-400'
                            : 'text-rose-700'
                          : isDark
                            ? 'text-emerald-400'
                            : 'text-emerald-700'
                      }
                    >
                      {formatNumber(inspectedAll.primaryTake)}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            {inspectedAll && inspectedAll.rows.length > 0 && (
              <div className={`grid grid-cols-3 gap-1 rounded-lg border p-1.5 font-mono text-[11px] tabular-nums max-h-24 overflow-auto ${subCls}`}>
                {inspectedAll.rows.map((r) => (
                  <div key={r.no3D} className="flex items-center justify-between px-1">
                    <span className="font-bold">{r.no3D}</span>
                    <span
                      className={
                        r.balance > db.calc.limit
                          ? isDark
                            ? 'text-rose-400 font-bold'
                            : 'text-rose-700 font-bold'
                          : ''
                      }
                    >
                      {formatNumber(r.balance)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Fighter / Owner Exposure Inspector */}
          <div className={`border-t pt-2 ${borderMuted}`}>
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={inspectCarryMode}
                  onChange={(e) => setInspectCarryMode(e.target.checked)}
                />
                <span>
                  {inspectCarryMode
                    ? isMy
                      ? 'Owner (ကာ)'
                      : 'Owner (Carry)'
                    : isMy
                      ? 'Fighter (အရောင်း)'
                      : 'Fighter (Sales)'}
                </span>
              </label>
              <input
                list={inspectCarryMode ? 'simpletri-owners' : 'simpletri-fighters'}
                value={inspectPartyNo}
                onChange={(e) => setInspectPartyNo(e.target.value)}
                placeholder={
                  inspectCarryMode
                    ? isMy
                      ? 'Owner ကုဒ်'
                      : 'OwnerNo'
                    : isMy
                      ? 'Fighter ကုဒ်'
                      : 'FighterNo'
                }
                className={`${inpCls} w-24`}
              />
              <input
                value={inspectParty3D}
                onChange={(e) => setInspectParty3D(normalizeBurmeseDigits3D(e.target.value).replace(/\D/g, '').slice(0, 3))}
                placeholder="3D"
                maxLength={3}
                className={`${inpCls} w-16 font-mono font-bold`}
              />
              {inspectedPartyAmt !== null && (
                <span className={`font-mono text-xs font-extrabold tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  = {formatNumber(inspectedPartyAmt)}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Hot Numbers & Full Numbers Manager */}
        <section className={`p-3 lg:col-span-4 grid grid-cols-2 gap-2.5 ${cardCls}`}>
          {/* Hot Numbers */}
          <div className="flex flex-col space-y-1.5">
            <div className="flex items-center justify-between">
              <span className={`inline-flex items-center gap-1 text-xs font-extrabold ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                <Flame className="h-3.5 w-3.5" /> {isMy ? `ဟော့ဂဏန်း (${hotSet.size})` : `Hot (${hotSet.size})`}
              </span>
              <button
                type="button"
                onClick={clearHotCodes}
                title={isMy ? 'ဟော့ဂဏန်းအားလုံး ရှင်းရန်' : 'Clear all Hot Numbers'}
                className="text-xs text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex gap-1">
              <input
                value={txtHotNo}
                onChange={(e) => setTxtHotNo(normalizeBurmeseDigits3D(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && txtHotNo.trim()) {
                    if (addHotCode(txtHotNo)) {
                      playClick();
                      setTxtHotNo('');
                    } else {
                      notify(isMy ? 'ဟော့ဂဏန်း ပုံစံ မမှန်ပါ။' : 'Invalid Hot No shorthand', 'error');
                    }
                  }
                }}
                placeholder={isMy ? 'ဥပမာ 123+' : 'e.g. 123+'}
                className={`${inpCls} w-full font-mono`}
              />
              <button
                type="button"
                onClick={() => {
                  if (addHotCode(txtHotNo)) {
                    playClick();
                    setTxtHotNo('');
                  } else {
                    notify(isMy ? 'ဟော့ဂဏန်း ပုံစံ မမှန်ပါ။' : 'Invalid Hot No shorthand', 'error');
                  }
                }}
                className="btn btn-amber btn-sm h-7 min-h-0 px-2.5 text-xs font-bold"
              >
                +
              </button>
            </div>
            <div className={`flex-1 max-h-24 overflow-auto rounded-lg border p-1.5 space-y-1 ${subCls}`}>
              {activeHotCodes.length === 0 ? (
                <p className="text-[11px] text-slate-500 text-center py-2">{isMy ? 'မရှိသေးပါ' : 'None'}</p>
              ) : (
                activeHotCodes.map((hc) => (
                  <div key={hc.sno} className="flex items-center justify-between text-xs font-mono">
                    <span className={`font-bold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>{hc.hotNo}</span>
                    <button
                      type="button"
                      onClick={() => deleteHotCode(hc.sno)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Full Numbers */}
          <div className="flex flex-col space-y-1.5">
            <div className="flex items-center justify-between">
              <span className={`inline-flex items-center gap-1 text-xs font-extrabold ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
                <ShieldBan className="h-3.5 w-3.5" /> {isMy ? `ပိတ်ဂဏန်း (${fullSet.size})` : `Full (${fullSet.size})`}
              </span>
              <button
                type="button"
                onClick={clearFullCodes}
                title={isMy ? 'ပိတ်ဂဏန်းအားလုံး ရှင်းရန်' : 'Clear all Full Numbers'}
                className="text-xs text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex gap-1">
              <input
                value={txtFullNo}
                onChange={(e) => setTxtFullNo(normalizeBurmeseDigits3D(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && txtFullNo.trim()) {
                    if (addFullCode(txtFullNo)) {
                      playClick();
                      setTxtFullNo('');
                    } else {
                      notify(isMy ? 'ပိတ်ဂဏန်း ပုံစံ မမှန်ပါ။' : 'Invalid Full No shorthand', 'error');
                    }
                  }
                }}
                placeholder={isMy ? 'ဥပမာ 999' : 'e.g. 999'}
                className={`${inpCls} w-full font-mono`}
              />
              <button
                type="button"
                onClick={() => {
                  if (addFullCode(txtFullNo)) {
                    playClick();
                    setTxtFullNo('');
                  } else {
                    notify(isMy ? 'ပိတ်ဂဏန်း ပုံစံ မမှန်ပါ။' : 'Invalid Full No shorthand', 'error');
                  }
                }}
                className="btn btn-danger btn-sm h-7 min-h-0 px-2.5 text-xs font-bold"
              >
                +
              </button>
            </div>
            <div className={`flex-1 max-h-24 overflow-auto rounded-lg border p-1.5 space-y-1 ${subCls}`}>
              {activeFullCodes.length === 0 ? (
                <p className="text-[11px] text-slate-500 text-center py-2">{isMy ? 'မရှိသေးပါ' : 'None'}</p>
              ) : (
                activeFullCodes.map((fc) => (
                  <div key={fc.sno} className="flex items-center justify-between text-xs font-mono">
                    <span className={`font-bold ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>{fc.fullNo}</span>
                    <button
                      type="button"
                      onClick={() => deleteFullCode(fc.sno)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ==================== MODALS ==================== */}
      {showSplitModal && <TwoOwnerSplitModal onClose={() => setShowSplitModal(false)} />}

      {/* Missing Fighter / Owner Confirmation Prompt (Matching 2D askNewPersonNo) */}
      {askNewParty && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="desk-missing-party-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={handleCancelAddNewParty}
        >
          <div
            className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${cardCls}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`flex items-center justify-between border-b px-4 py-3 ${
                isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-200 bg-gradient-to-r from-amber-50 to-white'
              }`}
            >
              <div className="flex items-center gap-2">
                <HelpCircle className={`h-5 w-5 ${askNewParty.kind === 'fighter' ? 'text-amber-600' : 'text-teal-600'}`} />
                <h3 className="text-sm font-extrabold">
                  {askNewParty.kind === 'fighter'
                    ? isMy
                      ? 'Fighter အသစ် ထည့်သွင်းမလား?'
                      : 'Add New Fighter?'
                    : isMy
                      ? 'Owner အသစ် ထည့်သွင်းမလား?'
                      : 'Add New Owner?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCancelAddNewParty}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className={`text-xs leading-relaxed font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {isMy ? (
                  <>
                    {askNewParty.kind === 'fighter' ? 'Fighter' : 'Owner'}{' '}
                    <strong className="font-mono text-amber-600">&ldquo;{askNewParty.no}&rdquo;</strong>{' '}
                    စာရင်းထဲတွင် မရှိသေးပါ။ အသစ်ထည့်သွင်းပြီး ဂဏန်းဆက်ရိုက်မလား?
                  </>
                ) : (
                  <>
                    {askNewParty.kind === 'fighter' ? 'Fighter' : 'Owner'}{' '}
                    <strong className="font-mono text-amber-600">&ldquo;{askNewParty.no}&rdquo;</strong>{' '}
                    does not exist yet. Would you like to add it now and continue to number entry?
                  </>
                )}
              </p>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <label className="col-span-3 flex flex-col gap-1 font-bold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                    {isMy ? 'အမည် (ရွေးချယ်)' : 'Display Name (optional)'}
                  </span>
                  <input
                    value={askNewParty.name}
                    onChange={(e) => setAskNewParty({ ...askNewParty, name: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirmAddNewParty();
                      }
                    }}
                    placeholder={askNewParty.no}
                    className={`${inpCls} w-full`}
                  />
                </label>
                <label className="flex flex-col gap-1 font-bold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>{isMy ? 'ကော် %' : 'Com %'}</span>
                  <input
                    type="number"
                    value={askNewParty.com}
                    onChange={(e) => setAskNewParty({ ...askNewParty, com: Number(e.target.value) || 0 })}
                    className={`${inpCls} w-full font-mono text-right`}
                  />
                </label>
                <label className="flex flex-col gap-1 font-bold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>{isMy ? 'D အဆ' : 'D-Rate'}</span>
                  <input
                    type="number"
                    value={askNewParty.dRate}
                    onChange={(e) => setAskNewParty({ ...askNewParty, dRate: Number(e.target.value) || 0 })}
                    className={`${inpCls} w-full font-mono text-right`}
                  />
                </label>
                <label className="flex flex-col gap-1 font-bold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>{isMy ? 'T အဆ' : 'T-Rate'}</span>
                  <input
                    type="number"
                    value={askNewParty.tRate}
                    onChange={(e) => setAskNewParty({ ...askNewParty, tRate: Number(e.target.value) || 0 })}
                    className={`${inpCls} w-full font-mono text-right`}
                  />
                </label>
              </div>
            </div>

            <div className={`flex justify-end gap-2 border-t px-4 py-2.5 ${subCls}`}>
              <button type="button" onClick={handleCancelAddNewParty} className={btnSubtle}>
                {isMy ? 'မထည့်ပါ' : 'Cancel'}
              </button>
              <button
                ref={confirmNewPartyBtnRef}
                type="button"
                data-testid="desk-missing-party-confirm"
                onClick={handleConfirmAddNewParty}
                className={`btn btn-sm h-8 min-h-0 px-4 text-xs font-extrabold ${
                  askNewParty.kind === 'fighter' ? 'btn-amber' : 'btn-teal'
                }`}
              >
                {isMy ? 'ထည့်သွင်းမည် (Enter)' : 'Yes, Add & Enter No'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Sales / Save Carry Confirmation Modal (Matching 2D pendingSave) */}
      {pendingSave && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="desk-save-confirm-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setPendingSave(null)}
        >
          <div
            className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${cardCls}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between border-b px-4 py-3 ${subCls}`}>
              <h3 className="text-sm font-extrabold">
                {pendingSave === 'sales'
                  ? isMy
                    ? 'အရောင်းစာရင်း သိမ်းဆည်းမည်'
                    : 'Confirm Save Sales (F3)'
                  : isMy
                    ? 'ကာစာရင်း သိမ်းဆည်းမည်'
                    : 'Confirm Save Carry (F6)'}
              </h3>
              <button type="button" onClick={() => setPendingSave(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 text-xs leading-relaxed font-medium">
              {pendingSave === 'sales' ? (
                <p>
                  {isMy ? (
                    <>
                      Fighter <strong className="font-mono">{fighterNo}</strong> အတွက် စာရင်း{' '}
                      <strong>{stagedSales.length}</strong> ကြောင်း — စုစုပေါင်း{' '}
                      <strong className="font-mono text-emerald-700">{formatNumber(totalSalesStaged)}</strong> ကို သိမ်းဆည်းမလား?
                    </>
                  ) : (
                    <>
                      Save <strong>{stagedSales.length}</strong> sales line(s) for Fighter{' '}
                      <strong className="font-mono">{fighterNo}</strong> totaling{' '}
                      <strong className="font-mono">{formatNumber(totalSalesStaged)}</strong>?
                    </>
                  )}
                </p>
              ) : (
                <p>
                  {isMy ? (
                    <>
                      Owner <strong className="font-mono">{ownerNo}</strong> အတွက် ကာစာရင်း{' '}
                      <strong>{stagedCarry.length}</strong> ကြောင်း — စုစုပေါင်း{' '}
                      <strong className="font-mono text-teal-700">{formatNumber(totalCarryStaged)}</strong> ကို သိမ်းဆည်းမလား?
                    </>
                  ) : (
                    <>
                      Save <strong>{stagedCarry.length}</strong> carry line(s) for Owner{' '}
                      <strong className="font-mono">{ownerNo}</strong> totaling{' '}
                      <strong className="font-mono">{formatNumber(totalCarryStaged)}</strong>?
                    </>
                  )}
                </p>
              )}
            </div>
            <div className={`flex justify-end gap-2 border-t px-4 py-2.5 ${subCls}`}>
              <button type="button" onClick={() => setPendingSave(null)} className={btnSubtle}>
                {isMy ? 'မသိမ်းပါ' : 'Cancel'}
              </button>
              <button
                ref={confirmSaveBtnRef}
                type="button"
                data-testid="desk-save-confirm-ok"
                onClick={() => {
                  const side = pendingSave;
                  setPendingSave(null);
                  if (side === 'sales') executeSaveSalesSlip();
                  else executeSaveCarrySlip();
                }}
                className={`btn btn-sm h-8 min-h-0 px-4 text-xs font-extrabold ${
                  pendingSave === 'sales' ? 'btn-amber' : 'btn-teal'
                }`}
              >
                {isMy ? 'သိမ်းဆည်းမည်' : 'Save Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Confirmation Modal (Matching 2D pendingClear) */}
      {pendingClear && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="desk-clear-confirm-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setPendingClear(null)}
        >
          <div
            className={`w-full max-w-sm overflow-hidden rounded-2xl border shadow-2xl ${cardCls}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between border-b px-4 py-3 ${subCls}`}>
              <h3 className="text-sm font-extrabold text-rose-600">
                {isMy ? 'စာရင်းရှင်းလင်းမည်' : 'Confirm Clear Staged Lines'}
              </h3>
              <button type="button" onClick={() => setPendingClear(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 text-xs leading-relaxed font-medium">
              {pendingClear === 'sales'
                ? isMy
                  ? `မသိမ်းရသေးသော အရောင်းစာရင်း (${stagedSales.length} ကြောင်း) ကို ဖျက်ပစ်မလား?`
                  : `Clear all ${stagedSales.length} unsaved sales line(s)?`
                : isMy
                  ? `မသိမ်းရသေးသော ကာစာရင်း (${stagedCarry.length} ကြောင်း) ကို ဖျက်ပစ်မလား?`
                  : `Clear all ${stagedCarry.length} unsaved carry line(s)?`}
            </div>
            <div className={`flex justify-end gap-2 border-t px-4 py-2.5 ${subCls}`}>
              <button type="button" onClick={() => setPendingClear(null)} className={btnSubtle}>
                {isMy ? 'မဖျက်ပါ' : 'Cancel'}
              </button>
              <button
                ref={confirmClearBtnRef}
                type="button"
                data-testid="desk-clear-confirm-ok"
                onClick={() => {
                  if (pendingClear === 'sales') {
                    setStagedSales([]);
                    setEditingSaleId(null);
                  } else {
                    setStagedCarry([]);
                    setEditingCarryId(null);
                  }
                  setPendingClear(null);
                }}
                className="btn btn-danger btn-sm h-8 min-h-0 px-4 text-xs font-extrabold"
              >
                {isMy ? 'ရှင်းလင်းမည်' : 'Yes, Clear'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full No Confirmation Modal — Accept / No Add / Leave Blocked & Add Others */}
      {fullNoConfirm && fullNoConfirm.parsed && (() => {
        const filteredWithoutBlocked = excludeFullNumbersFromParsed(fullNoConfirm.parsed, fullSet);
        const remainingCount = filteredWithoutBlocked ? filteredWithoutBlocked.items.length : 0;
        const remainingTotal = filteredWithoutBlocked ? filteredWithoutBlocked.rowTotal : 0;
        const closeAndRefocus = () => {
          const side = fullNoConfirm.side;
          setFullNoConfirm(null);
          window.setTimeout(() => {
            if (side === 'sales') focusSalesNo();
            else focusCarryNo();
          }, 30);
        };
        return (
          <div
            role="dialog"
            aria-modal="true"
            data-testid="desk-fullno-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
            onClick={closeAndRefocus}
          >
            <div
              className={`w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-2xl ${cardCls} border-rose-500/60`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-6 w-6 shrink-0 text-rose-600" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h3 className={`text-base font-extrabold ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                    {isMy ? 'ပိတ်ဂဏန်း ဖြစ်နေပါသည်! ထည့်သွင်းရန် သေချာပါသလား?' : 'This is Full No! Are You Sure?'}
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {isMy ? 'ပါဝင်နေသော ပိတ်ဂဏန်းများ: ' : 'Matched blocked Full Number(s): '}
                    <strong className="font-mono text-rose-600 dark:text-rose-300">
                      {fullNoConfirm.matchedFullNos.slice(0, 12).join(', ')}
                      {fullNoConfirm.matchedFullNos.length > 12
                        ? isMy
                          ? ` (+နောက်ထပ် ${fullNoConfirm.matchedFullNos.length - 12} ကွက်)`
                          : ` (+${fullNoConfirm.matchedFullNos.length - 12} more)`
                        : ''}
                    </strong>
                  </p>
                  <p className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {remainingCount > 0
                      ? isMy
                        ? `ကျန်ရှိသော အခြားဂဏန်း: ${remainingCount} ကွက် (${formatNumber(remainingTotal)})`
                        : `Remaining other numbers: ${remainingCount} nos (${formatNumber(remainingTotal)})`
                      : isMy
                        ? 'ပိတ်ဂဏန်းချန်လှပ်ပါက ကျန်ရှိမည့် အခြားဂဏန်း မရှိပါ။'
                        : 'No other non-blocked numbers remain in this entry.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  data-testid="fullno-no-add"
                  onClick={closeAndRefocus}
                  className={btnSubtle}
                >
                  {isMy ? 'မထည့်ပါ' : 'No Add'}
                </button>
                <button
                  type="button"
                  data-testid="fullno-skip-add-others"
                  disabled={!filteredWithoutBlocked}
                  onClick={() => {
                    if (!filteredWithoutBlocked) return;
                    commitStagedEntry(fullNoConfirm.side, filteredWithoutBlocked);
                    notify(
                      isMy
                        ? `ပိတ်ဂဏန်းချန်လှပ်ပြီး ကျန် ${filteredWithoutBlocked.items.length} ကွက် ထည့်သွင်းပြီးပါပြီ။`
                        : `Left blocked number(s) out and added ${filteredWithoutBlocked.items.length} other number(s).`,
                      'info',
                    );
                    setFullNoConfirm(null);
                  }}
                  className="btn btn-amber btn-sm h-8 min-h-0 px-3.5 text-xs font-extrabold disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isMy
                    ? remainingCount > 0
                      ? `ပိတ်ဂဏန်းချန်ပြီး ကျန်တာထည့်မည် (${remainingCount})`
                      : 'ပိတ်ဂဏန်းချန်ပြီး ကျန်တာထည့်မည်'
                    : remainingCount > 0
                      ? `Leave Blocked & Add Others (${remainingCount})`
                      : 'Leave Blocked & Add Others'}
                </button>
                <button
                  type="button"
                  data-testid="fullno-accept"
                  onClick={() => {
                    commitStagedEntry(fullNoConfirm.side, fullNoConfirm.parsed!);
                    setFullNoConfirm(null);
                  }}
                  className="btn btn-danger btn-sm h-8 min-h-0 px-4 text-xs font-extrabold"
                >
                  {isMy ? 'လက်ခံမည်' : 'Accept'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MessagePaste Modal */}
      {pasteModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <div className={`w-full max-w-lg rounded-2xl border p-5 space-y-3 shadow-2xl ${cardCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">
                {isMy
                  ? `မက်ဆေ့ချ်ကူးထည့်ရန် → ${pasteModal.side === 'sales' ? 'အရောင်းစာရင်း' : 'ကာစာရင်း'}`
                  : `MessagePaste → ${pasteModal.side === 'sales' ? 'Fighter Sales' : 'Owner Carry'}`}
              </h3>
              <button type="button" onClick={() => setPasteModal(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {isMy
                ? 'Viber / Messenger / SMS မှ စလစ်စာသားများကို ကူးထည့်ပါ (=, +=, R, BK, LP, TRI, (-), / ခွဲဈေး အားလုံး ရသည်)။'
                : 'Paste chat slips from Viber/Messenger/LINE/SMS (supports `=`, `+=`, `R`, `BK`, `LP`, `TRI`, `(-)`, `/` split prices).'}
            </p>
            <textarea
              rows={8}
              value={pasteModal.text}
              onChange={(e) => setPasteModal({ ...pasteModal, text: e.target.value, errorSummary: null })}
              placeholder={'123 R=100\n0 BK=50\n123/321=200/100\nTotal=6,400'}
              className={`${inpCls} h-auto w-full py-2 font-mono text-xs`}
            />
            {pasteModal.errorSummary && (
              <div className="rounded-lg border border-amber-500/50 bg-amber-500/15 p-2.5 text-xs text-amber-700 dark:text-amber-200">
                {pasteModal.errorSummary}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPasteModal(null)} className={btnSubtle}>
                {isMy ? 'ပိတ်မည်' : 'Close'}
              </button>
              <button
                type="button"
                onClick={handleConfirmPaste}
                className="btn btn-amber btn-sm h-8 min-h-0 px-4 text-xs font-extrabold"
              >
                {isMy ? 'စစ်ဆေးပြီး ထည့်သွင်းမည်' : 'Parse & Stage Lines'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Add Fighter / Owner Modal */}
      {quickAddParty && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl border p-5 space-y-3 shadow-2xl ${cardCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">
                {quickAddParty.kind === 'fighter'
                  ? isMy
                    ? 'Fighter အသစ် အမြန်ထည့်ရန်'
                    : 'Quick-Add Fighter'
                  : isMy
                    ? 'Owner အသစ် အမြန်ထည့်ရန်'
                    : 'Quick-Add Owner'}
              </h3>
              <button type="button" onClick={() => setQuickAddParty(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="mb-1 block text-slate-500 font-bold">
                  {isMy ? 'ကုဒ် / နံပါတ် *' : 'Code / No *'}
                </label>
                <input
                  value={quickAddParty.no}
                  onChange={(e) => setQuickAddParty({ ...quickAddParty, no: e.target.value })}
                  className={`${inpCls} w-full font-bold`}
                  placeholder={quickAddParty.kind === 'fighter' ? 'F04' : 'O03'}
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-500 font-bold">
                  {isMy ? 'အမည်' : 'Display Name'}
                </label>
                <input
                  value={quickAddParty.name}
                  onChange={(e) => setQuickAddParty({ ...quickAddParty, name: e.target.value })}
                  className={`${inpCls} w-full`}
                  placeholder={isMy ? 'အမည်အပြည့်အစုံ' : 'Full Name'}
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-500 font-bold">
                  {isMy ? 'ကော်မရှင် %' : 'Commission %'}
                </label>
                <input
                  type="number"
                  value={quickAddParty.com}
                  onChange={(e) => setQuickAddParty({ ...quickAddParty, com: Number(e.target.value) })}
                  className={`${inpCls} w-full font-mono`}
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-500 font-bold">
                  {isMy ? 'D အဆ' : 'D-Rate'}
                </label>
                <input
                  type="number"
                  value={quickAddParty.dRate}
                  onChange={(e) => setQuickAddParty({ ...quickAddParty, dRate: Number(e.target.value) })}
                  className={`${inpCls} w-full font-mono`}
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-500 font-bold">
                  {isMy ? 'T အဆ' : 'T-Rate'}
                </label>
                <input
                  type="number"
                  value={quickAddParty.tRate}
                  onChange={(e) => setQuickAddParty({ ...quickAddParty, tRate: Number(e.target.value) })}
                  className={`${inpCls} w-full font-mono`}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setQuickAddParty(null)} className={btnSubtle}>
                {isMy ? 'မလုပ်ပါ' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!quickAddParty.no.trim()) {
                    notify(isMy ? 'ကုဒ် / နံပါတ် ထည့်သွင်းရန် လိုအပ်ပါသည်။' : 'Code / No is required.', 'error');
                    return;
                  }
                  if (quickAddParty.kind === 'fighter') {
                    const saved = upsertFighter({
                      fighterNo: quickAddParty.no,
                      fighterName: quickAddParty.name || quickAddParty.no,
                      commission: quickAddParty.com,
                      dRate: quickAddParty.dRate,
                      tRate: quickAddParty.tRate,
                    });
                    setFighterNo(saved.fighterNo);
                    setFCom(saved.commission);
                    setFDRate(saved.dRate);
                    setFTRate(saved.tRate);
                    window.setTimeout(() => focusSalesNo(), 40);
                  } else {
                    const saved = upsertOwner({
                      ownerNo: quickAddParty.no,
                      ownerName: quickAddParty.name || quickAddParty.no,
                      commission: quickAddParty.com,
                      dRate: quickAddParty.dRate,
                      tRate: quickAddParty.tRate,
                    });
                    setOwnerNo(saved.ownerNo);
                    setOCom(saved.commission);
                    setODRate(saved.dRate);
                    setOTRate(saved.tRate);
                    window.setTimeout(() => focusCarryNo(), 40);
                  }
                  playClick();
                  notify(
                    isMy ? `"${quickAddParty.no}" သိမ်းဆည်းပြီးပါပြီ။` : `Saved ${quickAddParty.no}`,
                    'success',
                  );
                  setQuickAddParty(null);
                }}
                className={`btn btn-sm h-8 min-h-0 px-4 text-xs font-extrabold ${
                  quickAddParty.kind === 'fighter' ? 'btn-amber' : 'btn-teal'
                }`}
              >
                {isMy ? 'သိမ်းဆည်းမည်' : 'Save Party'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
