import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  CURRENT_RELEASE,
  applyAppUpdate,
  checkForAppUpdate,
  type AppReleaseInfo,
} from '../lib/appVersion';
import { useOnlineStatus } from '../lib/pwa';
import {
  clearOfflineLicenseSnapshot,
  evaluateOfflineLicenseSnapshot,
  loadOfflineLicenseSnapshot,
  saveOfflineLicenseSnapshot,
  touchOfflineWatermark,
} from './offlineLicense';
import {
  computeRemainingMs,
  computeServerOffsetMs,
  extractErrorInfo,
  getDeviceInfo,
  getOrCreateDeviceId,
  getStoredSessionToken,
  isTransientNetworkError,
} from './saasLogic';
import {
  fetchAnnouncements,
  fetchSystemSettings,
  isSupabaseConfigured,
  loginWithIdentifier,
  logoutCleanly,
  registerUser,
  sandboxQuickSwitchUser,
  sandboxResetAll,
  sandboxSimulateDeviceBConflict,
  subscribeProfileWatchdog,
  verifySessionAndLicense,
} from './saasService';
import type {
  AppAnnouncement,
  DeviceLockedInfo,
  LicenseStatus,
  PendingPaymentSummary,
  RegisterInput,
  RejectedPaymentSummary,
  SupportContacts,
  TrialConfig,
  UserRole,
} from './types';

export type SaasRoute = 'home' | 'app' | '3d' | 'upgrade' | 'admin' | 'profile';

export interface ActiveSessionState {
  userId: string;
  username: string;
  fullName: string;
  businessName: string;
  phone: string;
  role: UserRole;
  licenseStatus: LicenseStatus;
  isLifetime: boolean;
  licenseExpiresAt: string;
  hasValidLicense: boolean;
  pendingPayment: PendingPaymentSummary | null;
  latestRejectedPayment: RejectedPaymentSummary | null;
}

interface SaasContextValue {
  isSandbox: boolean;
  isOnline: boolean;
  isOfflineSession: boolean;
  loading: boolean;
  session: ActiveSessionState | null;
  serverOffsetMs: number;
  remainingMs: number;
  route: SaasRoute;
  setRoute: (r: SaasRoute) => void;
  goBackFromProfile: () => void;
  supportContacts: SupportContacts;
  trialConfig: TrialConfig;
  announcements: AppAnnouncement[];
  deviceLockedInfo: DeviceLockedInfo | null;
  clearDeviceLocked: () => void;
  forcedLogoutNotice: string | null;
  clearForcedLogoutNotice: () => void;
  suspendedReason: string | null;
  offlineLogoutBlocked: boolean;
  clearOfflineLogoutBlocked: () => void;
  // App version & auto-update state
  updateRelease: AppReleaseInfo | null;
  checkingUpdate: boolean;
  updateCheckMessage: string | null;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  dismissUpdatePrompt: () => void;
  applyUpdateNow: () => Promise<void>;
  // Auth actions
  login: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string; errorCode?: string }>;
  register: (input: RegisterInput) => Promise<{ ok: boolean; error?: string; errorCode?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshCommercialMeta: () => Promise<void>;
  // Sandbox helpers
  demoSwitchPersona: (username: 'admin' | 'demo_trial' | 'demo_expired' | 'nandar_2d') => Promise<void>;
  demoSimulateDeviceB: () => void;
  demoPreviewUpdatePrompt: () => void;
  demoResetSandbox: () => void;
}

const SaasContext = createContext<SaasContextValue | null>(null);

function readInitialRoute(): SaasRoute {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname || '';
  const hash = window.location.hash || '';
  if (path.endsWith('/admin') || hash === '#/admin') return 'admin';
  if (path.endsWith('/upgrade') || hash === '#/upgrade') return 'upgrade';
  if (path.endsWith('/profile') || hash === '#/profile') return 'profile';
  if (path.endsWith('/2d') || hash === '#/2d') return 'app';
  if (path.endsWith('/3d') || hash === '#/3d') return '3d';
  return 'home';
}

