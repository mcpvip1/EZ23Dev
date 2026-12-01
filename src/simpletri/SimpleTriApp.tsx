import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  FileText,
  Grid,
  LayoutDashboard,
  Moon,
  Settings,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLang } from '../i18n';
import { useSaas } from '../saas/SaasContext';
import { LicenseHeaderControls } from '../saas/components/LicenseHeaderControls';
import LedgerViews from './LedgerViews';
import PrintSheets from './PrintSheets';
import ReportsSettlementView from './ReportsSettlementView';
import SetupMaintenanceView from './SetupMaintenanceView';
import { SimpleTriProvider, useSimpleTri } from './SimpleTriContext';
import type { SimpleTriTab } from './SimpleTriContext';
import SlipHistoryView from './SlipHistoryView';
import TradingDeskView from './TradingDeskView';

function SimpleTriShell() {
  const { setRoute } = useSaas();
  const { lang, setLang } = useLang();
  const {
    db,
    loading,
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    soundEnabled,
    toggleSound,
    updateCalc,
    toasts,
  } = useSimpleTri();

  const [clock, setClock] = useState(() => new Date().toLocaleTimeString());

  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date().toLocaleTimeString()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isDark = theme === 'dark';
  const isMy = lang === 'my';

  const navItems: {
    id: SimpleTriTab;
    labelEn: string;
    labelMy: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'desk', labelEn: 'Desk', labelMy: 'စာရင်းသွင်း', icon: LayoutDashboard },
    { id: 'ledger', labelEn: 'Ledger', labelMy: 'လယ်ဂျာ', icon: Grid },
    { id: 'bets', labelEn: 'Bets', labelMy: 'အရောင်း', icon: FileText },
    { id: 'carries', labelEn: 'Carry', labelMy: 'ကာစာရင်း', icon: BookOpen },
    { id: 'reports', labelEn: 'Reports', labelMy: 'အစီရင်ခံစာ', icon: BarChart3 },
    { id: 'setup', labelEn: 'Setup', labelMy: 'ဆက်တင်', icon: Settings },
  ];

  return (
    <>
      <div
        className={`no-print min-h-dvh flex flex-col transition-colors ${
          isDark ? 'bg-[#0b1220] text-slate-100' : 'bg-[#f3f5f9] text-slate-900'
        }`}
      >
        {/* Top Institutional Navigation Bar — Matches EASY 2D MenuBar with subtle Amber 3D identity */}
        <header className="no-print sm:sticky sm:top-0 z-30 shrink-0 border-b border-slate-800/80 bg-slate-900 text-slate-100 shadow-md">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1.5 sm:px-3">
            {/* Left: Clickable EZ3D Brand Lockup (returns to EZ2D3D Home, matching 2D) + Draw Date */}
            <button
              type="button"
              onClick={() => setRoute('home')}
              data-testid="simpletri-back-home"
              title={isMy ? 'EZ2D3D Home သို့ ပြန်သွားမည်' : 'Return to EZ2D3D Home'}
              className="flex items-center gap-1.5 rounded-lg px-1 py-0.5 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-amber-700 text-xs font-black tracking-tight text-white shadow-sm">
                3D
              </div>
              <span className="text-[14px] font-black tracking-tight text-white whitespace-nowrap">
                EZ3D
              </span>
            </button>

            <div className="hidden h-5 w-px bg-slate-700/80 sm:block" />

            {/* Draw Date Control (styled like 2D MenuBar date zone with warm amber highlight) */}
            <div className="flex items-center gap-1.5">
              <span className="hidden text-xs font-semibold text-slate-400 2xl:inline whitespace-nowrap">
                {isMy ? 'ထွက်ရက်:' : 'Draw Date:'}
              </span>
              <input
                id="simpletri-game-date"
                type="date"
                aria-label="Draw Game Date"
                value={db.calc.gameDate}
                onChange={(e) => {
                  if (e.target.value) updateCalc({ gameDate: e.target.value });
                }}
                className="h-8 rounded-lg border border-slate-700 bg-slate-800/90 px-2 font-mono text-xs font-bold text-amber-300 transition-colors hover:border-amber-500/60 focus:border-amber-400 focus:outline-none"
              />
              <span className="hidden 2xl:inline font-mono text-xs text-slate-400 tabular-nums">
                {clock}
              </span>
            </div>

            {/* Center: 6 Workspace Navigation Tabs (Amber 3D Active Identity) */}
            <nav aria-label="EZ3D Sections" className="flex flex-wrap items-center gap-0.5 lg:ml-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    data-testid={`simpletri-tab-${item.id}`}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12.5px] font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{isMy ? item.labelMy : item.labelEn}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right: Sound, Theme, Bilingual Language Selector & Live License Controls */}
            <div className="ml-auto flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute sound feedback' : 'Enable sound feedback'}
                title={
                  isMy
                    ? soundEnabled
                      ? 'အသံဖွင့်ထားသည် (ပိတ်ရန်နှိပ်ပါ)'
                      : 'အသံပိတ်ထားသည် (ဖွင့်ရန်နှိပ်ပါ)'
                    : soundEnabled
                      ? 'Sound On (Click to mute)'
                      : 'Sound Off (Click to enable)'
                }
                data-testid="ez3d-sound-toggle"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                  soundEnabled
                    ? 'border-emerald-600/60 bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30'
                    : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isMy ? 'အလင်း / အမှောင် ပြောင်းရန်' : 'Toggle Light/Dark theme'}
                title={
                  isMy
                    ? isDark
                      ? 'အလင်းမုဒ်သို့ ပြောင်းရန်'
                      : 'အမှောင်မုဒ်သို့ ပြောင်းရန်'
                    : isDark
                      ? 'Switch to 2D-Matched Light Mode'
                      : 'Switch to Dark Mode'
                }
                data-testid="ez3d-theme-toggle"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-amber-300 transition-colors hover:bg-slate-700"
              >
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>

              {/* Bilingual Myanmar / English Selector matching 2D MenuBar (Amber active accent) */}
              <div
                className="inline-flex h-8 items-center gap-0.5 overflow-hidden rounded-lg border border-slate-700 bg-slate-800/90 p-0.5"
                role="group"
                aria-label="Language"
              >
                <button
                  type="button"
                  onClick={() => setLang('my')}
                  className={`inline-flex h-full items-center justify-center rounded-md px-1.5 text-[11.5px] font-bold transition-colors whitespace-nowrap ${
                    lang === 'my'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  မြန်မာ
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`inline-flex h-full items-center justify-center rounded-md px-1.5 text-[11.5px] font-bold transition-colors whitespace-nowrap ${
                    lang === 'en'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  EN
                </button>
              </div>

              <div className="mx-0.5 hidden h-4 w-px bg-slate-700/80 sm:block" />

              <LicenseHeaderControls />
            </div>
          </div>
        </header>

        {/* Active View Body */}
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-2.5 sm:p-3">
          {loading ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              {isMy ? 'EZ3D စာရင်းဒေတာများ ဖွင့်နေသည်...' : 'Loading EZ3D offline ledger…'}
            </div>
          ) : (
            <>
              {activeTab === 'desk' && <TradingDeskView />}
              {activeTab === 'bets' && <SlipHistoryView mode="bet" />}
              {activeTab === 'carries' && <SlipHistoryView mode="carry" />}
              {activeTab === 'ledger' && <LedgerViews />}
              {activeTab === 'reports' && <ReportsSettlementView />}
              {activeTab === 'setup' && <SetupMaintenanceView />}
            </>
          )}
        </main>

        {/* Non-blocking Toast Notifications */}
        {toasts.length > 0 && (
          <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
            {toasts.map((t) => (
              <div
                key={t.id}
                role="status"
                className={`toast-slide-in rounded-xl border px-3.5 py-2.5 text-xs font-bold shadow-xl ${
                  t.tone === 'success'
                    ? 'border-emerald-500/50 bg-emerald-950 text-emerald-100'
                    : t.tone === 'error'
                      ? 'border-rose-500/50 bg-rose-950 text-rose-100'
                      : t.tone === 'warning'
                        ? 'border-amber-500/50 bg-amber-950 text-amber-100'
                        : 'border-slate-700 bg-slate-900 text-slate-100'
                }`}
              >
                {t.message}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Print-Only Layouts */}
      <PrintSheets />
    </>
  );
}

export default function SimpleTriApp() {
  return (
    <SimpleTriProvider>
      <SimpleTriShell />
    </SimpleTriProvider>
  );
}
