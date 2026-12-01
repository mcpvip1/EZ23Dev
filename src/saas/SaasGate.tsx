import React, { useEffect, useState } from 'react';
import { LogOut, Megaphone, ShieldAlert, X } from 'lucide-react';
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
  const {
    loading,
    session,
    route,
    announcements,
    supportContacts,
    deviceLockedInfo,
    clearDeviceLocked,
    logout,
  } = useSaas();

  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);

  useEffect(() => {
    if (!deviceLockedInfo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clearDeviceLocked();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deviceLockedInfo, clearDeviceLocked]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0b1220] text-sm font-semibold text-slate-300">
        Verifying session &amp; license…
      </div>
    );
  }

  const activeAnnouncement = announcements.find((a) => !dismissedAnnIds.includes(a.id));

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

    if (!session.hasValidLicense && session.role !== 'admin') {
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
      (session.hasValidLicense || session.role === 'admin') &&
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
                    Device B Login Blocked (DEVICE_LOCKED)
                  </h2>
                  <p className="text-xs text-rose-300 font-semibold">Strict Single-Device Protection Active</p>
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
                <span className="text-slate-400">Previous Active Device</span>
                <span className="font-mono font-bold text-white">{deviceLockedInfo.active_device_info}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Last Login Time</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatDateTime(deviceLockedInfo.last_login_at)}
                </span>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-300">
              ဤအကောင့်ကို အခြားစက်တွင် Login ဝင်ထားပြီးဖြစ်ပါသည်။ ယခုစက်တွင် ဝင်လိုပါက အရင်စက်မှ{' '}
              <strong className="text-white">Logout</strong> အရင်လုပ်ပေးပါ။ စက်ပျောက်/ပျက်သွားပါက Admin ထံ ဆက်သွယ်၍{' '}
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
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
