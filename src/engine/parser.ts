/**
 * SimpleTri Web v2.2 — Complete ModTran Parser, Compressor, Messaging Codec & 20 Self-Tests
 *
 * Implements ALL 15 shorthand patterns:
 *  1. ddd       -> Direct (1)
 *  2. ///       -> Triples TRI (10)
 *  3. d*        -> Brake d BK (100)
 *  4. dd/       -> F-Series (10)
 *  5. d/d       -> FB-Series (10)
 *  6. /dd       -> B-Series (10)
 *  7. d//       -> Back-Pair Series (10)
 *  8. /d/       -> Split-Pair Series (10)
 *  9. //d       -> Front-Pair Series (10)
 * 10. d+        -> 1-Digit LP (271)
 * 11. ab+       -> 2-Digit Distinct LP (54)
 * 12. aa+       -> 2-Digit Pair LP (28)
 * 13. d..d+     -> 3-to-8-digit R Permutations (6, 24, 60, 120, 210, 336; multiset 112+->3, 111+->1)
 * 14. d..d++    -> 3-to-8-digit R Pair excl. triples n^3 - n (24..504)
 * 15. d..d+++   -> 3-to-8-digit R Pair Tri n^3 (27..512)
 * Plus:
 * - Exclusions (-)
 * - All 4 `/` tiered split-pricing patterns
 * - MessagePaste multi-line chat parser
 * - xLimitNo2Code smart compressor + xSort + xRound
 * - 20 Automated Self-Tests
 */

import { xBonusNo } from './bonus.ts';
import type {
  OverLimitItem,
  ParsedEntry,
  ParsedItem,
  SelfTestResult,
  StagedLine,
} from './types.ts';

const BURMESE_DIGITS_3D: Readonly<Record<string, string>> = {
  '၀': '0',
  '၁': '1',
  '၂': '2',
  '၃': '3',
  '၄': '4',
  '၅': '5',
  '၆': '6',
  '၇': '7',
  '၈': '8',
  '၉': '9',
};

export function normalizeBurmeseDigits3D(input: string): string {
  return input.replace(/[၀-၉]/g, (ch) => BURMESE_DIGITS_3D[ch] ?? ch);
}

function digitSignature(no3D: string): string {
  return no3D.split('').sort().join('');
}

export function getUnique3Permutations(digits: string): string[] {
  const chars = digits.split('');
  const n = chars.length;
  const result = new Set<string>();
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      for (let k = 0; k < n; k++) {
        if (k === i || k === j) continue;
        result.add(chars[i] + chars[j] + chars[k]);
      }
    }
  }
  return Array.from(result).sort();
}

function getUniqueDigits(digits: string): string[] {
  return Array.from(new Set(digits.split(''))).sort();
}

