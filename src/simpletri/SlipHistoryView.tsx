import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  Check,
  Copy,
  Edit3,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useLang } from '../i18n';
import { computeCarrySettlement, computeSalesSettlement } from '../engine/analytics';
import {
  formatCurrentTotalCopy,
  formatGroupCopy,
  formatMessageCopy,
  formatNumber,
  formatTotalCopy,
  normalizeBurmeseDigits3D,
  xInput,
} from '../engine/parser';
import type { BetCodeRecord, CarryCodeRecord, StagedLine } from '../engine/types';
import { copyTextSafe } from '../lib/clipboard';
import { useSimpleTri } from './SimpleTriContext';

type UnifiedRow = {
  sno: number;
  gameDate: string;
  betDay: string;
  betDateTime: string;
  partyNo: string;
  code3D: string;
  amount: string;
  commission: number;
  dRate: number;
  tRate: number;
  codeNo: string;
  rowTotal: number;
  groupId: number;
  edited: 0 | 1;
};

export default function SlipHistoryView({ mode }: { mode: 'bet' | 'carry' }) {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const {
    db,
    activeLuckyNo,
    editBetCodeRow,
    editCarryCodeRow,
    deleteBetRows,
    deleteCarryRows,
    sendLinesToCarryStaging,
    triggerPrint,
    notify,
    theme,
  } = useSimpleTri();

  const isDark = theme === 'dark';
  const [selectedDate, setSelectedDate] = useState(db.calc.gameDate);
  const [partyQuery, setPartyQuery] = useState('');
  const [selectedParty, setSelectedParty] = useState<string>('');
  const [selectedRowSno, setSelectedRowSno] = useState<number | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [checkedSnos, setCheckedSnos] = useState<Set<number>>(new Set());

  useEffect(() => {
    setSelectedDate(db.calc.gameDate);
  }, [db.calc.gameDate]);

  // Inline Edit Box (GroupBox1)
  const [editingSno, setEditingSno] = useState<number | null>(null);
  const [txtNoEdit, setTxtNoEdit] = useState('');
  const [txtAmtEdit, setTxtAmtEdit] = useState('');

  // Confirm delete modal
  const [confirmDelete, setConfirmDelete] = useState<{
    scope: 'row' | 'group' | 'party';
    label: string;
  } | null>(null);

  const allRows: UnifiedRow[] = useMemo(() => {
    if (mode === 'bet') {
      return db.betCodes
        .filter((r: BetCodeRecord) => r.gameDate === selectedDate)
        .map((r) => ({ ...r, partyNo: r.customerNo }));
    }
    return db.carryCodes
      .filter((r: CarryCodeRecord) => r.gameDate === selectedDate)
      .map((r) => ({ ...r, partyNo: r.ownerNo }));
  }, [db.betCodes, db.carryCodes, mode, selectedDate]);

  // Left Master List
  const partySummaries = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of allRows) {
      map.set(r.partyNo, (map.get(r.partyNo) || 0) + r.rowTotal);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([partyNo, total]) => ({ partyNo, total }));
  }, [allRows]);

  const filteredParties = useMemo(() => {
    const q = partyQuery.trim().toLowerCase();
    if (!q) return partySummaries;
    return partySummaries.filter((p) => p.partyNo.toLowerCase().includes(q));
  }, [partySummaries, partyQuery]);

  const effectiveParty =
    selectedParty && filteredParties.some((p) => p.partyNo === selectedParty)
      ? selectedParty
      : filteredParties[0]?.partyNo || '';

  const partyRows = useMemo(
    () => allRows.filter((r) => r.partyNo === effectiveParty).sort((a, b) => a.groupId - b.groupId || a.sno - b.sno),
    [allRows, effectiveParty],
  );

  // Grouped by GroupID
  const groups = useMemo(() => {
    const map = new Map<number, UnifiedRow[]>();
    for (const r of partyRows) {
      const list = map.get(r.groupId) || [];
      list.push(r);
      map.set(r.groupId, list);
    }
    return Array.from(map.entries()).map(([groupId, rows]) => ({
      groupId,
      betDateTime: rows[0]?.betDateTime || '',
      rows,
      subtotal: rows.reduce((s, x) => s + x.rowTotal, 0),
    }));
  }, [partyRows]);

  const partyGrandTotal = useMemo(
    () => partyRows.reduce((s, r) => s + r.rowTotal, 0),
    [partyRows],
  );

  const startInlineEdit = (row: UnifiedRow) => {
    setEditingSno(row.sno);
    setTxtNoEdit(row.codeNo);
    setTxtAmtEdit(row.amount);
  };

  const handleSaveInlineEdit = () => {
    if (editingSno === null) return;
    const ok =
      mode === 'bet'
        ? editBetCodeRow(editingSno, txtNoEdit, txtAmtEdit)
        : editCarryCodeRow(editingSno, txtNoEdit, txtAmtEdit);
    if (!ok) {
      notify(
        isMy ? 'ဂဏန်းပုံစံ သို့မဟုတ် ငွေပမာဏ မမှန်ပါ။' : 'Invalid 3D pattern or amount in inline editor.',
        'error',
      );
      return;
    }
    setEditingSno(null);
    notify(
      isMy ? 'စာကြောင်း ပြင်ဆင်ပြီး လယ်ဂျာ ပြန်တွက်ချက်ပြီးပါပြီ။' : 'Row updated (Edited = 1) and ledger recalculated.',
      'success',
    );
  };

  const copyText = (text: string, label: string) => {
    void copyTextSafe(text).then((ok) => {
      if (ok) {
        notify(isMy ? `${label} ကို Copy ကူးပြီးပါပြီ။` : `${label} copied to clipboard.`, 'success');
      } else {
        notify(isMy ? `${label} Copy ကူး၍မရပါ။` : `Could not copy ${label}.`, 'warning');
      }
    });
  };

  const getTargetRowsForCopy = (): UnifiedRow[] => {
    if (checkedSnos.size > 0) return partyRows.filter((r) => checkedSnos.has(r.sno));
    if (selectedGroupId !== null) return partyRows.filter((r) => r.groupId === selectedGroupId);
    return partyRows;
  };

  const handleCopyToCarry = () => {
    const src = getTargetRowsForCopy();
    if (src.length === 0) {
      notify(
        isMy ? 'ကာစာရင်းသို့ ပို့ရန် စာကြောင်း မရွေးရသေးပါ။' : 'No rows selected to copy into Carry.',
        'warning',
      );
      return;
    }
    const staged: StagedLine[] = [];
    for (const r of src) {
      const parsed = xInput(r.codeNo, r.amount);
      if (parsed) {
        staged.push({
          tempId: `c2c-${r.sno}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          rawCodeNo: parsed.rawCodeNo,
          displayCode: parsed.displayCode,
          amountExpr: parsed.rawAmountExpr,
          rowTotal: parsed.rowTotal,
          items: parsed.items,
          ruleTag: parsed.ruleTag,
        });
      }
    }
    sendLinesToCarryStaging(staged);
  };

  const handleCurrentTotalCopy = () => {
    if (!effectiveParty) return;
    const luckyForDate = db.luckyNos.find((l) => l.gameDate === selectedDate)?.no3D || activeLuckyNo || '';
    const rows =
      mode === 'bet'
        ? computeSalesSettlement({
            bets: db.bets,
            fighters: db.fighters,
            gameDate: selectedDate,
            luckyNo: luckyForDate || null,
          })
        : computeCarrySettlement({
            carries: db.carries,
            owners: db.owners,
            gameDate: selectedDate,
            luckyNo: luckyForDate || null,
          });
    const partyRow = rows.find((r) => r.partyNo === effectiveParty);
    const txt = formatCurrentTotalCopy({
      partyNo: effectiveParty,
      totalAmount: partyRow?.amount ?? partyGrandTotal,
      luckyNo: luckyForDate,
      dAmt: partyRow?.winAmt ?? 0,
      tAmt: partyRow?.bonusAmt ?? 0,
      netAmount: partyRow?.netAmount ?? partyGrandTotal,
      kind: mode,
    });
    copyText(txt, isMy ? 'လက်ရှိ စာရင်းချုပ်' : 'Current Total');
  };

  const executeDelete = () => {
    if (!confirmDelete) return;
    const fn = mode === 'bet' ? deleteBetRows : deleteCarryRows;
    if (confirmDelete.scope === 'row' && selectedRowSno !== null) {
      fn('row', { sno: selectedRowSno, gameDate: selectedDate });
      setSelectedRowSno(null);
    } else if (confirmDelete.scope === 'group' && selectedGroupId !== null) {
      fn('group', { groupId: selectedGroupId, gameDate: selectedDate });
      setSelectedGroupId(null);
    } else if (confirmDelete.scope === 'party' && effectiveParty) {
      fn('party', { partyNo: effectiveParty, gameDate: selectedDate });
      setSelectedParty('');
    }
    notify(isMy ? `${confirmDelete.label} ကို ဖျက်ပြီးပါပြီ။` : `Deleted ${confirmDelete.label}.`, 'warning');
    setConfirmDelete(null);
  };

  const cardCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100'
    : 'card border-slate-300 bg-white text-slate-900';
  const inpCls = isDark
    ? 'rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none'
    : 'input h-8 px-2.5 py-0 text-xs font-bold text-slate-900';
  const btnCls = isDark
    ? 'inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap'
    : 'btn btn-outline btn-sm h-8 min-h-0 gap-1 px-2.5 text-xs font-bold whitespace-nowrap';
  const borderMuted = isDark ? 'border-slate-800' : 'border-slate-200';
  const divideMuted = isDark ? 'divide-slate-800/50' : 'divide-slate-100';

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 p-3 ${cardCls}`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-sm font-extrabold">
            {mode === 'bet'
              ? isMy
                ? 'အရောင်းစာရင်း မှတ်တမ်း (Fighter များ)'
                : 'Bet History (Fighters)'
              : isMy
                ? 'ကာစာရင်း မှတ်တမ်း (Owner များ)'
                : 'Carry History (Owners)'}
          </h2>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className={`${inpCls} font-mono`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!effectiveParty}
            onClick={() => {
              const target = getTargetRowsForCopy();
              const plain = target.map((r) => `${r.code3D}=${r.amount}`).join('\n');
              copyText(plain, isMy ? 'စာကြောင်းများ' : 'Raw Lines');
            }}
            className={`${btnCls} disabled:opacity-40`}
          >
            <Copy className="h-3.5 w-3.5" />
            {isMy ? 'ကူးမည်' : 'Copy'}
          </button>
          <button
            type="button"
            disabled={!effectiveParty}
            onClick={() => {
              const target = getTargetRowsForCopy();
              copyText(
                formatMessageCopy(
                  target.map((r) => ({ displayCode: r.code3D, amountExpr: r.amount, rowTotal: r.rowTotal })),
                  mode,
                ),
                isMy ? 'မက်ဆေ့ခ်ျ' : 'Message Copy',
              );
            }}
            className={`${btnCls} disabled:opacity-40`}
          >
            {isMy ? 'မက်ဆေ့ခ်ျ ကူး' : 'Message Copy'}
          </button>
          <button
            type="button"
            disabled={!effectiveParty || groups.length === 0}
            onClick={() => {
              const g = groups.find((x) => x.groupId === selectedGroupId) || groups[groups.length - 1];
              if (!g) return;
              copyText(
                formatGroupCopy(
                  g.groupId,
                  g.betDateTime,
                  g.rows.map((r) => ({ displayCode: r.code3D, amountExpr: r.amount, rowTotal: r.rowTotal })),
                  mode,
                ),
                isMy ? `အုပ်စု #${g.groupId}` : `Group #${g.groupId}`,
              );
            }}
            className={`${btnCls} disabled:opacity-40`}
          >
            {isMy ? 'အုပ်စု ကူး' : 'Group Copy'}
          </button>
          <button
            type="button"
            disabled={!effectiveParty}
            onClick={() =>
              copyText(formatTotalCopy(effectiveParty, partyGrandTotal), isMy ? 'စုစုပေါင်း' : 'Total Copy')
            }
            className={`${btnCls} disabled:opacity-40`}
          >
            {isMy ? 'စုစုပေါင်း ကူး' : 'Total Copy'}
          </button>
          <button
            type="button"
            disabled={!effectiveParty}
            onClick={handleCurrentTotalCopy}
            className={`${btnCls} disabled:opacity-40`}
          >
            {isMy ? 'လက်ရှိ စာရင်းချုပ်' : 'Current Total'}
          </button>
          {mode === 'bet' && (
            <button
              type="button"
              disabled={!effectiveParty}
              onClick={handleCopyToCarry}
              className="btn btn-teal btn-sm h-8 min-h-0 gap-1 px-2.5 text-xs font-bold disabled:opacity-40 whitespace-nowrap"
            >
              <ArrowRightCircle className="h-3.5 w-3.5" />
              {isMy ? 'ကာစာရင်းသို့ ပို့မည်' : 'Copy to Carry'}
            </button>
          )}
          <button
            type="button"
            disabled={!effectiveParty}
            onClick={() =>
              triggerPrint({
                type: mode === 'bet' ? 'betCode' : 'carryCode',
                gameDate: selectedDate,
                partyNo: effectiveParty,
              })
            }
            className={`${btnCls} disabled:opacity-40`}
          >
            <Printer className="h-3.5 w-3.5" />
            {isMy ? 'ပရင့်' : 'Print'}
          </button>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Left Master List */}
        <section className={`lg:col-span-4 flex flex-col overflow-hidden ${cardCls}`}>
          <div className={`space-y-2 border-b px-3 py-2 ${borderMuted}`}>
            <div className="text-xs font-extrabold uppercase tracking-wide">
              {mode === 'bet'
                ? isMy
                  ? 'Fighter များ'
                  : 'Fighters'
                : isMy
                  ? 'Owner များ'
                  : 'Owners'}{' '}
              · {filteredParties.length}
              {partyQuery.trim() ? ` / ${partySummaries.length}` : ''}
            </div>
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={partyQuery}
                onChange={(e) => setPartyQuery(e.target.value)}
                placeholder={
                  mode === 'bet'
                    ? isMy
                      ? 'Fighter ရှာရန်...'
                      : 'Search fighter...'
                    : isMy
                      ? 'Owner ရှာရန်...'
                      : 'Search owner...'
                }
                data-testid="history-party-search"
                className={`${inpCls} w-full pl-8 pr-7`}
              />
              {partyQuery && (
                <button
                  type="button"
                  onClick={() => setPartyQuery('')}
                  aria-label="Clear filter"
                  className="absolute right-2 text-slate-400 hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          <div className="max-h-[540px] flex-1 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead
                className={
                  isDark
                    ? 'sticky top-0 bg-slate-900 text-slate-400'
                    : 'sticky top-0 bg-slate-50 text-slate-700 border-b border-slate-200'
                }
              >
                <tr>
                  <th className="py-2 px-2 text-left w-8">#</th>
                  <th className="py-2 px-2 text-left">{mode === 'bet' ? 'Fighter' : 'Owner'}</th>
                  <th className="py-2 px-2 text-right">{isMy ? 'စုစုပေါင်းငွေ' : 'Total Amount'}</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono tabular-nums ${divideMuted}`}>
                {filteredParties.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-10 text-center font-sans text-slate-500">
                      {partyQuery.trim()
                        ? isMy
                          ? `"${partyQuery}" နှင့် ကိုက်ညီသော အမည်မရှိပါ။`
                          : `No parties match "${partyQuery}".`
                        : isMy
                          ? `${selectedDate} အတွက် စာရင်းမရှိသေးပါ။`
                          : `No slips recorded for ${selectedDate}.`}
                    </td>
                  </tr>
                ) : (
                  filteredParties.map((p, idx) => (
                    <tr
                      key={p.partyNo}
                      onClick={() => {
                        setSelectedParty(p.partyNo);
                        setSelectedGroupId(null);
                        setSelectedRowSno(null);
                        setCheckedSnos(new Set());
                        setEditingSno(null);
                      }}
                      className={`cursor-pointer ${
                        p.partyNo === effectiveParty
                          ? isDark
                            ? 'bg-amber-600/25 font-bold'
                            : 'bg-amber-50 font-bold'
                          : isDark
                            ? 'hover:bg-slate-800/60'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-2 text-slate-500">{idx + 1}</td>
                      <td className="py-2 px-2 font-sans font-bold">{p.partyNo}</td>
                      <td className={`py-2 px-2 text-right font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {formatNumber(p.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className={`flex items-center justify-between border-t px-3 py-2 text-xs font-mono ${borderMuted}`}>
            <span className="font-sans font-bold text-slate-500">
              {isMy ? 'အားလုံး စုစုပေါင်း' : 'All Parties Sum'}
            </span>
            <strong className="text-sm tabular-nums">
              {formatNumber(partySummaries.reduce((s, p) => s + p.total, 0))}
            </strong>
          </div>
        </section>

        {/* Right Detail Grid */}
        <section className={`lg:col-span-8 flex flex-col overflow-hidden ${cardCls}`}>
          <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${borderMuted}`}>
            <div className="text-xs font-extrabold">
              {effectiveParty ? (
                <>
                  {isMy ? (
                    <>
                      <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>{effectiveParty}</span> ၏ စာရင်းများ · စုစုပေါင်း:{' '}
                      <span className={`font-mono tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {formatNumber(partyGrandTotal)}
                      </span>
                      <span className="ml-2 font-normal text-slate-500">(ပြင်ရန် စာကြောင်းကို နှစ်ချက်နှိပ်ပါ)</span>
                    </>
                  ) : (
                    <>
                      Slips for <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>{effectiveParty}</span> · Total:{' '}
                      <span className={`font-mono tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {formatNumber(partyGrandTotal)}
                      </span>
                      <span className="ml-2 font-normal text-slate-500">(Double-click any row to edit)</span>
                    </>
                  )}
                </>
              ) : isMy ? (
                'ဘယ်ဘက်မှ အမည်တစ်ခု ရွေးချယ်ပါ'
              ) : (
                'Select a party on the left'
              )}
            </div>

            {effectiveParty && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={selectedRowSno === null}
                  onClick={() =>
                    setConfirmDelete({
                      scope: 'row',
                      label: isMy ? `စာကြောင်း #${selectedRowSno}` : `Row #${selectedRowSno}`,
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold disabled:opacity-40 ${
                    isDark
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                      : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  }`}
                >
                  <Trash2 className="h-3 w-3" /> {isMy ? 'လိုင်းဖျက်' : 'Del Row'}
                </button>
                <button
                  type="button"
                  disabled={selectedGroupId === null}
                  onClick={() =>
                    setConfirmDelete({
                      scope: 'group',
                      label: isMy ? `အုပ်စု #${selectedGroupId}` : `Group #${selectedGroupId}`,
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold disabled:opacity-40 ${
                    isDark
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                      : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  }`}
                >
                  <Trash2 className="h-3 w-3" /> {isMy ? 'အုပ်စုဖျက်' : 'Del Group'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDelete({
                      scope: 'party',
                      label: isMy ? `${effectiveParty} ၏ စာရင်းအားလုံး` : `All slips for ${effectiveParty}`,
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold ${
                    isDark
                      ? 'border-rose-500/40 bg-rose-600/25 text-rose-200 hover:bg-rose-600/40'
                      : 'border-rose-400 bg-rose-100 text-rose-800 hover:bg-rose-200'
                  }`}
                >
                  <Trash2 className="h-3 w-3" /> {isMy ? 'လူဖျက်' : 'Del Party'}
                </button>
              </div>
            )}
          </div>

          {/* Inline Edit Box */}
          {editingSno !== null && (
            <div className="flex flex-wrap items-center gap-2 border-b border-pink-500/40 bg-pink-500/10 px-3 py-2.5 text-xs">
              <Edit3 className="h-4 w-4 text-pink-500 shrink-0" />
              <span className={`font-bold ${isDark ? 'text-pink-200' : 'text-pink-800'}`}>
                {isMy ? `စာကြောင်း #${editingSno} ပြင်ဆင်နေသည်:` : `Editing Row #${editingSno}:`}
              </span>
              <input
                value={txtNoEdit}
                onChange={(e) => setTxtNoEdit(normalizeBurmeseDigits3D(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveInlineEdit()}
                placeholder={isMy ? 'ဂဏန်း (ဥပမာ 123+)' : 'No (e.g. 123+)'}
                data-testid="history-edit-no"
                className={`${inpCls} w-36 font-mono font-bold`}
              />
              <input
                value={txtAmtEdit}
                onChange={(e) => setTxtAmtEdit(normalizeBurmeseDigits3D(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveInlineEdit()}
                placeholder={isMy ? 'ငွေပမာဏ' : 'Amount'}
                data-testid="history-edit-amt"
                className={`${inpCls} w-28 font-mono font-bold text-right`}
              />
              <button
                type="button"
                onClick={handleSaveInlineEdit}
                data-testid="history-edit-save"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" /> {isMy ? 'သိမ်းမည်' : 'Edit Save'}
              </button>
              <button
                type="button"
                onClick={() => setEditingSno(null)}
                className={btnCls}
              >
                <X className="h-3.5 w-3.5" /> {isMy ? 'မပြင်ပါ' : 'Edit Cancel'}
              </button>
            </div>
          )}

          {/* Grouped Rows Grid */}
          <div className="max-h-[480px] flex-1 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className={isDark ? 'sticky top-0 bg-slate-900 text-slate-400' : 'sticky top-0 bg-slate-100 text-slate-600'}>
                <tr>
                  <th className="py-2 px-2 w-8 text-center">{isMy ? 'ရွေး' : 'Sel'}</th>
                  <th className="py-2 px-2 text-left">{isMy ? 'ဂဏန်း' : 'Code 3D'}</th>
                  <th className="py-2 px-2 text-left">{isMy ? 'ရိုက်ထည့်ပုံ' : 'Raw Input'}</th>
                  <th className="py-2 px-2 text-right">{isMy ? 'ထိုးငွေ' : 'Amount'}</th>
                  <th className="py-2 px-2 text-right">{isMy ? 'စုစုပေါင်း' : 'Row Total'}</th>
                  <th className="py-2 px-2 text-center w-20">{isMy ? 'အခြေအနေ' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 font-mono tabular-nums">
                {groups.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center font-sans text-slate-500">
                      {isMy ? 'ပြသရန် စာရင်းအသေးစိတ် မရှိပါ။' : 'No slip details to display.'}
                    </td>
                  </tr>
                ) : (
                  groups.map((grp) => (
                    <React.Fragment key={grp.groupId}>
                      <tr
                        onClick={() => setSelectedGroupId(grp.groupId)}
                        className={`cursor-pointer ${
                          selectedGroupId === grp.groupId
                            ? 'bg-amber-600/25'
                            : isDark
                              ? 'bg-slate-900/90'
                              : 'bg-slate-100'
                        }`}
                      >
                        <td
                          colSpan={4}
                          className={`py-1.5 px-2.5 font-sans text-xs font-extrabold ${
                            isDark ? 'text-amber-300' : 'text-amber-800'
                          }`}
                        >
                          {isMy ? `အုပ်စု အမှတ် (${grp.groupId})` : `Group No.(${grp.groupId})`} · {grp.betDateTime}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-extrabold ${
                            isDark ? 'text-emerald-400' : 'text-emerald-700'
                          }`}
                        >
                          {formatNumber(grp.subtotal)}
                        </td>
                        <td className="py-1.5 px-2 text-center font-sans text-[11px] text-slate-500">
                          {grp.rows.length} {isMy ? 'ကြောင်း' : 'lines'}
                        </td>
                      </tr>
                      {grp.rows.map((row) => {
                        const isEdited = row.edited === 1;
                        const isSelected = selectedRowSno === row.sno;
                        return (
                          <tr
                            key={row.sno}
                            onClick={() => {
                              setSelectedRowSno(row.sno);
                              setSelectedGroupId(row.groupId);
                            }}
                            onDoubleClick={() => startInlineEdit(row)}
                            className={`cursor-pointer ${
                              isEdited
                                ? isDark
                                  ? 'bg-pink-500/20 text-pink-100 hover:bg-pink-500/30'
                                  : 'bg-pink-100 text-pink-950 hover:bg-pink-200'
                                : isSelected
                                  ? 'bg-amber-600/15'
                                  : isDark
                                    ? 'hover:bg-slate-800/50'
                                    : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-1.5 px-2 text-center">
                              <input
                                type="checkbox"
                                checked={checkedSnos.has(row.sno)}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  setCheckedSnos((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(row.sno)) next.delete(row.sno);
                                    else next.add(row.sno);
                                    return next;
                                  });
                                }}
                              />
                            </td>
                            <td className="py-1.5 px-2 font-bold">{row.code3D}</td>
                            <td className="py-1.5 px-2 text-slate-400">{row.codeNo}</td>
                            <td className="py-1.5 px-2 text-right">{row.amount}</td>
                            <td className="py-1.5 px-2 text-right font-bold">{formatNumber(row.rowTotal)}</td>
                            <td className="py-1.5 px-2 text-center font-sans text-[11px]">
                              {isEdited ? (
                                <span className={`font-bold ${isDark ? 'text-pink-400' : 'text-pink-700'}`}>
                                  {isMy ? 'ပြင်ပြီး' : 'Edited'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    startInlineEdit(row);
                                  }}
                                  className="text-slate-400 hover:text-amber-600 font-semibold"
                                >
                                  {isMy ? 'ပြင်' : 'Edit'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Confirmation Delete Dialog */}
      {confirmDelete && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className={`w-full max-w-sm rounded-2xl border p-5 space-y-4 ${cardCls} border-rose-500/60`}>
            <h3 className={`text-base font-extrabold ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
              {isMy ? 'ဖျက်ပစ်ရန် အတည်ပြုပါ' : 'Confirm Deletion'}
            </h3>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {isMy ? (
                <>
                  <strong>{confirmDelete.label}</strong> နှင့် ဆက်စပ်နေသော 3D လယ်ဂျာ စာရင်းအားလုံးကို အပြီးအပိုင် ဖျက်ပစ်မလား?
                </>
              ) : (
                <>
                  Permanently delete <strong>{confirmDelete.label}</strong> and cascade-remove all expanded 3D ledger entries?
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className={btnCls}>
                {isMy ? 'မဖျက်ပါ' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={executeDelete}
                className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-rose-500"
              >
                {isMy ? 'ဖျက်မည်' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
