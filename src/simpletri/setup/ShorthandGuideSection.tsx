import { useMemo, useState } from 'react';
import { Check, Copy, Search, X } from 'lucide-react';
import { useLang } from '../../i18n';
import { useSimpleTri } from '../SimpleTriContext';

type ShorthandCategory = 'all' | 'core' | 'positional' | 'lp_perm' | 'advanced';

interface ShorthandEntry {
  syntax: string;
  code: string;
  category: Exclude<ShorthandCategory, 'all'>;
  ruleMy: string;
  ruleEn: string;
  example: string;
  countMy: string;
  countEn: string;
}

const SHORTHAND_ENTRIES: ShorthandEntry[] = [
  {
    syntax: '123',
    code: '123',
    category: 'core',
    ruleMy: 'တိုက်ရိုက် ၃ လုံးဂဏန်း',
    ruleEn: 'Direct exact 3D number',
    example: '123',
    countMy: '1',
    countEn: '1',
  },
  {
    syntax: '///',
    code: 'TRI',
    category: 'core',
    ruleMy: 'အပူး ၃ လုံး (000 မှ 999)',
    ruleEn: 'All triples (000..999)',
    example: '000, 111 … 999',
    countMy: '10',
    countEn: '10',
  },
  {
    syntax: '0*',
    code: '0 BK',
    category: 'core',
    ruleMy: 'ဘရိတ် — (a+b+c)%10 = d',
    ruleEn: 'Brake — (a+b+c)%10 = d',
    example: '000, 019, 028 …',
    countMy: '100',
    countEn: '100',
  },
  {
    syntax: '00/',
    code: '00/',
    category: 'positional',
    ruleMy: 'ရှေ့ ၂ လုံးတူ (000 မှ 009)',
    ruleEn: 'Front-2 fixed (000..009)',
    example: '000, 001 … 009',
    countMy: '10',
    countEn: '10',
  },
  {
    syntax: '0/0',
    code: '0/0',
    category: 'positional',
    ruleMy: 'ရှေ့နောက်တူ (000 မှ 090)',
    ruleEn: 'Front-Back fixed (000..090)',
    example: '000, 010 … 090',
    countMy: '10',
    countEn: '10',
  },
  {
    syntax: '/00',
    code: '/00',
    category: 'positional',
    ruleMy: 'နောက် ၂ လုံးတူ (000 မှ 900)',
    ruleEn: 'Back-2 fixed (000..900)',
    example: '000, 100 … 900',
    countMy: '10',
    countEn: '10',
  },
  {
    syntax: '5//',
    code: '5//',
    category: 'positional',
    ruleMy: 'နောက်ပူး (500, 511 မှ 599)',
    ruleEn: 'Back-Pair (500, 511..599)',
    example: '500, 511 … 599',
    countMy: '10',
    countEn: '10',
  },
  {
    syntax: '/5/',
    code: '/5/',
    category: 'positional',
    ruleMy: 'အလယ်ပူး (050, 151 မှ 959)',
    ruleEn: 'Split-Pair (050, 151..959)',
    example: '050, 151 … 959',
    countMy: '10',
    countEn: '10',
  },
  {
    syntax: '//5',
    code: '//5',
    category: 'positional',
    ruleMy: 'ရှေ့ပူး (005, 115 မှ 995)',
    ruleEn: 'Front-Pair (005, 115..995)',
    example: '005, 115 … 995',
    countMy: '10',
    countEn: '10',
  },
  {
    syntax: '1+',
    code: '1 LP',
    category: 'lp_perm',
    ruleMy: 'ဂဏန်း ၁ ပါဝင်သော အကွက်အားလုံး',
    ruleEn: 'All 3D numbers containing digit 1',
    example: '001, 010, 100 …',
    countMy: '271',
    countEn: '271',
  },
  {
    syntax: '45+',
    code: '45 LP',
    category: 'lp_perm',
    ruleMy: 'မတူသော ဂဏန်း ၂ လုံး ပါဝင်အကွက်',
    ruleEn: '2-Digit distinct LP (contains 4 & 5)',
    example: '045, 054, 145 …',
    countMy: '54',
    countEn: '54',
  },
  {
    syntax: '44+',
    code: '44 LP',
    category: 'lp_perm',
    ruleMy: 'အပူး ၂ လုံး ပါဝင်အကွက်',
    ruleEn: '2-Digit pair LP (contains pair 44)',
    example: '044, 404, 440 …',
    countMy: '28',
    countEn: '28',
  },
  {
    syntax: '123..+',
    code: 'R',
    category: 'lp_perm',
    ruleMy: '၃ မှ ၈ လုံး အာ (ပတ်လည် P(n,3))',
    ruleEn: '3 to 8-digit permutations P(n,3)',
    example: '123, 132, 213 …',
    countMy: '6–336',
    countEn: '6–336',
  },
  {
    syntax: '123..++',
    code: '++',
    category: 'lp_perm',
    ruleMy: 'အပူးပါ ပတ်လည် (၃ လုံးပူး မပါ n³−n)',
    ruleEn: 'Permutations + pairs excl. triples (n³−n)',
    example: '112, 121, 123 …',
    countMy: '24–504',
    countEn: '24–504',
  },
  {
    syntax: '123..+++',
    code: '+++',
    category: 'lp_perm',
    ruleMy: 'အပူး + ၃ လုံးပူး အစုံပတ်လည် (n³)',
    ruleEn: 'Full permutations + pairs + triples (n³)',
    example: '111, 112, 123 …',
    countMy: '27–512',
    countEn: '27–512',
  },
  {
    syntax: '123+-123',
    code: '(-)',
    category: 'advanced',
    ruleMy: 'မလိုသော 3D ဂဏန်းများ ဖယ်ထုတ်ခြင်း',
    ruleEn: 'Exclude specific 3D numbers from set',
    example: '132, 213, 231 …',
    countMy: 'ပြောင်းလဲ',
    countEn: 'varies',
  },
  {
    syntax: '123 @ 200/100',
    code: 'Split',
    category: 'advanced',
    ruleMy: 'တိုက်ရိုက် ၂၀၀ + ကျန်ပတ်လည် ၁၀၀ ခွဲထိုး',
    ruleEn: 'Straight 200 + remaining perms 100',
    example: '123=200, R=100',
    countMy: '6',
    countEn: '6',
  },
  {
    syntax: '123/321/ @ 200/100/50',
    code: 'Tier',
    category: 'advanced',
    ruleMy: 'နေရာအလိုက် ငွေပမာဏ ၃ ဆင့် ခွဲထိုး',
    ruleEn: 'Positional multi-tier split pricing',
    example: '123=200, 321=100, R=50',
    countMy: '6',
    countEn: '6',
  },
];