export function SaasProvider({ children }: { children: React.ReactNode }) {
  const isOnline = useOnlineStatus();
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<ActiveSessionState | null>(null);
  const [isOfflineSession, setIsOfflineSession] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [route, setRouteState] = useState<SaasRoute>(() => readInitialRoute());
  const [supportContacts, setSupportContacts] = useState<SupportContacts>({
    phone: '',
    viber: '',
    telegram: '',
    messenger: '',
  });
  const [trialConfig, setTrialConfig] = useState<TrialConfig>({ default_trial_days: 7 });
  const [announcements, setAnnouncements] = useState<AppAnnouncement[]>([]);
  const [deviceLockedInfo, setDeviceLockedInfo] = useState<DeviceLockedInfo | null>(null);
  const [forcedLogoutNotice, setForcedLogoutNotice] = useState<string | null>(null);
  const [suspendedReason, setSuspendedReason] = useState<string | null>(null);
  const [offlineLogoutBlocked, setOfflineLogoutBlocked] = useState(false);

  // Automatic version update checker state
  const [updateRelease, setUpdateRelease] = useState<AppReleaseInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckMessage, setUpdateCheckMessage] = useState<string | null>(null);
  const dismissedBuildRef = useRef<string | null>(null);

  const sessionRef = useRef<ActiveSessionState | null>(null);
  sessionRef.current = session;
  const serverOffsetRef = useRef<number>(0);
  serverOffsetRef.current = serverOffsetMs;
  const lastNonProfileRouteRef = useRef<SaasRoute>('home');

  const setRoute = useCallback((next: SaasRoute) => {
    setRouteState((prev) => {
      if (next === 'profile' && prev !== 'profile') {
        lastNonProfileRouteRef.current = prev;
      } else if (next !== 'profile') {
        lastNonProfileRouteRef.current = next;
      }
      return next;
    });
    if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
      try {
        const hashMap: Record<SaasRoute, string> = {
          home: '',
          app: '#/2d',
          '3d': '#/3d',
          upgrade: '#/upgrade',
          admin: '#/admin',
          profile: '#/profile',
        };
        const cleanBase = window.location.pathname.replace(/\/(admin|upgrade|profile|2d|3d)$/, '') || '/';
        window.history.replaceState(null, '', `${cleanBase}${window.location.search}${hashMap[next]}`);
      } catch {
        // ignore history error in sandboxed iframes
      }
    }
  }, []);

  const goBackFromProfile = useCallback(() => {
    const target = lastNonProfileRouteRef.current;
    setRoute(target && target !== 'profile' ? target : 'home');
  }, [setRoute]);

  const checkForUpdates = useCallback(async (manual = false) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (manual) {
        setUpdateCheckMessage('Offline ဖြစ်နေသောကြောင့် Update မစစ်ဆေးနိုင်ပါ။');
      }
      return;
    }
    setCheckingUpdate(true);
    if (manual) setUpdateCheckMessage(null);
    try {
      const result = await checkForAppUpdate();
      if (result.status === 'update-available') {
        const buildKey = `${result.remote.versionName}::${result.remote.build}`;
        if (manual || dismissedBuildRef.current !== buildKey) {
          setUpdateRelease(result.remote);
        }
        if (manual) setUpdateCheckMessage(null);
      } else if (result.status === 'up-to-date' && manual) {
        setUpdateCheckMessage(
          `နောက်ဆုံးဗားရှင်း (${CURRENT_RELEASE.versionName} · ${CURRENT_RELEASE.build}) ဖြစ်နေပါပြီ။`,
        );
      } else if (result.status === 'error' && manual) {
        setUpdateCheckMessage('Update စစ်ဆေးမရပါ — အင်တာနက်ချိတ်ဆက်မှုကို ပြန်စစ်ပါ။');
      }
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  const dismissUpdatePrompt = useCallback(() => {
    if (updateRelease) {
      dismissedBuildRef.current = `${updateRelease.versionName}::${updateRelease.build}`;
    }
    setUpdateRelease(null);
  }, [updateRelease]);

  const applyUpdateNow = useCallback(async () => {
    await applyAppUpdate();
  }, []);

  const refreshCommercialMeta = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      const [meta, anns] = await Promise.all([
        fetchSystemSettings(),
        fetchAnnouncements(false).catch(() => [] as AppAnnouncement[]),
      ]);
      setTrialConfig(meta.trialConfig);
      setSupportContacts(meta.supportContacts);
      setAnnouncements(anns);
    } catch {
      // keep existing settings on transient failure
    }
  }, []);

  const hydrateFromOfflineCache = useCallback(
    (forceHomeRoute: boolean): boolean => {
      const deviceId = getOrCreateDeviceId();
      const snap = loadOfflineLicenseSnapshot();
      const evalRes = evaluateOfflineLicenseSnapshot(snap, deviceId, Date.now());
      if (!evalRes.ok) {
        if (evalRes.reason === 'INTEGRITY_FAILED' || evalRes.reason === 'DEVICE_MISMATCH') {
          clearOfflineLicenseSnapshot();
        }
        return false;
      }

      setServerOffsetMs(evalRes.serverOffsetMs);
      setSuspendedReason(null);
      setSession(evalRes.session);
      setIsOfflineSession(true);
      if (forceHomeRoute && evalRes.hasValidLicense) {
        setRoute('home');
      }
      return true;
    },
    [setRoute],
  );

  const applyVerifiedSession = useCallback(
    async (options?: { rethrow?: boolean }) => {
      // If browser is offline, never kick a valid cached offline session back to Login.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!sessionRef.current) {
          hydrateFromOfflineCache(true);
        } else {
          setIsOfflineSession(true);
        }
        return;
      }

      try {
        const res = await verifySessionAndLicense();
        if (!res.valid_session) {
          clearOfflineLicenseSnapshot();
          setIsOfflineSession(false);
          if (res.code === 'ACCOUNT_SUSPENDED') {
            setSuspendedReason(res.reason || 'Your account has been suspended by Admin.');
            setSession(null);
          } else if (res.code === 'FORCE_LOGGED_OUT') {
            setForcedLogoutNotice(
              res.message || 'Your session ended because an Admin reset your device lock or another login occurred.',
            );
            setSession(null);
          } else {
            setSession(null);
          }
          return;
        }

        const nextOffset = res.server_now
          ? computeServerOffsetMs(res.server_now)
          : serverOffsetRef.current;
        if (res.server_now) {
          setServerOffsetMs(nextOffset);
        }

        // Retrieve user id safely (prefer local session cache to avoid redundant network fetch)
        let userId = sessionRef.current?.userId || '';
        if (!isSupabaseConfigured) {
          const { loadSandboxState } = await import('./sandboxStore');
          userId = loadSandboxState().currentUserId || userId;
        } else {
          try {
            const { getSupabaseClient } = await import('./supabaseClient');
            const sb = getSupabaseClient();
            const { data: sessionData } = (await sb?.auth.getSession()) || { data: { session: null } };
            if (sessionData.session?.user?.id) {
              userId = sessionData.session.user.id;
            } else if (sb) {
              const { data } = await sb.auth.getUser();
              if (data.user?.id) userId = data.user.id;
            }
          } catch {
            // Keep existing userId if transient network error occurs on auth lookup
          }
        }

        const nextSession: ActiveSessionState = {
          userId,
          username: res.username || '',
          fullName: res.full_name || '',
          businessName: res.business_name || '',
          phone: res.phone || '',
          role: res.role || 'user',
          licenseStatus: res.license_status || 'expired',
          isLifetime: Boolean(res.is_lifetime),
          licenseExpiresAt: res.license_expires_at || new Date().toISOString(),
          hasValidLicense: Boolean(res.has_valid_license),
          pendingPayment: res.pending_payment || null,
          latestRejectedPayment: res.latest_rejected_payment || null,
        };

        setSuspendedReason(null);
        setIsOfflineSession(false);
        setSession(nextSession);

        // Persist device-bound offline license snapshot so user can open & work offline seamlessly
        if (nextSession.userId) {
          saveOfflineLicenseSnapshot({
            session: {
              userId: nextSession.userId,
              username: nextSession.username,
              fullName: nextSession.fullName,
              businessName: nextSession.businessName,
              phone: nextSession.phone,
              role: nextSession.role,
              licenseStatus: nextSession.licenseStatus,
              isLifetime: nextSession.isLifetime,
              licenseExpiresAt: nextSession.licenseExpiresAt,
              pendingPayment: nextSession.pendingPayment,
              latestRejectedPayment: nextSession.latestRejectedPayment,
            },
            deviceId: getOrCreateDeviceId(),
            serverOffsetMs: nextOffset,
          });
        }
      } catch (err) {
        if (options?.rethrow) {
          throw err;
        }
        // On transient network/fetch failure (e.g. flaky Wi-Fi / offline), preserve or hydrate verified offline license
        if (isTransientNetworkError(err)) {
          if (!sessionRef.current) {
            hydrateFromOfflineCache(true);
          } else {
            setIsOfflineSession(true);
          }
          return;
        }
        // Swallow unexpected background polling errors cleanly so UI stays responsive
      }
    },
    [hydrateFromOfflineCache],
  );

  // Boot sequence:
  // 1. Offline + valid cached license -> immediately route to EZ2D3D Home (2D/3D selection) without network wait!
  // 2. Online -> hydrate cached license if present, verify silently against Auth Server, and check `/version.json` for updates.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

        if (offlineNow) {
          // Offline launch: immediately restore valid device-bound license and land directly on 2D/3D Home!
          hydrateFromOfflineCache(true);
          return;
        }

        // Online launch: check for software updates on every app open
        void checkForUpdates(false);

        // Optimistically hydrate valid cached license while verifying with Auth server
        hydrateFromOfflineCache(false);

        await refreshCommercialMeta();
        if (!isSupabaseConfigured && typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('autostart') === '1') {
            sandboxQuickSwitchUser('demo_trial');
          }
        }
        if (active) await applyVerifiedSession();
      } catch {
        // If online check failed unexpectedly, keep any valid offline snapshot
        if (active && !sessionRef.current) {
          hydrateFromOfflineCache(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyVerifiedSession, checkForUpdates, hydrateFromOfflineCache, refreshCommercialMeta]);

  // 1-second live countdown ticker + 60-second monotonic anti-clock-rollback watermark
  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    const wm = window.setInterval(() => touchOfflineWatermark(Date.now()), 60_000);
    return () => {
      window.clearInterval(id);
      window.clearInterval(wm);
    };
  }, []);

  // Re-check for software updates whenever connectivity returns
  useEffect(() => {
    if (!isOnline) {
      if (sessionRef.current) setIsOfflineSession(true);
      return;
    }
    void checkForUpdates(false);
  }, [isOnline, checkForUpdates]);

  // Realtime Watchdog on public.profiles & public.payment_requests + 5-minute heartbeat (when online)
  useEffect(() => {
    if (!session?.userId) return;
    const deviceId = getOrCreateDeviceId();

    const unsub = subscribeProfileWatchdog(
      session.userId,
      (updated) => {
        const storedToken = getStoredSessionToken();
        if (updated.license_status === 'suspended') {
          clearOfflineLicenseSnapshot();
          setSuspendedReason(updated.suspended_reason || 'Your account has been suspended by Admin.');
          void logoutCleanly()
            .catch(() => {})
            .finally(() => setSession(null));
          return;
        }
        if (
          session.role !== 'admin' &&
          ((updated.active_device_id !== undefined && updated.active_device_id !== deviceId) ||
            (updated.active_session_token !== undefined &&
              storedToken &&
              updated.active_session_token !== storedToken))
        ) {
          clearOfflineLicenseSnapshot();
          setForcedLogoutNotice(
            'Admin has reset your device lock or forced a logout. Please sign in again.',
          );
          void logoutCleanly()
            .catch(() => {})
            .finally(() => setSession(null));
          return;
        }
        // Approval unlock or trial extension — refresh full license state!
        void applyVerifiedSession();
      },
      () => {
        void applyVerifiedSession();
      },
      () => {
        clearOfflineLicenseSnapshot();
        setForcedLogoutNotice(
          'Your account has been permanently removed by Main Admin. (သင့်အကောင့်ကို Main Admin မှ အပြီးအပိုင် ဖျက်လိုက်ပါပြီ)',
        );
        void logoutCleanly()
          .catch(() => {})
          .finally(() => setSession(null));
      },
    );

    const heartbeat = window.setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void applyVerifiedSession();
    }, 5 * 60 * 1000);

    const handleOnline = () => {
      void applyVerifiedSession();
      void refreshCommercialMeta();
    };
    window.addEventListener('online', handleOnline);

    return () => {
      unsub();
      window.clearInterval(heartbeat);
      window.removeEventListener('online', handleOnline);
    };
  }, [session?.userId, session?.role, applyVerifiedSession, refreshCommercialMeta]);

  // Guard /admin route strictly to role === 'admin'
  useEffect(() => {
    if (route === 'admin' && session && session.role !== 'admin') {
      setRoute('home');
    }
  }, [route, session, setRoute]);

  const remainingMs = useMemo(() => {
    if (!session) return 0;
    if (session.role === 'admin' || session.isLifetime) return Number.MAX_SAFE_INTEGER;
    return computeRemainingMs(session.licenseExpiresAt, serverOffsetMs, tickNow);
  }, [session, serverOffsetMs, tickNow]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      // Internet is strictly required to authenticate & verify license/device lock on the Auth Server
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          ok: false,
          errorCode: 'OFFLINE_AUTH_REQUIRED',
          error:
            'အကောင့်ဝင်ရန် နှင့် လိုင်စင်စစ်ဆေးရန် အင်တာနက် ချိတ်ဆက်မှု လိုအပ်ပါသည်။ အကောင့်ဝင်ပြီးပါက Offline ဖြင့် ဆက်လက်အသုံးပြုနိုင်ပါသည်။',
        };
      }

      try {
        setDeviceLockedInfo(null);
        setForcedLogoutNotice(null);
        setSuspendedReason(null);
        const res = await loginWithIdentifier(identifier, password);
        if (!res.allowed) {
          if (res.code === 'DEVICE_LOCKED') {
            setDeviceLockedInfo({
              active_device_info: res.active_device_info || 'Another Device',
              last_login_at: res.last_login_at || null,
              last_seen_at: res.last_seen_at || null,
              message: res.message,
            });
            return { ok: false, error: 'DEVICE_LOCKED' };
          }
          if (res.code === 'ACCOUNT_SUSPENDED') {
            setSuspendedReason(res.reason || 'Your account has been suspended by Admin.');
            return { ok: false, error: res.reason || 'Account suspended' };
          }
          return { ok: false, error: res.message || 'Unable to sign in.' };
        }
        if (res.server_now) setServerOffsetMs(computeServerOffsetMs(res.server_now));
        await applyVerifiedSession({ rethrow: true });
        await refreshCommercialMeta();
        setRoute('home');
        return { ok: true };
      } catch (err) {
        const info = extractErrorInfo(err);
        return { ok: false, error: info.message || 'Login failed', errorCode: info.code || undefined };
      }
    },
    [applyVerifiedSession, refreshCommercialMeta, setRoute],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          ok: false,
          errorCode: 'OFFLINE_AUTH_REQUIRED',
          error:
            'အကောင့်သစ်ဖွင့်ရန် နှင့် လိုင်စင်စစ်ဆေးရန် အင်တာနက် ချိတ်ဆက်မှု လိုအပ်ပါသည်။',
        };
      }

      try {
        setDeviceLockedInfo(null);
        setForcedLogoutNotice(null);
        setSuspendedReason(null);
        const res = await registerUser(input);
        if (!res.allowed) {
          return {
            ok: false,
            error: res.message || 'Registration claim failed',
            errorCode: res.code || undefined,
          };
        }
        if (res.server_now) setServerOffsetMs(computeServerOffsetMs(res.server_now));
        await applyVerifiedSession({ rethrow: true });
        await refreshCommercialMeta();
        setRoute('home');
        return { ok: true };
      } catch (err) {
        const info = extractErrorInfo(err);
        return { ok: false, error: info.message || 'Registration failed', errorCode: info.code || undefined };
      }
    },
    [applyVerifiedSession, refreshCommercialMeta, setRoute],
  );

  const logout = useCallback(async () => {
    // Internet is required on Logout so Auth Server cleanly releases the single-device lock!
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOfflineLogoutBlocked(true);
      return;
    }

    try {
      await logoutCleanly();
    } catch {
      // Best-effort release
    } finally {
      clearOfflineLicenseSnapshot();
      setIsOfflineSession(false);
      setSession(null);
      setRoute('home');
    }
  }, [setRoute]);

  const demoSwitchPersona = useCallback(
    async (username: 'admin' | 'demo_trial' | 'demo_expired' | 'nandar_2d') => {
      if (isSupabaseConfigured) return;
      setDeviceLockedInfo(null);
      setForcedLogoutNotice(null);
      setSuspendedReason(null);
      const res = sandboxQuickSwitchUser(username);
      if (res.server_now) setServerOffsetMs(computeServerOffsetMs(res.server_now));
      await applyVerifiedSession();
      await refreshCommercialMeta();
      if (username === 'admin') setRoute('admin');
      else setRoute('home');
    },
    [applyVerifiedSession, refreshCommercialMeta, setRoute],
  );

  const demoSimulateDeviceB = useCallback(() => {
    if (isSupabaseConfigured) return;
    const res = sandboxSimulateDeviceBConflict();
    if (!res.allowed && res.code === 'DEVICE_LOCKED') {
      setDeviceLockedInfo({
        active_device_info: res.active_device_info || `Chrome on Windows (${getDeviceInfo()})`,
        last_login_at: res.last_login_at || new Date().toISOString(),
        last_seen_at: res.last_seen_at || null,
        message: res.message,
      });
    }
  }, []);

  const demoPreviewUpdatePrompt = useCallback(() => {
    if (isSupabaseConfigured) return;
    setUpdateRelease({
      versionName: 'EZ2D3D Pro V1.2',
      version: '1.2.0',
      build: 'Build 2b',
      releaseSequence: CURRENT_RELEASE.releaseSequence + 1,
      releaseDate: new Date().toISOString().slice(0, 10),
      changelogMy: [
        'Offline ဖွင့်ချိန်တွင် 2D / 3D ရွေးချယ်မျက်နှာပြင်သို့ ပိုမိုမြန်ဆန်စွာ တိုက်ရိုက်ဝင်ရောက်နိုင်အောင် အဆင့်မြှင့်တင်ထားပါသည်',
        '3D လယ်ဂျာ ကျော်ဂဏန်း စစ်ထုတ်မှု နှင့် မြန်မာဂဏန်း (၀–၉) ထည့်သွင်းမှု ပိုမိုတိကျစေပါသည်',
        'တစ်စက်တည်း Login လုံခြုံရေး နှင့် Admin စီမံခန့်ခွဲမှု လုပ်ဆောင်ချက်များ ပိုမိုတည်ငြိမ်စေပါသည်',
      ],
      changelogEn: [
        'Faster offline startup directly into the 2D/3D Home selector.',
        'Enhanced 3D Ledger risk filtering and Myanmar numeral input.',
        'Improved single-device lock reliability and Admin controls.',
      ],
    });
  }, []);

  const demoResetSandbox = useCallback(() => {
    if (isSupabaseConfigured) return;
    sandboxResetAll();
    clearOfflineLicenseSnapshot();
    setIsOfflineSession(false);
    setSession(null);
    setDeviceLockedInfo(null);
    setForcedLogoutNotice(null);
    setSuspendedReason(null);
    setOfflineLogoutBlocked(false);
    setUpdateRelease(null);
    setRoute('home');
    void refreshCommercialMeta();
  }, [refreshCommercialMeta, setRoute]);

  const value: SaasContextValue = {
    isSandbox: !isSupabaseConfigured,
    isOnline,
    isOfflineSession,
    loading,
    session,
    serverOffsetMs,
    remainingMs,
    route,
    setRoute,
    goBackFromProfile,
    supportContacts,
    trialConfig,
    announcements,
    deviceLockedInfo,
    clearDeviceLocked: () => setDeviceLockedInfo(null),
    forcedLogoutNotice,
    clearForcedLogoutNotice: () => setForcedLogoutNotice(null),
    suspendedReason,
    offlineLogoutBlocked,
    clearOfflineLogoutBlocked: () => setOfflineLogoutBlocked(false),
    updateRelease,
    checkingUpdate,
    updateCheckMessage,
    checkForUpdates,
    dismissUpdatePrompt,
    applyUpdateNow,
    login,
    register,
    logout,
    refreshSession: async () => {
      await applyVerifiedSession();
    },
    refreshCommercialMeta,
    demoSwitchPersona,
    demoSimulateDeviceB,
    demoPreviewUpdatePrompt,
    demoResetSandbox,
  };

  return <SaasContext.Provider value={value}>{children}</SaasContext.Provider>;
}

export function useSaas(): SaasContextValue {
  const ctx = useContext(SaasContext);
  if (!ctx) throw new Error('useSaas must be used inside SaasProvider');
  return ctx;
}
