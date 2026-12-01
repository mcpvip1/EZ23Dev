import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Clock,
  Crown,
  Grid3x3,
  LogOut,
  RefreshCw,
  Shield,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import PWAInstallButton from '../components/PWAInstallButton';
import { CURRENT_RELEASE, formatVersionBadge } from '../lib/appVersion';
import { useLang } from '../i18n';
import { useSaas } from '../saas/SaasContext';
import { getLicenseConditionSummary } from '../saas/saasLogic';
import type { LicenseBadgeTone } from '../saas/saasLogic';

export default function Ez2d3dHome() {
  const { lang, setLang } = useLang();
  const {
    session,
    isOnline,
    remainingMs,
    setRoute,
    logout,
    checkingUpdate,
    updateCheckMessage,
    checkForUpdates,
  } = useSaas();

  if (!session) return null;

  const condition = getLicenseConditionSummary({
    role: session.role,
    isLifetime: session.isLifetime,
    status: session.licenseStatus,
    remainingMs,
    expiresAtIso: session.licenseExpiresAt,
    hasPendingPayment: Boolean(session.pendingPayment),
    lang,
  });

  const toneAccent: Record<LicenseBadgeTone, { iconBox: string; statusText: string; countdownText: string }> = {
    lifetime: {
      iconBox: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
      statusText: 'text-amber-300',
      countdownText: 'text-amber-200',
    },
    healthy: {
      iconBox: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
      statusText: 'text-emerald-300',
      countdownText: 'text-emerald-200',
    },
    warning: {
      iconBox: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
      statusText: 'text-amber-300',
      countdownText: 'text-amber-200',
    },
    urgent: {
      iconBox: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
      statusText: 'text-rose-300',
      countdownText: 'text-rose-200',
    },
    pending: {
      iconBox: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
      statusText: 'text-violet-300',
      countdownText: 'text-violet-200',
    },
    expired: {
      iconBox: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
      statusText: 'text-rose-300',
      countdownText: 'text-rose-200',
    },
  };

  const visual = toneAccent[condition.tone];

  const renderToneIcon = () => {
    if (condition.tone === 'lifetime') return <Crown className="h-5 w-5" aria-hidden="true" />;
    if (condition.tone === 'urgent' || condition.tone === 'expired') {
      return <AlertTriangle className="h-5 w-5" aria-hidden="true" />;
    }
    if (condition.tone === 'healthy') return <CheckCircle2 className="h-5 w-5" aria-hidden="true" />;
    return <Clock className="h-5 w-5" aria-hidden="true" />;
  };

  return (
    <div className="min-h-dvh bg-[#0b1220] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 bg-[#0f172a] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-xs font-black tracking-tight text-white">
              EZ
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-base font-extrabold tracking-tight text-white whitespace-nowrap">
                EZ2D3D Home
              </span>
              <span className="font-mono text-[10.5px] font-bold text-indigo-300 whitespace-nowrap">
                {formatVersionBadge(CURRENT_RELEASE)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <div
              className="inline-flex h-8 items-center rounded-lg border border-slate-700 bg-slate-800 p-0.5"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => setLang('my')}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                  lang === 'my' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                မြန်မာ
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                  lang === 'en' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                English
              </button>
            </div>

            {session.role === 'admin' && (
              <button
                type="button"
                onClick={() => setRoute('admin')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-400/50 bg-indigo-500/20 px-3 text-xs font-bold text-indigo-100 hover:bg-indigo-500/30 transition-colors whitespace-nowrap"
              >
                <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setRoute('profile')}
              data-testid="home-profile-btn"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-slate-200 hover:border-rose-500/60 hover:bg-slate-700 hover:text-white transition-colors whitespace-nowrap"
            >
              <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{lang === 'my' ? 'ပရိုဖိုင်' : 'Profile'}</span>
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Logout"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-slate-200 hover:border-rose-500 hover:bg-rose-600 hover:text-white transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{lang === 'my' ? 'ထွက်မည်' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* Top User License Condition Panel */}
        <section
          aria-label={lang === 'my' ? 'လိုင်စင်အခြေအနေ' : 'User License Condition'}
          data-testid="home-license-condition"
          className="rounded-2xl border border-slate-800 bg-[#111b2e] p-5 sm:p-6"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${visual.iconBox}`}
              >
                {renderToneIcon()}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-400">
                  <span className="font-semibold text-slate-200">
                    {session.fullName || session.username}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-400">@{session.username}</span>
                  {session.businessName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-300">{session.businessName}</span>
                    </>
                  )}
                </div>
                <p className={`text-base font-extrabold tracking-tight ${visual.statusText}`}>
                  {condition.statusTitle}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                  <span className={`font-mono font-bold tabular-nums ${visual.countdownText}`}>
                    {condition.countdownText}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {lang === 'my' ? 'သက်တမ်းကုန်ဆုံးချိန်:' : 'Expires:'} {condition.expiryLabel}
                  </span>
                </div>
              </div>
            </div>

            {condition.showRenewCta && (
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => setRoute('upgrade')}
                  className="inline-flex h-10 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
                >
                  <span>{lang === 'my' ? 'သက်တမ်းတိုးရန် / Upgrade' : 'Renew / Upgrade'}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Page Title & Workspace Selector */}
        <section className="space-y-6">
          <div className="space-y-1.5">
            <h1
              className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              EZ2D3D Home
            </h1>
            <p className="text-sm text-slate-400">
              {lang === 'my'
                ? 'အသုံးပြုလိုသော စာရင်းစနစ် (2D သို့မဟုတ် 3D) ကို ရွေးချယ်ဝင်ရောက်ပါ။'
                : 'Select your bookkeeping workspace below to continue.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 items-stretch">
            {/* 2D Button / Workspace Card */}
            <button
              type="button"
              onClick={() => setRoute('app')}
              data-testid="home-btn-2d"
              className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#111b2e] p-6 sm:p-8 text-left transition-colors hover:border-indigo-500/70 hover:bg-[#15223b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-xl font-black tracking-tight text-white">
                    2D
                  </div>
                  <Grid3x3
                    className="h-6 w-6 text-slate-500 transition-colors group-hover:text-indigo-400"
                    aria-hidden="true"
                  />
                </div>

                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-white">
                    {lang === 'my' ? '2D စာရင်းဇယား' : '2D Table & Bookkeeping'}
                  </h2>
                </div>
              </div>

              <div className="mt-7 flex items-center justify-between border-t border-slate-800 pt-4 text-sm font-bold text-indigo-400 group-hover:text-indigo-300">
                <span>{lang === 'my' ? '2D ဖွင့်ရန်' : 'Open 2D'}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </button>

            {/* 3D Button / Workspace Card */}
            <button
              type="button"
              onClick={() => setRoute('3d')}
              data-testid="home-btn-3d"
              className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#111b2e] p-6 sm:p-8 text-left transition-colors hover:border-amber-500/70 hover:bg-[#15223b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-600 text-xl font-black tracking-tight text-white">
                    3D
                  </div>
                  <Box
                    className="h-6 w-6 text-slate-500 transition-colors group-hover:text-amber-400"
                    aria-hidden="true"
                  />
                </div>

                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-white">
                    {lang === 'my' ? '3D စာရင်းစနစ်' : '3D Project Workspace'}
                  </h2>
                </div>
              </div>

              <div className="mt-7 flex items-center justify-between border-t border-slate-800 pt-4 text-sm font-bold text-amber-400 group-hover:text-amber-300">
                <span>{lang === 'my' ? '3D ဖွင့်ရန်' : 'Open 3D'}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </button>
          </div>
        </section>

        {/* Version, Build, Connectivity & Update Strip */}
        <section
          aria-label="Software Version and Connectivity"
          className="mt-auto rounded-xl border border-slate-800 bg-[#0f172a]/85 px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span
                data-testid="home-version-badge"
                className="font-mono font-bold text-slate-200"
              >
                {formatVersionBadge(CURRENT_RELEASE)}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              {isOnline ? (
                <span
                  data-testid="home-connection-status"
                  className="inline-flex items-center gap-1.5 font-semibold text-emerald-300"
                >
                  <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{lang === 'my' ? 'Online ချိတ်ဆက်ထားသည်' : 'Online'}</span>
                </span>
              ) : (
                <span
                  data-testid="home-connection-status"
                  className="inline-flex items-center gap-1.5 font-semibold text-amber-300"
                >
                  <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'my'
                      ? 'Offline မုဒ် — လိုင်စင်သက်တမ်းရှိသဖြင့် 2D / 3D ဆက်သုံးနိုင်သည်'
                      : 'Offline Mode — Licensed 2D / 3D access active'}
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {updateCheckMessage && (
                <span className="text-[11.5px] font-medium text-slate-300" data-testid="home-update-msg">
                  {updateCheckMessage}
                </span>
              )}
              {isOnline && (
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={() => void checkForUpdates(true)}
                  data-testid="home-check-update-btn"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-slate-200 hover:border-indigo-500/60 hover:bg-slate-700 hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 shrink-0 ${checkingUpdate ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {checkingUpdate
                      ? lang === 'my'
                        ? 'စစ်ဆေးနေသည်...'
                        : 'Checking...'
                      : lang === 'my'
                        ? 'Update စစ်မည်'
                        : 'Check Update'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
