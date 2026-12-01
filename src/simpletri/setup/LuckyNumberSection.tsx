import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Sparkles, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n';
import { xBonusNo } from '../../engine/bonus';
import { useSimpleTri } from '../SimpleTriContext';

export default function LuckyNumberSection() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const { db, saveLuckyNo, deleteLuckyNo, notify, theme } = useSimpleTri();
  const isDark = theme === 'dark';

  const [luckyDate, setLuckyDate] = useState(db.calc.gameDate);
  const [luckyVal, setLuckyVal] = useState('');

  const isComplete = /^\d{3}$/.test(luckyVal.trim());
  const previewBonuses = useMemo(
    () => (isComplete ? xBonusNo(luckyVal.trim()) : []),
    [isComplete, luckyVal],
  );

  const sortedLuckyNos = useMemo(
    () => [...db.luckyNos].sort((a, b) => b.gameDate.localeCompare(a.gameDate)),
    [db.luckyNos],
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (saveLuckyNo(luckyDate, luckyVal)) {
      notify(
        isMy
          ? `${luckyDate} အတွက် ထွက်ဂဏန်း ${luckyVal} နှင့် တွတ်ဂဏန်းများ သိမ်းဆည်းပြီးပါပြီ။`
          : `Saved LuckyNo ${luckyVal} & generated BonusNo for ${luckyDate}.`,
        'success',
      );
      setLuckyVal('');
    } else {
      notify(
        isMy ? 'မှန်ကန်သော ၃ လုံးဂဏန်း (000–999) ရိုက်ထည့်ပါ။' : 'Enter a valid 3-digit number (000–999).',
        'error',
      );
    }
  };

  const surfaceCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100'
    : 'rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-xs';

  const dividerCls = isDark ? 'border-slate-800' : 'border-slate-200';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div className="space-y-4">
      {/* Entry & Live BonusNo Preview Stage */}
      <section className={`overflow-hidden ${surfaceCls}`}>
        <div className={`border-b px-5 py-4 ${dividerCls}`}>
          <h2 className="text-base font-extrabold tracking-tight">
            {isMy ? 'ထွက်ဂဏန်း နှင့် အလိုအလျောက် တွတ်ဂဏန်း' : 'Winning 3D Lucky No & Auto BonusNo'}
          </h2>
          <p className={`mt-0.5 text-xs ${mutedCls}`}>
            {isMy
              ? '၃ လုံးထွက်ဂဏန်း သိမ်းဆည်းလိုက်သည်နှင့် ပတ်လည် နှင့် ရှေ့နောက် ±၁ တွတ်ဂဏန်းများကို စနစ်မှ အလိုအလျောက် တွက်ချက်ပေးပါမည်။'
              : 'Enter the 3-digit winning draw number to automatically generate its permutations and ±1 adjacent BonusNo set.'}
          </p>
        </div>

        <div className={`grid grid-cols-1 lg:grid-cols-12 lg:divide-x ${isDark ? 'lg:divide-slate-800' : 'lg:divide-slate-200'}`}>
          {/* Left: Entry Form */}
          <form onSubmit={handleSave} className="space-y-4 p-5 lg:col-span-5">
            <div>
              <label
                htmlFor="setup-lucky-date"
                className={`mb-1.5 block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
              >
                {isMy ? 'ထွက်ရက် (Draw Date)' : 'Draw Game Date'}
              </label>
              <input
                id="setup-lucky-date"
                type="date"
                value={luckyDate}
                onChange={(e) => setLuckyDate(e.target.value)}
                className={`h-10 w-full rounded-lg border px-3 font-mono text-sm font-bold focus:outline-none ${
                  isDark
                    ? 'border-slate-700 bg-slate-900 text-amber-300 focus:border-amber-400'
                    : 'border-slate-300 bg-white text-slate-900 focus:border-amber-500'
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="setup-lucky-no"
                className={`mb-1.5 block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
              >
                {isMy ? 'ပေါက်ဂဏန်း 3D (000 – 999)' : 'Winning 3D Lucky No (000 – 999)'}
              </label>
              <input
                id="setup-lucky-no"
                inputMode="numeric"
                value={luckyVal}
                onChange={(e) => setLuckyVal(e.target.value.replace(/\D/g, '').slice(0, 3))}
                placeholder="123"
                className={`h-14 w-full rounded-xl border text-center font-mono text-2xl font-black tracking-[0.35em] transition-colors focus:outline-none focus-visible:outline-none focus:ring-2 ${
                  isDark
                    ? 'border-amber-500/40 bg-slate-900 text-amber-300 placeholder:text-slate-700 focus:border-amber-400 focus:ring-amber-400/25'
                    : 'border-amber-300 bg-amber-50/40 text-amber-900 placeholder:text-slate-300 focus:border-amber-500 focus:bg-white focus:ring-amber-500/20'
                }`}
              />
            </div>

            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-500 whitespace-nowrap"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{isMy ? 'ထွက်ဂဏန်း သိမ်းမည်' : 'Save Lucky No'}</span>
            </button>
          </form>

          {/* Right: Real-time BonusNo Preview */}
          <div
            className={`flex flex-col justify-between p-5 lg:col-span-7 ${
              isDark ? 'bg-slate-900/35' : 'bg-slate-50/60'
            }`}
          >
            {isComplete ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className={`h-4 w-4 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} aria-hidden="true" />
                    <span className="text-xs font-extrabold">
                      {isMy ? 'အလိုအလျောက် တွက်ချက်မှု အစမ်းကြည့်' : 'Live Auto-Calculation Preview'}
                    </span>
                  </div>
                  <span className={`font-mono text-xs font-bold tabular-nums ${mutedCls}`}>
                    {isMy
                      ? `တိုက်ရိုက် 1 · တွတ် ${previewBonuses.length} ကွက်`
                      : `1 Direct · ${previewBonuses.length} BonusNo`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div
                    className={`rounded-lg border px-4 py-2 text-center ${
                      isDark
                        ? 'border-amber-500/40 bg-amber-500/15'
                        : 'border-amber-300 bg-amber-50'
                    }`}
                  >
                    <div className={`text-[10px] font-bold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                      {isMy ? 'တိုက်ရိုက် (D)' : 'Direct (D)'}
                    </div>
                    <div className={`mt-0.5 font-mono text-xl font-black tracking-widest ${isDark ? 'text-amber-300' : 'text-amber-900'}`}>
                      {luckyVal}
                    </div>
                  </div>

                  <div className="flex-1 min-w-[200px]">
                    <div className={`mb-1.5 text-[11px] font-bold ${mutedCls}`}>
                      {isMy ? 'အလိုအလျောက် တွတ်ဂဏန်းများ (T)' : 'Generated BonusNo Set (T)'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {previewBonuses.map((num) => (
                        <span
                          key={num}
                          className={`inline-flex h-8 min-w-[46px] items-center justify-center rounded-md border px-2 font-mono text-xs font-extrabold tabular-nums ${
                            isDark
                              ? 'border-indigo-500/35 bg-indigo-500/15 text-indigo-200'
                              : 'border-indigo-200 bg-white text-indigo-800'
                          }`}
                        >
                          {num}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[160px] flex-col items-center justify-center text-center px-4">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                    isDark
                      ? 'border-slate-700 bg-slate-800 text-amber-400'
                      : 'border-slate-200 bg-white text-amber-600'
                  }`}
                >
                  <Award className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-xs font-bold">
                  {isMy ? '၃ လုံးထွက်ဂဏန်း ရိုက်ထည့်ကြည့်ပါ' : 'Enter a 3-digit winning number'}
                </p>
                <p className={`mt-1 max-w-sm text-xs ${mutedCls}`}>
                  {isMy
                    ? 'ဂဏန်း ၃ လုံးပြည့်သည်နှင့် ပတ်လည် နှင့် ရှေ့နောက် ±၁ တွတ်ဂဏန်းများကို ဤနေရာတွင် ချက်ချင်းပြသပေးပါမည်။'
                    : 'As soon as 3 digits are entered, all permutations and adjacent ±1 BonusNo numbers will preview here immediately.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Historical Results Ledger */}
      <section className={`overflow-hidden ${surfaceCls}`}>
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${dividerCls}`}>
          <h3 className="text-sm font-extrabold tracking-tight">
            {isMy ? 'သိမ်းဆည်းထားသော ထွက်ဂဏန်း မှတ်တမ်းများ' : 'Recorded Winning Draw History'}
          </h3>
          <span className={`font-mono text-xs font-bold tabular-nums ${mutedCls}`}>
            {isMy ? `စုစုပေါင်း ${sortedLuckyNos.length} ကြိမ်` : `${sortedLuckyNos.length} draws`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr
                className={`border-b text-[11px] font-bold ${dividerCls} ${
                  isDark ? 'bg-slate-900/70 text-slate-400' : 'bg-slate-50 text-slate-600'
                }`}
              >
                <th className="py-2.5 pl-5 pr-3 text-left">{isMy ? 'ထွက်ရက်' : 'Draw Date'}</th>
                <th className="py-2.5 px-3 text-center">{isMy ? 'ထွက်ဂဏန်း (D)' : 'Lucky No (D)'}</th>
                <th className="py-2.5 px-3 text-left">{isMy ? 'အလိုအလျောက် တွတ်ဂဏန်း (T)' : 'Auto-Generated BonusNo (T)'}</th>
                <th className="py-2.5 pl-3 pr-5 text-right w-20">{isMy ? 'ဖျက်ရန်' : 'Remove'}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
              {sortedLuckyNos.length === 0 ? (
                <tr>
                  <td colSpan={4} className={`py-10 text-center text-xs ${mutedCls}`}>
                    {isMy ? 'ထွက်ဂဏန်း မှတ်တမ်း မရှိသေးပါ။' : 'No winning Lucky Numbers recorded yet.'}
                  </td>
                </tr>
              ) : (
                sortedLuckyNos.map((l) => {
                  const savedList = db.bonusNos
                    .filter((b) => b.gameDate === l.gameDate)
                    .map((b) => b.no3D);
                  const bonusList = savedList.length > 0 ? savedList : xBonusNo(l.no3D);
                  return (
                    <tr
                      key={l.gameDate}
                      className={`transition-colors ${
                        isDark ? 'hover:bg-slate-800/45' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 font-mono font-bold tabular-nums whitespace-nowrap">
                        {l.gameDate}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex min-w-[60px] items-center justify-center rounded-md border px-2.5 py-1 font-mono text-base font-black tracking-widest tabular-nums ${
                            isDark
                              ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {l.no3D}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1.5">
                          {bonusList.map((b) => (
                            <span
                              key={b}
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                isDark
                                  ? 'border-slate-700 bg-slate-800/80 text-indigo-300'
                                  : 'border-slate-200 bg-slate-50 text-indigo-700'
                              }`}
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            deleteLuckyNo(l.gameDate);
                            notify(
                              isMy ? `${l.gameDate} ထွက်ဂဏန်း ဖျက်ပြီးပါပြီ။` : `Removed LuckyNo for ${l.gameDate}.`,
                              'warning',
                            );
                          }}
                          aria-label={isMy ? `${l.gameDate} ထွက်ဂဏန်း ဖျက်မည်` : `Remove Lucky No for ${l.gameDate}`}
                          title={isMy ? 'ဖျက်မည်' : 'Remove'}
                          className={`inline-flex rounded-md p-1.5 transition-colors ${
                            isDark
                              ? 'text-slate-400 hover:bg-rose-500/15 hover:text-rose-400'
                              : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600'
                          }`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
