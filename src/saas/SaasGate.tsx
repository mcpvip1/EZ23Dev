import React, { useEffect, useState } from 'react';
import { LogOut, Megaphone, ShieldAlert, WifiOff, X } from 'lucide-react';
import { useLang } from '../i18n';
import UpdatePromptModal from '../components/UpdatePromptModal';
import { useSaas } from './SaasContext';
import { formatDateTime } from './saasLogic';
import AdminDashboard from './components/AdminDashboard';
import AuthView from './components/AuthView';
import ContactAdminButtons from './components/ContactAdminButtons';
import { SandboxSwitcherBar } from './components/LicenseHeaderControls';
import UpgradePaywallView from './components/UpgradePaywallView';
import UserProfileView from './components/UserProfileView';
import Ez2d3dHome from '../pages/Ez2d3dHome';
import ThreeDWorkspace from '../pages/ThreeDWorkspace';

export default function SaasGate({ children }: { children: React.ReactNode }) {
  const { lang } = useLang();
  const {
    loading,
    isOnline,
    session,
    remainingMs,
    route,
    announcements,
    supportContacts,
    deviceLockedInfo,
    clearDeviceLocked,
    offlineLogoutBlocked,
    clearOfflineLogoutBlocked,
    updateRelease,
    dismissUpdatePrompt,
    applyUpdateNow,
    logout,
  } = useSaas();

  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);

  useEffect(() => {
    if (!deviceLockedInfo && !offlineLogoutBlocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (offlineLogoutBlocked) clearOfflineLogoutBlocked();
        else if (deviceLockedInfo) clearDeviceLocked();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deviceLockedInfo, offlineLogoutBlocked, clearDeviceLocked, clearOfflineLogoutBlocked]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0b1220] text-sm font-semibold text-slate-300">
        {lang === 'my' ? 'လိုင်စင်နှင့် အကောင့် စစ်ဆေးနေသည်…' : 'Verifying session & license…'}
      </div>
    );
  }

  const activeAnnouncement = announcements.find((a) => !dismissedAnnIds.includes(a.id));

  const effectiveHasValidLicense = Boolean(
    session &&
      (session.role === 'admin' ||
        session.isLifetime ||
        (session.hasValidLicense && remainingMs > 0)),
  );

  const renderMainContent = () => {
    if (!session) {
      return <AuthView />;
    }

    if (session.licenseStatus === 'suspended') {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#0b1220] p-6 text-slate-100">
          <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-[#111b2e] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-white">Account Suspended</h1>
                <p className="text-xs text-slate-400">@{session.username}</p>
              </div>
            </div>
            <p className="text-sm text-slate-300">
              Your account access has been paused by the administrator. Please contact Admin below for assistance.
            </p>
            <ContactAdminButtons contacts={supportContacts} />
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (route === 'admin' && session.role === 'admin') {
      return <AdminDashboard />;
    }

    if (route === 'profile') {
      return <UserProfileView />;
    }

    if (!effectiveHasValidLicense && session.role !== 'admin') {
      return <UpgradePaywallView isHardPaywall={true} />;
    }

    if (route === 'upgrade') {
      return <UpgradePaywallView isHardPaywall={false} />;
    }

    if (route === 'home') {
      return <Ez2d3dHome />;
    }

    if (route === '3d') {
      return <ThreeDWorkspace />;
    }

    return <>{children}</>;
  };

  const isShowingApp = Boolean(
    session &&
      session.licenseStatus !== 'suspended' &&
      effectiveHasValidLicense &&
      route === 'app',
  );

  return (
    <div
      className={
        isShowingApp
          ? 'flex min-h-dvh md:h-dvh md:overflow-hidden flex-col'
          : 'flex min-h-dvh flex-col'
      }
    >
      {/* Demo Sandbox Top Switcher (renders ONLY when VITE_SUPABASE_URL/KEY are unset) */}
      <SandboxSwitcherBar />

      {/* Global Announcement Banner (from app_announcements) */}
      {session && activeAnnouncement && (
        <div
          className={`no-print shrink-0 border-b px-3 py-1.5 text-xs ${
            activeAnnouncement.level === 'danger'
              ? 'border-rose-500/40 bg-rose-950 text-rose-100'
              : activeAnnouncement.level === 'warning'
                ? 'border-amber-500/40 bg-amber-950 text-amber-100'
                : activeAnnouncement.level === 'success'
                  ? 'border-emerald-500/40 bg-emerald-950 text-emerald-100'
                  : 'border-indigo-500/40 bg-indigo-950 text-indigo-100'
          }`}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="font-bold whitespace-nowrap">{activeAnnouncement.title}:</span>
              <span className="truncate">{activeAnnouncement.message}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss announcement"
              onClick={() => setDismissedAnnIds((prev) => [...prev, activeAnnouncement.id])}
              className="shrink-0 rounded p-0.5 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 flex-col">{renderMainContent()}</div>

      {/* Subtle Offline Mode Pill when operating offline inside 2D / 3D workspaces */}
      {session && !isOnline && route !== 'home' && (
        <div
          data-testid="offline-mode-indicator"
          className="no-print fixed bottom-3 left-3 z-40 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-slate-900/95 px-3 py-1.5 text-xs font-bold text-amber-200 shadow-lg"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            {lang === 'my'
              ? 'Offline မုဒ် — စာရင်းများ ဆက်လက်အသုံးပြုနိုင်သည်'
              : 'Offline Mode — Working with local license & data'}
          </span>
        </div>
      )}

      {/* Automatic Update Available Prompt Modal (Myanmar Changelog + Version/Build) */}
      <UpdatePromptModal
        remoteRelease={updateRelease}
        onUpdateNow={applyUpdateNow}
        onDismiss={dismissUpdatePrompt}
      />

      {/* Offline Logout Protection Modal (Internet needed to release server device lock) */}
      {offlineLogoutBlocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="offline-logout-title"
          data-testid="offline-logout-modal"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#111b2e] p-6 text-slate-100 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                  <WifiOff className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="offline-logout-title" className="text-base font-extrabold text-white">
                    {lang === 'my' ? 'အကောင့်ထွက်ရန် အင်တာနက် လိုအပ်ပါသည်' : 'Internet Required to Sign Out'}
                  </h2>
                  <p className="text-xs font-semibold text-amber-300">Single-Device Server Sync</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close offline logout dialog"
                onClick={clearOfflineLogoutBlocked}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs leading-relaxed text-slate-300">
              <p>
                အကောင့်ထွက် (Logout) လုပ်သည့်အခါ Auth Server တွင် မှတ်သားထားသော ဤစက်၏ Device Lock ကို
                ဖြုတ်ပေးရန် အင်တာနက် ချိတ်ဆက်မှု လိုအပ်ပါသည်။
              </p>
              <p className="text-slate-400">
                အင်တာနက် ပြန်လည်ချိတ်ဆက်ပြီးမှ Logout လုပ်ပေးပါက အခြားစက်တွင် ချက်ချင်းပြန်ဝင် အသုံးပြုနိုင်ပါမည်။
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={clearOfflineLogoutBlocked}
                data-testid="offline-logout-ok-btn"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 transition-colors"
              >
                {lang === 'my' ? 'နားလည်ပါပြီ' : 'Got It'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Device Locked Modal when simulated while already signed in */}
      {session && deviceLockedInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="global-device-locked-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-[#111b2e] p-6 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h2 id="global-device-locked-title" className="text-lg font-extrabold text-white">
                    {lang === 'my' ? 'အရင်စက်တွင် အကောင့်ဝင်ထားပြီးဖြစ်သည်' : 'Account Active on Another Device'}
                  </h2>
                  <p className="text-xs text-rose-300 font-semibold">DEVICE_LOCKED · Single-Device Protection</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close device locked modal"
                onClick={clearDeviceLocked}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-slate-700/80 bg-slate-900/90 p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">
                  {lang === 'my' ? 'အရင်ဝင်ထားသောစက်' : 'Previous Active Device'}
                </span>
                <span className="font-mono font-bold text-white">{deviceLockedInfo.active_device_info}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">
                  {lang === 'my' ? 'နောက်ဆုံး Login ချိန်' : 'Last Login Time'}
                </span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatDateTime(deviceLockedInfo.last_login_at)}
                </span>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-300">
              ဤအကောင့်ကို အရင်စက်တွင် အကောင့်ဝင်ထားပြီးဖြစ်ပါသည်။ အရင်စက်မှ{' '}
              <strong className="text-white">အကောင့်ထွက် (Logout)</strong> လုပ်ပြီးမှသာ လက်ရှိစက်တွင်
              ဝင်ရောက်အသုံးပြုနိုင်ပါမည်။ စက်ပျောက်/ပျက်သွားပါက Admin ထံ ဆက်သွယ်၍{' '}
              <strong className="text-white">Device Reset</strong> တောင်းနိုင်ပါသည်။
            </p>

            <div className="mt-4 border-t border-slate-800 pt-4">
              <ContactAdminButtons contacts={supportContacts} />
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={clearDeviceLocked}
                className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                {lang === 'my' ? 'နားလည်ပါပြီ' : 'Close Preview'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
