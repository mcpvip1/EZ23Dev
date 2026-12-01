import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, UserCheck, Users, X } from 'lucide-react';
import { useLang } from '../../i18n';
import type { Fighter, Owner } from '../../engine/types';
import { useSimpleTri } from '../SimpleTriContext';

export default function PartiesSection() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const {
    db,
    upsertFighter,
    deleteFighter,
    upsertOwner,
    deleteOwner,
    notify,
    theme,
  } = useSimpleTri();

  const isDark = theme === 'dark';

  // Fighter form & filter state
  const [editingFighterSno, setEditingFighterSno] = useState<number | undefined>(undefined);
  const [fNo, setFNo] = useState('');
  const [fName, setFName] = useState('');
  const [fCom, setFCom] = useState(db.calc.commission);
  const [fD, setFD] = useState(db.calc.dRate);
  const [fT, setFT] = useState(db.calc.tRate);
  const [fSearch, setFSearch] = useState('');

  // Owner form & filter state
  const [editingOwnerSno, setEditingOwnerSno] = useState<number | undefined>(undefined);
  const [oNo, setONo] = useState('');
  const [oName, setOName] = useState('');
  const [oCom, setOCom] = useState(db.calc.commission);
  const [oD, setOD] = useState(db.calc.dRate);
  const [oT, setOT] = useState(db.calc.tRate);
  const [oSearch, setOSearch] = useState('');

  const filteredFighters = useMemo(() => {
    const q = fSearch.trim().toLowerCase();
    if (!q) return db.fighters;
    return db.fighters.filter(
      (f) => f.fighterNo.toLowerCase().includes(q) || f.fighterName.toLowerCase().includes(q),
    );
  }, [db.fighters, fSearch]);

  const filteredOwners = useMemo(() => {
    const q = oSearch.trim().toLowerCase();
    if (!q) return db.owners;
    return db.owners.filter(
      (o) => o.ownerNo.toLowerCase().includes(q) || o.ownerName.toLowerCase().includes(q),
    );
  }, [db.owners, oSearch]);

  const resetFighterForm = () => {
    setEditingFighterSno(undefined);
    setFNo('');
    setFName('');
    setFCom(db.calc.commission);
    setFD(db.calc.dRate);
    setFT(db.calc.tRate);
  };

  const resetOwnerForm = () => {
    setEditingOwnerSno(undefined);
    setONo('');
    setOName('');
    setOCom(db.calc.commission);
    setOD(db.calc.dRate);
    setOT(db.calc.tRate);
  };

  const handleEditFighter = (f: Fighter) => {
    setEditingFighterSno(f.sno);
    setFNo(f.fighterNo);
    setFName(f.fighterName);
    setFCom(f.commission);
    setFD(f.dRate);
    setFT(f.tRate);
  };

  const handleEditOwner = (o: Owner) => {
    setEditingOwnerSno(o.sno);
    setONo(o.ownerNo);
    setOName(o.ownerName);
    setOCom(o.commission);
    setOD(o.dRate);
    setOT(o.tRate);
  };

  const handleSubmitFighter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fNo.trim()) {
      notify(isMy ? 'Fighter ကုဒ် ရိုက်ထည့်ပါ။' : 'Please enter a Fighter code.', 'warning');
      return;
    }
    const wasEditing = editingFighterSno !== undefined;
    upsertFighter({
      sno: editingFighterSno,
      fighterNo: fNo.trim(),
      fighterName: fName.trim() || fNo.trim(),
      commission: Number.isFinite(fCom) ? fCom : db.calc.commission,
      dRate: Number.isFinite(fD) ? fD : db.calc.dRate,
      tRate: Number.isFinite(fT) ? fT : db.calc.tRate,
    });
    resetFighterForm();
    notify(
      wasEditing
        ? isMy
          ? 'Fighter အချက်အလက် ပြင်ဆင်ပြီးပါပြီ။'
          : 'Fighter updated.'
        : isMy
          ? 'Fighter သိမ်းဆည်းပြီးပါပြီ။'
          : 'Fighter saved.',
      'success',
    );
  };

  const handleSubmitOwner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oNo.trim()) {
      notify(isMy ? 'Owner ကုဒ် ရိုက်ထည့်ပါ။' : 'Please enter an Owner code.', 'warning');
      return;
    }
    const wasEditing = editingOwnerSno !== undefined;
    upsertOwner({
      sno: editingOwnerSno,
      ownerNo: oNo.trim(),
      ownerName: oName.trim() || oNo.trim(),
      commission: Number.isFinite(oCom) ? oCom : db.calc.commission,
      dRate: Number.isFinite(oD) ? oD : db.calc.dRate,
      tRate: Number.isFinite(oT) ? oT : db.calc.tRate,
    });
    resetOwnerForm();
    notify(
      wasEditing
        ? isMy
          ? 'Owner အချက်အလက် ပြင်ဆင်ပြီးပါပြီ။'
          : 'Owner updated.'
        : isMy
          ? 'Owner သိမ်းဆည်းပြီးပါပြီ။'
          : 'Owner saved.',
      'success',
    );
  };

  const surfaceCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100'
    : 'rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-xs';

  const dividerCls = isDark ? 'border-slate-800' : 'border-slate-200';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const labelCls = `mb-1 block text-[11px] font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`;
  const inputCls = isDark
    ? 'h-9 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none'
    : 'h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none';
  const tealInputCls = isDark
    ? 'h-9 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-teal-400 focus:outline-none'
    : 'h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none';

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 items-start">
      {/* FIGHTERS PANEL */}
      <section className={`overflow-hidden ${surfaceCls}`}>
        <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 ${dividerCls}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                isDark
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold tracking-tight">
                {isMy ? 'Fighter များ (အရောင်း ကိုယ်စားလှယ်)' : 'Fighters (Incoming Agents)'}
              </h2>
              <p className={`text-[11px] tabular-nums ${mutedCls}`}>
                {isMy ? `စုစုပေါင်း ${db.fighters.length} ဦး` : `${db.fighters.length} registered`}
              </p>
            </div>
          </div>

          {db.fighters.length > 0 && (
            <div className="relative w-44">
              <Search
                className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedCls}`}
                aria-hidden="true"
              />
              <input
                type="text"
                value={fSearch}
                onChange={(e) => setFSearch(e.target.value)}
                placeholder={isMy ? 'Fighter ရှာရန်...' : 'Filter fighters…'}
                aria-label={isMy ? 'Fighter ရှာရန်' : 'Search fighters'}
                className={`h-8 w-full rounded-lg border pl-8 pr-2.5 text-xs focus:outline-none ${
                  isDark
                    ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 focus:border-amber-400'
                    : 'border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-500 focus:border-amber-500 focus:bg-white'
                }`}
              />
            </div>
          )}
        </div>

        {/* Labeled Fighter Form */}
        <form
          onSubmit={handleSubmitFighter}
          className={`space-y-3 border-b p-4 ${dividerCls} ${
            isDark ? 'bg-slate-900/45' : 'bg-slate-50/70'
          }`}
        >
          {editingFighterSno !== undefined && (
            <div className="flex items-center justify-between text-xs">
              <span className={`font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                {isMy ? `ပြင်ဆင်နေသည် — ${fNo}` : `Editing Fighter — ${fNo}`}
              </span>
              <button
                type="button"
                onClick={resetFighterForm}
                className={`inline-flex items-center gap-1 text-xs font-bold ${mutedCls} hover:underline`}
              >
                <X className="h-3.5 w-3.5" />
                {isMy ? 'ပယ်ဖျက်မည်' : 'Cancel'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-4">
              <label htmlFor="setup-fighter-no" className={labelCls}>
                {isMy ? 'ကုဒ် (Code)' : 'Code'}
              </label>
              <input
                id="setup-fighter-no"
                value={fNo}
                onChange={(e) => setFNo(e.target.value)}
                placeholder="F01"
                className={`${inputCls} font-mono font-bold`}
              />
            </div>
            <div className="col-span-8">
              <label htmlFor="setup-fighter-name" className={labelCls}>
                {isMy ? 'အမည်' : 'Display Name'}
              </label>
              <input
                id="setup-fighter-name"
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder={isMy ? 'ဥပမာ ကိုမင်း' : 'e.g. Ko Min'}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2.5 items-end">
            <div className="col-span-3">
              <label htmlFor="setup-fighter-com" className={labelCls}>
                {isMy ? 'ကော် (%)' : 'Com %'}
              </label>
              <input
                id="setup-fighter-com"
                type="number"
                value={fCom}
                onChange={(e) => setFCom(Number(e.target.value))}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div className="col-span-3">
              <label htmlFor="setup-fighter-d" className={labelCls}>
                {isMy ? 'တိုက်ရိုက် (D)' : 'D Rate'}
              </label>
              <input
                id="setup-fighter-d"
                type="number"
                value={fD}
                onChange={(e) => setFD(Number(e.target.value))}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div className="col-span-3">
              <label htmlFor="setup-fighter-t" className={labelCls}>
                {isMy ? 'တွတ် (T)' : 'T Rate'}
              </label>
              <input
                id="setup-fighter-t"
                type="number"
                value={fT}
                onChange={(e) => setFT(Number(e.target.value))}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div className="col-span-3">
              <button
                type="submit"
                className="inline-flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-amber-600 px-3 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-amber-500 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {editingFighterSno !== undefined
                    ? isMy
                      ? 'ပြင်မည်'
                      : 'Update'
                    : isMy
                      ? 'ထည့်မည်'
                      : 'Add'}
                </span>
              </button>
            </div>
          </div>
        </form>

        {/* Fighters Table */}
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr
                className={`border-b text-[11px] font-bold ${dividerCls} ${
                  isDark ? 'bg-slate-900/70 text-slate-400' : 'bg-slate-50 text-slate-600'
                }`}
              >
                <th className="py-2.5 pl-4 pr-2 text-left">{isMy ? 'ကုဒ်' : 'Code'}</th>
                <th className="py-2.5 px-2 text-left">{isMy ? 'အမည်' : 'Name'}</th>
                <th className="py-2.5 px-2 text-right">{isMy ? 'ကော်%' : 'Com%'}</th>
                <th className="py-2.5 px-2 text-right">D</th>
                <th className="py-2.5 px-2 text-right">T</th>
                <th className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">{isMy ? 'ပြင်/ဖျက်' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className={`divide-y font-mono tabular-nums ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
              {filteredFighters.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`py-10 text-center font-sans text-xs ${mutedCls}`}>
                    {db.fighters.length === 0
                      ? isMy
                        ? 'Fighter စာရင်း မရှိသေးပါ။ အထက်ပါပုံစံမှ ထည့်သွင်းနိုင်ပါသည်။'
                        : 'No fighters registered yet. Add one above.'
                      : isMy
                        ? 'ရှာဖွေထားသော Fighter မတွေ့ပါ။'
                        : 'No matching fighters found.'}
                  </td>
                </tr>
              ) : (
                filteredFighters.map((f) => {
                  const isEditing = editingFighterSno === f.sno;
                  return (
                    <tr
                      key={f.sno}
                      className={`transition-colors ${
                        isEditing
                          ? isDark
                            ? 'bg-amber-500/15'
                            : 'bg-amber-50/90'
                          : isDark
                            ? 'hover:bg-slate-800/45'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className={`py-2.5 pl-4 pr-2 font-extrabold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                        {f.fighterNo}
                      </td>
                      <td className="py-2.5 px-2 font-sans font-semibold">{f.fighterName}</td>
                      <td className="py-2.5 px-2 text-right">{f.commission}%</td>
                      <td className="py-2.5 px-2 text-right">{f.dRate}</td>
                      <td className="py-2.5 px-2 text-right">{f.tRate}</td>
                      <td className="py-2.5 pl-2 pr-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditFighter(f)}
                            aria-label={isMy ? `${f.fighterNo} ပြင်ဆင်မည်` : `Edit ${f.fighterNo}`}
                            title={isMy ? 'ပြင်ဆင်မည်' : 'Edit'}
                            className={`rounded-md p-1.5 transition-colors ${
                              isDark
                                ? 'text-slate-400 hover:bg-slate-800 hover:text-amber-300'
                                : 'text-slate-500 hover:bg-amber-50 hover:text-amber-700'
                            }`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingFighterSno === f.sno) resetFighterForm();
                              deleteFighter(f.sno);
                              notify(
                                isMy ? `Fighter ${f.fighterNo} ဖျက်ပြီးပါပြီ။` : `Deleted Fighter ${f.fighterNo}.`,
                                'warning',
                              );
                            }}
                            aria-label={isMy ? `${f.fighterNo} ဖျက်မည်` : `Delete ${f.fighterNo}`}
                            title={isMy ? 'ဖျက်မည်' : 'Delete'}
                            className={`rounded-md p-1.5 transition-colors ${
                              isDark
                                ? 'text-slate-400 hover:bg-rose-500/15 hover:text-rose-400'
                                : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* OWNERS PANEL */}
      <section className={`overflow-hidden ${surfaceCls}`}>
        <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 ${dividerCls}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                isDark
                  ? 'border-teal-500/30 bg-teal-500/10 text-teal-400'
                  : 'border-teal-200 bg-teal-50 text-teal-700'
              }`}
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold tracking-tight">
                {isMy ? 'Owner များ (အထက်ဒိုင် / ကာဒိုင်)' : 'Owners (Upper Dealers / Layoff)'}
              </h2>
              <p className={`text-[11px] tabular-nums ${mutedCls}`}>
                {isMy ? `စုစုပေါင်း ${db.owners.length} ဦး` : `${db.owners.length} registered`}
              </p>
            </div>
          </div>

          {db.owners.length > 0 && (
            <div className="relative w-44">
              <Search
                className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedCls}`}
                aria-hidden="true"
              />
              <input
                type="text"
                value={oSearch}
                onChange={(e) => setOSearch(e.target.value)}
                placeholder={isMy ? 'Owner ရှာရန်...' : 'Filter owners…'}
                aria-label={isMy ? 'Owner ရှာရန်' : 'Search owners'}
                className={`h-8 w-full rounded-lg border pl-8 pr-2.5 text-xs focus:outline-none ${
                  isDark
                    ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 focus:border-teal-400'
                    : 'border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-500 focus:border-teal-600 focus:bg-white'
                }`}
              />
            </div>
          )}
        </div>

        {/* Labeled Owner Form */}
        <form
          onSubmit={handleSubmitOwner}
          className={`space-y-3 border-b p-4 ${dividerCls} ${
            isDark ? 'bg-slate-900/45' : 'bg-slate-50/70'
          }`}
        >
          {editingOwnerSno !== undefined && (
            <div className="flex items-center justify-between text-xs">
              <span className={`font-bold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
                {isMy ? `ပြင်ဆင်နေသည် — ${oNo}` : `Editing Owner — ${oNo}`}
              </span>
              <button
                type="button"
                onClick={resetOwnerForm}
                className={`inline-flex items-center gap-1 text-xs font-bold ${mutedCls} hover:underline`}
              >
                <X className="h-3.5 w-3.5" />
                {isMy ? 'ပယ်ဖျက်မည်' : 'Cancel'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-4">
              <label htmlFor="setup-owner-no" className={labelCls}>
                {isMy ? 'ကုဒ် (Code)' : 'Code'}
              </label>
              <input
                id="setup-owner-no"
                value={oNo}
                onChange={(e) => setONo(e.target.value)}
                placeholder="O01"
                className={`${tealInputCls} font-mono font-bold`}
              />
            </div>
            <div className="col-span-8">
              <label htmlFor="setup-owner-name" className={labelCls}>
                {isMy ? 'အမည်' : 'Display Name'}
              </label>
              <input
                id="setup-owner-name"
                value={oName}
                onChange={(e) => setOName(e.target.value)}
                placeholder={isMy ? 'ဥပမာ ဒိုင်ကြီး ၁' : 'e.g. Upper Dealer 1'}
                className={tealInputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2.5 items-end">
            <div className="col-span-3">
              <label htmlFor="setup-owner-com" className={labelCls}>
                {isMy ? 'ကော် (%)' : 'Com %'}
              </label>
              <input
                id="setup-owner-com"
                type="number"
                value={oCom}
                onChange={(e) => setOCom(Number(e.target.value))}
                className={`${tealInputCls} font-mono tabular-nums`}
              />
            </div>
            <div className="col-span-3">
              <label htmlFor="setup-owner-d" className={labelCls}>
                {isMy ? 'တိုက်ရိုက် (D)' : 'D Rate'}
              </label>
              <input
                id="setup-owner-d"
                type="number"
                value={oD}
                onChange={(e) => setOD(Number(e.target.value))}
                className={`${tealInputCls} font-mono tabular-nums`}
              />
            </div>
            <div className="col-span-3">
              <label htmlFor="setup-owner-t" className={labelCls}>
                {isMy ? 'တွတ် (T)' : 'T Rate'}
              </label>
              <input
                id="setup-owner-t"
                type="number"
                value={oT}
                onChange={(e) => setOT(Number(e.target.value))}
                className={`${tealInputCls} font-mono tabular-nums`}
              />
            </div>
            <div className="col-span-3">
              <button
                type="submit"
                className="inline-flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-teal-600 px-3 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-teal-500 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {editingOwnerSno !== undefined
                    ? isMy
                      ? 'ပြင်မည်'
                      : 'Update'
                    : isMy
                      ? 'ထည့်မည်'
                      : 'Add'}
                </span>
              </button>
            </div>
          </div>
        </form>

        {/* Owners Table */}
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr
                className={`border-b text-[11px] font-bold ${dividerCls} ${
                  isDark ? 'bg-slate-900/70 text-slate-400' : 'bg-slate-50 text-slate-600'
                }`}
              >
                <th className="py-2.5 pl-4 pr-2 text-left">{isMy ? 'ကုဒ်' : 'Code'}</th>
                <th className="py-2.5 px-2 text-left">{isMy ? 'အမည်' : 'Name'}</th>
                <th className="py-2.5 px-2 text-right">{isMy ? 'ကော်%' : 'Com%'}</th>
                <th className="py-2.5 px-2 text-right">D</th>
                <th className="py-2.5 px-2 text-right">T</th>
                <th className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">{isMy ? 'ပြင်/ဖျက်' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className={`divide-y font-mono tabular-nums ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
              {filteredOwners.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`py-10 text-center font-sans text-xs ${mutedCls}`}>
                    {db.owners.length === 0
                      ? isMy
                        ? 'Owner စာရင်း မရှိသေးပါ။ အထက်ပါပုံစံမှ ထည့်သွင်းနိုင်ပါသည်။'
                        : 'No owners registered yet. Add one above.'
                      : isMy
                        ? 'ရှာဖွေထားသော Owner မတွေ့ပါ။'
                        : 'No matching owners found.'}
                  </td>
                </tr>
              ) : (
                filteredOwners.map((o) => {
                  const isEditing = editingOwnerSno === o.sno;
                  return (
                    <tr
                      key={o.sno}
                      className={`transition-colors ${
                        isEditing
                          ? isDark
                            ? 'bg-teal-500/15'
                            : 'bg-teal-50/90'
                          : isDark
                            ? 'hover:bg-slate-800/45'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className={`py-2.5 pl-4 pr-2 font-extrabold ${isDark ? 'text-teal-300' : 'text-teal-800'}`}>
                        {o.ownerNo}
                      </td>
                      <td className="py-2.5 px-2 font-sans font-semibold">{o.ownerName}</td>
                      <td className="py-2.5 px-2 text-right">{o.commission}%</td>
                      <td className="py-2.5 px-2 text-right">{o.dRate}</td>
                      <td className="py-2.5 px-2 text-right">{o.tRate}</td>
                      <td className="py-2.5 pl-2 pr-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditOwner(o)}
                            aria-label={isMy ? `${o.ownerNo} ပြင်ဆင်မည်` : `Edit ${o.ownerNo}`}
                            title={isMy ? 'ပြင်ဆင်မည်' : 'Edit'}
                            className={`rounded-md p-1.5 transition-colors ${
                              isDark
                                ? 'text-slate-400 hover:bg-slate-800 hover:text-teal-300'
                                : 'text-slate-500 hover:bg-teal-50 hover:text-teal-700'
                            }`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingOwnerSno === o.sno) resetOwnerForm();
                              deleteOwner(o.sno);
                              notify(
                                isMy ? `Owner ${o.ownerNo} ဖျက်ပြီးပါပြီ။` : `Deleted Owner ${o.ownerNo}.`,
                                'warning',
                              );
                            }}
                            aria-label={isMy ? `${o.ownerNo} ဖျက်မည်` : `Delete ${o.ownerNo}`}
                            title={isMy ? 'ဖျက်မည်' : 'Delete'}
                            className={`rounded-md p-1.5 transition-colors ${
                              isDark
                                ? 'text-slate-400 hover:bg-rose-500/15 hover:text-rose-400'
                                : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