function expandBasePattern(rawBase: string): {
  numbers: string[];
  displayCode: string;
  ruleTag: string;
} | null {
  const expr = normalizeBurmeseDigits3D(rawBase).trim().toUpperCase();
  if (!expr) return null;

  // Normalize display aliases (TRI, d BK, d LP, ddd R) so paste/re-parse works identically
  const normalized = expr
    .replace(/^TRI$/i, '///')
    .replace(/^(\d)\s*BK$/i, '$1*')
    .replace(/^(\d{1,2})\s*LP$/i, '$1+')
    .replace(/^(\d{3,8})\s*R$/i, '$1+');

  // 1. Direct: ddd
  if (/^\d{3}$/.test(normalized)) {
    return { numbers: [normalized], displayCode: normalized, ruleTag: 'Direct (1)' };
  }

  // 2. Triples: ///
  if (normalized === '///') {
    const numbers = Array.from({ length: 10 }, (_, d) => `${d}${d}${d}`);
    return { numbers, displayCode: 'TRI', ruleTag: 'Triples (10)' };
  }

  // 3. Brake: d* (100 numbers where (a+b+c) % 10 === d)
  if (/^\d\*$/.test(normalized)) {
    const target = Number(normalized[0]);
    const numbers: string[] = [];
    for (let a = 0; a <= 9; a++) {
      for (let b = 0; b <= 9; b++) {
        for (let c = 0; c <= 9; c++) {
          if ((a + b + c) % 10 === target) {
            numbers.push(`${a}${b}${c}`);
          }
        }
      }
    }
    return { numbers, displayCode: `${target} BK`, ruleTag: `Brake ${target} (100)` };
  }

  // 4. F-Series: dd/
  if (/^\d{2}\/$/.test(normalized)) {
    const prefix = normalized.slice(0, 2);
    const numbers = Array.from({ length: 10 }, (_, d) => `${prefix}${d}`);
    return { numbers, displayCode: normalized, ruleTag: 'F-Series (10)' };
  }

  // 5. FB-Series: d/d
  if (/^\d\/\d$/.test(normalized)) {
    const a = normalized[0];
    const c = normalized[2];
    const numbers = Array.from({ length: 10 }, (_, d) => `${a}${d}${c}`);
    return { numbers, displayCode: normalized, ruleTag: 'FB-Series (10)' };
  }

  // 6. B-Series: /dd
  if (/^\/\d{2}$/.test(normalized)) {
    const suffix = normalized.slice(1);
    const numbers = Array.from({ length: 10 }, (_, d) => `${d}${suffix}`);
    return { numbers, displayCode: normalized, ruleTag: 'B-Series (10)' };
  }

  // 7. Back-Pair Series: d//
  if (/^\d\/\/$/.test(normalized)) {
    const a = normalized[0];
    const numbers = Array.from({ length: 10 }, (_, d) => `${a}${d}${d}`);
    return { numbers, displayCode: normalized, ruleTag: 'Back-Pair (10)' };
  }

  // 8. Split-Pair Series: /d/
  if (/^\/\d\/$/.test(normalized)) {
    const b = normalized[1];
    const numbers = Array.from({ length: 10 }, (_, d) => `${d}${b}${d}`);
    return { numbers, displayCode: normalized, ruleTag: 'Split-Pair (10)' };
  }

  // 9. Front-Pair Series: //d
  if (/^\/\/\d$/.test(normalized)) {
    const c = normalized[2];
    const numbers = Array.from({ length: 10 }, (_, d) => `${d}${d}${c}`);
    return { numbers, displayCode: normalized, ruleTag: 'Front-Pair (10)' };
  }

  // 10. 1-Digit LP: d+ (271 numbers containing at least one d)
  if (/^\d\+$/.test(normalized)) {
    const target = normalized[0];
    const numbers: string[] = [];
    for (let i = 0; i < 1000; i++) {
      const s = String(i).padStart(3, '0');
      if (s.includes(target)) numbers.push(s);
    }
    return { numbers, displayCode: `${target} LP`, ruleTag: `1-Digit LP (${numbers.length})` };
  }

  // 11 & 12. 2-Digit LP: ab+ (54 distinct) or aa+ (28 pair)
  if (/^\d{2}\+$/.test(normalized)) {
    const ab = normalized.slice(0, 2);
    const set = new Set<string>();
    for (let d = 0; d <= 9; d++) {
      for (const p of getUnique3Permutations(`${ab}${d}`)) {
        set.add(p);
      }
    }
    const numbers = Array.from(set).sort();
    const isPair = ab[0] === ab[1];
    return {
      numbers,
      displayCode: `${ab} LP`,
      ruleTag: isPair ? `2-Digit Pair LP (${numbers.length})` : `2-Digit LP (${numbers.length})`,
    };
  }

  // 13. R Permutations: d...d+ (3 to 8 digits)
  if (/^\d{3,8}\+$/.test(normalized)) {
    const digits = normalized.slice(0, -1);
    const numbers = getUnique3Permutations(digits);
    return {
      numbers,
      displayCode: `${digits} R`,
      ruleTag: `R Perm (${numbers.length})`,
    };
  }

  // 14. R Pair (++): d...d++ (3 to 8 digits, n^3 - n, excluding triples)
  if (/^\d{3,8}\+\+$/.test(normalized)) {
    const digits = normalized.slice(0, -2);
    const uniq = getUniqueDigits(digits);
    const numbers: string[] = [];
    for (const a of uniq) {
      for (const b of uniq) {
        for (const c of uniq) {
          if (a === b && b === c) continue;
          numbers.push(`${a}${b}${c}`);
        }
      }
    }
    return {
      numbers,
      displayCode: `${digits}++`,
      ruleTag: `R Pair (${numbers.length})`,
    };
  }

  // 15. R Pair Tri (+++): d...d+++ (3 to 8 digits, full n^3 Cartesian product)
  if (/^\d{3,8}\+\+\+$/.test(normalized)) {
    const digits = normalized.slice(0, -3);
    const uniq = getUniqueDigits(digits);
    const numbers: string[] = [];
    for (const a of uniq) {
      for (const b of uniq) {
        for (const c of uniq) {
          numbers.push(`${a}${b}${c}`);
        }
      }
    }
    return {
      numbers,
      displayCode: `${digits}+++`,
      ruleTag: `R Pair Tri (${numbers.length})`,
    };
  }

  return null;
}

/**
 * Expand a shorthand pattern WITHOUT pricing (used for Hot No, Full No, and Quick Inspector).
 */
