import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Printer, Search, ShieldBan, X } from 'lucide-react';
import { useLang } from '../i18n';
import { computeCashLedgerSplit } from '../engine/analytics';
import { formatNumber, normalizeBurmeseDigits3D } from '../engine/parser';
import { useSimpleTri } from './SimpleTriContext';

type LedgerMode = 'main' | 'cash1' | 'cash2' | 'balance';
type RiskFilter = 'all' | 'over' | 'hot' | 'full' | 'active';

export default function LedgerViews() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const { db, board, hotSet, fullSet, triggerPrint, theme } = useSimpleTri();
  const isDark = theme === 'dark';

  const [mode, setMode] = useState<LedgerMode>('main');
  const [cashThreshold, setCashThreshold] = useState<number>(Math.max(1000, Math.round(db.calc.limit / 2)));
  const [findNo, setFindNo] = useState('');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');

  const cellRefs = useRef<Record<string, HTMLTableCellElement | null>>({});

  const cashSplit = useMemo(
    () => computeCashLedgerSplit(board.netHeld, cashThreshold),
    [board.netHeld, cashThreshold],
  );

  const activeValues: Float64Array = useMemo(() => {
    switch (mode) {
      case 'cash1':
        return cashSplit.cash1;
      case 'cash2':
        return cashSplit.cash2;
      case 'balance':
        return cashSplit.balance;
      default:
        return board.netHeld;
    }
  }, [mode, board.netHeld, cashSplit]);

  const colSums = useMemo(() => {
    const sums = new Float64Array(10);
    for (let c = 0; c < 10; c++) {
      let s = 0;
      for (let r = 0; r < 100; r++) {
        s += activeValues[c * 100 + r];
      }
      sums[c] = s;
    }
    return sums;
  }, [activeValues]);

  const grandTotal = useMemo(() => {
    let total = 0;
    for (let i = 0; i < 10; i++) total += colSums[i];
    return total;
  }, [colSums]);

  // Risk summary counts & filtered rows for instant 1,000-number scanning
  const riskMeta = useMemo(() => {
    let overCount = 0;
    let activeCount = 0;
    const filtered: {
      code: string;
      sales: number;
      carry: number;
      net: number;
      shown: number;
      overAmt: number;
      isHot: boolean;
      isFull: boolean;
    }[] = [];

    for (let idx = 0; idx < 1000; idx++) {
      const code = String(idx).padStart(3, '0');
      const sales = board.betTotals[idx];
      const carry = board.carryTotals[idx];
      const net = board.netHeld[idx];
      const shown = activeValues[idx];
      const isOver = net > db.calc.limit;
      const isHot = hotSet.has(code);
      const isFull = fullSet.has(code);
      if (isOver) overCount += 1;
      if (shown !== 0) activeCount += 1;

      if (riskFilter === 'all') continue;
      const match =
        (riskFilter === 'over' && isOver) ||
        (riskFilter === 'hot' && isHot) ||
        (riskFilter === 'full' && isFull) ||
        (riskFilter === 'active' && shown !== 0);

      if (match) {
        filtered.push({
          code,
          sales,
          carry,
          net,
          shown,
          overAmt: Math.max(0, net - db.calc.limit),
          isHot,
          isFull,
        });
      }
    }

    filtered.sort((a, b) => b.shown - a.shown || a.code.localeCompare(b.code));
    return { overCount, activeCount, filtered };
  }, [board.betTotals, board.carryTotals, board.netHeld, activeValues, db.calc.limit, hotSet, fullSet, riskFilter]);

  const cleanFindNo = useMemo(
    () => normalizeBurmeseDigits3D(findNo).replace(/\D/g, '').slice(0, 3),
    [findNo],
  );

  const foundEntry = useMemo(() => {
    if (cleanFindNo.length !== 3) return null;
    const idx = parseInt(cleanFindNo, 10);
    const sales = board.betTotals[idx];
    const carry = board.carryTotals[idx];
    const net = board.netHeld[idx];
    const shown = activeValues[idx];
    const overAmt = Math.max(0, net - db.calc.limit);
    return {
      code: cleanFindNo,
      sales,
      carry,
      net,
      shown,
      overAmt,
      isHot: hotSet.has(cleanFindNo),
      isFull: fullSet.has(cleanFindNo),
    };
  }, [cleanFindNo, board.betTotals, board.carryTotals, board.netHeld, activeValues, db.calc.limit, hotSet, fullSet]);

  useEffect(() => {
    if (cleanFindNo.length === 3 && riskFilter === 'all') {
      const el = cellRefs.current[cleanFindNo];
      el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    }
  }, [cleanFindNo, riskFilter]);

  const titleMap: Record<LedgerMode, string> = isMy
    ? {
        main: 'ပင်မ လယ်ဂျာ (အသားတင် 000–999)',
        cash1: `ကက်ရှ် ၁ လယ်ဂျာ (${formatNumber(cashThreshold)} အထိ)`,
        cash2: `ကက်ရှ် ၂ လယ်ဂျာ (${formatNumber(cashThreshold)} ထက်ကျော်)`,
        balance: 'လက်ကျန် လယ်ဂျာ',
      }
    : {
        main: 'Main Ledger (Net Held 000–999)',
        cash1: `Cash 1 Ledger (Up to ${formatNumber(cashThreshold)})`,
        cash2: `Cash 2 Ledger (Excess > ${formatNumber(cashThreshold)})`,
        balance: 'Cash Balance Ledger',
      };

  const cardCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100'
    : 'rounded-xl border border-slate-300 bg-white text-slate-900 shadow-xs';
  const inpCls = isDark
    ? 'rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white font-mono font-bold focus:border-amber-400 focus:outline-none'
    : 'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 font-mono font-bold focus:border-amber-500 focus:outline-none';

  return (
    <div className="space-y-3">
      {/* Ledger Controls Header */}
      <div className={`space-y-2.5 p-3 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'main', label: isMy ? 'ပင်မ လယ်ဂျာ (000–999)' : 'Main Ledger (000–999)' },
                {
                  id: 'cash1',
                  label: isMy ? `ကက်ရှ် ၁ (${formatNumber(cashSplit.totalCash1)})` : `Cash 1 (${formatNumber(cashSplit.totalCash1)})`,
                },
                {
                  id: 'cash2',
                  label: isMy ? `ကက်ရှ် ၂ (${formatNumber(cashSplit.totalCash2)})` : `Cash 2 (${formatNumber(cashSplit.totalCash2)})`,
                },
                {
                  id: 'balance',
                  label: isMy
                    ? `လက်ကျန် (${formatNumber(cashSplit.totalBalance)})`
                    : `Balance (${formatNumber(cashSplit.totalBalance)})`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMode(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  mode === t.id
                    ? 'bg-amber-600 text-white shadow-xs'
                    : isDark
                      ? 'border border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                      : 'border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs">
              <label
                htmlFor="simpletri-cash-threshold"
                className={`font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}
              >
                {isMy ? 'ကက်ရှ် သတ်မှတ်ငွေ:' : 'Cash Threshold:'}
              </label>
              <input
                id="simpletri-cash-threshold"
                type="number"
                min={0}
                value={cashThreshold}
                onChange={(e) => setCashThreshold(Math.max(0, Number(e.target.value)))}
                className={`${inpCls} w-28 text-right`}
              />
            </div>

            <div className="font-mono text-xs tabular-nums">
              <span className={`mr-1 font-sans font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {isMy ? 'စာရွက် စုစုပေါင်း:' : 'Sheet Sum:'}
              </span>
              <strong className={`text-sm font-black ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                {formatNumber(grandTotal)}
              </strong>
            </div>

            <button
              type="button"
              onClick={() =>
                triggerPrint({
                  type: 'tmpLReport',
                  title: titleMap[mode],
                  values: activeValues,
                  limit: mode === 'main' ? db.calc.limit : cashThreshold,
                  gameDate: db.calc.gameDate,
                })
              }
              className="btn btn-amber btn-sm h-8 min-h-0 gap-1.5 px-3 text-xs font-extrabold"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>
                {mode === 'main'
                  ? isMy
                    ? 'လယ်ဂျာ ပရင့်ထုတ်မည်'
                    : 'Print Ledger'
                  : mode === 'cash1'
                    ? isMy
                      ? 'ကက်ရှ် ၁ ပရင့်'
                      : 'Cash 1 - Print'
                    : mode === 'cash2'
                      ? isMy
                        ? 'ကက်ရှ် ၂ ပရင့်'
                        : 'Cash 2 Print'
                      : isMy
                        ? 'လက်ကျန် ပရင့်'
                        : 'Balance Print'}
              </span>
            </button>
          </div>
        </div>

        {/* Quick 3D Number Finder + Risk Filter Strip */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={findNo}
                onChange={(e) => setFindNo(normalizeBurmeseDigits3D(e.target.value).replace(/\D/g, '').slice(0, 3))}
                placeholder={isMy ? '3D ဂဏန်းရှာ (000–999)' : 'Find 3D # (000–999)'}
                data-testid="ledger-find-input"
                aria-label="Find 3D Number"
                className={`${inpCls} w-44 pl-8 pr-7`}
              />
              {findNo && (
                <button
                  type="button"
                  onClick={() => setFindNo('')}
                  aria-label="Clear search"
                  className="absolute right-2 text-slate-400 hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {foundEntry && (
              <div
                data-testid="ledger-found-summary"
                className={`flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-mono tabular-nums ${
                  foundEntry.overAmt > 0
                    ? isDark
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                      : 'border-rose-300 bg-rose-50 text-rose-900'
                    : isDark
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                      : 'border-amber-300 bg-amber-50 text-amber-950'
                }`}
              >
                <strong className="font-black">#{foundEntry.code}</strong>
                <span>
                  {isMy ? 'ရောင်း:' : 'Sales:'} <strong>{formatNumber(foundEntry.sales)}</strong>
                </span>
                <span>
                  {isMy ? 'ကာ:' : 'Carry:'} <strong>{formatNumber(foundEntry.carry)}</strong>
                </span>
                <span>
                  {isMy ? 'အသားတင်:' : 'Net:'} <strong>{formatNumber(foundEntry.net)}</strong>
                </span>
                {foundEntry.overAmt > 0 && (
                  <span className={isDark ? 'font-extrabold text-rose-300' : 'font-extrabold text-rose-700'}>
                    {isMy ? 'ကျော်:' : 'Over:'} +{formatNumber(foundEntry.overAmt)}
                  </span>
                )}
                {foundEntry.isHot && (
                  <span className="inline-flex items-center gap-0.5 font-sans font-bold text-amber-500">
                    <Flame className="h-3 w-3" /> {isMy ? 'ဟော့' : 'HOT'}
                  </span>
                )}
                {foundEntry.isFull && (
                  <span className="inline-flex items-center gap-0.5 font-sans font-bold text-rose-500">
                    <ShieldBan className="h-3 w-3" /> {isMy ? 'ပိတ်' : 'FULL'}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: isMy ? 'အားလုံး (1,000)' : 'All (1,000)' },
                { id: 'over', label: isMy ? `ကျော်ဂဏန်း (${riskMeta.overCount})` : `Over-Limit (${riskMeta.overCount})` },
                { id: 'active', label: isMy ? `ငွေရှိ (${riskMeta.activeCount})` : `Active (${riskMeta.activeCount})` },
                { id: 'hot', label: isMy ? `ဟော့ (${hotSet.size})` : `Hot (${hotSet.size})` },
                { id: 'full', label: isMy ? `ပိတ် (${fullSet.size})` : `Full (${fullSet.size})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                data-testid={`ledger-filter-${f.id}`}
                onClick={() => setRiskFilter(f.id)}
                className={`rounded-md border px-2.5 py-1 text-[11.5px] font-bold transition-colors whitespace-nowrap ${
                  riskFilter === f.id
                    ? f.id === 'over' || f.id === 'full'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-teal-600 bg-teal-600 text-white'
                    : isDark
                      ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                      : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filtered Risk Summary Table OR Full 100-row x 10-pair Matrix */}
      {riskFilter !== 'all' ? (
        <div className={`overflow-auto max-h-[68vh] ${cardCls}`} data-testid="ledger-filtered-table">
          <table className="w-full border-collapse text-xs">
            <thead
              className={
                isDark
                  ? 'sticky top-0 z-10 bg-slate-900 text-slate-300'
                  : 'sticky top-0 z-10 bg-slate-100 text-slate-800 border-b border-slate-200'
              }
            >
              <tr>
                <th className="py-2 px-3 text-left w-12">#</th>
                <th className="py-2 px-3 text-left">{isMy ? '3D ဂဏန်း' : '3D No'}</th>
                <th className="py-2 px-3 text-right">{isMy ? 'အရောင်း' : 'Sales'}</th>
                <th className="py-2 px-3 text-right">{isMy ? 'ကာငွေ' : 'Carry'}</th>
                <th className="py-2 px-3 text-right">{isMy ? 'အသားတင်' : 'Net Held'}</th>
                <th className="py-2 px-3 text-right">{isMy ? 'ကျော်ငွေ' : 'Over Limit'}</th>
                <th className="py-2 px-3 text-center">{isMy ? 'အခြေအနေ' : 'Flags'}</th>
              </tr>
            </thead>
            <tbody className={`divide-y font-mono tabular-nums ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
              {riskMeta.filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center font-sans text-slate-500">
                    {isMy ? 'ရွေးချယ်ထားသော အမျိုးအစားတွင် ဂဏန်း မရှိပါ။' : 'No 3D numbers match this filter.'}
                  </td>
                </tr>
              ) : (
                riskMeta.filtered.map((row, idx) => (
                  <tr
                    key={row.code}
                    className={
                      cleanFindNo && row.code === cleanFindNo
                        ? isDark
                          ? 'bg-amber-500/20'
                          : 'bg-amber-100/80'
                        : isDark
                          ? 'hover:bg-slate-800/50'
                          : 'hover:bg-slate-50'
                    }
                  >
                      <td className="py-1.5 px-3 text-slate-500">{idx + 1}</td>
                      <td className="py-1.5 px-3 font-black">{row.code}</td>
                      <td className="py-1.5 px-3 text-right">{formatNumber(row.sales)}</td>
                      <td className="py-1.5 px-3 text-right">{formatNumber(row.carry)}</td>
                      <td
                        className={`py-1.5 px-3 text-right font-bold ${
                          row.overAmt > 0
                            ? isDark
                              ? 'text-rose-400'
                              : 'text-rose-700'
                            : isDark
                              ? 'text-emerald-400'
                              : 'text-emerald-700'
                        }`}
                      >
                        {formatNumber(row.net)}
                      </td>
                      <td className={`py-1.5 px-3 text-right font-extrabold ${row.overAmt > 0 ? (isDark ? 'text-rose-400' : 'text-rose-700') : 'text-slate-500'}`}>
                        {row.overAmt > 0 ? `+${formatNumber(row.overAmt)}` : '—'}
                      </td>
                      <td className="py-1.5 px-3 text-center font-sans text-[11px] font-bold">
                        <div className="inline-flex items-center gap-1.5">
                          {row.isFull && <span className="text-rose-500">{isMy ? 'ပိတ်' : 'FULL'}</span>}
                          {row.isHot && <span className="text-amber-500">{isMy ? 'ဟော့' : 'HOT'}</span>}
                          {!row.isFull && !row.isHot && row.overAmt > 0 && (
                            <span className="text-rose-400">{isMy ? 'ကျော်' : 'OVER'}</span>
                          )}
                          {!row.isFull && !row.isHot && row.overAmt === 0 && <span className="text-slate-400">OK</span>}
                        </div>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* 100-row x 10-pair Matrix (20 columns) */
        <div className={`overflow-auto max-h-[68vh] ${cardCls}`}>
          <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
            <thead
              className={
                isDark
                  ? 'sticky top-0 z-10 bg-slate-900 text-slate-300'
                  : 'sticky top-0 z-10 bg-slate-100 text-slate-800'
              }
            >
              <tr>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => (
                  <React.Fragment key={c}>
                    <th
                      className={`border px-1 py-1.5 text-center font-bold ${
                        isDark ? 'border-slate-700/60' : 'border-slate-200'
                      }`}
                    >
                      {c}00
                    </th>
                    <th
                      className={`border px-1 py-1.5 text-right font-bold font-sans ${
                        isDark ? 'border-slate-700/60' : 'border-slate-200'
                      }`}
                    >
                      {isMy ? 'ငွေ' : 'Amt'}
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 100 }, (_, r) => (
                <tr key={r} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-amber-50/40'}>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => {
                    const idx = c * 100 + r;
                    const code = String(idx).padStart(3, '0');
                    const val = activeValues[idx];
                    const isOver = mode === 'main' && val > db.calc.limit;
                    const isHot = hotSet.has(code);
                    const isFull = fullSet.has(code);
                    const isFound = cleanFindNo.length === 3 && code === cleanFindNo;
                    return (
                      <React.Fragment key={c}>
                        <td
                          ref={(el) => {
                            cellRefs.current[code] = el;
                          }}
                          className={`border px-1 py-0.5 text-center font-bold ${
                            isDark ? 'border-slate-800/60' : 'border-slate-200'
                          } ${
                            isFound
                              ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-400'
                              : isFull
                                ? isDark
                                  ? 'bg-rose-900/50 text-rose-200'
                                  : 'bg-rose-100 text-rose-800'
                                : isHot
                                  ? isDark
                                    ? 'bg-amber-900/40 text-amber-200'
                                    : 'bg-amber-100 text-amber-900'
                                  : isDark
                                    ? 'text-slate-400'
                                    : 'text-slate-600'
                          }`}
                        >
                          {code}
                        </td>
                        <td
                          className={`border px-1 py-0.5 text-right ${
                            isDark ? 'border-slate-800/60' : 'border-slate-200'
                          } ${
                            isFound
                              ? isDark
                                ? 'bg-amber-500/30 font-black text-amber-100'
                                : 'bg-amber-200 font-black text-amber-950'
                              : isOver
                                ? isDark
                                  ? 'bg-rose-600/25 font-extrabold text-rose-300'
                                  : 'bg-rose-50 font-extrabold text-rose-700'
                                : val > 0
                                  ? isDark
                                    ? 'text-emerald-300'
                                    : 'text-emerald-800 font-semibold'
                                  : val < 0
                                    ? isDark
                                      ? 'text-amber-400'
                                      : 'text-amber-700 font-semibold'
                                    : 'text-slate-400'
                          }`}
                        >
                          {val !== 0 ? formatNumber(val) : ''}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot
              className={
                isDark
                  ? 'sticky bottom-0 bg-slate-900 font-extrabold text-amber-300'
                  : 'sticky bottom-0 bg-amber-50 font-extrabold text-amber-900'
              }
            >
              <tr>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => (
                  <React.Fragment key={c}>
                    <td
                      className={`border px-1 py-1.5 text-center font-sans ${
                        isDark ? 'border-slate-700/60' : 'border-amber-200'
                      }`}
                    >
                      {isMy ? 'ပေါင်း' : 'Sum'}
                    </td>
                    <td
                      className={`border px-1 py-1.5 text-right ${
                        isDark ? 'border-slate-700/60' : 'border-amber-200'
                      }`}
                    >
                      {formatNumber(colSums[c])}
                    </td>
                  </React.Fragment>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
