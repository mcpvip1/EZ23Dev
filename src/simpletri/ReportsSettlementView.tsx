import { useEffect, useMemo, useState } from 'react';
import { Download, FlaskConical, History, Printer } from 'lucide-react';
import { useLang } from '../i18n';
import {
  computeCarrySettlement,
  computeCombinedHouseNet,
  computePartyHistory,
  computeSalesSettlement,
} from '../engine/analytics';
import { xBonusNo } from '../engine/bonus';
import { formatNumber, normalizeBurmeseDigits3D } from '../engine/parser';
import type { PartySettlementRow } from '../engine/types';
import { useSimpleTri } from './SimpleTriContext';

type ReportTab = 'salesCarry' | 'sales' | 'carry' | 'partyHistory';

export default function ReportsSettlementView() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const { db, triggerPrint, notify, theme } = useSimpleTri();
  const isDark = theme === 'dark';

  const [subTab, setSubTab] = useState<ReportTab>('salesCarry');
  const [reportDate, setReportDate] = useState(db.calc.gameDate);
  const [whatIfNo, setWhatIfNo] = useState('');

  // Party History (viewSelected) controls
  const [historyKind, setHistoryKind] = useState<'fighter' | 'owner'>('fighter');
  const [historyPartyNo, setHistoryPartyNo] = useState(db.fighters[0]?.fighterNo || '');

  useEffect(() => {
    setReportDate(db.calc.gameDate);
  }, [db.calc.gameDate]);

  const effectiveHistoryPartyNo = useMemo(() => {
    if (historyKind === 'fighter') {
      if (historyPartyNo && db.fighters.some((f) => f.fighterNo === historyPartyNo)) return historyPartyNo;
      return db.fighters[0]?.fighterNo || '';
    }
    if (historyPartyNo && db.owners.some((o) => o.ownerNo === historyPartyNo)) return historyPartyNo;
    return db.owners[0]?.ownerNo || '';
  }, [historyKind, historyPartyNo, db.fighters, db.owners]);

  const savedLuckyNo = useMemo(
    () => db.luckyNos.find((l) => l.gameDate === reportDate)?.no3D || null,
    [db.luckyNos, reportDate],
  );

  const isSimulating = /^\d{3}$/.test(whatIfNo.trim());
  const effectiveLuckyNo = isSimulating ? whatIfNo.trim() : savedLuckyNo;
  const effectiveBonuses = useMemo(
    () => (effectiveLuckyNo ? xBonusNo(effectiveLuckyNo) : []),
    [effectiveLuckyNo],
  );

  const salesRows = useMemo(
    () =>
      computeSalesSettlement({
        bets: db.bets,
        fighters: db.fighters,
        gameDate: reportDate,
        luckyNo: effectiveLuckyNo,
        bonusNos: effectiveBonuses,
      }),
    [db.bets, db.fighters, reportDate, effectiveLuckyNo, effectiveBonuses],
  );

  const carryRows = useMemo(
    () =>
      computeCarrySettlement({
        carries: db.carries,
        owners: db.owners,
        gameDate: reportDate,
        luckyNo: effectiveLuckyNo,
        bonusNos: effectiveBonuses,
      }),
    [db.carries, db.owners, reportDate, effectiveLuckyNo, effectiveBonuses],
  );

  const combined = useMemo(
    () => computeCombinedHouseNet(salesRows, carryRows),
    [salesRows, carryRows],
  );

  const historyRows = useMemo(() => {
    if (!effectiveHistoryPartyNo) return [];
    return computePartyHistory({
      kind: historyKind,
      partyNo: effectiveHistoryPartyNo,
      bets: db.bets,
      carries: db.carries,
      luckyNos: db.luckyNos,
    });
  }, [historyKind, effectiveHistoryPartyNo, db.bets, db.carries, db.luckyNos]);

  const exportCsv = () => {
    const lines = [
      ['Section', 'PartyNo', 'Name', 'Amount', 'Com%', 'ComAmt', 'DRate', 'TRate', 'D-Price', 'T-Price', 'GrossWin', 'GrossBonus', 'NetAmount'].join(','),
      ...salesRows.map((r) =>
        [
          'SALES',
          r.partyNo,
          `"${r.partyName.replace(/"/g, '""')}"`,
          r.amount,
          r.commission,
          Math.round(r.commissionAmount),
          r.dRate,
          r.tRate,
          r.winAmt,
          r.bonusAmt,
          r.grossWinAmount,
          r.grossBonusAmount,
          r.roundedNetAmount,
        ].join(','),
      ),
      ...carryRows.map((r) =>
        [
          'CARRY',
          r.partyNo,
          `"${r.partyName.replace(/"/g, '""')}"`,
          r.amount,
          r.commission,
          Math.round(r.commissionAmount),
          r.dRate,
          r.tRate,
          r.winAmt,
          r.bonusAmt,
          r.grossWinAmount,
          r.grossBonusAmount,
          r.roundedNetAmount,
        ].join(','),
      ),
      `HOUSE_NET,,,,,,,,,,,,${combined.houseNetTotal}`,
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ez3d-settlement-${reportDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(isMy ? 'ရှင်းတမ်း CSV ဖိုင် ထုတ်ယူပြီးပါပြီ။' : 'Settlement CSV exported.', 'success');
  };

  const cardCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100'
    : 'card border-slate-300 bg-white text-slate-900';
  const inpCls = isDark
    ? 'rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none'
    : 'input h-8 px-2.5 py-0 text-xs font-bold text-slate-900';

  const renderSettlementTable = (rows: PartySettlementRow[], kind: 'sales' | 'carry') => {
    const sumAmt = rows.reduce((s, r) => s + r.amount, 0);
    const sumCom = rows.reduce((s, r) => s + r.commissionAmount, 0);
    const sumWin = rows.reduce((s, r) => s + r.winAmt, 0);
    const sumBonus = rows.reduce((s, r) => s + r.bonusAmt, 0);
    const sumNet = Math.round(rows.reduce((s, r) => s + r.netAmount, 0));

    // Sales: Net < 0 is Red (House owes Fighter), Net >= 0 is Emerald/Black
    // Carry: INVERTED! Net >= 0 is Red (House owes Owner), Net < 0 is Emerald/Black
    const netColor = (val: number) => {
      if (kind === 'sales') {
        return val < 0 ? (isDark ? 'text-rose-400' : 'text-rose-700') : isDark ? 'text-emerald-400' : 'text-slate-900';
      }
      return val >= 0 ? (isDark ? 'text-rose-400' : 'text-rose-700') : isDark ? 'text-emerald-400' : 'text-slate-900';
    };

    return (
      <div className="overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead
            className={
              isDark
                ? 'bg-slate-900 text-slate-400'
                : 'bg-slate-50 text-slate-700 border-b border-slate-200'
            }
          >
            <tr>
              <th className="py-2 px-2 text-left">{kind === 'sales' ? 'Fighter' : 'Owner'}</th>
              <th className="py-2 px-2 text-right">{isMy ? 'ငွေပမာဏ' : 'Amount'}</th>
              <th className="py-2 px-2 text-right">{isMy ? 'ကော်မရှင်' : 'Com'}</th>
              <th className="py-2 px-2 text-right">{isMy ? 'တိုက်ရိုက် (D)' : 'D-Price'}</th>
              <th className="py-2 px-2 text-right">{isMy ? 'တွတ် (T)' : 'T-Price'}</th>
              <th className="py-2 px-2 text-right">{isMy ? 'အသားတင်' : 'Net Amount'}</th>
            </tr>
          </thead>
          <tbody className={`divide-y font-mono tabular-nums ${isDark ? 'divide-slate-800/50' : 'divide-slate-100'}`}>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center font-sans text-slate-500">
                  {isMy
                    ? `${reportDate} အတွက် ${kind === 'sales' ? 'အရောင်း' : 'ကာစာရင်း'} မှတ်တမ်း မရှိပါ။`
                    : `No ${kind} records for ${reportDate}.`}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.partyNo} className={isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}>
                  <td className="py-1.5 px-2 font-sans font-bold">
                    {r.partyNo}
                    {r.partyName !== r.partyNo && (
                      <span className="ml-1 text-[11px] font-normal text-slate-400">({r.partyName})</span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-right">{formatNumber(r.amount)}</td>
                  <td className="py-1.5 px-2 text-right text-slate-400">
                    {formatNumber(r.commissionAmount)} ({r.commission}%)
                  </td>
                  <td className="py-1.5 px-2 text-right">{r.winAmt > 0 ? `${formatNumber(r.winAmt)} × ${r.dRate}` : '—'}</td>
                  <td className="py-1.5 px-2 text-right">{r.bonusAmt > 0 ? `${formatNumber(r.bonusAmt)} × ${r.tRate}` : '—'}</td>
                  <td className={`py-1.5 px-2 text-right font-extrabold ${netColor(r.roundedNetAmount)}`}>
                    {formatNumber(r.roundedNetAmount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot
              className={
                isDark
                  ? 'border-t-2 border-slate-700 bg-slate-900 font-extrabold'
                  : 'border-t-2 border-slate-300 bg-slate-100 font-extrabold'
              }
            >
              <tr className="font-mono tabular-nums">
                <td className="py-2 px-2 font-sans">{isMy ? 'စုစုပေါင်း' : 'Total'}</td>
                <td className="py-2 px-2 text-right">{formatNumber(sumAmt)}</td>
                <td className="py-2 px-2 text-right">{formatNumber(sumCom)}</td>
                <td className="py-2 px-2 text-right">{formatNumber(sumWin)}</td>
                <td className="py-2 px-2 text-right">{formatNumber(sumBonus)}</td>
                <td className={`py-2 px-2 text-right ${netColor(sumNet)}`}>{formatNumber(sumNet)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Top Controls + What-If Simulator */}
      <div className={`flex flex-wrap items-center justify-between gap-3 p-3 ${cardCls}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'salesCarry', label: isMy ? 'အရောင်း နှင့် ကာ (ယှဉ်တွဲ)' : 'Sales && Carry (Side-by-Side)' },
              { id: 'sales', label: isMy ? 'အရောင်း ရှင်းတမ်း' : 'Sales Settlement' },
              { id: 'carry', label: isMy ? 'ကာ ရှင်းတမ်း' : 'Carry Settlement' },
              { id: 'partyHistory', label: isMy ? 'လူအလိုက် မှတ်တမ်း' : 'Selected (View Only)' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                subTab === t.id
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

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className={`${inpCls} font-mono`}
          />

          {/* What-If Simulator */}
          <div
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${
              isDark ? 'border-amber-500/40 bg-amber-500/10' : 'border-amber-300 bg-amber-50/90'
            }`}
          >
            <FlaskConical className={`h-3.5 w-3.5 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
            <span className={`text-xs font-bold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
              {isMy ? 'အစမ်းတွက် 3D:' : 'What-If 3D:'}
            </span>
            <input
              value={whatIfNo}
              onChange={(e) => setWhatIfNo(normalizeBurmeseDigits3D(e.target.value).replace(/\D/g, '').slice(0, 3))}
              placeholder={savedLuckyNo || '123'}
              data-testid="reports-whatif-input"
              className={`w-16 rounded border px-1.5 py-0.5 text-center font-mono text-xs font-extrabold focus:outline-none ${
                isDark
                  ? 'border-amber-500/50 bg-slate-950 text-amber-200'
                  : 'border-amber-400 bg-white text-amber-900'
              }`}
            />
            {whatIfNo && (
              <button
                type="button"
                onClick={() => setWhatIfNo('')}
                className={`text-[11px] font-bold ${
                  isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isMy ? 'ရှင်း' : 'Reset'}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className={
              isDark
                ? 'inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700'
                : 'btn btn-outline btn-sm h-8 min-h-0 gap-1 px-2.5 text-xs font-bold'
            }
          >
            <Download className="h-3.5 w-3.5" /> {isMy ? 'CSV ထုတ်' : 'CSV'}
          </button>

          {subTab !== 'partyHistory' && (
            <button
              type="button"
              onClick={() =>
                triggerPrint({
                  type: subTab,
                  gameDate: reportDate,
                  luckyNoOverride: effectiveLuckyNo,
                })
              }
              className="btn btn-amber btn-sm h-8 min-h-0 gap-1 px-3 text-xs font-extrabold"
            >
              <Printer className="h-3.5 w-3.5" /> {isMy ? 'အစီရင်ခံစာ ပရင့်' : 'Print Report'}
            </button>
          )}
        </div>
      </div>

      {/* Active LuckyNo / BonusNo Banner */}
      {subTab !== 'partyHistory' && (
        <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs ${cardCls}`}>
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {isSimulating ? (
                <strong className={isDark ? 'text-amber-400' : 'text-amber-700'}>
                  {isMy ? 'အစမ်းတွက်ချက်မှု (မသိမ်းရသေး)' : 'WHAT-IF SIMULATION (Unsaved)'}
                </strong>
              ) : (
                <strong className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                  {isMy ? 'ထွက်ဂဏန်း (Lucky No)' : 'Saved Lucky No'}
                </strong>
              )}
              :{' '}
              <span className={`font-mono text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {effectiveLuckyNo || (isMy ? 'မထည့်ရသေး' : 'Not Set')}
              </span>
            </span>
            {effectiveBonuses.length > 0 && (
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                {isMy ? 'တွတ်ဂဏန်း (T):' : 'BonusNo (T):'}{' '}
                <span className={`font-mono font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                  {effectiveBonuses.join(', ')}
                </span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <span className="font-sans">
              {isMy ? 'အရောင်း အသားတင်:' : 'Sales Net:'}{' '}
              <strong className="font-mono">{formatNumber(combined.salesNetSum)}</strong>
            </span>
            <span className="font-sans">
              {isMy ? 'ကာ အသားတင်:' : 'Carry Net:'}{' '}
              <strong className="font-mono">{formatNumber(combined.carryNetSum)}</strong>
            </span>
            <span className="font-sans text-sm font-extrabold">
              {isMy ? 'ဒိုင် အသားတင်:' : 'House Net Total:'}{' '}
              <span
                data-testid="reports-house-net"
                className={`font-mono ${
                  combined.houseNetTotal < 0
                    ? isDark
                      ? 'text-rose-400'
                      : 'text-rose-700'
                    : isDark
                      ? 'text-emerald-400'
                      : 'text-emerald-700'
                }`}
              >
                {formatNumber(combined.houseNetTotal)}
              </span>
            </span>
          </div>
        </div>
      )}

      {/* Report Content */}
      {subTab === 'salesCarry' && (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <section className={cardCls}>
            <div className={`flex items-center justify-between border-b px-3 py-2 ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}>
              <h3 className={`text-xs font-extrabold uppercase ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                {isMy
                  ? 'အရောင်း ရှင်းတမ်း — အနီ = Fighter သို့ ပေးရမည်'
                  : 'Sales Settlement — Red = House Owes Fighter'}
              </h3>
            </div>
            {renderSettlementTable(salesRows, 'sales')}
          </section>

          <section className={cardCls}>
            <div className={`flex items-center justify-between border-b px-3 py-2 ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}>
              <h3 className={`text-xs font-extrabold uppercase ${isDark ? 'text-teal-300' : 'text-teal-800'}`}>
                {isMy
                  ? 'ကာ ရှင်းတမ်း — အနီ = Owner သို့ ပေးရမည်'
                  : 'Carry Settlement — Red = House Owes Owner (Inverted)'}
              </h3>
            </div>
            {renderSettlementTable(carryRows, 'carry')}
          </section>
        </div>
      )}

      {subTab === 'sales' && <section className={cardCls}>{renderSettlementTable(salesRows, 'sales')}</section>}
      {subTab === 'carry' && <section className={cardCls}>{renderSettlementTable(carryRows, 'carry')}</section>}

      {/* View-Only Party History */}
      {subTab === 'partyHistory' && (
        <section className={`p-4 space-y-3 ${cardCls}`}>
          <div className="flex flex-wrap items-center gap-3">
            <History className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-extrabold">
              {isMy ? 'လူအလိုက် အကြိမ်စုံ မှတ်တမ်း (ကြည့်ရန်သာ)' : 'Party Multi-Draw History (View Only)'}
            </h3>
            <select
              value={historyKind}
              onChange={(e) => {
                const k = e.target.value as 'fighter' | 'owner';
                setHistoryKind(k);
                setHistoryPartyNo(
                  k === 'fighter' ? db.fighters[0]?.fighterNo || '' : db.owners[0]?.ownerNo || '',
                );
              }}
              className={inpCls}
            >
              <option value="fighter">{isMy ? 'Fighter (အရောင်း)' : 'Fighter (Sales)'}</option>
              <option value="owner">{isMy ? 'Owner (ကာ)' : 'Owner (Carry)'}</option>
            </select>
            <select
              value={effectiveHistoryPartyNo}
              onChange={(e) => setHistoryPartyNo(e.target.value)}
              className={`${inpCls} min-w-44 font-bold`}
            >
              {historyKind === 'fighter'
                ? db.fighters.map((f) => (
                    <option key={f.sno} value={f.fighterNo}>
                      {f.fighterNo} — {f.fighterName}
                    </option>
                  ))
                : db.owners.map((o) => (
                    <option key={o.sno} value={o.ownerNo}>
                      {o.ownerNo} — {o.ownerName}
                    </option>
                  ))}
            </select>
          </div>

          <div className="overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className={isDark ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-600'}>
                <tr>
                  <th className="py-2 px-2 text-left">{isMy ? 'ထွက်ရက်' : 'Game Date'}</th>
                  <th className="py-2 px-2 text-left">{isMy ? 'ထိုးရက်' : 'Bet Day'}</th>
                  <th className="py-2 px-2 text-right">{isMy ? 'ငွေပမာဏ' : 'Amount'}</th>
                  <th className="py-2 px-2 text-right">{isMy ? 'ကော် %' : 'Com %'}</th>
                  <th className="py-2 px-2 text-right">{isMy ? 'အဆ (D/T)' : 'Rate (D/T)'}</th>
                  <th className="py-2 px-2 text-center">{isMy ? 'ထွက်ဂဏန်း' : 'Win No'}</th>
                  <th className="py-2 px-2 text-right">{isMy ? 'ပေါက်ငွေ' : 'Win Price'}</th>
                  <th className="py-2 px-2 text-right">{isMy ? 'အသားတင်' : 'Net Amount'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 font-mono tabular-nums">
                {historyRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center font-sans text-slate-500">
                      {isMy ? 'ဤအမည်အတွက် အကြိမ်စုံ မှတ်တမ်း မရှိသေးပါ။' : 'No historical draw records found for this party.'}
                    </td>
                  </tr>
                ) : (
                  historyRows.map((h) => {
                    const isRed = historyKind === 'fighter' ? h.netAmount < 0 : h.netAmount >= 0;
                    return (
                      <tr key={h.gameDate}>
                        <td className="py-2 px-2 font-bold">{h.gameDate}</td>
                        <td className="py-2 px-2 text-slate-400">{h.betDay}</td>
                        <td className="py-2 px-2 text-right">{formatNumber(h.amount)}</td>
                        <td className="py-2 px-2 text-right">{h.commission}%</td>
                        <td className="py-2 px-2 text-right">
                          {h.dRate}/{h.tRate}
                        </td>
                        <td className={`py-2 px-2 text-center font-bold ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                          {h.winNo}
                        </td>
                        <td className="py-2 px-2 text-right">{formatNumber(h.winPrice)}</td>
                        <td
                          className={`py-2 px-2 text-right font-extrabold ${
                            isRed
                              ? isDark
                                ? 'text-rose-400'
                                : 'text-rose-700'
                              : isDark
                                ? 'text-emerald-400'
                                : 'text-emerald-700'
                          }`}
                        >
                          {formatNumber(h.netAmount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
