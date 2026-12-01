import React from 'react';
import { useLang } from '../i18n';
import {
  computeCarrySettlement,
  computeCombinedHouseNet,
  computeSalesSettlement,
} from '../engine/analytics';
import { formatNumber } from '../engine/parser';
import { useSimpleTri } from './SimpleTriContext';

/**
 * Print-Only Sheet Host supporting all 7 EZ3D print layouts:
 * 1. rptBetCode   2. rptCarryCode  3. rptSales      4. rptCarry
 * 5. rptSalesCarry (landscape)     6. tmpCReport    7. tmpLReport (20-col A4 ledger)
 */
export default function PrintSheets() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const { db, printRequest } = useSimpleTri();
  if (!printRequest) return null;

  return (
    <div className="hidden print:block print-sheet bg-white text-black p-2 text-[11px]">
      {printRequest.type === 'betCode' && (() => {
        const rows = db.betCodes.filter(
          (r) => r.gameDate === printRequest.gameDate && r.customerNo === printRequest.partyNo,
        );
        const total = rows.reduce((s, r) => s + r.rowTotal, 0);
        return (
          <div>
            <h1 className="text-base font-bold">
              {isMy ? 'EZ3D — အရောင်းစလစ် စာရင်း' : 'EZ3D — Bet Slip Report'}
            </h1>
            <p className="mb-2">
              {isMy ? 'ထွက်ရက်' : 'Game Date'}: {printRequest.gameDate} · Fighter: {printRequest.partyNo}
            </p>
            <table className="w-full border-collapse border border-black font-mono">
              <thead>
                <tr>
                  <th className="border border-black px-1 py-0.5 text-left">{isMy ? 'အုပ်စု' : 'Group'}</th>
                  <th className="border border-black px-1 py-0.5 text-left">{isMy ? 'အချိန်' : 'Time'}</th>
                  <th className="border border-black px-1 py-0.5 text-left">{isMy ? '3D ဂဏန်း' : 'Code 3D'}</th>
                  <th className="border border-black px-1 py-0.5 text-right">{isMy ? 'ထိုးငွေ' : 'Amount'}</th>
                  <th className="border border-black px-1 py-0.5 text-right">{isMy ? 'စုစုပေါင်း' : 'Row Total'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.sno}>
                    <td className="border border-black px-1 py-0.5">#{r.groupId}</td>
                    <td className="border border-black px-1 py-0.5">{r.betDateTime}</td>
                    <td className="border border-black px-1 py-0.5">{r.code3D}{r.edited ? ' *' : ''}</td>
                    <td className="border border-black px-1 py-0.5 text-right">{r.amount}</td>
                    <td className="border border-black px-1 py-0.5 text-right">{formatNumber(r.rowTotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td colSpan={4} className="border border-black px-1 py-1 text-right">
                    {isMy ? 'စုစုပေါင်း' : 'Total'}
                  </td>
                  <td className="border border-black px-1 py-1 text-right">{formatNumber(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        );
      })()}

      {printRequest.type === 'carryCode' && (() => {
        const rows = db.carryCodes.filter(
          (r) => r.gameDate === printRequest.gameDate && r.ownerNo === printRequest.partyNo,
        );
        const total = rows.reduce((s, r) => s + r.rowTotal, 0);
        return (
          <div>
            <h1 className="text-base font-bold">
              {isMy ? 'EZ3D — ကာစလစ် စာရင်း' : 'EZ3D — Carry Slip Report'}
            </h1>
            <p className="mb-2">
              {isMy ? 'ထွက်ရက်' : 'Game Date'}: {printRequest.gameDate} · Owner: {printRequest.partyNo}
            </p>
            <table className="w-full border-collapse border border-black font-mono">
              <thead>
                <tr>
                  <th className="border border-black px-1 py-0.5 text-left">{isMy ? 'အုပ်စု' : 'Group'}</th>
                  <th className="border border-black px-1 py-0.5 text-left">{isMy ? 'အချိန်' : 'Time'}</th>
                  <th className="border border-black px-1 py-0.5 text-left">{isMy ? '3D ဂဏန်း' : 'Code 3D'}</th>
                  <th className="border border-black px-1 py-0.5 text-right">{isMy ? 'ကာငွေ' : 'Amount'}</th>
                  <th className="border border-black px-1 py-0.5 text-right">{isMy ? 'စုစုပေါင်း' : 'Row Total'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.sno}>
                    <td className="border border-black px-1 py-0.5">#{r.groupId}</td>
                    <td className="border border-black px-1 py-0.5">{r.betDateTime}</td>
                    <td className="border border-black px-1 py-0.5">{r.code3D}{r.edited ? ' *' : ''}</td>
                    <td className="border border-black px-1 py-0.5 text-right">{r.amount}</td>
                    <td className="border border-black px-1 py-0.5 text-right">{formatNumber(r.rowTotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td colSpan={4} className="border border-black px-1 py-1 text-right">
                    {isMy ? 'စုစုပေါင်း' : 'Total'}
                  </td>
                  <td className="border border-black px-1 py-1 text-right">{formatNumber(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        );
      })()}

      {(printRequest.type === 'sales' ||
        printRequest.type === 'carry' ||
        printRequest.type === 'salesCarry') && (() => {
        const luckyNo =
          printRequest.luckyNoOverride ??
          db.luckyNos.find((l) => l.gameDate === printRequest.gameDate)?.no3D ??
          null;
        const salesRows = computeSalesSettlement({
          bets: db.bets,
          fighters: db.fighters,
          gameDate: printRequest.gameDate,
          luckyNo,
        });
        const carryRows = computeCarrySettlement({
          carries: db.carries,
          owners: db.owners,
          gameDate: printRequest.gameDate,
          luckyNo,
        });
        const combined = computeCombinedHouseNet(salesRows, carryRows);
        return (
          <div className="space-y-3">
            <div className="flex justify-between border-b border-black pb-1">
              <h1 className="text-base font-bold">
                EZ3D —{' '}
                {printRequest.type === 'sales'
                  ? isMy
                    ? 'အရောင်း ရှင်းတမ်း'
                    : 'Sales Settlement'
                  : printRequest.type === 'carry'
                    ? isMy
                      ? 'ကာစာရင်း ရှင်းတမ်း'
                      : 'Carry Settlement'
                    : isMy
                      ? 'အရောင်း နှင့် ကာ ရှင်းတမ်း'
                      : 'Sales & Carry Settlement'}
              </h1>
              <span className="font-mono">
                {isMy ? 'ထွက်ရက်' : 'Date'}: {printRequest.gameDate} · {isMy ? 'ပေါက်ဂဏန်း' : 'Lucky No'}: {luckyNo || '---'}
              </span>
            </div>

            <div className={printRequest.type === 'salesCarry' ? 'grid grid-cols-2 gap-4' : ''}>
              {printRequest.type !== 'carry' && (
                <div>
                  <h2 className="font-bold mb-1">{isMy ? 'အရောင်းရှင်းတမ်း' : 'Sales Settlement'}</h2>
                  <table className="w-full border-collapse border border-black font-mono text-[10px]">
                    <thead>
                      <tr>
                        <th className="border border-black px-1 text-left">Fighter</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'ငွေ' : 'Amt'}</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'ကော်' : 'Com'}</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'တိုက်' : 'D'}</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'တွတ်' : 'T'}</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'အသားတင်' : 'Net'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salesRows.map((r) => (
                        <tr key={r.partyNo}>
                          <td className="border border-black px-1">{r.partyNo}</td>
                          <td className="border border-black px-1 text-right">{formatNumber(r.amount)}</td>
                          <td className="border border-black px-1 text-right">{formatNumber(r.commissionAmount)}</td>
                          <td className="border border-black px-1 text-right">{formatNumber(r.winAmt)}</td>
                          <td className="border border-black px-1 text-right">{formatNumber(r.bonusAmt)}</td>
                          <td className="border border-black px-1 text-right font-bold">{formatNumber(r.roundedNetAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {printRequest.type !== 'sales' && (
                <div>
                  <h2 className="font-bold mb-1">{isMy ? 'ကာစာရင်း ရှင်းတမ်း' : 'Carry Settlement'}</h2>
                  <table className="w-full border-collapse border border-black font-mono text-[10px]">
                    <thead>
                      <tr>
                        <th className="border border-black px-1 text-left">Owner</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'ငွေ' : 'Amt'}</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'ကော်' : 'Com'}</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'တိုက်' : 'D'}</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'တွတ်' : 'T'}</th>
                        <th className="border border-black px-1 text-right">{isMy ? 'အသားတင်' : 'Net'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {carryRows.map((r) => (
                        <tr key={r.partyNo}>
                          <td className="border border-black px-1">{r.partyNo}</td>
                          <td className="border border-black px-1 text-right">{formatNumber(r.amount)}</td>
                          <td className="border border-black px-1 text-right">{formatNumber(r.commissionAmount)}</td>
                          <td className="border border-black px-1 text-right">{formatNumber(r.winAmt)}</td>
                          <td className="border border-black px-1 text-right">{formatNumber(r.bonusAmt)}</td>
                          <td className="border border-black px-1 text-right font-bold">{formatNumber(r.roundedNetAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {printRequest.type === 'salesCarry' && (
              <div className="border-t-2 border-black pt-1 text-right font-mono text-sm font-bold">
                {isMy ? 'ဒိုင် အသားတင် စုစုပေါင်း' : 'House Net Total'}: {formatNumber(combined.houseNetTotal)}
              </div>
            )}
          </div>
        );
      })()}

      {printRequest.type === 'tmpCReport' && (
        <div>
          <h1 className="text-base font-bold">
            {isMy ? 'EZ3D — ကာစာရင်း စာရွက်' : 'EZ3D — Carry Sheet'}
          </h1>
          <p className="mb-2">
            {isMy ? 'ထွက်ရက်' : 'Game Date'}: {printRequest.gameDate} · Owner: {printRequest.ownerNo}
          </p>
          <table className="w-full border-collapse border border-black font-mono">
            <thead>
              <tr>
                <th className="border border-black px-1 py-0.5 text-left">#</th>
                <th className="border border-black px-1 py-0.5 text-left">{isMy ? 'ဂဏန်း' : 'No'}</th>
                <th className="border border-black px-1 py-0.5 text-right">{isMy ? 'ကာငွေ' : 'Amount'}</th>
                <th className="border border-black px-1 py-0.5 text-right">{isMy ? 'စုစုပေါင်း' : 'Total'}</th>
              </tr>
            </thead>
            <tbody>
              {printRequest.lines.map((l, idx) => (
                <tr key={l.tempId}>
                  <td className="border border-black px-1 py-0.5">{idx + 1}</td>
                  <td className="border border-black px-1 py-0.5">{l.displayCode}</td>
                  <td className="border border-black px-1 py-0.5 text-right">{l.amountExpr}</td>
                  <td className="border border-black px-1 py-0.5 text-right">{formatNumber(l.rowTotal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold">
                <td colSpan={3} className="border border-black px-1 py-1 text-right">
                  {isMy ? 'စုစုပေါင်း' : 'Total'}
                </td>
                <td className="border border-black px-1 py-1 text-right">
                  {formatNumber(printRequest.lines.reduce((s, l) => s + l.rowTotal, 0))}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {printRequest.type === 'tmpLReport' && (
        <div>
          <h1 className="text-sm font-bold mb-1">
            {printRequest.title} · {isMy ? 'ထွက်ရက်' : 'Date'}: {printRequest.gameDate} · {isMy ? 'ကန့်သတ်ငွေ' : 'Limit'}:{' '}
            {formatNumber(printRequest.limit)}
          </h1>
          <table className="w-full border-collapse border border-black font-mono text-[8px]">
            <tbody>
              {Array.from({ length: 100 }, (_, r) => (
                <tr key={r}>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => {
                    const idx = c * 100 + r;
                    const val = printRequest.values[idx];
                    return (
                      <React.Fragment key={c}>
                        <td className="border border-black px-0.5 text-center font-bold">
                          {String(idx).padStart(3, '0')}
                        </td>
                        <td className="border border-black px-0.5 text-right">
                          {val !== 0 ? formatNumber(val) : ''}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
