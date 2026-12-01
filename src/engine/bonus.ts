/**
 * SimpleTri Web v2.2 — Exact xTootNo & xBonusNo Generator
 * Verified from ModTran MSIL:
 * - "123" -> 7 items (132, 213, 231, 312, 321, 122, 124)
 * - "112" -> 4 items (121, 211, 111, 113)
 * - "555" -> 2 items (554, 556)
 * - "000" -> 1 item  (001)  (or 2 if wrapEnds = true)
 * - "999" -> 1 item  (998)  (or 2 if wrapEnds = true)
 */

export function pad3(n: number): string {
  const clamped = ((Math.trunc(n) % 1000) + 1000) % 1000;
  return String(clamped).padStart(3, '0');
}

export function isValid3D(value: string): boolean {
  return /^\d{3}$/.test(value);
}

/**
 * Generates all unique 3-digit permutations of a 3-digit number, EXCLUDING itself.
 */
export function xTootNo(winNo: string): string[] {
  const clean = winNo.trim();
  if (!isValid3D(clean)) return [];
  const d = [clean[0], clean[1], clean[2]];
  const perms = [
    d[0] + d[1] + d[2],
    d[0] + d[2] + d[1],
    d[1] + d[0] + d[2],
    d[1] + d[2] + d[0],
    d[2] + d[0] + d[1],
    d[2] + d[1] + d[0],
  ];
  const out: string[] = [];
  const seen = new Set<string>([clean]);
  for (const p of perms) {
    if (!seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  }
  return out;
}

/**
 * Generates the exact SimpleTri BonusNo set = unique union of xTootNo(winNo) and adjacent (winNo - 1, winNo + 1),
 * strictly excluding winNo itself.
 */
export function xBonusNo(winNo: string, wrapEnds = false): string[] {
  const clean = winNo.trim();
  if (!isValid3D(clean)) return [];

  const num = parseInt(clean, 10);
  const adjacent: string[] = [];

  if (num === 0) {
    adjacent.push('001');
    if (wrapEnds) adjacent.push('999');
  } else if (num === 999) {
    adjacent.push('998');
    if (wrapEnds) adjacent.push('000');
  } else {
    adjacent.push(pad3(num - 1));
    adjacent.push(pad3(num + 1));
  }

  const out: string[] = [];
  const seen = new Set<string>([clean]);

  for (const p of xTootNo(clean)) {
    if (!seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  }
  for (const a of adjacent) {
    if (!seen.has(a)) {
      seen.add(a);
      out.push(a);
    }
  }
  return out;
}
