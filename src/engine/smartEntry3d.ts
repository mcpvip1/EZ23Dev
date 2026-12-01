import { expandCodeNumbers, normalizeBurmeseDigits3D } from './parser.ts';

export interface Dynamic3DKeyItem {
  id: string;
  /** Displayed bold mono token, e.g. "5*", "12/", "123+", "///", "500" */
  codeToken: string;
  /** Short Myanmar or English label, e.g. "ဘရိတ်" / "BK" */
  label: string;
  /** Exact expanded 3D number count (when applicable), e.g. 6, 10, 54, 100, 271 */
  count?: number;
  targetField: 'code' | 'amount';
  nextValue: string;
  moveFocusTo: 'code' | 'amount';
  active?: boolean;
}

function liveCount(expr: string): number {
  return expandCodeNumbers(expr)?.numbers.length ?? 0;
}

/**
 * Context-Aware Dynamic 3D Key Bar Engine (mirroring EZ2D's `getDynamicKeyBarItems`).
 * Inspects the user's current 3D code input and active field to surface only the exact
 * valid ModTran shorthand keys applicable to what has been typed — with live number counts.
 */
export function getDynamic3DKeyBarItems(
  rawCode: string,
  activeField: 'code' | 'amount',
  rawAmount: string,
  isMy: boolean,
): Dynamic3DKeyItem[] {
  const cleanCode = normalizeBurmeseDigits3D(rawCode).trim().toUpperCase();
  const cleanAmt = normalizeBurmeseDigits3D(rawAmount).trim();

  // Check if the code supports tiered '/' split pricing in the amount field
  // (e.g. "123", "123/321", "123/321/", or "123-321")
  const supportsSplitPrice =
    /^\d{3}(?:\/\d{3})*\/?(?:-\d{3}(?:-\d{3})*)?$/.test(cleanCode);

  // ==================== AMOUNT FIELD MODE ====================
  if (activeField === 'amount') {
    const items: Dynamic3DKeyItem[] = [];

    if (supportsSplitPrice) {
      const hasSlash = cleanAmt.includes('/');
      const nextSplitAmt = cleanAmt
        ? cleanAmt.endsWith('/')
          ? cleanAmt
          : `${cleanAmt}/`
        : '200/100';
      items.push({
        id: 'amt-split',
        codeToken: '/',
        label: isMy ? 'ခွဲထိုး (200/100)' : 'Split (200/100)',
        targetField: 'amount',
        nextValue: nextSplitAmt,
        moveFocusTo: 'amount',
        active: hasSlash,
      });
    }

    const presets = ['100', '500', '1000', '5000'];
    for (const val of presets) {
      const nextVal = cleanAmt.endsWith('/') ? `${cleanAmt}${val}` : val;
      items.push({
        id: `amt-${val}`,
        codeToken: val,
        label: isMy ? 'ကျပ်' : '',
        targetField: 'amount',
        nextValue: nextVal,
        moveFocusTo: 'amount',
        active: cleanAmt === val,
      });
    }

    return items;
  }

  // ==================== CODE FIELD MODE ====================

  // 0. Empty input (or already TRI) -> Offer Triples + Positional '/' starters
  if (!cleanCode || cleanCode === '///' || cleanCode === 'TRI') {
    return [
      {
        id: 'tri',
        codeToken: '///',
        label: isMy ? 'အပူး' : 'TRI',
        count: 10,
        targetField: 'code',
        nextValue: '///',
        moveFocusTo: 'amount',
        active: cleanCode === '///' || cleanCode === 'TRI',
      },
      {
        id: 'prefix-back2',
        codeToken: '/dd',
        label: isMy ? 'နောက်၂လုံး' : 'B-Series',
        count: 10,
        targetField: 'code',
        nextValue: '/',
        moveFocusTo: 'code',
      },
      {
        id: 'prefix-frontpair',
        codeToken: '//d',
        label: isMy ? 'ရှေ့ပူး' : 'Front-Pair',
        count: 10,
        targetField: 'code',
        nextValue: '//',
        moveFocusTo: 'code',
      },
    ];
  }

  // Exclusion continuation: user already typed a base with `-` (e.g. "123+-123" or "0*-000")
  if (cleanCode.includes('-')) {
    const endsWithDash = cleanCode.endsWith('-');
    const canAddAnotherExcl = !endsWithDash && /-\d{3}$/.test(cleanCode);
    const items: Dynamic3DKeyItem[] = [];
    if (canAddAnotherExcl) {
      items.push({
        id: 'excl-more',
        codeToken: '-',
        label: isMy ? 'ထပ်နှုတ်' : 'Exclude More',
        targetField: 'code',
        nextValue: `${cleanCode}-`,
        moveFocusTo: 'code',
      });
    }
    const baseCount = liveCount(cleanCode);
    if (baseCount > 0) {
      items.push({
        id: 'excl-done',
        codeToken: '→',
        label: isMy ? 'ငွေထည့်' : 'To Amount',
        count: baseCount,
        targetField: 'code',
        nextValue: cleanCode,
        moveFocusTo: 'amount',
        active: true,
      });
    }
    return items;
  }

  // Split-code continuation: user typed "123/" or "123/321" (3-digit split chain)
  if (/^\d{3}\/(?:\d{3}\/?)*$/.test(cleanCode)) {
    const trailingSlash = cleanCode.endsWith('/');
    const items: Dynamic3DKeyItem[] = [];
    if (!trailingSlash) {
      items.push({
        id: 'split-chain',
        codeToken: `${cleanCode}/`,
        label: isMy ? 'နောက်တစ်ကွက်ခွဲ' : 'Add Split No',
        targetField: 'code',
        nextValue: `${cleanCode}/`,
        moveFocusTo: 'code',
      });
    }
    items.push({
      id: 'split-price',
      codeToken: '200/100',
      label: isMy ? 'ခွဲငွေထည့်' : 'Enter Split Amt',
      targetField: 'code',
      nextValue: cleanCode,
      moveFocusTo: 'amount',
      active: true,
    });
    return items;
  }

  // Prefix slash partial: user typed "/" or "//" waiting for digits
  if (cleanCode === '/' || cleanCode === '//') {
    return [
      {
        id: 'tri-from-slash',
        codeToken: '///',
        label: isMy ? 'အပူး' : 'TRI',
        count: 10,
        targetField: 'code',
        nextValue: '///',
        moveFocusTo: 'amount',
      },
    ];
  }

  // Extract digits from plain digits OR active 1/2/3..8-digit shorthand so user can switch modes smoothly
  const oneDigitMatch = cleanCode.match(/^(?:(\d)[*+]?|(\d)\/\/|\/(\d)\/|\/\/(\d))$/);
  if (oneDigitMatch) {
    const d = oneDigitMatch[1] || oneDigitMatch[2] || oneDigitMatch[3] || oneDigitMatch[4];
    const items: Dynamic3DKeyItem[] = [
      {
        id: '1d-bk',
        codeToken: `${d}*`,
        label: isMy ? 'ဘရိတ်' : 'BK',
        count: 100,
        targetField: 'code',
        nextValue: `${d}*`,
        moveFocusTo: 'amount',
        active: cleanCode === `${d}*`,
      },
      {
        id: '1d-lp',
        codeToken: `${d}+`,
        label: isMy ? 'အပါ' : 'LP',
        count: 271,
        targetField: 'code',
        nextValue: `${d}+`,
        moveFocusTo: 'amount',
        active: cleanCode === `${d}+`,
      },
      {
        id: '1d-backpair',
        codeToken: `${d}//`,
        label: isMy ? 'နောက်ပူး' : 'Back-Pair',
        count: 10,
        targetField: 'code',
        nextValue: `${d}//`,
        moveFocusTo: 'amount',
        active: cleanCode === `${d}//`,
      },
      {
        id: '1d-splitpair',
        codeToken: `/${d}/`,
        label: isMy ? 'ခွပူး' : 'Split-Pair',
        count: 10,
        targetField: 'code',
        nextValue: `/${d}/`,
        moveFocusTo: 'amount',
        active: cleanCode === `/${d}/`,
      },
      {
        id: '1d-frontpair',
        codeToken: `//${d}`,
        label: isMy ? 'ရှေ့ပူး' : 'Front-Pair',
        count: 10,
        targetField: 'code',
        nextValue: `//${d}`,
        moveFocusTo: 'amount',
        active: cleanCode === `//${d}`,
      },
    ];
    if (cleanCode.length > 1) {
      items.push({
        id: '1d-excl',
        codeToken: '-',
        label: isMy ? 'နှုတ်' : 'Excl',
        targetField: 'code',
        nextValue: `${cleanCode}-`,
        moveFocusTo: 'code',
      });
    }
    return items;
  }

  // 2 Digits: "12", "12/", "/12", "1/2", "12+"
  const twoDigitMatch = cleanCode.match(/^(?:(\d{2})[+/]?|\/(\d{2})|(\d)\/(\d))$/);
  if (twoDigitMatch) {
    const ab = twoDigitMatch[1] || twoDigitMatch[2] || `${twoDigitMatch[3]}${twoDigitMatch[4]}`;
    const a = ab[0];
    const b = ab[1];
    const lpCount = liveCount(`${ab}+`);
    const items: Dynamic3DKeyItem[] = [
      {
        id: '2d-fseries',
        codeToken: `${ab}/`,
        label: isMy ? 'ရှေ့၂လုံး' : 'F-Series',
        count: 10,
        targetField: 'code',
        nextValue: `${ab}/`,
        moveFocusTo: 'amount',
        active: cleanCode === `${ab}/`,
      },
      {
        id: '2d-bseries',
        codeToken: `/${ab}`,
        label: isMy ? 'နောက်၂လုံး' : 'B-Series',
        count: 10,
        targetField: 'code',
        nextValue: `/${ab}`,
        moveFocusTo: 'amount',
        active: cleanCode === `/${ab}`,
      },
      {
        id: '2d-fbseries',
        codeToken: `${a}/${b}`,
        label: isMy ? 'ရှေ့နောက်' : 'FB-Series',
        count: 10,
        targetField: 'code',
        nextValue: `${a}/${b}`,
        moveFocusTo: 'amount',
        active: cleanCode === `${a}/${b}`,
      },
      {
        id: '2d-lp',
        codeToken: `${ab}+`,
        label: isMy ? '၂လုံးပါ' : 'LP',
        count: lpCount,
        targetField: 'code',
        nextValue: `${ab}+`,
        moveFocusTo: 'amount',
        active: cleanCode === `${ab}+`,
      },
    ];
    if (cleanCode.length > 2) {
      items.push({
        id: '2d-excl',
        codeToken: '-',
        label: isMy ? 'နှုတ်' : 'Excl',
        targetField: 'code',
        nextValue: `${cleanCode}-`,
        moveFocusTo: 'code',
      });
    }
    return items;
  }

  // 3 to 8 Digits: "123", "123+", "123++", "123+++", "1234", "1234+"...
  const multiDigitMatch = cleanCode.match(/^(\d{3,8})(\+{0,3})$/);
  if (multiDigitMatch) {
    const digits = multiDigitMatch[1];
    const pluses = multiDigitMatch[2];
    const rCount = liveCount(`${digits}+`);
    const ppCount = liveCount(`${digits}++`);
    const pppCount = liveCount(`${digits}+++`);

    const items: Dynamic3DKeyItem[] = [];

    if (digits.length === 3) {
      // Direct 3D option if user switched from + back to direct
      if (pluses.length > 0) {
        items.push({
          id: '3d-direct',
          codeToken: digits,
          label: isMy ? 'တိုက်ရိုက်' : 'Direct',
          count: 1,
          targetField: 'code',
          nextValue: digits,
          moveFocusTo: 'amount',
        });
      }
      if (rCount > 1) {
        items.push({
          id: '3d-r',
          codeToken: `${digits}+`,
          label: isMy ? 'ပတ်လည်' : 'R',
          count: rCount,
          targetField: 'code',
          nextValue: `${digits}+`,
          moveFocusTo: 'amount',
          active: pluses === '+',
        });
      }
      if (ppCount > 0) {
        items.push({
          id: '3d-rpair',
          codeToken: `${digits}++`,
          label: isMy ? 'အပူးပါ' : 'R-Pair',
          count: ppCount,
          targetField: 'code',
          nextValue: `${digits}++`,
          moveFocusTo: 'amount',
          active: pluses === '++',
        });
      }
      if (pppCount > 1) {
        items.push({
          id: '3d-rall',
          codeToken: `${digits}+++`,
          label: isMy ? 'အားလုံး' : 'R-All',
          count: pppCount,
          targetField: 'code',
          nextValue: `${digits}+++`,
          moveFocusTo: 'amount',
          active: pluses === '+++',
        });
      }
      if (rCount > 1) {
        items.push({
          id: '3d-split',
          codeToken: `${digits}/`,
          label: isMy ? 'ခွဲထိုး' : 'Split R',
          targetField: 'code',
          nextValue: `${digits}/`,
          moveFocusTo: 'code',
        });
      }
      if (pluses.length > 0) {
        items.push({
          id: '3d-excl',
          codeToken: '-',
          label: isMy ? 'နှုတ်' : 'Excl',
          targetField: 'code',
          nextValue: `${cleanCode}-`,
          moveFocusTo: 'code',
        });
      }
      return items;
    }

    // 4 to 8 digits: R Permutations, R Pair (++), R Pair Tri (+++), plus Excl (-)
    items.push({
      id: 'md-r',
      codeToken: `${digits}+`,
      label: isMy ? 'အခွေ R' : 'R Perm',
      count: rCount,
      targetField: 'code',
      nextValue: `${digits}+`,
      moveFocusTo: 'amount',
      active: pluses === '+',
    });
    items.push({
      id: 'md-rpair',
      codeToken: `${digits}++`,
      label: isMy ? 'အပူးပါ' : 'R-Pair',
      count: ppCount,
      targetField: 'code',
      nextValue: `${digits}++`,
      moveFocusTo: 'amount',
      active: pluses === '++',
    });
    items.push({
      id: 'md-rall',
      codeToken: `${digits}+++`,
      label: isMy ? 'အားလုံး' : 'R-All',
      count: pppCount,
      targetField: 'code',
      nextValue: `${digits}+++`,
      moveFocusTo: 'amount',
      active: pluses === '+++',
    });
    if (pluses.length > 0) {
      items.push({
        id: 'md-excl',
        codeToken: '-',
        label: isMy ? 'နှုတ်' : 'Excl',
        targetField: 'code',
        nextValue: `${cleanCode}-`,
        moveFocusTo: 'code',
      });
    }
    return items;
  }

  // Fallback for any other valid expanded pattern: offer Exclusion (-) and To Amount
  const fallbackCount = liveCount(cleanCode);
  if (fallbackCount > 1) {
    return [
      {
        id: 'fb-excl',
        codeToken: '-',
        label: isMy ? 'နှုတ်' : 'Excl',
        targetField: 'code',
        nextValue: `${cleanCode}-`,
        moveFocusTo: 'code',
      },
    ];
  }

  return [
    {
      id: 'fb-tri',
      codeToken: '///',
      label: isMy ? 'အပူး' : 'TRI',
      count: 10,
      targetField: 'code',
      nextValue: '///',
      moveFocusTo: 'amount',
    },
  ];
}