export function expandCodeNumbers(rawExpr: string): {
  numbers: string[];
  displayCode: string;
  ruleTag: string;
} | null {
  const trimmed = normalizeBurmeseDigits3D(rawExpr).trim();
  if (!trimmed) return null;

  // Handle exclusions: <base>-<excl1>-<excl2> or <base> (-) <excl1>,<excl2>
  const normalizedExcl = trimmed.replace(/\(\s*-\s*\)/g, '-');
  const dashIdx = normalizedExcl.indexOf('-');
  if (dashIdx > 0) {
    const basePart = normalizedExcl.slice(0, dashIdx).trim();
    const exclPart = normalizedExcl.slice(dashIdx + 1).trim();
    const base = expandBasePattern(basePart);
    if (!base) return null;

    const exclTokens = exclPart
      .split(/[-,\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (exclTokens.length === 0 || !exclTokens.every((t) => /^\d{3}$/.test(t))) {
      return null;
    }

    const exclSet = new Set(exclTokens);
    const filtered = base.numbers.filter((n) => !exclSet.has(n));
    if (filtered.length === 0) return null;

    return {
      numbers: filtered,
      displayCode: `${base.displayCode} (-) ${exclTokens.join(',')}`,
      ruleTag: `${base.ruleTag} - ${exclTokens.length}`,
    };
  }

  return expandBasePattern(trimmed);
}

function parsePositiveNumber(s: string): number | null {
  const cleaned = normalizeBurmeseDigits3D(s).replace(/,/g, '').trim();
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0) return null;
  return val;
}

/**
 * Complete ModTran xInput parser:
 * Handles all 15 shorthand rules, `-` exclusions, and all 4 `/` tiered split-pricing patterns.
 */
export function xInput(rawNoInput: string, rawAmountInput: string | number): ParsedEntry | null {
  const rawNo = normalizeBurmeseDigits3D(rawNoInput).trim();
  const rawAmt = normalizeBurmeseDigits3D(String(rawAmountInput)).trim();
  if (!rawNo || !rawAmt) return null;

  const hasSlashPrice = rawAmt.includes('/');

  // Case A: Tiered Split-Pricing with '/' in amount (e.g. 123 @ 200/100, 123/321 @ 200/100, 123/321/ @ 200/100/50, 123/132/321 @ 200/100)
  if (hasSlashPrice) {
    // Allow optional exclusions on split-priced expressions too (e.g., 123-321 @ 200/100)
    const normalizedExcl = rawNo.replace(/\(\s*-\s*\)/g, '-');
    const dashIdx = normalizedExcl.indexOf('-');
    const numPart = dashIdx > 0 ? normalizedExcl.slice(0, dashIdx).trim() : normalizedExcl;
    const exclTokens =
      dashIdx > 0
        ? normalizedExcl
            .slice(dashIdx + 1)
            .split(/[-,\s]+/)
            .map((t) => t.trim())
            .filter(Boolean)
        : [];
    if (exclTokens.some((t) => !/^\d{3}$/.test(t))) return null;
    const exclSet = new Set(exclTokens);

    const trailingSlash = numPart.endsWith('/');
    const numTokens = numPart
      .split('/')
      .map((t) => t.trim())
      .filter(Boolean);

    if (numTokens.length === 0 || !numTokens.every((t) => /^\d{3}$/.test(t))) {
      return null;
    }

    // All listed numbers must belong to the same 3-digit permutation multiset
    const baseSig = digitSignature(numTokens[0]);
    if (!numTokens.every((t) => digitSignature(t) === baseSig)) {
      return null;
    }

    const pricesRaw = rawAmt.split('/').map((p) => parsePositiveNumber(p));
    if (pricesRaw.length < 2 || pricesRaw.some((p) => p === null)) return null;
    const prices = pricesRaw as number[];

    const allPerms = getUnique3Permutations(numTokens[0]);
    const assigned = new Map<string, number>();

    // Determine positional tiering vs shared-straight tiering
    const isPositional =
      prices.length === numTokens.length + 1 && (trailingSlash || numTokens.length >= 2);

    if (isPositional) {
      // e.g. 123/321/ with 200/100/50 -> 123=200, 321=100, remaining=50
      numTokens.forEach((tok, idx) => {
        assigned.set(tok, prices[idx]);
      });
      const restPrice = prices[prices.length - 1];
      for (const p of allPerms) {
        if (!assigned.has(p)) assigned.set(p, restPrice);
      }
    } else if (prices.length === 2) {
      // e.g. 123 @ 200/100, 123/321 @ 200/100, 123/132/321 @ 200/100
      const straightPrice = prices[0];
      const restPrice = prices[1];
      for (const tok of numTokens) {
        assigned.set(tok, straightPrice);
      }
      for (const p of allPerms) {
        if (!assigned.has(p)) assigned.set(p, restPrice);
      }
    } else {
      return null;
    }

    const items: ParsedItem[] = [];
    for (const p of allPerms) {
      if (exclSet.has(p)) continue;
      const amt = assigned.get(p);
      if (amt !== undefined && amt > 0) {
        items.push({ no3D: p, amount: amt });
      }
    }

    if (items.length === 0) return null;
    const rowTotal = items.reduce((s, it) => s + it.amount, 0);
    const baseDisplay = trailingSlash ? `${numTokens.join('/')}/` : numTokens.join('/');
    const displayCode =
      exclTokens.length > 0 ? `${baseDisplay} (-) ${exclTokens.join(',')}` : baseDisplay;

    return {
      displayCode,
      rawCodeNo: rawNo,
      rawAmountExpr: rawAmt,
      items,
      rowTotal,
      ruleTag: `Split R (${items.length})`,
    };
  }

  // Case B: Standard single-price expression
  const unitAmt = parsePositiveNumber(rawAmt);
  if (unitAmt === null) return null;

  const expanded = expandCodeNumbers(rawNo);
  if (!expanded || expanded.numbers.length === 0) return null;

  const items: ParsedItem[] = expanded.numbers.map((no3D) => ({ no3D, amount: unitAmt }));
  const rowTotal = items.reduce((s, it) => s + it.amount, 0);

  return {
    displayCode: expanded.displayCode,
    rawCodeNo: rawNo,
    rawAmountExpr: String(unitAmt),
    items,
    rowTotal,
    ruleTag: expanded.ruleTag,
  };
}

/**
 * Remove blocked/full 3D numbers from a ParsedEntry and rebuild a clean exclusion expression
 * (e.g. `///` minus `999` -> `///-999` / `TRI (-) 999`, or `123` @ `200/100` minus `123` -> `123-123`).
 * Returns `null` if every number in the entry is blocked.
 */
export function excludeFullNumbersFromParsed(
  parsed: ParsedEntry,
  fullSet: Set<string>,
): ParsedEntry | null {
  const remainingItems = parsed.items.filter((it) => !fullSet.has(it.no3D));
  if (remainingItems.length === 0) return null;

  const blockedNos = Array.from(
    new Set(parsed.items.filter((it) => fullSet.has(it.no3D)).map((it) => it.no3D)),
  );
  if (blockedNos.length === 0) return parsed;

  const normalizedExcl = parsed.rawCodeNo.trim().replace(/\(\s*-\s*\)/g, '-');
  const dashIdx = normalizedExcl.indexOf('-');
  const basePart = dashIdx > 0 ? normalizedExcl.slice(0, dashIdx).trim() : normalizedExcl;
  const existingExcl =
    dashIdx > 0
      ? normalizedExcl
          .slice(dashIdx + 1)
          .split(/[-,\s]+/)
          .map((t) => t.trim())
          .filter((t) => /^\d{3}$/.test(t))
      : [];

  const mergedExcl = Array.from(new Set([...existingExcl, ...blockedNos]));
  const nextRawCodeNo = `${basePart}-${mergedExcl.join('-')}`;

  const reparsed = xInput(nextRawCodeNo, parsed.rawAmountExpr);
  if (reparsed && reparsed.items.length === remainingItems.length) {
    return reparsed;
  }

  const rowTotal = remainingItems.reduce((s, it) => s + it.amount, 0);
  const displayCode = parsed.displayCode.includes('(-)')
    ? `${parsed.displayCode},${blockedNos.join(',')}`
    : `${parsed.displayCode} (-) ${blockedNos.join(',')}`;

  return {
    displayCode,
    rawCodeNo: nextRawCodeNo,
    rawAmountExpr: parsed.rawAmountExpr,
    items: remainingItems,
    rowTotal,
    ruleTag: `${parsed.ruleTag} - ${blockedNos.length}`,
  };
}

/**
 * Smart MessagePaste parser for Viber / Messenger / LINE / SMS / Notepad slips.
 * Accepts lines with `=`, `+=`, `R`, `BK`, `LP`, `TRI`, `(-)`, `@`, `/` split prices,
 * ignores headers/totals, and reports invalid lines cleanly without dropping valid lines.
 */
export function parseMessagePaste(rawText: string): {
  valid: StagedLine[];
  errors: { lineNo: number; raw: string; reason: string }[];
} {
  const valid: StagedLine[] = [];
  const errors: { lineNo: number; raw: string; reason: string }[] = [];

  const lines = normalizeBurmeseDigits3D(rawText).replace(/\r\n/g, '\n').split('\n');
  lines.forEach((origLine, idx) => {
    const lineNo = idx + 1;
    let line = origLine.trim();
    if (!line) return;

    // Strip leading backtick / carry Q prefix
    if (line.startsWith('`Q')) line = line.slice(2).trim();
    else if (line.startsWith('`')) line = line.slice(1).trim();
    if (!line) return;

    // Ignore metadata / header / summary lines
    if (
      /^total\b/i.test(line) ||
      /^all\s*total\b/i.test(line) ||
      /^no\.\s*\(/i.test(line) ||
      /^lucky\s*no/i.test(line) ||
      /^[dt]\s*=/i.test(line) ||
      /^\(\s*[-+]\s*\)\s*you/i.test(line) ||
      /^[-=─_]{3,}$/.test(line) ||
      /^\d{1,2}\/\d{1,2}\/\d{2,4}/.test(line)
    ) {
      return;
    }

    // Remove leading bullet or index like "1) " or "1. "
    line = line.replace(/^\d+[.)]\s+/, '').trim();

    let codePart = '';
    let amtPart = '';

    // Match explicit delimiters: +=, =, @, :
    const plusEq = line.match(/^(.+?)\+=\s*([\d,./\s]+)$/);
    const eqMatch = line.match(/^(.+?)[=@:]\s*([\d,./\s]+)$/);
    const rInline = line.match(/^(\d{3,8})\s*r\s*([\d,./]+)$/i);
    const spaceSplit = line.match(/^([^\s]+(?:\s+(?:R|BK|LP|\(-\)\s*[\d,]+))?)\s+([\d,./]+)$/i);

    if (plusEq) {
      codePart = `${plusEq[1].trim()}+`;
      amtPart = plusEq[2].replace(/\s+/g, '');
    } else if (eqMatch) {
      codePart = eqMatch[1].trim();
      amtPart = eqMatch[2].replace(/\s+/g, '');
    } else if (rInline) {
      codePart = `${rInline[1]}+`;
      amtPart = rInline[2].trim();
    } else if (spaceSplit) {
      codePart = spaceSplit[1].trim();
      amtPart = spaceSplit[2].trim();
    } else {
      errors.push({ lineNo, raw: origLine.trim(), reason: 'Unrecognized format' });
      return;
    }

    // Handle multi-number comma/space list on left side (e.g. "123,456=100" or "123.456=100")
    const multiDirect = codePart.split(/[,.]+/).map((s) => s.trim()).filter(Boolean);
    if (multiDirect.length > 1 && multiDirect.every((s) => /^\d{3}$/.test(s)) && !amtPart.includes('/')) {
      for (const token of multiDirect) {
        const parsed = xInput(token, amtPart);
        if (parsed) {
          valid.push({
            tempId: `paste-${lineNo}-${token}-${Math.random().toString(36).slice(2, 7)}`,
            rawCodeNo: parsed.rawCodeNo,
            displayCode: parsed.displayCode,
            amountExpr: parsed.rawAmountExpr,
            rowTotal: parsed.rowTotal,
            items: parsed.items,
            ruleTag: parsed.ruleTag,
          });
        }
      }
      return;
    }

    const parsed = xInput(codePart, amtPart);
    if (!parsed) {
      errors.push({ lineNo, raw: origLine.trim(), reason: 'Invalid 3D pattern or amount' });
      return;
    }

    valid.push({
      tempId: `paste-${lineNo}-${Math.random().toString(36).slice(2, 7)}`,
      rawCodeNo: parsed.rawCodeNo,
      displayCode: parsed.displayCode,
      amountExpr: parsed.rawAmountExpr,
      rowTotal: parsed.rowTotal,
      items: parsed.items,
      ruleTag: parsed.ruleTag,
    });
  });

  return { valid, errors };
}

/**
 * Smart Over-Limit Compressor (`xLimitNo2Code` & `xSort`):
 * 1. Detects if all 10 triples (000..999) share identical over-limit amount -> TRI (`///`)
 * 2. Groups remaining numbers by sorted digit signature:
 *    - Full family with equal amounts -> `123 R` (`123+`) @ amount
 *    - Full family with 2 price tiers -> `123` @ `200/100` or `123/321` @ `200/100`
 * 3. Sorts cleanly by amount descending, then displayCode ascending.
 */
export function xLimitNo2Code(rawItems: { no3D: string; overAmt: number }[]): OverLimitItem[] {
  const map = new Map<string, number>();
  for (const it of rawItems) {
    if (it.overAmt > 0) {
      map.set(it.no3D, (map.get(it.no3D) || 0) + it.overAmt);
    }
  }

  const output: OverLimitItem[] = [];
  const consumed = new Set<string>();

  // 1. Check all 10 triples
  const triples = Array.from({ length: 10 }, (_, d) => `${d}${d}${d}`);
  const firstTripleAmt = map.get(triples[0]);
  if (
    firstTripleAmt !== undefined &&
    firstTripleAmt > 0 &&
    triples.every((t) => map.get(t) === firstTripleAmt)
  ) {
    triples.forEach((t) => consumed.add(t));
    output.push({
      id: `cmp-tri`,
      rawCodeNo: '///',
      displayCode: 'TRI',
      amountExpr: String(firstTripleAmt),
      overAmt: firstTripleAmt,
      rowTotal: firstTripleAmt * 10,
      items: triples.map((no3D) => ({ no3D, amount: firstTripleAmt })),
      isCompressed: true,
    });
  }

  // 2. Group remaining by digit signature
  const families = new Map<string, { no3D: string; amt: number }[]>();
  for (const [no3D, amt] of map.entries()) {
    if (consumed.has(no3D)) continue;
    const sig = digitSignature(no3D);
    const list = families.get(sig) || [];
    list.push({ no3D, amt });
    families.set(sig, list);
  }

  for (const [sig, members] of families.entries()) {
    const expectedPerms = getUnique3Permutations(sig);
    const isFullFamily = expectedPerms.length > 1 && members.length === expectedPerms.length;

    if (isFullFamily) {
      const sortedMembers = [...members].sort((a, b) => a.no3D.localeCompare(b.no3D));
      const distinctAmts = Array.from(new Set(sortedMembers.map((m) => m.amt))).sort((a, b) => b - a);

      if (distinctAmts.length === 1) {
        // Equal family -> sig R (sig+)
        const amt = distinctAmts[0];
        const total = amt * sortedMembers.length;
        output.push({
          id: `cmp-r-${sig}`,
          rawCodeNo: `${sig}+`,
          displayCode: `${sig} R`,
          amountExpr: String(amt),
          overAmt: amt,
          rowTotal: total,
          items: sortedMembers.map((m) => ({ no3D: m.no3D, amount: m.amt })),
          isCompressed: true,
        });
        continue;
      }

      if (distinctAmts.length === 2) {
        // 2-tier split family -> topNums @ high/low
        const high = distinctAmts[0];
        const low = distinctAmts[1];
        const highNums = sortedMembers.filter((m) => m.amt === high).map((m) => m.no3D);
        const lowNums = sortedMembers.filter((m) => m.amt === low).map((m) => m.no3D);
        // Pick smaller subset as straight prefix for crisp shorthand
        if (highNums.length <= lowNums.length) {
          const code = highNums.join('/');
          const amtExpr = `${high}/${low}`;
          const total = sortedMembers.reduce((s, m) => s + m.amt, 0);
          output.push({
            id: `cmp-split-${sig}`,
            rawCodeNo: code,
            displayCode: code,
            amountExpr: amtExpr,
            overAmt: high,
            rowTotal: total,
            items: sortedMembers.map((m) => ({ no3D: m.no3D, amount: m.amt })),
            isCompressed: true,
          });
          continue;
        }
      }
    }

    // Fallback: emit individual direct numbers
    for (const m of members) {
      output.push({
        id: `raw-${m.no3D}`,
        rawCodeNo: m.no3D,
        displayCode: m.no3D,
        amountExpr: String(m.amt),
        overAmt: m.amt,
        rowTotal: m.amt,
        items: [{ no3D: m.no3D, amount: m.amt }],
        isCompressed: false,
      });
    }
  }

  return output.sort((a, b) => {
    if (b.rowTotal !== a.rowTotal) return b.rowTotal - a.rowTotal;
    return a.displayCode.localeCompare(b.displayCode);
  });
}

/**
 * Round over-limit amounts cleanly to a step (default 50 or 100 or 10 for cmdGoTens).
 */
export function roundOverLimitAmount(amt: number, step: number): number {
  if (amt <= 0 || step <= 1) return Math.max(0, Math.round(amt));
  return Math.ceil(amt / step) * step;
}

export function roundOverLimitItem(item: OverLimitItem, step: number): OverLimitItem {
  const newItems = item.items.map((it) => ({
    no3D: it.no3D,
    amount: roundOverLimitAmount(it.amount, step),
  }));
  const rowTotal = newItems.reduce((s, it) => s + it.amount, 0);

  // Re-round amountExpr tokens
  const roundedExpr = item.amountExpr
    .split('/')
    .map((p) => {
      const n = Number(p);
      return Number.isFinite(n) ? String(roundOverLimitAmount(n, step)) : p;
    })
    .join('/');

  return {
    ...item,
    amountExpr: roundedExpr,
    overAmt: roundOverLimitAmount(item.overAmt, step),
    rowTotal,
    items: newItems,
  };
}

/**
 * Messaging Copy Formatters (exact SimpleTri chat formats)
 */
export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function formatMessageCopy(
  lines: { displayCode: string; amountExpr: string; rowTotal: number }[],
  kind: 'bet' | 'carry',
): string {
  const prefix = kind === 'carry' ? '`Q' : '`';
  const total = lines.reduce((s, l) => s + l.rowTotal, 0);
  const body = lines.map((l) => `${l.displayCode}=${l.amountExpr}`).join('\n');
  return `${prefix}\n${body}\nTotal=${formatNumber(total)}`;
}

export function formatGroupCopy(
  groupId: number,
  betDateTime: string,
  lines: { displayCode: string; amountExpr: string; rowTotal: number }[],
  kind: 'bet' | 'carry',
): string {
  const prefix = kind === 'carry' ? '`Q' : '`';
  const total = lines.reduce((s, l) => s + l.rowTotal, 0);
  const body = lines.map((l) => `${l.displayCode}=${l.amountExpr}`).join('\n');
  return `${prefix}No.(${groupId}) ${betDateTime}\n${body}\nTotal=${formatNumber(total)}`;
}

export function formatTotalCopy(partyNo: string, totalAmount: number): string {
  return `${partyNo}\nAll Total = ${formatNumber(totalAmount)}`;
}

export function formatCurrentTotalCopy(params: {
  partyNo: string;
  totalAmount: number;
  luckyNo: string;
  dAmt: number;
  tAmt: number;
  netAmount: number;
  kind: 'bet' | 'carry';
}): string {
  const rounded = Math.round(params.netAmount);
  const sign = rounded < 0 ? '(-)' : '(+)';
  return [
    params.partyNo,
    `Total = ${formatNumber(params.totalAmount)}`,
    `Lucky No (${params.luckyNo || '---'})`,
    `D = ${formatNumber(params.dAmt)}`,
    `T = ${formatNumber(params.tAmt)}`,
    `${sign} You = ${formatNumber(rounded)}`,
  ].join('\n');
}

/**
 * Built-In 20 Automated Parser & BonusNo Self-Tests (Section 4.7 of SimpleTri_Documentation.md)
 */
export function runSelfTests(): SelfTestResult[] {
  const results: SelfTestResult[] = [];

  const check = (id: number, name: string, fn: () => { ok: boolean; details: string }) => {
    try {
      const r = fn();
      results.push({ id, name, passed: r.ok, details: r.details });
    } catch (err) {
      results.push({
        id,
        name,
        passed: false,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  };

  check(1, '123 @ 100 -> 1 item, total 100', () => {
    const p = xInput('123', '100');
    const ok = Boolean(p && p.items.length === 1 && p.rowTotal === 100 && p.items[0].no3D === '123');
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(2, '/// @ 100 -> 10 items (TRI), total 1,000', () => {
    const p = xInput('///', '100');
    const ok = Boolean(p && p.displayCode === 'TRI' && p.items.length === 10 && p.rowTotal === 1000);
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(3, '0* @ 10 -> 100 items (0 BK, includes 000, 019, 992), total 1,000', () => {
    const p = xInput('0*', '10');
    const set = new Set(p?.items.map((i) => i.no3D));
    const ok = Boolean(
      p &&
        p.displayCode === '0 BK' &&
        p.items.length === 100 &&
        p.rowTotal === 1000 &&
        set.has('000') &&
        set.has('019') &&
        set.has('992'),
    );
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(4, '1* @ 10 -> 100 items (1 BK, includes 001, 777, 993), total 1,000', () => {
    const p = xInput('1*', '10');
    const set = new Set(p?.items.map((i) => i.no3D));
    const ok = Boolean(
      p &&
        p.displayCode === '1 BK' &&
        p.items.length === 100 &&
        p.rowTotal === 1000 &&
        set.has('001') &&
        set.has('777') &&
        set.has('993'),
    );
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(5, '00/ @ 100 -> 10 items (000..009), total 1,000', () => {
    const p = xInput('00/', '100');
    const ok = Boolean(
      p && p.items.length === 10 && p.rowTotal === 1000 && p.items[0].no3D === '000' && p.items[9].no3D === '009',
    );
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(6, '0/0 @ 100 -> 10 items (000..090), total 1,000', () => {
    const p = xInput('0/0', '100');
    const ok = Boolean(
      p && p.items.length === 10 && p.rowTotal === 1000 && p.items[0].no3D === '000' && p.items[9].no3D === '090',
    );
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(7, '/00 @ 100 -> 10 items (000..900), total 1,000', () => {
    const p = xInput('/00', '100');
    const ok = Boolean(
      p && p.items.length === 10 && p.rowTotal === 1000 && p.items[0].no3D === '000' && p.items[9].no3D === '900',
    );
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(8, '5// @ 100 -> 10 items (500, 511..599), total 1,000', () => {
    const p = xInput('5//', '100');
    const ok = Boolean(
      p && p.items.length === 10 && p.rowTotal === 1000 && p.items[0].no3D === '500' && p.items[9].no3D === '599',
    );
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(9, '/5/ @ 100 -> 10 items (050, 151..959), total 1,000', () => {
    const p = xInput('/5/', '100');
    const ok = Boolean(
      p && p.items.length === 10 && p.rowTotal === 1000 && p.items[0].no3D === '050' && p.items[9].no3D === '959',
    );
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(10, '//5 @ 100 -> 10 items (005, 115..995), total 1,000', () => {
    const p = xInput('//5', '100');
    const ok = Boolean(
      p && p.items.length === 10 && p.rowTotal === 1000 && p.items[0].no3D === '005' && p.items[9].no3D === '995',
    );
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(11, '1+ @ 10 -> 271 items (1 LP), total 2,710', () => {
    const p = xInput('1+', '10');
    const ok = Boolean(p && p.displayCode === '1 LP' && p.items.length === 271 && p.rowTotal === 2710);
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(12, '45+ @ 10 -> 54 items (45 LP), total 540', () => {
    const p = xInput('45+', '10');
    const ok = Boolean(p && p.displayCode === '45 LP' && p.items.length === 54 && p.rowTotal === 540);
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(13, '44+ @ 10 -> 28 items (44 LP), total 280', () => {
    const p = xInput('44+', '10');
    const ok = Boolean(p && p.displayCode === '44 LP' && p.items.length === 28 && p.rowTotal === 280);
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(14, '123+ @ 100 -> 6 items (123 R), total 600', () => {
    const p = xInput('123+', '100');
    const ok = Boolean(p && p.displayCode === '123 R' && p.items.length === 6 && p.rowTotal === 600);
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(15, '123++ @ 100 -> 24 items, total 2,400', () => {
    const p = xInput('123++', '100');
    const ok = Boolean(p && p.items.length === 24 && p.rowTotal === 2400);
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(16, '123+++ @ 100 -> 27 items, total 2,700', () => {
    const p = xInput('123+++', '100');
    const ok = Boolean(p && p.items.length === 27 && p.rowTotal === 2700);
    return { ok, details: p ? `${p.displayCode}: ${p.items.length} nos, total ${p.rowTotal}` : 'null' };
  });

  check(17, '12345678+ (336), ++ (504), +++ (512)', () => {
    const p1 = xInput('12345678+', '1');
    const p2 = xInput('12345678++', '1');
    const p3 = xInput('12345678+++', '1');
    const ok = Boolean(p1?.items.length === 336 && p2?.items.length === 504 && p3?.items.length === 512);
    return {
      ok,
      details: `+=${p1?.items.length ?? 0}, ++=${p2?.items.length ?? 0}, +++=${p3?.items.length ?? 0}`,
    };
  });

  check(18, '123+-123-321 @ 100 -> 4 items (132,213,231,312), total 400', () => {
    const p = xInput('123+-123-321', '100');
    const nos = p?.items.map((i) => i.no3D).join(',') || '';
    const ok = Boolean(p && p.items.length === 4 && p.rowTotal === 400 && nos === '132,213,231,312');
    return { ok, details: p ? `${p.displayCode} -> [${nos}], total ${p.rowTotal}` : 'null' };
  });

  check(19, 'All 4 Split-Pricing Patterns (700, 800, 500, 900)', () => {
    const s1 = xInput('123', '200/100');
    const s2 = xInput('123/321', '200/100');
    const s3 = xInput('123/321/', '200/100/50');
    const s4 = xInput('123/132/321', '200/100');
    const s5 = xInput('112', '200/100');
    const ok = Boolean(
      s1?.rowTotal === 700 &&
        s2?.rowTotal === 800 &&
        s3?.rowTotal === 500 &&
        s4?.rowTotal === 900 &&
        s5?.rowTotal === 400,
    );
    return {
      ok,
      details: `700=${s1?.rowTotal}, 800=${s2?.rowTotal}, 500=${s3?.rowTotal}, 900=${s4?.rowTotal}, 112=${s5?.rowTotal}`,
    };
  });

  check(20, 'xBonusNo: 123(7), 112(4), 555(2), 000(1), 999(1)', () => {
    const b123 = xBonusNo('123');
    const b112 = xBonusNo('112');
    const b555 = xBonusNo('555');
    const b000 = xBonusNo('000');
    const b999 = xBonusNo('999');
    const ok =
      b123.length === 7 &&
      b112.length === 4 &&
      b555.length === 2 &&
      b000.length === 1 &&
      b000[0] === '001' &&
      b999.length === 1 &&
      b999[0] === '998';
    return {
      ok,
      details: `123:${b123.length}, 112:${b112.length}, 555:${b555.length}, 000:${b000.join()}, 999:${b999.join()}`,
    };
  });

  return results;
}
