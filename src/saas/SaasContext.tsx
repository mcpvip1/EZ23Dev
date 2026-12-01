import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  login: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string; errorCode?: string }>;
  register: (input: RegisterInput) => Promise<{ ok: boolean; error?: string; errorCode?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshCommercialMeta: () => Promise<void>;
  // Sandbox helpers
  demoSwitchPersona: (username: 'admin' | 'demo_trial' | 'demo_expired' | 'nandar_2d') => Promise<void>;
  demoSimulateDeviceB: () => void;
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
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<ActiveSessionState | null>(null);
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
  const sessionRef = useRef<ActiveSessionState | null>(null);
  sessionRef.current = session;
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

  const refreshCommercialMeta = useCallback(async () => {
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

  const applyVerifiedSession = useCallback(async (options?: { rethrow?: boolean }) => {
    try {
      const res = await verifySessionAndLicense();
      if (!res.valid_session) {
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

      if (res.server_now) {
        setServerOffsetMs(computeServerOffsetMs(res.server_now));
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

      setSuspendedReason(null);
      setSession({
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
      });
    } catch (err) {
      if (options?.rethrow) {
        throw err;
      }
      // On transient network/fetch failure during background heartbeat, watchdog, or refresh,
      // preserve the active offline-first session and avoid unhandled promise rejections.
      if (isTransientNetworkError(err)) {
        return;
      }
      // Swallow unexpected background polling errors cleanly so UI stays responsive
    }
  }, []);

  // Boot check + ?autostart=1 support for Sandbox preview
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refreshCommercialMeta();
        if (!isSupabaseConfigured && typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('autostart') === '1') {
            sandboxQuickSwitchUser('demo_trial');
          }
        }
        if (active) await applyVerifiedSession();
      } catch {
        // leave unauthenticated
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyVerifiedSession, refreshCommercialMeta]);

  // 1-second live countdown ticker
  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Realtime Watchdog on public.profiles & public.payment_requests + 5-minute heartbeat
  useEffect(() => {
    if (!session?.userId) return;
    const deviceId = getOrCreateDeviceId();

    const unsub = subscribeProfileWatchdog(
      session.userId,
      (updated) => {
        const storedToken = getStoredSessionToken();
        if (updated.license_status === 'suspended') {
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
    try {
      await logoutCleanly();
    } catch {
      // Ensure local logout completes even when offline
    } finally {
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

  const demoResetSandbox = useCallback(() => {
    if (isSupabaseConfigured) return;
    sandboxResetAll();
    setSession(null);
    setDeviceLockedInfo(null);
    setForcedLogoutNotice(null);
    setSuspendedReason(null);
    setRoute('home');
    void refreshCommercialMeta();
  }, [refreshCommercialMeta, setRoute]);

  const value: SaasContextValue = {
    isSandbox: !isSupabaseConfigured,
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
    login,
    register,
    logout,
    refreshSession: async () => {
      await applyVerifiedSession();
    },
    refreshCommercialMeta,
    demoSwitchPersona,
    demoSimulateDeviceB,
    demoResetSandbox,
  };

  return <SaasContext.Provider value={value}>{children}</SaasContext.Provider>;
}

export function useSaas(): SaasContextValue {
  const ctx = useContext(SaasContext);
  if (!ctx) throw new Error('useSaas must be used inside SaasProvider');
  return ctx;
}
