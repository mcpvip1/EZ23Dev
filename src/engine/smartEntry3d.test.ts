import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  expandCodeNumbers,
  normalizeBurmeseDigits3D,
  parseMessagePaste,
  xInput,
} from './parser.ts';
import { getDynamic3DKeyBarItems } from './smartEntry3d.ts';

describe('Burmese Numeral Support in EZ3D Parser', () => {
  it('normalizes Burmese digits ၀-၉ cleanly', () => {
    assert.equal(normalizeBurmeseDigits3D('၀၁၂၃၄၅၆၇၈၉'), '0123456789');
    assert.equal(normalizeBurmeseDigits3D('၁၂၃+-၁၂၃'), '123+-123');
  });

  it('parses xInput with Burmese digits for R, Brake, and Split-Pricing', () => {
    const r = xInput('၁၂၃+', '၁၀၀');
    assert.ok(r);
    assert.equal(r.displayCode, '123 R');
    assert.equal(r.items.length, 6);
    assert.equal(r.rowTotal, 600);

    const bk = xInput('၅*', '၁၀');
    assert.ok(bk);
    assert.equal(bk.displayCode, '5 BK');
    assert.equal(bk.items.length, 100);
    assert.equal(bk.rowTotal, 1000);

    const split = xInput('၁၂၃/၃၂၁', '၂၀၀/၁၀၀');
    assert.ok(split);
    assert.equal(split.items.length, 6);
    assert.equal(split.rowTotal, 800);
  });

  it('expands Burmese shorthand patterns via expandCodeNumbers', () => {
    const exp = expandCodeNumbers('၄၅+');
    assert.ok(exp);
    assert.equal(exp.displayCode, '45 LP');
    assert.equal(exp.numbers.length, 54);
  });

  it('parses multi-line MessagePaste slips written with Burmese digits', () => {
    const res = parseMessagePaste('၁၂၃+ = ၅၀၀\n၅* = ၁၀၀\n/// = ၂၀၀');
    assert.equal(res.errors.length, 0);
    assert.equal(res.valid.length, 3);
    assert.equal(res.valid[0].rowTotal, 3000);
    assert.equal(res.valid[1].rowTotal, 10000);
    assert.equal(res.valid[2].rowTotal, 2000);
  });
});

describe('Context-Aware Dynamic 3D Key Bar (getDynamic3DKeyBarItems)', () => {
  it('offers TRI and positional prefix starters when input is empty', () => {
    const items = getDynamic3DKeyBarItems('', 'code', '', true);
    assert.deepEqual(
      items.map((i) => i.codeToken),
      ['///', '/dd', '//d'],
    );
    assert.equal(items[0].count, 10);
    assert.equal(items[0].moveFocusTo, 'amount');
    assert.equal(items[1].nextValue, '/');
    assert.equal(items[1].moveFocusTo, 'code');
  });

  it('adapts to 1 typed digit (including Burmese ၅) with Brake, LP, Back/Split/Front pairs', () => {
    const items = getDynamic3DKeyBarItems('၅', 'code', '', true);
    assert.deepEqual(
      items.map((i) => [i.codeToken, i.count]),
      [
        ['5*', 100],
        ['5+', 271],
        ['5//', 10],
        ['/5/', 10],
        ['//5', 10],
      ],
    );
    assert.equal(items.every((i) => i.moveFocusTo === 'amount'), true);

    // Active highlight + exclusion option when already in 5*
    const activeItems = getDynamic3DKeyBarItems('5*', 'code', '', false);
    assert.equal(activeItems.find((i) => i.codeToken === '5*')?.active, true);
    assert.equal(activeItems.some((i) => i.codeToken === '-'), true);
  });

  it('adapts to 2 typed digits with F-Series, B-Series, FB-Series, and exact live LP count', () => {
    const distinct = getDynamic3DKeyBarItems('12', 'code', '', false);
    assert.deepEqual(
      distinct.map((i) => [i.codeToken, i.count]),
      [
        ['12/', 10],
        ['/12', 10],
        ['1/2', 10],
        ['12+', 54],
      ],
    );

    // Pair digits "44" must report exact 28 LP count, not 54
    const pair = getDynamic3DKeyBarItems('44', 'code', '', false);
    assert.equal(pair.find((i) => i.codeToken === '44+')?.count, 28);
  });

  it('adapts to 3 typed digits with exact live counts for distinct, pair, and triple numbers', () => {
    const distinct = getDynamic3DKeyBarItems('123', 'code', '', false);
    assert.deepEqual(
      distinct.map((i) => [i.codeToken, i.count]),
      [
        ['123+', 6],
        ['123++', 24],
        ['123+++', 27],
        ['123/', undefined],
      ],
    );

    // Pair "112": R=3, R-Pair=6, R-All=8
    const pair = getDynamic3DKeyBarItems('112', 'code', '', false);
    assert.equal(pair.find((i) => i.codeToken === '112+')?.count, 3);
    assert.equal(pair.find((i) => i.codeToken === '112++')?.count, 6);
    assert.equal(pair.find((i) => i.codeToken === '112+++')?.count, 8);

    // Active "123+" adds Direct switch-back and Excl (-)
    const activeR = getDynamic3DKeyBarItems('123+', 'code', '', false);
    assert.equal(activeR.find((i) => i.codeToken === '123+')?.active, true);
    assert.equal(activeR.some((i) => i.codeToken === '123'), true);
    assert.equal(activeR.some((i) => i.codeToken === '-'), true);
  });

  it('adapts to 4-to-8 typed digits with exact permutation counts', () => {
    const four = getDynamic3DKeyBarItems('1234', 'code', '', true);
    assert.deepEqual(
      four.map((i) => [i.codeToken, i.count]),
      [
        ['1234+', 24],
        ['1234++', 60],
        ['1234+++', 64],
      ],
    );

    const eight = getDynamic3DKeyBarItems('12345678+', 'code', '', false);
    assert.equal(eight.find((i) => i.codeToken === '12345678+')?.count, 336);
    assert.equal(eight.find((i) => i.codeToken === '12345678+')?.active, true);
    assert.equal(eight.some((i) => i.codeToken === '-'), true);
  });

  it('offers exclusion chaining and live remaining count when code contains "-"', () => {
    const items = getDynamic3DKeyBarItems('123+-123', 'code', '', false);
    assert.equal(items.some((i) => i.codeToken === '-' && i.nextValue === '123+-123-'), true);
    assert.equal(items.find((i) => i.id === 'excl-done')?.count, 5);
  });

  it('offers Split "/" in amount field only when code supports tiered split pricing', () => {
    const withSplit = getDynamic3DKeyBarItems('123', 'amount', '200', false);
    assert.equal(withSplit[0].codeToken, '/');
    assert.equal(withSplit[0].nextValue, '200/');

    // Appending preset after trailing slash produces "200/100"
    const afterSlash = getDynamic3DKeyBarItems('123', 'amount', '200/', false);
    assert.equal(afterSlash.find((i) => i.codeToken === '100')?.nextValue, '200/100');

    // Non-split code "0*" should not suggest "/" split amount
    const noSplit = getDynamic3DKeyBarItems('0*', 'amount', '', false);
    assert.equal(noSplit.some((i) => i.codeToken === '/'), false);
    assert.deepEqual(
      noSplit.map((i) => i.codeToken),
      ['100', '500', '1000', '5000'],
    );
  });
});
