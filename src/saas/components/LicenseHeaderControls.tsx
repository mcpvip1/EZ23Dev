import {
  Clock,
  Crown,
  LogOut,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sparkles,
  User,
  UserCheck,
} from 'lucide-react';
import { useLang } from '../../i18n';
import { useSaas } from '../SaasContext';
import { formatCountdown, getLicenseBadgeTone } from '../saasLogic';

export function LicenseHeaderControls() {
  const { lang } = useLang();
  const { session, remainingMs, route, setRoute, logout } = useSaas();

  if (!session) return null;

  const hasPending = Boolean(session.pendingPayment);
  const tone = getLicenseBadgeTone({
    role: session.role,
    isLifetime: session.isLifetime,
    status: session.licenseStatus,
    remainingMs,
    hasPendingPayment: hasPending,
  });

  const badgeStyles: Record<typeof tone, string> = {
    lifetime: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    healthy: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    warning: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    urgent: 'border-rose-400/60 bg-rose-500/25 text-rose-100',
    pending: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
    expired: 'border-rose-500/60 bg-rose-600/25 text-rose-100',
  };

  const label =
    session.role === 'admin'
      ? 'Admin'
      : session.isLifetime
        ? 'Lifetime Pro'
        : tone === 'pending'
          ? lang === 'my'
            ? 'စလစ်စစ်ဆေးနေဆဲ'
            : 'Pending Slip'
          : session.licenseStatus === 'trial'
            ? `${lang === 'my' ? 'အစမ်းသုံး' : 'Trial'}: ${formatCountdown(remainingMs, lang)}`
            : formatCountdown(remainingMs, lang);

  return (
    <div className="flex items-center gap-1">
      {/* Persistent Server-Time Synchronized Live Countdown Badge */}
      <button
        type="button"
        onClick={() => setRoute(session.role === 'admin' ? (route === 'admin' ? 'app' : 'admin') : 'upgrade')}
        title={
          session.role === 'admin'
            ? 'Open Commercial Admin Dashboard'
            : 'View License & Upgrade Plans'
        }
        data-testid="live-license-countdown"
        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 font-mono text-[11.5px] font-bold whitespace-nowrap tabular-nums transition-colors hover:brightness-110 ${badgeStyles[tone]}`}
      >
        {tone === 'lifetime' ? (
          <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{label}</span>
      </button>

      {/* Open Individual User Profile */}
      <button
        type="button"
        onClick={() => setRoute('profile')}
        title={lang === 'my' ? `ပရိုဖိုင် ကြည့်ရန် (@${session.username})` : `View Profile (@${session.username})`}
        aria-label={lang === 'my' ? 'ပရိုဖိုင်' : 'Profile'}
        data-testid="open-profile-btn"
        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-bold transition-colors whitespace-nowrap ${
          route === 'profile'
            ? 'border-rose-500/70 bg-rose-600 text-white'
            : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500 hover:bg-slate-700 hover:text-white'
        }`}
      >
        <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden 2xl:inline">{lang === 'my' ? 'ပရိုဖိုင်' : 'Profile'}</span>
      </button>

      {/* Clean Logout (Releases Single-Device Lock) */}
      <button
        type="button"
        onClick={() => void logout()}
        title={`Sign out @${session.username} and release device lock`}
        aria-label="Logout"
        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 text-xs font-bold text-slate-200 hover:bg-rose-600 hover:border-rose-500 hover:text-white transition-colors whitespace-nowrap"
      >
        <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline">{lang === 'my' ? 'ထွက်မည်' : 'Logout'}</span>
      </button>
    </div>
  );
}

/**
 * Slim Sandbox Preview Switcher Bar — rendered ONLY when VITE_SUPABASE_URL/KEY are not configured.
 */
export function SandboxSwitcherBar() {
  const {
    isSandbox,
    session,
    route,
    demoSwitchPersona,
    demoSimulateDeviceB,
    demoPreviewUpdatePrompt,
    demoResetSandbox,
  } = useSaas();

  if (!isSandbox) return null;

  return (
    <div className="no-print shrink-0 border-b border-indigo-900/60 bg-[#0c1426] px-3 py-1 text-xs text-slate-200">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-slate-300">
          <span className="font-bold text-indigo-300 whitespace-nowrap">Demo Sandbox Mode</span>
          <span aria-hidden="true" className="hidden xl:inline text-slate-600">·</span>
          <span className="hidden xl:inline text-slate-400 whitespace-nowrap">
            Set <code className="font-mono text-slate-300">VITE_SUPABASE_URL</code> for live Supabase
          </span>
          {session && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono text-emerald-300 whitespace-nowrap">
                @{session.username} ({session.role})
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void demoSwitchPersona('admin')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
              session?.role === 'admin' && route === 'admin'
                ? 'border-indigo-400 bg-indigo-600 text-white'
                : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Shield className="h-3 w-3" aria-hidden="true" />
            <span>Demo Admin</span>
          </button>
          <button
            type="button"
            onClick={() => void demoSwitchPersona('demo_trial')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
              session?.username === 'demo_trial'
                ? 'border-emerald-400 bg-emerald-600 text-white'
                : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <UserCheck className="h-3 w-3" aria-hidden="true" />
            <span>Demo Trial</span>
          </button>
          <button
            type="button"
            onClick={() => void demoSwitchPersona('demo_expired')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
              session?.username === 'demo_expired'
                ? 'border-rose-400 bg-rose-600 text-white'
                : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <span>Demo Expired</span>
          </button>
          <button
            type="button"
            onClick={demoSimulateDeviceB}
            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap"
          >
            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
            <span>Simulate Device B Login</span>
          </button>
          <button
            type="button"
            onClick={demoPreviewUpdatePrompt}
            data-testid="sandbox-test-update-btn"
            className="inline-flex items-center gap-1 rounded-md border border-indigo-400/40 bg-indigo-500/15 px-2 py-1 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25 transition-colors whitespace-nowrap"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Test Update Prompt</span>
          </button>
          <button
            type="button"
            onClick={demoResetSandbox}
            title="Reset Demo Sandbox Data"
            aria-label="Reset Demo Sandbox Data"
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/90 px-2 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
