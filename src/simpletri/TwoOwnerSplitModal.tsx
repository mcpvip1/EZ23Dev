import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Check, RotateCcw, X } from 'lucide-react';
import { useLang } from '../i18n';
import { computeTwoOwnerSplit } from '../engine/analytics';
import { formatNumber } from '../engine/parser';
import type { StagedLine } from '../engine/types';
import { useSimpleTri } from './SimpleTriContext';

export default function TwoOwnerSplitModal({ onClose }: { onClose: () => void }) {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const { db, rawOverLimit, saveCarrySlip, notify, theme } = useSimpleTri();
  const isDark = theme === 'dark';

  const defaultO1 = db.owners[0]?.ownerNo || '';
  const defaultO2 = db.owners[1]?.ownerNo || db.owners[0]?.ownerNo || '';

  const [owner1No, setOwner1No] = useState(defaultO1);
  const [owner1Com, setOwner1Com] = useState(db.owners[0]?.commission ?? db.calc.commission);
  const [owner1D, setOwner1D] = useState(db.owners[0]?.dRate ?? db.calc.dRate);
  const [owner1T, setOwner1T] = useState(db.owners[0]?.tRate ?? db.calc.tRate);
  const [pct1, setPct1] = useState(50);

  const [owner2No, setOwner2No] = useState(defaultO2);
  const [owner2Com, setOwner2Com] = useState(db.owners[1]?.commission ?? db.calc.commission);
  const [owner2D, setOwner2D] = useState(db.owners[1]?.dRate ?? db.calc.dRate);
  const [owner2T, setOwner2T] = useState(db.owners[1]?.tRate ?? db.calc.tRate);
  const [pct2, setPct2] = useState(50);

  const [calculated, setCalculated] = useState(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const clampPct = (v: number) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));
  const totalPct = pct1 + pct2;

  const rawRows = useMemo(
    () => rawOverLimit.map((r) => ({ no3D: r.displayCode, overAmt: r.overAmt })),
    [rawOverLimit],
  );

  const splitRows = useMemo(
    () => (calculated ? computeTwoOwnerSplit(rawRows, pct1, pct2) : []),
    [calculated, rawRows, pct1, pct2],
  );

  const totals = useMemo(() => {
    let limit = 0;
    let o1 = 0;
    let o2 = 0;
    let bal = 0;
    for (const r of splitRows) {
      limit += r.overLimit;
      o1 += r.owner1Amt;
      o2 += r.owner2Amt;
      bal += r.finalBalance;
    }
    return { limit, o1, o2, bal };
  }, [splitRows]);

  const handleSelectO1 = (code: string) => {
    setOwner1No(code);
    const found = db.owners.find((o) => o.ownerNo === code);
    if (found) {
      setOwner1Com(found.commission);
      setOwner1D(found.dRate);
      setOwner1T(found.tRate);
    }
  };

  const handleSelectO2 = (code: string) => {
    setOwner2No(code);
    const found = db.owners.find((o) => o.ownerNo === code);
    if (found) {
      setOwner2Com(found.commission);
      setOwner2D(found.dRate);
      setOwner2T(found.tRate);
    }
  };

  const handleSaveBoth = () => {
    if (splitRows.length === 0) {
      notify(isMy ? 'ခွဲကာရန် ကျော်ဂဏန်း မရှိသေးပါ။' : 'No over-limit numbers to split.', 'warning');
      return;
    }
    const o1Lines: StagedLine[] = splitRows
      .filter((r) => r.owner1Amt > 0)
      .map((r) => ({
        tempId: `sp1-${r.no3D}`,
        rawCodeNo: r.no3D,
        displayCode: r.no3D,
        amountExpr: String(r.owner1Amt),
        rowTotal: r.owner1Amt,
        items: [{ no3D: r.no3D, amount: r.owner1Amt }],
        ruleTag: 'Direct (1)',
      }));
    const o2Lines: StagedLine[] = splitRows
      .filter((r) => r.owner2Amt > 0)
      .map((r) => ({
        tempId: `sp2-${r.no3D}`,
        rawCodeNo: r.no3D,
        displayCode: r.no3D,
        amountExpr: String(r.owner2Amt),
        rowTotal: r.owner2Amt,
        items: [{ no3D: r.no3D, amount: r.owner2Amt }],
        ruleTag: 'Direct (1)',
      }));

    if (o1Lines.length > 0 && !owner1No.trim()) {
      notify(isMy ? 'Owner 1 ကို ရွေးချယ်ပါ သို့မဟုတ် ရိုက်ထည့်ပါ။' : 'Please select or enter Owner 1.', 'error');
      return;
    }
    if (o2Lines.length > 0 && !owner2No.trim()) {
      notify(isMy ? 'Owner 2 ကို ရွေးချယ်ပါ သို့မဟုတ် ရိုက်ထည့်ပါ။' : 'Please select or enter Owner 2.', 'error');
      return;
    }

    let savedCount = 0;
    if (o1Lines.length > 0) {
      saveCarrySlip({
        ownerNo: owner1No.trim(),
        commission: owner1Com,
        dRate: owner1D,
        tRate: owner1T,
        lines: o1Lines,
      });
      savedCount += 1;
    }
    if (o2Lines.length > 0) {
      saveCarrySlip({
        ownerNo: owner2No.trim(),
        commission: owner2Com,
        dRate: owner2D,
        tRate: owner2T,
        lines: o2Lines,
      });
      savedCount += 1;
    }
    notify(
      isMy
        ? `ခွဲကာစာရင်း ${savedCount} စောင် သိမ်းဆည်းပြီးပါပြီ။`
        : `Saved ${savedCount} Split Carry slip(s) successfully.`,
      'success',
    );
    onClose();
  };

  const surface = isDark ? 'bg-[#111b2e] border-slate-700 text-slate-100' : 'bg-white border-slate-300 text-slate-900';
  const subBox = isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200';
  const inp = isDark
    ? 'rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none'
    : 'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="2-Owner Split Carry"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-6 backdrop-blur-xs"
    >
      <div className={`flex max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl border shadow-2xl ${surface}`}>
        {/* Modal Header */}
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${isDark ? 'border-slate-800' : 'border-slate-200 bg-gradient-to-r from-amber-50/70 to-white'}`}>
          <div className="flex items-center gap-2.5">
            <Calculator className={`h-5 w-5 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
            <div>
              <h2 className="text-base font-extrabold">
                {isMy ? 'Owner ၂ ဦး ခွဲကာမည် (% / %)' : '2-Owner Split Carry (% / %)'}
              </h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {isMy
                  ? `ကျော်ဂဏန်း ${rawRows.length} ကွက်ကို Owner ၂ ဦးထံ ရာခိုင်နှုန်းဖြင့် ခွဲဝေပြီး တစ်ပြိုင်နက် သိမ်းဆည်းမည်`
                  : `Split ${rawRows.length} over-limit 3D numbers across two Upper Owners and commit atomically`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isMy ? 'ပိတ်ရန်' : 'Close modal'}
            className={`rounded-lg p-1.5 transition-colors ${isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Owner 1 & Owner 2 Controls */}
        <div className={`grid grid-cols-1 gap-3 border-b p-4 md:grid-cols-2 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          {/* Owner 1 */}
          <div className={`rounded-xl border p-3.5 space-y-2.5 ${subBox}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-extrabold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
                {isMy ? 'Owner 1 (ပထမ ဒိုင်)' : 'Owner 1'}
              </span>
              <div className="flex items-center gap-1.5">
                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isMy ? 'ခွဲတမ်း %' : 'Limit %'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={pct1}
                  onChange={(e) => {
                    setPct1(clampPct(Number(e.target.value)));
                    setCalculated(true);
                  }}
                  className={`${inp} w-16 text-right font-mono font-bold`}
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <div className="col-span-4 sm:col-span-1">
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">Owner 1</label>
                <input
                  list="split-owners-list-1"
                  value={owner1No}
                  onChange={(e) => handleSelectO1(e.target.value)}
                  placeholder="O01"
                  className={`${inp} w-full font-bold`}
                />
                <datalist id="split-owners-list-1">
                  {db.owners.map((o) => (
                    <option key={o.sno} value={o.ownerNo}>
                      {o.ownerName}
                    </option>
                  ))}
                </datalist>
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                  {isMy ? 'ကော် %' : 'Com %'}
                </label>
                <input
                  type="number"
                  value={owner1Com}
                  onChange={(e) => setOwner1Com(Number(e.target.value))}
                  className={`${inp} w-full font-mono`}
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                  {isMy ? 'D အဆ' : 'D-Rate'}
                </label>
                <input
                  type="number"
                  value={owner1D}
                  onChange={(e) => setOwner1D(Number(e.target.value))}
                  className={`${inp} w-full font-mono`}
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                  {isMy ? 'T အဆ' : 'T-Rate'}
                </label>
                <input
                  type="number"
                  value={owner1T}
                  onChange={(e) => setOwner1T(Number(e.target.value))}
                  className={`${inp} w-full font-mono`}
                />
              </div>
            </div>
          </div>

          {/* Owner 2 */}
          <div className={`rounded-xl border p-3.5 space-y-2.5 ${subBox}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-extrabold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                {isMy ? 'Owner 2 (ဒုတိယ ဒိုင်)' : 'Owner 2'}
              </span>
              <div className="flex items-center gap-1.5">
                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isMy ? 'ခွဲတမ်း %' : 'Limit %'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={pct2}
                  onChange={(e) => {
                    setPct2(clampPct(Number(e.target.value)));
                    setCalculated(true);
                  }}
                  className={`${inp} w-16 text-right font-mono font-bold`}
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <div className="col-span-4 sm:col-span-1">
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">Owner 2</label>
                <input
                  list="split-owners-list-2"
                  value={owner2No}
                  onChange={(e) => handleSelectO2(e.target.value)}
                  placeholder="O02"
                  className={`${inp} w-full font-bold`}
                />
                <datalist id="split-owners-list-2">
                  {db.owners.map((o) => (
                    <option key={o.sno} value={o.ownerNo}>
                      {o.ownerName}
                    </option>
                  ))}
                </datalist>
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                  {isMy ? 'ကော် %' : 'Com %'}
                </label>
                <input
                  type="number"
                  value={owner2Com}
                  onChange={(e) => setOwner2Com(Number(e.target.value))}
                  className={`${inp} w-full font-mono`}
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                  {isMy ? 'D အဆ' : 'D-Rate'}
                </label>
                <input
                  type="number"
                  value={owner2D}
                  onChange={(e) => setOwner2D(Number(e.target.value))}
                  className={`${inp} w-full font-mono`}
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                  {isMy ? 'T အဆ' : 'T-Rate'}
                </label>
                <input
                  type="number"
                  value={owner2T}
                  onChange={(e) => setOwner2T(Number(e.target.value))}
                  className={`${inp} w-full font-mono`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Quick Ratio Presets & Total % Allocation Indicator */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs ${
            isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {isMy ? 'အမြန်ခွဲတမ်း:' : 'Presets:'}
            </span>
            {(
              [
                [50, 50],
                [60, 40],
                [70, 30],
                [100, 0],
              ] as const
            ).map(([a, b]) => {
              const active = pct1 === a && pct2 === b;
              return (
                <button
                  key={`${a}-${b}`}
                  type="button"
                  onClick={() => {
                    setPct1(a);
                    setPct2(b);
                    setCalculated(true);
                  }}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : isDark
                        ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {a}/{b}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 font-mono font-bold">
            {totalPct > 100 ? (
              <span className={`inline-flex items-center gap-1 font-sans text-[11.5px] ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {isMy
                  ? `စုစုပေါင်း ${totalPct}% — Owner 2 သည် လက်ကျန်ငွေအထိသာ ယူမည်`
                  : `Total ${totalPct}% — Owner 2 auto-capped at remaining balance`}
              </span>
            ) : (
              <span className={totalPct === 100 ? (isDark ? 'text-emerald-400' : 'text-emerald-700') : 'text-slate-400'}>
                {pct1}% + {pct2}% = {totalPct}%
              </span>
            )}
          </div>
        </div>

        {/* Summary Strip */}
        <div className={`grid grid-cols-2 gap-2 border-b px-4 py-2.5 text-xs sm:grid-cols-4 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className={`rounded-lg border px-3 py-1.5 ${subBox}`}>
            <span className="font-semibold text-slate-500">{isMy ? 'စုစုပေါင်း ကျော်ငွေ' : 'Total Limit'}</span>
            <p className="font-mono text-sm font-extrabold tabular-nums">{formatNumber(totals.limit)}</p>
          </div>
          <div className={`rounded-lg border px-3 py-1.5 ${subBox}`}>
            <span className={`font-bold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
              {isMy ? `Owner 1 စုစုပေါင်း (${owner1No || '—'})` : `Total Owner 1 (${owner1No || '—'})`}
            </span>
            <p className="font-mono text-sm font-extrabold tabular-nums">{formatNumber(totals.o1)}</p>
          </div>
          <div className={`rounded-lg border px-3 py-1.5 ${subBox}`}>
            <span className={`font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
              {isMy ? `Owner 2 စုစုပေါင်း (${owner2No || '—'})` : `Total Owner 2 (${owner2No || '—'})`}
            </span>
            <p className="font-mono text-sm font-extrabold tabular-nums">{formatNumber(totals.o2)}</p>
          </div>
          <div className={`rounded-lg border px-3 py-1.5 ${subBox}`}>
            <span className={`font-bold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
              {isMy ? 'စုစုပေါင်း လက်ကျန်' : 'Total Balance'}
            </span>
            <p className="font-mono text-sm font-extrabold tabular-nums">{formatNumber(totals.bal)}</p>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-auto p-4">
          {splitRows.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {isMy
                ? 'ကျော်ဂဏန်း မရှိသေးပါ (သို့မဟုတ် ရှင်းလင်းထားသည်)။ ကြည့်ရှုရန် တွက်ချက်မည် ကို နှိပ်ပါ။'
                : 'No over-limit numbers available (or cleared). Click Calculate to preview.'}
            </div>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className={isDark ? 'border-b border-slate-700 text-slate-300' : 'border-b border-slate-200 text-slate-700'}>
                  <th className="py-2 px-2 text-left font-bold">{isMy ? '3D ဂဏန်း' : '3DNo'}</th>
                  <th className="py-2 px-2 text-right font-bold">{isMy ? 'ကျော်ငွေ' : 'Over Limit'}</th>
                  <th className={`py-2 px-2 text-right font-bold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>Owner 1</th>
                  <th className="py-2 px-2 text-right font-bold">{isMy ? 'လက်ကျန် ၁' : 'Bal 1'}</th>
                  <th className={`py-2 px-2 text-right font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>Owner 2</th>
                  <th className={`py-2 px-2 text-right font-bold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                    {isMy ? 'နောက်ဆုံး လက်ကျန်' : 'Final Balance'}
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono tabular-nums ${divideMutedCls(isDark)}`}>
                {splitRows.map((r) => (
                  <tr key={r.no3D} className={isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}>
                    <td className="py-1.5 px-2 font-bold">{r.no3D}</td>
                    <td className="py-1.5 px-2 text-right">{formatNumber(r.overLimit)}</td>
                    <td className={`py-1.5 px-2 text-right font-bold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>{formatNumber(r.owner1Amt)}</td>
                    <td className="py-1.5 px-2 text-right">{formatNumber(r.bal1)}</td>
                    <td className={`py-1.5 px-2 text-right font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>{formatNumber(r.owner2Amt)}</td>
                    <td className={`py-1.5 px-2 text-right font-bold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{formatNumber(r.finalBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer Actions */}
        <div className={`flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3 ${isDark ? 'border-slate-800' : 'border-slate-200 bg-slate-50/70'}`}>
          <button
            type="button"
            onClick={() => {
              setPct1(0);
              setPct2(0);
              setCalculated(false);
            }}
            className={isDark ? 'inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-bold hover:bg-slate-800' : 'btn btn-outline btn-sm h-8 min-h-0 gap-1.5 px-3 text-xs font-bold'}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isMy ? 'ရှင်းမည်' : 'Clear'}</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCalculated(true)}
              className="btn btn-amber btn-sm h-8 min-h-0 gap-1.5 px-4 text-xs font-bold"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>{isMy ? 'တွက်ချက်မည်' : 'Calculate'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveBoth}
              className="btn btn-teal btn-sm h-8 min-h-0 gap-1.5 px-4 text-xs font-bold"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isMy ? 'ခွဲကာ သိမ်းမည်' : 'Save Split Carry'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function divideMutedCls(isDark: boolean) {
  return isDark ? 'divide-slate-800/60' : 'divide-slate-100';
}