export default function ShorthandGuideSection() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const { theme, notify } = useSimpleTri();
  const isDark = theme === 'dark';

  const [category, setCategory] = useState<ShorthandCategory>('all');
  const [query, setQuery] = useState('');
  const [copiedSyntax, setCopiedSyntax] = useState<string | null>(null);

  const categories: { id: ShorthandCategory; label: string; count: number }[] = [
    { id: 'all', label: isMy ? 'အားလုံး' : 'All Rules', count: SHORTHAND_ENTRIES.length },
    {
      id: 'core',
      label: isMy ? 'တိုက်ရိုက် နှင့် ဘရိတ်' : 'Direct & Brake',
      count: SHORTHAND_ENTRIES.filter((e) => e.category === 'core').length,
    },
    {
      id: 'positional',
      label: isMy ? 'နေရာအလိုက် အတွဲ' : 'Positional & Pairs',
      count: SHORTHAND_ENTRIES.filter((e) => e.category === 'positional').length,
    },
    {
      id: 'lp_perm',
      label: isMy ? 'LP နှင့် ပတ်လည် (R)' : 'LP & Permutations',
      count: SHORTHAND_ENTRIES.filter((e) => e.category === 'lp_perm').length,
    },
    {
      id: 'advanced',
      label: isMy ? 'ဖယ်ထုတ် နှင့် ခွဲထိုး' : 'Exclude & Split',
      count: SHORTHAND_ENTRIES.filter((e) => e.category === 'advanced').length,
    },
  ];

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHORTHAND_ENTRIES.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.syntax.toLowerCase().includes(q) ||
        entry.code.toLowerCase().includes(q) ||
        entry.ruleMy.toLowerCase().includes(q) ||
        entry.ruleEn.toLowerCase().includes(q) ||
        entry.example.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const handleCopySyntax = async (syntax: string) => {
    try {
      await navigator.clipboard.writeText(syntax);
      setCopiedSyntax(syntax);
      window.setTimeout(() => {
        setCopiedSyntax((prev) => (prev === syntax ? null : prev));
      }, 1500);
      notify(
        isMy ? `“${syntax}” ကူးယူပြီးပါပြီ။` : `Copied “${syntax}” to clipboard.`,
        'info',
      );
    } catch {
      notify(
        isMy ? 'ကလစ်ဘုတ်သို့ ကူးယူမရပါ။' : 'Unable to copy to clipboard.',
        'warning',
      );
    }
  };

  const surfaceCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100'
    : 'rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-xs';

  const mutedTextCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const dividerCls = isDark ? 'border-slate-800' : 'border-slate-200';

  return (
    <section className={`overflow-hidden ${surfaceCls}`}>
      {/* Header & Search */}
      <div className={`flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between ${dividerCls}`}>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold tracking-tight">
            {isMy ? 'EZ3D အတိုကောက် ဂဏန်းရိုက်နည်း လမ်းညွှန်' : 'EZ3D Shorthand Syntax Guide'}
          </h2>
          <p className={`mt-0.5 text-xs ${mutedTextCls}`}>
            {isMy
              ? 'စာရင်းသွင်းရာတွင် အသုံးပြုနိုင်သော အတိုကောက်ပုံစံ ၁၈ မျိုး — ရိုက်ပုံကို နှိပ်၍ ကူးယူနိုင်ပါသည်။'
              : 'All 18 supported ModTran entry shorthands — click any syntax pattern to copy it.'}
          </p>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search
            className={`pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedTextCls}`}
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isMy ? 'ရှာရန်... (ဥပမာ ဘရိတ်, LP, R)' : 'Filter syntax or rule…'}
            aria-label={isMy ? 'အတိုကောက် ရှာရန်' : 'Search shorthand rules'}
            className={`h-9 w-full rounded-lg border pl-8 pr-8 text-xs font-medium transition-colors focus:outline-none ${
              isDark
                ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 focus:border-amber-400'
                : 'border-slate-300 bg-slate-50/70 text-slate-900 placeholder:text-slate-500 focus:border-amber-500 focus:bg-white'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={isMy ? 'ရှာဖွေမှု ရှင်းမည်' : 'Clear search'}
              className={`absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 ${
                isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Rail */}
      <div
        className={`flex flex-wrap items-center gap-1.5 border-b px-5 py-3 ${dividerCls} ${
          isDark ? 'bg-slate-900/40' : 'bg-slate-50/70'
        }`}
      >
        {categories.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-amber-600 text-white shadow-xs'
                  : isDark
                    ? 'border border-slate-700/80 bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? 'text-amber-100' : mutedTextCls
                }`}
              >
                {cat.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Reference Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr
              className={`border-b text-[11px] font-bold ${dividerCls} ${
                isDark ? 'bg-slate-900/70 text-slate-400' : 'bg-slate-50 text-slate-600'
              }`}
            >
              <th className="py-2.5 pl-5 pr-3 text-left">{isMy ? 'ရိုက်ပုံ (Syntax)' : 'Syntax'}</th>
              <th className="py-2.5 px-3 text-left">{isMy ? 'ကုဒ်' : 'Code'}</th>
              <th className="py-2.5 px-3 text-left">{isMy ? 'အဓိပ္ပာယ် နှင့် စည်းမျဉ်း' : 'Rule Description'}</th>
              <th className="hidden py-2.5 px-3 text-left md:table-cell">{isMy ? 'ဥပမာ ရလဒ်' : 'Example'}</th>
              <th className="py-2.5 pl-3 pr-5 text-right">{isMy ? 'ကွက်ရေ' : 'Nos'}</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
            {filteredEntries.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center">
                  <p className={`text-xs font-medium ${mutedTextCls}`}>
                    {isMy ? 'ရှာဖွေထားသော အတိုကောက်ပုံစံ မတွေ့ပါ။' : 'No shorthand rules match your search.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setCategory('all');
                    }}
                    className={`mt-2.5 inline-flex h-8 items-center rounded-lg border px-3 text-xs font-bold transition-colors ${
                      isDark
                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isMy ? 'အားလုံး ပြန်ပြမည်' : 'Reset filters'}
                  </button>
                </td>
              </tr>
            ) : (
              filteredEntries.map((entry) => {
                const isCopied = copiedSyntax === entry.syntax;
                return (
                  <tr
                    key={entry.syntax}
                    className={`transition-colors ${
                      isDark ? 'hover:bg-slate-800/45' : 'hover:bg-amber-50/40'
                    }`}
                  >
                    <td className="py-2.5 pl-5 pr-3 align-middle whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopySyntax(entry.syntax)}
                        title={isMy ? 'နှိပ်၍ ကူးယူမည်' : 'Click to copy syntax'}
                        className={`group inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-xs font-extrabold transition-colors ${
                          isDark
                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:border-amber-400/60 hover:bg-amber-500/20'
                            : 'border-amber-200 bg-amber-50/80 text-amber-800 hover:border-amber-400 hover:bg-amber-100/70'
                        }`}
                      >
                        <span>{entry.syntax}</span>
                        {isCopied ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3 opacity-45 transition-opacity group-hover:opacity-100" />
                        )}
                      </button>
                    </td>
                    <td className={`py-2.5 px-3 align-middle font-mono font-bold whitespace-nowrap ${mutedTextCls}`}>
                      {entry.code}
                    </td>
                    <td className="py-2.5 px-3 align-middle font-medium">
                      {isMy ? entry.ruleMy : entry.ruleEn}
                    </td>
                    <td className={`hidden py-2.5 px-3 align-middle font-mono text-[11px] md:table-cell ${mutedTextCls}`}>
                      {entry.example}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 align-middle text-right font-mono font-extrabold tabular-nums whitespace-nowrap">
                      {isMy ? entry.countMy : entry.countEn}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
