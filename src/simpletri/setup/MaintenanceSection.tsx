import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Database,
  Download,
  HardDrive,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLang } from '../../i18n';
import type { PurgeDateMode, PurgeOption } from '../../engine/types';
import { useSimpleTri } from '../SimpleTriContext';

const DATE_SCOPED_OPTIONS: PurgeOption[] = ['sales', 'carry', 'sales_carry_lucky', 'lucky'];

export default function MaintenanceSection() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const {
    db,
    storageMode,
    changeDrawDate,
    purgeData,
    importJsonSnapshot,
    notify,
    theme,
  } = useSimpleTri();

  const isDark = theme === 'dark';

  // Change Draw Date
  const [moveFromDate, setMoveFromDate] = useState(db.calc.gameDate);
  const [moveToDate, setMoveToDate] = useState(db.calc.gameDate);

  // 7-Option Purge
  const [purgeOption, setPurgeOption] = useState<PurgeOption>('sales');
  const [purgeDateMode, setPurgeDateMode] = useState<PurgeDateMode>('at');
  const [purgeTargetDate, setPurgeTargetDate] = useState(db.calc.gameDate);
  const [showPurgeConfirm, setShowPurgeConfirm] = useState(false);

  const isDateScopedPurge = DATE_SCOPED_OPTIONS.includes(purgeOption);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ez3d-backup-${db.calc.gameDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(
      isMy ? 'JSON ဒေတာ Backup ထုတ်ယူပြီးပါပြီ။' : 'JSON database backup exported.',
      'success',
    );
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        importJsonSnapshot(parsed);
      } catch {
        notify(
          isMy ? 'JSON Backup ဖိုင် ဖတ်မရပါ။' : 'Failed to parse JSON backup file.',
          'error',
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const purgeOptions: { value: PurgeOption; num: string; label: string; scope: string }[] = isMy
    ? [
        { value: 'sales', num: '၁', label: 'အရောင်းစာရင်းများ (Bet & BetCode)', scope: 'ရက်စွဲအလိုက်' },
        { value: 'carry', num: '၂', label: 'ကာစာရင်းများ (Carry & CarryCode)', scope: 'ရက်စွဲအလိုက်' },
        { value: 'sales_carry_lucky', num: '၃', label: 'အရောင်း + ကာ + ထွက်ဂဏန်း (+ ဟော့/ပိတ်)', scope: 'ရက်စွဲအလိုက်' },
        { value: 'lucky', num: '၄', label: 'ထွက်ဂဏန်း နှင့် တွတ်ဂဏန်း', scope: 'ရက်စွဲအလိုက်' },
        { value: 'fighter', num: '၅', label: 'Fighter စာရင်းအားလုံး', scope: 'စာရင်းအားလုံး' },
        { value: 'owner', num: '၆', label: 'Owner စာရင်းအားလုံး', scope: 'စာရင်းအားလုံး' },
        { value: 'all', num: '၇', label: 'ဒေတာအားလုံး (အစမှ ပြန်စမည်)', scope: 'အားလုံးဖျက်' },
      ]
    : [
        { value: 'sales', num: '1', label: 'Sales Records (Bet & BetCode)', scope: 'By Date' },
        { value: 'carry', num: '2', label: 'Carry Records (Carry & CarryCode)', scope: 'By Date' },
        { value: 'sales_carry_lucky', num: '3', label: 'Sales + Carry + Lucky No (+ Hot/Full)', scope: 'By Date' },
        { value: 'lucky', num: '4', label: 'Lucky No & Auto BonusNo', scope: 'By Date' },
        { value: 'fighter', num: '5', label: 'Fighter Master List', scope: 'All Records' },
        { value: 'owner', num: '6', label: 'Owner Master List', scope: 'All Records' },
        { value: 'all', num: '7', label: 'All Data (Full System Reset)', scope: 'Full Reset' },
      ];

  const selectedPurgeMeta =
    purgeOptions.find((o) => o.value === purgeOption) || purgeOptions[0];

  const surfaceCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100'
    : 'rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-xs';

  const dangerSurfaceCls = isDark
    ? 'rounded-xl border border-rose-900/70 bg-[#111b2e] text-slate-100'
    : 'rounded-xl border border-rose-200 bg-white text-slate-900 shadow-xs';

  const dividerCls = isDark ? 'border-slate-800' : 'border-slate-200';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const dateInputCls = isDark
    ? 'h-9 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 font-mono text-xs font-bold text-white focus:border-amber-400 focus:outline-none'
    : 'h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none';

  const storageLabel =
    storageMode === 'indexeddb'
      ? isMy
        ? 'IndexedDB (စက်တွင်း)'
        : 'IndexedDB (Offline)'
      : isMy
        ? 'LocalStorage (စက်တွင်း)'
        : 'LocalStorage (Offline)';

  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
        {/* LEFT COLUMN: Safe Operations (Backup & Date Migration) */}
        <div className="space-y-4 xl:col-span-6">
          {/* Backup & Restore */}
          <section className={`overflow-hidden ${surfaceCls}`}>
            <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 ${dividerCls}`}>
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                    isDark
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  <HardDrive className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold tracking-tight">
                    {isMy ? 'ဒေတာသိမ်းဆည်းမှု နှင့် JSON Backup' : 'Offline Storage & JSON Backup'}
                  </h2>
                  <p className={`text-[11px] font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    {storageLabel}
                  </p>
                </div>
              </div>
            </div>

            {/* 4-Metric Flat Ledger Summary Strip */}
            <div
              className={`grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x border-b ${dividerCls} ${
                isDark ? 'divide-slate-800 bg-slate-900/40' : 'divide-slate-200 bg-slate-50/70'
              }`}
            >
              {[
                { label: isMy ? 'အရောင်းကုဒ်' : 'BetCodes', value: db.betCodes.length },
                { label: isMy ? 'အရောင်းကွက်' : 'Bets', value: db.bets.length },
                { label: isMy ? 'ကာကုဒ်' : 'CarryCodes', value: db.carryCodes.length },
                { label: isMy ? 'ကာကွက်' : 'Carries', value: db.carries.length },
              ].map((stat) => (
                <div key={stat.label} className="px-4 py-3">
                  <div className={`text-[11px] font-semibold ${mutedCls}`}>{stat.label}</div>
                  <div className="mt-0.5 font-mono text-lg font-black tabular-nums">
                    {stat.value.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 p-5">
              <p className={`text-xs leading-relaxed ${mutedCls}`}>
                {isMy
                  ? 'စက်ပြောင်းလဲအသုံးပြုရန် သို့မဟုတ် ဒေတာမဖျက်မီ လုံခြုံစွာ သိမ်းဆည်းထားရန် JSON Backup ဖိုင်ထုတ်ယူနိုင်ပါသည်။'
                  : 'Export a complete snapshot of all ledgers, fighters, owners, and winning draws as a portable JSON file.'}
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-amber-500 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span>{isMy ? 'Backup ထုတ်မည် (.json)' : 'Export Backup (.json)'}</span>
                </button>
                <label
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                    isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span>{isMy ? 'Backup ပြန်ထည့်မည် (.json)' : 'Restore Backup (.json)'}</span>
                  <input type="file" accept="application/json" onChange={handleImportJson} className="sr-only" />
                </label>
              </div>
            </div>
          </section>

          {/* Change Draw Date */}
          <section className={`overflow-hidden ${surfaceCls}`}>
            <div className={`flex items-center gap-2.5 border-b px-5 py-4 ${dividerCls}`}>
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                  isDark
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold tracking-tight">
                  {isMy ? 'ထွက်ရက် ပြောင်းရွှေ့ရန်' : 'Change Draw Date (Migrate Records)'}
                </h2>
                <p className={`text-[11px] ${mutedCls}`}>
                  {isMy
                    ? 'အရောင်း၊ ကာ၊ ထွက်ဂဏန်း၊ ဟော့ နှင့် ပိတ်ဂဏန်း အားလုံး ပြောင်းရွှေ့မည်'
                    : 'Moves Sales, Carry, LuckyNo, Hot, and Full records together'}
                </p>
              </div>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
                <div>
                  <label
                    htmlFor="setup-move-from"
                    className={`mb-1.5 block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
                  >
                    {isMy ? 'မူလရက်စွဲ' : 'From Date'}
                  </label>
                  <input
                    id="setup-move-from"
                    type="date"
                    value={moveFromDate}
                    onChange={(e) => setMoveFromDate(e.target.value)}
                    className={dateInputCls}
                  />
                </div>

                <div className="hidden sm:flex h-9 items-center justify-center">
                  <ArrowRight className={`h-4 w-4 ${mutedCls}`} aria-hidden="true" />
                </div>

                <div>
                  <label
                    htmlFor="setup-move-to"
                    className={`mb-1.5 block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
                  >
                    {isMy ? 'ပြောင်းမည့်ရက်စွဲ' : 'To Date'}
                  </label>
                  <input
                    id="setup-move-to"
                    type="date"
                    value={moveToDate}
                    onChange={(e) => setMoveToDate(e.target.value)}
                    className={dateInputCls}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-[11px] ${mutedCls}`}>
                  {moveFromDate === moveToDate
                    ? isMy
                      ? 'ပြောင်းရွှေ့ရန် မတူညီသော ရက်စွဲနှစ်ခု ရွေးချယ်ပါ။'
                      : 'Choose two different dates to migrate records.'
                    : isMy
                      ? `${moveFromDate} မှ ${moveToDate} သို့ ပြောင်းရွှေ့ပါမည်။`
                      : `Will migrate ${moveFromDate} → ${moveToDate}.`}
                </span>
                <button
                  type="button"
                  disabled={!moveFromDate || !moveToDate || moveFromDate === moveToDate}
                  onClick={() => changeDrawDate(moveFromDate, moveToDate)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                  <span>{isMy ? 'ရက်စွဲပြောင်းမည်' : 'Apply Date Change'}</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Danger Zone — 7-Option Data Purge */}
        <section className={`overflow-hidden xl:col-span-6 ${dangerSurfaceCls}`}>
          <div
            className={`flex items-center justify-between gap-2 border-b px-5 py-4 ${
              isDark ? 'border-rose-900/60 bg-rose-950/20' : 'border-rose-100 bg-rose-50/50'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                  isDark
                    ? 'border-rose-500/35 bg-rose-500/15 text-rose-400'
                    : 'border-rose-200 bg-white text-rose-600'
                }`}
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className={`text-sm font-extrabold tracking-tight ${isDark ? 'text-rose-300' : 'text-rose-800'}`}>
                  {isMy ? 'ဒေတာ ဖျက်သိမ်းရန် (ရွေးချယ်စရာ ၇ မျိုး)' : '7-Option Data Purge Utility'}
                </h2>
                <p className={`text-[11px] ${isDark ? 'text-rose-300/80' : 'text-rose-700/80'}`}>
                  {isMy
                    ? 'အပြီးအပိုင် ဖျက်သိမ်းမည်ဖြစ်၍ မဖျက်မီ JSON Backup အရင်ထုတ်ထားပါ။'
                    : 'Permanent deletion — export a JSON backup first before purging.'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4 p-5">
            {/* 7 Scope Options */}
            <div className="space-y-1.5" role="radiogroup" aria-label={isMy ? 'ဖျက်မည့် ဒေတာအမျိုးအစား' : 'Purge scope'}>
              {purgeOptions.map((opt) => {
                const selected = purgeOption === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                      selected
                        ? isDark
                          ? 'border-rose-500/70 bg-rose-500/15 text-white font-bold'
                          : 'border-rose-400 bg-rose-50/90 text-rose-950 font-bold'
                        : isDark
                          ? 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:bg-slate-800/70'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="radio"
                        name="purge-option"
                        checked={selected}
                        onChange={() => setPurgeOption(opt.value)}
                        className="accent-rose-600 shrink-0"
                      />
                      <span className="font-mono text-[11px] font-bold opacity-70">{opt.num}.</span>
                      <span className="truncate">{opt.label}</span>
                    </span>
                    <span
                      className={`shrink-0 text-[11px] font-semibold whitespace-nowrap ${
                        selected
                          ? isDark
                            ? 'text-rose-300'
                            : 'text-rose-700'
                          : mutedCls
                      }`}
                    >
                      {opt.scope}
                    </span>
                  </label>
                );
              })}
            </div>

            {/* Contextual Date Scope Controls */}
            <div
              className={`rounded-lg border p-3.5 ${
                isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              {isDateScopedPurge ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPurgeDateMode('at')}
                      className={`h-8 rounded-md border px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        purgeDateMode === 'at'
                          ? isDark
                            ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                            : 'border-rose-400 bg-white text-rose-800 shadow-xs'
                          : isDark
                            ? 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                            : 'border-slate-200 bg-transparent text-slate-600 hover:bg-white'
                      }`}
                    >
                      {isMy ? 'ထိုရက်တစ်ရက်တည်း (=)' : 'Exact Date (=)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPurgeDateMode('upto')}
                      className={`h-8 rounded-md border px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        purgeDateMode === 'upto'
                          ? isDark
                            ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                            : 'border-rose-400 bg-white text-rose-800 shadow-xs'
                          : isDark
                            ? 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                            : 'border-slate-200 bg-transparent text-slate-600 hover:bg-white'
                      }`}
                    >
                      {isMy ? 'ထိုရက်အထိ အားလုံး (<=)' : 'Up To Date (<=)'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="setup-purge-date"
                      className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
                    >
                      {isMy ? 'သတ်မှတ်ရက်စွဲ' : 'Target Date'}
                    </label>
                    <input
                      id="setup-purge-date"
                      type="date"
                      value={purgeTargetDate}
                      onChange={(e) => setPurgeTargetDate(e.target.value)}
                      className={`h-9 w-44 rounded-lg border px-2.5 font-mono text-xs font-bold focus:outline-none ${
                        isDark
                          ? 'border-slate-700 bg-slate-900 text-white focus:border-rose-400'
                          : 'border-slate-300 bg-white text-slate-900 focus:border-rose-500'
                      }`}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-xs">
                  <Database className={`mt-0.5 h-4 w-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} />
                  <p className={mutedCls}>
                    {isMy
                      ? 'ဤရွေးချယ်မှုသည် ရက်စွဲမခွဲခြားဘဲ သက်ဆိုင်ရာ စာရင်းအားလုံးကို ဖျက်သိမ်းပါမည်။'
                      : 'This option removes the entire selected master list or database regardless of date.'}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowPurgeConfirm(true)}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-rose-500 whitespace-nowrap"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>{isMy ? 'ရွေးထားသော ဒေတာဖျက်မည်' : 'Execute Selected Purge'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Purge Confirmation Modal */}
      {showPurgeConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="purge-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-[2px]"
        >
          <div
            className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${
              isDark
                ? 'border-rose-500/50 bg-[#111b2e] text-slate-100'
                : 'border-rose-300 bg-white text-slate-900'
            }`}
          >
            <div
              className={`flex items-center gap-3 border-b px-5 py-4 ${
                isDark ? 'border-slate-800 bg-rose-950/30' : 'border-rose-100 bg-rose-50/70'
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  isDark ? 'bg-rose-500/20 text-rose-400' : 'bg-rose-100 text-rose-600'
                }`}
              >
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 id="purge-confirm-title" className={`text-sm font-extrabold ${isDark ? 'text-rose-300' : 'text-rose-800'}`}>
                  {isMy ? 'ဒေတာဖျက်သိမ်းရန် အတည်ပြုပါ' : 'Confirm Permanent Data Purge'}
                </h3>
                <p className={`text-[11px] ${mutedCls}`}>
                  {isMy ? 'ဖျက်ပြီးပါက ပြန်လည်ရယူနိုင်မည် မဟုတ်ပါ။' : 'This action cannot be undone.'}
                </p>
              </div>
            </div>

            <div className="space-y-3.5 p-5">
              <div
                className={`space-y-1.5 rounded-lg border p-3.5 text-xs ${
                  isDark ? 'border-slate-800 bg-slate-900/70' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={mutedCls}>{isMy ? 'ဖျက်မည့်အမျိုးအစား' : 'Purge Scope'}</span>
                  <span className="font-extrabold text-right">{selectedPurgeMeta.label}</span>
                </div>
                {isDateScopedPurge && (
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedCls}>{isMy ? 'ရက်စွဲသတ်မှတ်ချက်' : 'Date Condition'}</span>
                    <span className="font-mono font-bold tabular-nums">
                      {purgeDateMode === 'at'
                        ? isMy
                          ? `= ${purgeTargetDate}`
                          : `Exact ${purgeTargetDate}`
                        : isMy
                          ? `<= ${purgeTargetDate}`
                          : `Up To ${purgeTargetDate}`}
                    </span>
                  </div>
                )}
              </div>

              <p className={`text-xs leading-relaxed ${mutedCls}`}>
                {isMy
                  ? 'လိုအပ်ပါက ပြန်ထည့်နိုင်ရန် JSON Backup ဖိုင်ကို ကြိုတင်ထုတ်ယူထားပြီးမှ ဆက်လက်လုပ်ဆောင်ပါ။'
                  : 'Export a JSON backup first if you may need to restore these records later.'}
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPurgeConfirm(false)}
                  className={`h-9 rounded-lg border px-4 text-xs font-bold transition-colors ${
                    isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {isMy ? 'မဖျက်ပါ' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    purgeData(purgeOption, purgeDateMode, purgeTargetDate);
                    setShowPurgeConfirm(false);
                  }}
                  className="h-9 rounded-lg bg-rose-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-rose-500"
                >
                  {isMy ? 'ဟုတ်ကဲ့၊ ဖျက်မည်' : 'Yes, Purge Now'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
