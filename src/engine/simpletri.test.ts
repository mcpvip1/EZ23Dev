import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  aggregateDrawBoard,
  computeCarrySettlement,
  computeCashLedgerSplit,
  computeCombinedHouseNet,
  computeKpiSummary,
  computeOverLimitQueue,
  computeSalesSettlement,
  computeTwoOwnerSplit,
} from './analytics.ts';
import { xBonusNo } from './bonus.ts';
import {
  excludeFullNumbersFromParsed,
  formatCurrentTotalCopy,
  formatMessageCopy,
  parseMessagePaste,
  roundOverLimitItem,
  runSelfTests,
  xInput,
  xLimitNo2Code,
} from './parser.ts';

describe('SimpleTri v2.2 ModTran Engine — 20 Automated Self-Tests', () => {
  it('passes all 20/20 built-in verification self-tests', () => {
    const results = runSelfTests();
    assert.equal(results.length, 20);
    for (const r of results) {
      assert.equal(r.passed, true, `Self-test #${r.id} failed (${r.name}): ${r.details}`);
    }
  });

  it('parses multiset R permutations (112+ -> 3, 111+ -> 1) and 4-to-7 digit R/++/+++', () => {
    assert.equal(xInput('112+', '100')?.items.length, 3);
    assert.equal(xInput('111+', '100')?.items.length, 1);
    assert.equal(xInput('1234+', '10')?.items.length, 24);
    assert.equal(xInput('1234++', '10')?.items.length, 60);
    assert.equal(xInput('1234+++', '10')?.items.length, 64);
    assert.equal(xInput('12345+', '10')?.items.length, 60);
    assert.equal(xInput('123456+', '10')?.items.length, 120);
    assert.equal(xInput('1234567+', '10')?.items.length, 210);
  });

  it('parses MessagePaste multi-line chat slips cleanly and isolates bad lines', () => {
    const text = [
      '`No.(4) 16/08/2020 - 14:35',
      '123 R=100',
      '0 BK=50',
      '123/321=200/100',
      '456+=100',
      'invalid_gibberish',
      'Total=6,400',
    ].join('\n');
    const res = parseMessagePaste(text);
    assert.equal(res.valid.length, 4);
    assert.equal(res.errors.length, 1);
    assert.equal(res.valid[0].rowTotal, 600);
    assert.equal(res.valid[1].rowTotal, 5000);
    assert.equal(res.valid[2].rowTotal, 800);
    assert.equal(res.valid[3].rowTotal, 600);
  });

  it('compresses Over-Limit numbers via xLimitNo2Code (TRI, full R, and 2-tier split)', () => {
    const triples = Array.from({ length: 10 }, (_, d) => ({ no3D: `${d}${d}${d}`, overAmt: 100 }));
    const rFamily = ['123', '132', '213', '231', '312', '321'].map((no3D) => ({ no3D, overAmt: 200 }));
    const splitFamily = [
      { no3D: '456', overAmt: 500 },
      { no3D: '465', overAmt: 100 },
      { no3D: '546', overAmt: 100 },
      { no3D: '564', overAmt: 100 },
      { no3D: '645', overAmt: 100 },
      { no3D: '654', overAmt: 100 },
    ];
    const compressed = xLimitNo2Code([...triples, ...rFamily, ...splitFamily]);
    assert.equal(compressed.length, 3);
    assert.ok(compressed.some((c) => c.displayCode === 'TRI' && c.rowTotal === 1000));
    assert.ok(compressed.some((c) => c.displayCode === '123 R' && c.rowTotal === 1200));
    assert.ok(compressed.some((c) => c.displayCode === '456' && c.amountExpr === '500/100' && c.rowTotal === 1000));

    const rounded = roundOverLimitItem(compressed[0], 50);
    assert.equal(rounded.rowTotal % 50, 0);
  });

  it('computes Float64Array(1000) risk board, 9-row KPI gS, bResult/cResult settlement, 2-owner split, and cash ledger', () => {
    const gameDate = '2026-11-25';
    const bets = [
      {
        id: 1,
        gameDate,
        betDay: gameDate,
        betDateTime: '25/11/2026 10:00',
        customerNo: 'F01',
        no3D: '123',
        amount: 8000,
        commission: 15,
        dRate: 500,
        tRate: 10,
        codeNo: '123',
        code3D: '123',
        sno: 1,
        groupId: 1,
        edited: 0 as const,
      },
      {
        id: 2,
        gameDate,
        betDay: gameDate,
        betDateTime: '25/11/2026 10:05',
        customerNo: 'F01',
        no3D: '124',
        amount: 2000,
        commission: 15,
        dRate: 500,
        tRate: 10,
        codeNo: '124',
        code3D: '124',
        sno: 2,
        groupId: 1,
        edited: 0 as const,
      },
    ];
    const carries = [
      {
        id: 1,
        gameDate,
        betDay: gameDate,
        betDateTime: '25/11/2026 10:10',
        ownerNo: 'O01',
        no3D: '123',
        amount: 3000,
        commission: 18,
        dRate: 550,
        tRate: 10,
        codeNo: '123',
        code3D: '123',
        sno: 1,
        groupId: 1,
        edited: 0 as const,
      },
    ];

    const board = aggregateDrawBoard(bets, carries, gameDate);
    assert.equal(board.totalSales, 10000);
    assert.equal(board.totalCarry, 3000);
    assert.equal(board.netSales, 7000);
    assert.equal(board.netHeld[123], 5000);

    const ol = computeOverLimitQueue(board, 4000);
    assert.equal(ol.length, 1);
    assert.equal(ol[0].displayCode, '123');
    assert.equal(ol[0].overAmt, 1000);

    const split = computeTwoOwnerSplit([{ no3D: '123', overAmt: 1000 }], 60, 30);
    assert.equal(split[0].owner1Amt, 600);
    assert.equal(split[0].bal1, 400);
    assert.equal(split[0].owner2Amt, 300);
    assert.equal(split[0].finalBalance, 100);

    const kpi = computeKpiSummary({
      board,
      calc: { id: 'default', gameDate, limit: 4000, commission: 15, dRate: 500, tRate: 10 },
      luckyNo: '123',
      bonusNos: xBonusNo('123'),
    });
    assert.equal(kpi.netSales, 7000);
    assert.equal(kpi.commissionAmount, 1050);
    assert.equal(kpi.grossProfit, 5950);
    assert.equal(kpi.dtPayout, 5000 * 500 + 2000 * 10);

    const salesRes = computeSalesSettlement({
      bets,
      fighters: [{ sno: 1, fighterNo: 'F01', fighterName: 'Ko Aung', commission: 15, dRate: 500, tRate: 10 }],
      gameDate,
      luckyNo: '123',
    });
    const carryRes = computeCarrySettlement({
      carries,
      owners: [{ sno: 1, ownerNo: 'O01', ownerName: 'U Ba', commission: 18, dRate: 550, tRate: 10 }],
      gameDate,
      luckyNo: '123',
    });
    assert.equal(salesRes[0].winAmt, 8000);
    assert.equal(salesRes[0].bonusAmt, 2000);
    assert.equal(carryRes[0].winAmt, 3000);

    const combined = computeCombinedHouseNet(salesRes, carryRes);
    assert.equal(combined.houseNetTotal, combined.salesNetSum - combined.carryNetSum);

    const cash = computeCashLedgerSplit(board.netHeld, 3000);
    assert.equal(cash.cash1[123], 3000);
    assert.equal(cash.cash2[123], 2000);

    const msg = formatMessageCopy([{ displayCode: '123 R', amountExpr: '100', rowTotal: 600 }], 'carry');
    assert.ok(msg.startsWith('`Q'));
    const cur = formatCurrentTotalCopy({
      partyNo: 'F01',
      totalAmount: 10000,
      luckyNo: '123',
      dAmt: 8000,
      tAmt: 2000,
      netAmount: -12500,
      kind: 'bet',
    });
    assert.ok(cur.includes('(-) You = -12,500'));
  });

  it('Live staged sales & carry immediately update DrawBoard and Over-Limit queue', () => {
    const gameDate = '2026-06-01';
    const stagedSales = [
      {
        tempId: 's1',
        rawCodeNo: '123',
        displayCode: '123',
        amountExpr: '5000',
        rowTotal: 5000,
        items: [{ no3D: '123', amount: 5000 }],
        ruleTag: 'Direct',
      },
    ];
    const stagedCarry = [
      {
        tempId: 'c1',
        rawCodeNo: '123',
        displayCode: '123',
        amountExpr: '1500',
        rowTotal: 1500,
        items: [{ no3D: '123', amount: 1500 }],
        ruleTag: 'Direct',
      },
    ];

    const liveBoard = aggregateDrawBoard([], [], gameDate, stagedSales, stagedCarry);
    assert.equal(liveBoard.totalSales, 5000);
    assert.equal(liveBoard.totalCarry, 1500);
    assert.equal(liveBoard.netSales, 3500);
    assert.equal(liveBoard.netHeld[123], 3500);

    const ol = computeOverLimitQueue(liveBoard, 2000);
    assert.equal(ol.length, 1);
    assert.equal(ol[0].overAmt, 1500);
  });

  it('excludeFullNumbersFromParsed removes blocked numbers and keeps remaining non-blocked numbers cleanly', () => {
    const tri = xInput('///', '100');
    assert.ok(tri);
    const triFiltered = excludeFullNumbersFromParsed(tri, new Set(['999']));
    assert.ok(triFiltered);
    assert.equal(triFiltered.displayCode, 'TRI (-) 999');
    assert.equal(triFiltered.rawCodeNo, '///-999');
    assert.equal(triFiltered.items.length, 9);
    assert.equal(triFiltered.rowTotal, 900);
    assert.ok(!triFiltered.items.some((i) => i.no3D === '999'));

    const chained = xInput('123+-321', '100');
    assert.ok(chained);
    const chainedFiltered = excludeFullNumbersFromParsed(chained, new Set(['123']));
    assert.ok(chainedFiltered);
    assert.equal(chainedFiltered.items.length, 4);
    assert.equal(chainedFiltered.rowTotal, 400);
    assert.ok(!chainedFiltered.items.some((i) => i.no3D === '123' || i.no3D === '321'));

    const split = xInput('123', '200/100');
    assert.ok(split);
    const splitFiltered = excludeFullNumbersFromParsed(split, new Set(['123']));
    assert.ok(splitFiltered);
    assert.equal(splitFiltered.items.length, 5);
    assert.equal(splitFiltered.rowTotal, 500);
    assert.ok(!splitFiltered.items.some((i) => i.no3D === '123'));

    const single = xInput('999', '100');
    assert.ok(single);
    assert.equal(excludeFullNumbersFromParsed(single, new Set(['999'])), null);
  });
});

