import { useState } from 'react';
import {
  Award,
  BookOpen,
  Database,
  Play,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useLang } from '../i18n';
import { useSimpleTri } from './SimpleTriContext';
import LuckyNumberSection from './setup/LuckyNumberSection';
import MaintenanceSection from './setup/MaintenanceSection';
import PartiesSection from './setup/PartiesSection';
import ShorthandGuideSection from './setup/ShorthandGuideSection';

type SetupSection = 'shorthand' | 'parties' | 'lucky' | 'maintenance';

export default function SetupMaintenanceView() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const { db, storageMode, loadDemoData, theme } = useSimpleTri();

  const isDark = theme === 'dark';
  const [section, setSection] = useState<SetupSection>('shorthand');

  const navItems: {
    id: SetupSection;
    title: string;
    subtitle: string;
    meta: string;
    icon: typeof BookOpen;
  }[] = [
    {
      id: 'shorthand',
      title: isMy ? 'အတိုကောက် ရိုက်နည်း' : 'Shorthand Guide',
      subtitle: isMy ? 'ဘရိတ် · LP · ပတ်လည် · ခွဲထိုး' : 'Brake · LP · Perms · Split',
      meta: '18',
      icon: BookOpen,
    },
    {
      id: 'parties',
      title: isMy ? 'Fighter နှင့် Owner' : 'Fighters & Owners',
      subtitle: isMy ? 'ကော်မရှင် နှင့် D/T အဆ' : 'Rates, commissions & list',
      meta: `${db.fighters.length}/${db.owners.length}`,
      icon: Users,
    },
    {
      id: 'lucky',
      title: isMy ? 'ထွက်ဂဏန်း နှင့် တွတ်' : 'Lucky No & BonusNo',
      subtitle: isMy ? '3D ပေါက်ဂဏန်း နှင့် တွတ်' : 'Winning draws & BonusNo',
      meta: String(db.luckyNos.length),
      icon: Award,
    },
    {
      id: 'maintenance',
      title: isMy ? 'Backup နှင့် ဒေတာဖျက်' : 'Backup & Maintenance',
      subtitle: isMy ? 'ရက်ပြောင်း · JSON · ဖျက်' : 'Backup, migrate & purge',
      meta: storageMode === 'indexeddb' ? 'IDB' : 'LS',
      icon: Database,
    },
  ];

  const railCls = isDark
    ? 'rounded-xl border border-slate-800 bg-[#111b2e] text-slate-100'
    : 'rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-xs';

  const dividerCls = isDark ? 'border-slate-800' : 'border-slate-200';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[292px_minmax(0,1fr)]">
      {/* Left Settings Navigation Rail */}
      <aside className={`overflow-hidden lg:sticky lg:top-14 ${railCls}`}>
        {/* Rail Header */}
        <div className={`flex items-center gap-2.5 border-b px-4 py-3.5 ${dividerCls}`}>
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              isDark
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold tracking-tight truncate">
              {isMy ? 'EZ3D ဆက်တင်' : 'EZ3D Settings'}
            </h1>
            <p className={`text-[11px] truncate ${mutedCls}`}>
              {isMy ? 'စာရင်းစနစ် နှင့် ဒေတာစီမံခန့်ခွဲမှု' : 'System rules & data controls'}
            </p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav
          aria-label={isMy ? 'ဆက်တင် ကဏ္ဍများ' : 'Settings sections'}
          className="grid grid-cols-1 gap-1.5 p-2.5 sm:grid-cols-2 lg:grid-cols-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                data-testid={`setup-tab-${item.id}`}
                aria-current={active ? 'page' : undefined}
                className={`group flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? isDark
                      ? 'border-amber-500/45 bg-amber-500/15 text-white'
                      : 'border-amber-300 bg-amber-50/90 text-slate-950'
                    : isDark
                      ? 'border-transparent bg-transparent text-slate-300 hover:border-slate-800 hover:bg-slate-800/50 hover:text-white'
                      : 'border-transparent bg-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-950'
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    active
                      ? 'border-amber-500 bg-amber-600 text-white'
                      : isDark
                        ? 'border-slate-700 bg-slate-900 text-slate-400 group-hover:text-slate-200'
                        : 'border-slate-200 bg-slate-50 text-slate-500 group-hover:bg-white group-hover:text-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold">{item.title}</span>
                    <span
                      className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                        active
                          ? isDark
                            ? 'text-amber-300'
                            : 'text-amber-800'
                          : mutedCls
                      }`}
                    >
                      {item.meta}
                    </span>
                  </div>
                  <p className={`mt-0.5 truncate text-[11px] ${mutedCls}`}>
                    {item.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Footer: Active Draw Context & Sample Demo Data */}
        <div
          className={`space-y-3 border-t px-4 py-3.5 ${dividerCls} ${
            isDark ? 'bg-slate-900/40' : 'bg-slate-50/70'
          }`}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className={mutedCls}>{isMy ? 'လက်ရှိထွက်ရက်' : 'Active Draw'}</span>
            <span className="font-mono font-bold tabular-nums">{db.calc.gameDate}</span>
          </div>

          <button
            type="button"
            onClick={loadDemoData}
            data-testid="setup-load-demo"
            className="btn btn-teal h-9 min-h-0 w-full justify-center gap-1.5 px-3 text-xs font-extrabold whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5 shrink-0" />
            <span>{isMy ? 'နမူနာဒေတာ ထည့်မည်' : 'Load Sample Demo Data'}</span>
          </button>
        </div>
      </aside>

      {/* Main Active Settings Viewport */}
      <div className="min-w-0">
        {section === 'shorthand' && <ShorthandGuideSection />}
        {section === 'parties' && <PartiesSection />}
        {section === 'lucky' && <LuckyNumberSection />}
        {section === 'maintenance' && <MaintenanceSection />}
      </div>
    </div>
  );
}
