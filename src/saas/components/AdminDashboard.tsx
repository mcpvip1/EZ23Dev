import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BarChart3,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Shuffle,
  Smartphone,
  StickyNote,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLang } from '../../i18n';
import { useSaas } from '../SaasContext';
import {
  buildRenewalFollowUpMessage,
  computeEffectiveStatus,
  formatDateTime,
  formatMoney,
  formatSaasErrorMessage,
  generateSecureTempPassword,
  validateAdminDeleteConfirmation,
  validateAdminSetPassword,
} from '../saasLogic';
import {
  adminDeleteUser,
  adminExtendLicense,
  adminForceLogoutDevice,
  adminGetAllProfiles,
  adminGetAuditLogs,
  adminGetDashboardStats,
  adminGetPaymentQueue,
  adminManualActivate,
  adminSaveUserNotes,
  adminSetUserPassword,
  adminSetUserSuspension,
  fetchAnnouncements,
  fetchPaymentAccounts,
  fetchSubscriptionPlans,
  fetchSystemSettings,
} from '../saasService';
import type {
  AdminAuditLog,
  AdminDashboardStats,
  AdminPaymentQueueItem,
  AppAnnouncement,
  PaymentAccount,
  PaymentCurrency,
  PaymentRequestStatus,
  SaasProfile,
  SubscriptionPlan,
  SupportContacts,
  TrialConfig,
} from '../types';
import AdminSettingsTab from './AdminSettingsTab';
import SlipViewerModal from './SlipViewerModal';
import UserProfileView from './UserProfileView';

type AdminTab = 'overview' | 'queue' | 'users' | 'settings';
type UserDirectoryFilter = 'pending' | 'trial' | 'activated' | 'expiring3d' | 'expired' | 'suspended' | 'all';

const ADMIN_USER_MGMT_UPGRADE_SQL = `CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.admin_set_user_password(
  p_target_user_id uuid,
  p_new_password text,
  p_force_logout boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;
  IF p_target_user_id IS NULL THEN RAISE EXCEPTION 'Target user is required'; END IF;
  IF p_new_password IS NULL OR length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters';
  END IF;
  IF length(p_new_password) > 128 THEN
    RAISE EXCEPTION 'Password is too long (max 128 characters)';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
  IF v_prof.role = 'admin' AND v_prof.id <> v_admin_id THEN
    RAISE EXCEPTION 'Cannot reset another admin account password';
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(p_new_password, gen_salt('bf', 10)),
      updated_at = now()
  WHERE id = p_target_user_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'Auth account not found'; END IF;

  IF COALESCE(p_force_logout, true) THEN
    PERFORM set_config('app.bypass_profile_guard', 'on', true);
    UPDATE public.profiles
    SET active_device_id = NULL, active_device_info = NULL, active_session_token = NULL
    WHERE id = p_target_user_id;
    BEGIN DELETE FROM auth.refresh_tokens WHERE user_id = p_target_user_id::text; EXCEPTION WHEN undefined_table OR undefined_column THEN NULL; END;
    BEGIN DELETE FROM auth.sessions WHERE user_id = p_target_user_id; EXCEPTION WHEN undefined_table OR undefined_column THEN NULL; END;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (v_admin_id, p_target_user_id, 'ADMIN_SET_PASSWORD', jsonb_build_object('username', v_prof.username, 'force_logout', COALESCE(p_force_logout, true)));

  RETURN jsonb_build_object('success', true, 'user_id', p_target_user_id, 'force_logout', COALESCE(p_force_logout, true));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_user(
  p_target_user_id uuid,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;
  IF p_target_user_id IS NULL THEN RAISE EXCEPTION 'Target user is required'; END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
  IF v_prof.role = 'admin' OR v_prof.id = v_admin_id THEN
    RAISE EXCEPTION 'Cannot delete an admin account';
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, p_target_user_id, 'DELETE_USER',
    jsonb_build_object('deleted_user_id', v_prof.id, 'username', v_prof.username, 'full_name', v_prof.full_name, 'phone', v_prof.phone, 'reason', trim(COALESCE(p_reason, '')))
  );

  DELETE FROM auth.users WHERE id = p_target_user_id;

  RETURN jsonb_build_object('success', true, 'deleted_user_id', v_prof.id, 'username', v_prof.username);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_user_password(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';`;

export default function AdminDashboard() {
  const { lang } = useLang();
  const isMy = lang === 'my';
  const { session, setRoute, logout, refreshCommercialMeta } = useSaas();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [queueFilter, setQueueFilter] = useState<PaymentRequestStatus | 'all'>('pending');
  const [allPayments, setAllPayments] = useState<AdminPaymentQueueItem[]>([]);
  const [profiles, setProfiles] = useState<SaasProfile[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [announcements, setAnnouncements] = useState<AppAnnouncement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [trialConfig, setTrialConfig] = useState<TrialConfig>({ default_trial_days: 7 });
  const [supportContacts, setSupportContacts] = useState<SupportContacts>({
    phone: '',
    viber: '',
    telegram: '',
    messenger: '',
  });

  // Directory filters
  const [userFilter, setUserFilter] = useState<UserDirectoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [reviewItem, setReviewItem] = useState<AdminPaymentQueueItem | null>(null);
  const [extendTarget, setExtendTarget] = useState<SaasProfile | null>(null);
  const [customDays, setCustomDays] = useState('7');
  const [extendReason, setExtendReason] = useState('');
  const [manualTarget, setManualTarget] = useState<SaasProfile | null>(null);
  const [manualPlanId, setManualPlanId] = useState('');
  const [manualCurrency, setManualCurrency] = useState<PaymentCurrency>('MMK');
  const [manualAmount, setManualAmount] = useState('');
  const [manualNote, setManualNote] = useState('Direct cash/chat sale');
  const [suspendTarget, setSuspendTarget] = useState<SaasProfile | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [notesTarget, setNotesTarget] = useState<SaasProfile | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [profileTarget, setProfileTarget] = useState<SaasProfile | null>(null);

  // Admin Set Password Modal State
  const [passwordTarget, setPasswordTarget] = useState<SaasProfile | null>(null);
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminNewPw, setShowAdminNewPw] = useState(false);
  const [adminForceLogoutOnPw, setAdminForceLogoutOnPw] = useState(true);
  const [adminPwError, setAdminPwError] = useState<string | null>(null);
  const [adminPwSubmitting, setAdminPwSubmitting] = useState(false);

  // Admin Delete User Modal State
  const [deleteTarget, setDeleteTarget] = useState<SaasProfile | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const [bannerMsg, setBannerMsg] = useState<{ text: string; isErr?: boolean } | null>(null);

  const notify = useCallback((text: string, isErr = false) => {
    setBannerMsg({ text, isErr });
    window.setTimeout(() => setBannerMsg(null), 4000);
  }, []);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [st, payAll, profs, planList, acctList, annList, logs, sys] = await Promise.all([
        adminGetDashboardStats(),
        adminGetPaymentQueue('all'),
        adminGetAllProfiles(),
        fetchSubscriptionPlans(true),
        fetchPaymentAccounts(true),
        fetchAnnouncements(true),
        adminGetAuditLogs(),
        fetchSystemSettings(),
      ]);
      setStats(st);
      setAllPayments(payAll);
      setProfiles(profs);
      setPlans(planList);
      setAccounts(acctList);
      setAnnouncements(annList);
      setAuditLogs(logs);
      setTrialConfig(sys.trialConfig);
      setSupportContacts(sys.supportContacts);
      if (planList[0] && !manualPlanId) {
        setManualPlanId(planList[0].id);
        setManualAmount(String(planList[0].price_mmk));
      }
      await refreshCommercialMeta();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load admin data', true);
    } finally {
      setLoading(false);
    }
  }, [manualPlanId, notify, refreshCommercialMeta]);

  useEffect(() => {
    if (session?.role === 'admin') {
      void loadAdminData();
    }
  }, [session?.role, loadAdminData]);

  // Strict security guard in UI (in addition to DB is_admin())
  if (!session || session.role !== 'admin') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0b1220] p-6 text-slate-100">
        <div className="max-w-md rounded-2xl border border-rose-500/40 bg-[#111b2e] p-6 text-center space-y-3">
          <Shield className="mx-auto h-10 w-10 text-rose-400" />
          <h1 className="text-lg font-extrabold text-white">Admin Access Required</h1>
          <p className="text-xs text-slate-400">
            This commercial operations dashboard is restricted strictly to administrators.
          </p>
          <button
            type="button"
            onClick={() => setRoute('home')}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
          >
            EZ2D3D Home
          </button>
        </div>
      </div>
    );
  }

  const nowMs = stats?.server_now ? Date.parse(stats.server_now) : Date.now();

  const pendingUserIds = useMemo(
    () => new Set(allPayments.filter((p) => p.status === 'pending').map((p) => p.user_id)),
    [allPayments],
  );

  const paidByUser = useMemo(() => {
    const map = new Map<string, { mmk: number; thb: number }>();
    allPayments
      .filter((p) => p.status === 'approved')
      .forEach((p) => {
        const cur = map.get(p.user_id) || { mmk: 0, thb: 0 };
        if (p.currency === 'THB') cur.thb += Number(p.amount || 0);
        else cur.mmk += Number(p.amount || 0);
        map.set(p.user_id, cur);
      });
    return map;
  }, [allPayments]);

  const filteredQueue = useMemo(() => {
    const list = allPayments.filter((r) => queueFilter === 'all' || r.status === queueFilter);
    return queueFilter === 'pending'
      ? [...list].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
      : list;
  }, [allPayments, queueFilter]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles
      .filter((p) => p.role === 'user')
      .filter((p) => {
        const eff = computeEffectiveStatus(p, nowMs);
        const expMs = Date.parse(p.license_expires_at);
        if (userFilter === 'pending') return pendingUserIds.has(p.id);
        if (userFilter === 'trial') return eff === 'trial';
        if (userFilter === 'activated') return eff === 'active';
        if (userFilter === 'expiring3d') {
          return !p.is_lifetime && (eff === 'trial' || eff === 'active') && expMs > nowMs && expMs <= nowMs + 3 * 86400_000;
        }
        if (userFilter === 'expired') return eff === 'expired';
        if (userFilter === 'suspended') return eff === 'suspended';
        return true;
      })
      .filter((p) => {
        if (!q) return true;
        return (
          p.username.toLowerCase().includes(q) ||
          p.full_name.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q) ||
          p.business_name.toLowerCase().includes(q)
        );
      });
  }, [profiles, userFilter, searchQuery, nowMs, pendingUserIds]);

  // 6-Month Revenue Bar Chart Data
  const revenueChartData = useMemo(() => {
    const buckets: Array<{ key: string; label: string; MMK: number; THB: number }> = [];
    const base = new Date(nowMs);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
      buckets.push({ key, label, MMK: 0, THB: 0 });
    }
    const byKey = new Map(buckets.map((b) => [b.key, b]));
    allPayments
      .filter((p) => p.status === 'approved')
      .forEach((p) => {
        const dt = new Date(p.reviewed_at || p.created_at);
        const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
        const bucket = byKey.get(key);
        if (!bucket) return;
        if (p.currency === 'THB') bucket.THB += Number(p.amount || 0);
        else bucket.MMK += Number(p.amount || 0);
      });
    return buckets;
  }, [allPayments, nowMs]);

  const statusDonutData = useMemo(() => {
    if (!stats) return [];
    return [
      { name: 'Trial', value: stats.trial_users, color: '#38bdf8' },
      { name: 'Activated', value: stats.activated_users, color: '#16a34a' },
      { name: 'Expired', value: stats.expired_users, color: '#f59e0b' },
      { name: 'Suspended', value: stats.suspended_users, color: '#dc2626' },
    ].filter((s) => s.value > 0);
  }, [stats]);

  const handleQuickExtend = async (user: SaasProfile, days: number, reason = 'Admin quick extension') => {
    try {
      await adminExtendLicense(user.id, days, null, reason);
      notify(`Added ${days > 0 ? `+${days}` : days} days to @${user.username}`);
      setExtendTarget(null);
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Extend failed', true);
    }
  };

  const handleForceLogout = async (user: SaasProfile) => {
    try {
      await adminForceLogoutDevice(user.id, 'Device lock reset by Admin');
      notify(`Device lock cleared & forced logout for @${user.username}`);
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Device reset failed', true);
    }
  };

  const handleCopyFollowUp = async (user: SaasProfile) => {
    const expMs = Date.parse(user.license_expires_at);
    const remDays = Math.ceil((expMs - nowMs) / 86400_000);
    const msg = buildRenewalFollowUpMessage({
      fullName: user.full_name,
      username: user.username,
      remainingDays: Math.max(0, remDays),
      isExpired: !user.is_lifetime && expMs <= nowMs,
      contacts: supportContacts,
    });
    try {
      await navigator.clipboard.writeText(msg);
      notify(`Copied renewal follow-up message for @${user.username}`);
    } catch {
      notify('Could not access clipboard', true);
    }
  };

  const handleManualActivateSubmit = async () => {
    if (!manualTarget || !manualPlanId) return;
    try {
      await adminManualActivate(
        manualTarget.id,
        manualPlanId,
        Number(manualAmount || 0),
        manualCurrency,
        manualNote.trim() || 'Direct cash/chat sale',
      );
      notify(`Manually activated @${manualTarget.username}`);
      setManualTarget(null);
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Manual activation failed', true);
    }
  };

  const handleSuspensionSubmit = async () => {
    if (!suspendTarget) return;
    const willSuspend = suspendTarget.license_status !== 'suspended';
    try {
      await adminSetUserSuspension(suspendTarget.id, willSuspend, suspendReason.trim());
      notify(willSuspend ? `Suspended @${suspendTarget.username}` : `Unsuspended @${suspendTarget.username}`);
      setSuspendTarget(null);
      setSuspendReason('');
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suspension update failed', true);
    }
  };

  const handleSaveNotes = async () => {
    if (!notesTarget) return;
    try {
      await adminSaveUserNotes(notesTarget.id, notesDraft.trim());
      notify(`Saved CRM note for @${notesTarget.username}`);
      setNotesTarget(null);
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save note', true);
    }
  };

  const openSetPasswordModal = (user: SaasProfile) => {
    setProfileTarget(null);
    setPasswordTarget(user);
    setAdminNewPassword('');
    setAdminConfirmPassword('');
    setShowAdminNewPw(true);
    setAdminForceLogoutOnPw(true);
    setAdminPwError(null);
  };

  const handleGenerateTempPassword = () => {
    const generated = generateSecureTempPassword(8);
    setAdminNewPassword(generated);
    setAdminConfirmPassword(generated);
    setShowAdminNewPw(true);
    setAdminPwError(null);
  };

  const handleCopyTempPassword = async () => {
    if (!adminNewPassword) return;
    try {
      await navigator.clipboard.writeText(adminNewPassword);
      notify(isMy ? 'စကားဝှက်ကို Copy ကူးပြီးပါပြီ။' : 'Password copied to clipboard');
    } catch {
      notify(isMy ? 'Copy ကူး၍ မရပါ။' : 'Could not access clipboard', true);
    }
  };

  const handleCopyUpgradeSql = async () => {
    try {
      await navigator.clipboard.writeText(ADMIN_USER_MGMT_UPGRADE_SQL);
      notify(
        isMy
          ? 'SQL ကို Copy ကူးပြီးပါပြီ — Supabase SQL Editor တွင် Paste ချပြီး Run နှိပ်ပါ။'
          : 'Upgrade SQL copied — paste & run in Supabase SQL Editor.',
      );
    } catch {
      notify(isMy ? 'Copy ကူး၍ မရပါ။' : 'Could not access clipboard', true);
    }
  };

  const handleAdminSetPasswordSubmit = async () => {
    if (!passwordTarget) return;
    const validationErr = validateAdminSetPassword({
      newPassword: adminNewPassword,
      confirmPassword: adminConfirmPassword,
      lang,
    });
    if (validationErr) {
      setAdminPwError(validationErr);
      return;
    }
    setAdminPwSubmitting(true);
    setAdminPwError(null);
    try {
      await adminSetUserPassword(passwordTarget.id, adminNewPassword, adminForceLogoutOnPw);
      notify(
        isMy
          ? `@${passwordTarget.username} အတွက် စကားဝှက်အသစ် သတ်မှတ်ပြီးပါပြီ။`
          : `New password set for @${passwordTarget.username}`,
      );
      setPasswordTarget(null);
      setAdminNewPassword('');
      setAdminConfirmPassword('');
      await loadAdminData();
    } catch (err) {
      setAdminPwError(
        formatSaasErrorMessage(
          err,
          lang,
          isMy ? 'စကားဝှက် သတ်မှတ်၍ မရပါ။' : 'Failed to set user password',
        ),
      );
    } finally {
      setAdminPwSubmitting(false);
    }
  };

  const openDeleteUserModal = (user: SaasProfile) => {
    setProfileTarget(null);
    setDeleteTarget(user);
    setDeleteConfirmInput('');
    setDeleteReason('');
    setDeleteError(null);
  };

  const handleAdminDeleteUserSubmit = async () => {
    if (!deleteTarget) return;
    const validationErr = validateAdminDeleteConfirmation({
      targetUsername: deleteTarget.username,
      typedConfirmation: deleteConfirmInput,
      lang,
    });
    if (validationErr) {
      setDeleteError(validationErr);
      return;
    }
    setDeleteSubmitting(true);
    setDeleteError(null);
    try {
      const deletedUsername = deleteTarget.username;
      await adminDeleteUser(deleteTarget.id, deleteReason.trim());
      notify(
        isMy
          ? `အကောင့် @${deletedUsername} ကို အပြီးတိုင် ဖျက်ပြီးပါပြီ။`
          : `Permanently deleted user @${deletedUsername}`,
      );
      setDeleteTarget(null);
      setDeleteConfirmInput('');
      setDeleteReason('');
      await loadAdminData();
    } catch (err) {
      setDeleteError(
        formatSaasErrorMessage(
          err,
          lang,
          isMy ? 'အကောင့် ဖျက်၍ မရပါ။' : 'Failed to delete user account',
        ),
      );
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const jumpToDirectory = (filter: UserDirectoryFilter) => {
    setUserFilter(filter);
    setTab('users');
  };

  return (
    <div className="min-h-dvh bg-[#0b1220] text-slate-100 flex flex-col">
      {/* Top Admin Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-[#0f172a]/95 px-4 py-3 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-xs font-black text-white">
              2D
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-extrabold text-white whitespace-nowrap">
                Commercial Admin Dashboard
              </h1>
              <p className="text-xs text-slate-400 whitespace-nowrap">
                @{session.username} · License &amp; Billing Operations
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setRoute('home')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>EZ2D3D Home</span>
            </button>
            <button
              type="button"
              onClick={() => setRoute('app')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/20 px-3 py-1.5 text-xs font-bold text-indigo-100 hover:bg-indigo-500/30 whitespace-nowrap"
            >
              <span>2D Terminal</span>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-rose-600 hover:border-rose-500 hover:text-white whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
        {/* Primary Admin Navigation Tabs */}
        <nav
          aria-label="Admin Dashboard Sections"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#111b2e] p-1.5"
        >
          {[
            { id: 'overview' as const, label: 'Executive Overview', icon: BarChart3 },
            {
              id: 'queue' as const,
              label: `Pending Slips${stats?.pending_payments ? ` (${stats.pending_payments})` : ''}`,
              icon: Clock,
              alert: (stats?.pending_payments || 0) > 0,
            },
            { id: 'users' as const, label: `User Directory (${stats?.total_users ?? 0})`, icon: Users },
            { id: 'settings' as const, label: 'Commercial Settings & Audit', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                  tab === item.id
                    ? 'bg-indigo-600 text-white'
                    : item.alert
                      ? 'bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {bannerMsg && (
          <div
            role="status"
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-bold ${
              bannerMsg.isErr
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-100'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
            }`}
          >
            <span>{bannerMsg.text}</span>
            <button type="button" onClick={() => setBannerMsg(null)} aria-label="Dismiss notification">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ==================== TAB 0: EXECUTIVE OVERVIEW ==================== */}
        {tab === 'overview' && stats && (
          <div className="space-y-6">
            {/* Clickable Status KPI Row */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <button
                type="button"
                onClick={() => {
                  setQueueFilter('pending');
                  setTab('queue');
                }}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  stats.pending_payments > 0
                    ? 'border-amber-500/60 bg-amber-500/15 hover:bg-amber-500/20'
                    : 'border-slate-800 bg-[#111b2e] hover:border-slate-700'
                }`}
              >
                <p className="text-xs font-semibold text-amber-300">Pending Slips</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
                  {stats.pending_payments}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {stats.pending_payments > 0 ? 'Needs review' : 'All caught up'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => jumpToDirectory('trial')}
                className="rounded-xl border border-slate-800 bg-[#111b2e] p-4 text-left hover:border-sky-500/50 transition-colors"
              >
                <p className="text-xs font-semibold text-sky-300">Active Trial</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
                  {stats.trial_users}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">7-day evaluation</p>
              </button>

              <button
                type="button"
                onClick={() => jumpToDirectory('activated')}
                className="rounded-xl border border-slate-800 bg-[#111b2e] p-4 text-left hover:border-emerald-500/50 transition-colors"
              >
                <p className="text-xs font-semibold text-emerald-300">Activated Paid</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
                  {stats.activated_users}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">Active subscribers</p>
              </button>

              <button
                type="button"
                onClick={() => jumpToDirectory('expiring3d')}
                className="rounded-xl border border-slate-800 bg-[#111b2e] p-4 text-left hover:border-amber-500/50 transition-colors"
              >
                <p className="text-xs font-semibold text-amber-300">Expiring ≤ 3d</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
                  {stats.expiring_soon_3d}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">Renewal follow-up</p>
              </button>

              <button
                type="button"
                onClick={() => jumpToDirectory('expired')}
                className="rounded-xl border border-slate-800 bg-[#111b2e] p-4 text-left hover:border-slate-600 transition-colors"
              >
                <p className="text-xs font-semibold text-slate-300">Expired</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
                  {stats.expired_users}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">Paywall locked</p>
              </button>

              <button
                type="button"
                onClick={() => jumpToDirectory('suspended')}
                className="rounded-xl border border-slate-800 bg-[#111b2e] p-4 text-left hover:border-rose-500/50 transition-colors"
              >
                <p className="text-xs font-semibold text-rose-300">Suspended</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
                  {stats.suspended_users}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">Blocked accounts</p>
              </button>
            </div>

            {/* Revenue & Conversion Row */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-[#111b2e] p-4">
                <p className="text-xs font-semibold text-slate-400">This Month Revenue</p>
                <p className="mt-1 font-mono text-xl font-extrabold text-emerald-300 tabular-nums">
                  {formatMoney(stats.revenue_month_mmk, 'MMK')}
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-sky-300 tabular-nums">
                  {formatMoney(stats.revenue_month_thb, 'THB')}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#111b2e] p-4">
                <p className="text-xs font-semibold text-slate-400">All-Time Revenue</p>
                <p className="mt-1 font-mono text-xl font-extrabold text-white tabular-nums">
                  {formatMoney(stats.revenue_total_mmk, 'MMK')}
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-sky-300 tabular-nums">
                  {formatMoney(stats.revenue_total_thb, 'THB')}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#111b2e] p-4">
                <p className="text-xs font-semibold text-slate-400">Trial-to-Paid Conversion Rate</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-indigo-300 tabular-nums">
                  {stats.conversion_rate_pct}%
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Across {stats.total_users} registered accounts
                </p>
              </div>
            </div>

            {/* Recharts 6-Month Revenue Bar Chart & User Status Donut Chart */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-800 bg-[#111b2e] p-5 lg:col-span-8">
                <h2 className="mb-4 text-sm font-extrabold text-white">
                  6-Month Approved Revenue (MMK)
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueChartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} />
                      <YAxis stroke="#94a3b8" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '0.75rem',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="MMK" fill="#4f46e5" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#111b2e] p-5 lg:col-span-4">
                <h2 className="mb-4 text-sm font-extrabold text-white">User License Status Split</h2>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusDonutData}
                        dataKey="value"
                        nameKey="name"
                        isAnimationActive={false}
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {statusDonutData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '0.75rem',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-slate-300">
                  {statusDonutData.map((s) => (
                    <span key={s.name} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: s.color }} />
                      {s.name}: {s.value}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 1: PENDING PAYMENT SLIPS QUEUE ==================== */}
        {tab === 'queue' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
                {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setQueueFilter(st)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition-colors ${
                      queueFilter === st ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400">
                Showing {filteredQueue.length} request(s) · Oldest pending listed first
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111b2e]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-900/80 text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-3 py-3">Plan &amp; Amount</th>
                    <th className="px-3 py-3">Sender &amp; Ref</th>
                    <th className="px-3 py-3">Submitted</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredQueue.map((item) => (
                    <tr key={item.request_id} className="hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <p className="font-bold text-white">{item.full_name}</p>
                        <p className="font-mono text-slate-400">
                          @{item.username} · {item.phone}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-bold text-white">{item.plan_name}</p>
                        <p className="font-mono font-bold text-emerald-300 tabular-nums">
                          {formatMoney(item.amount, item.currency)}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-slate-200">{item.sender_account_name}</p>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-indigo-300">{item.transaction_ref}</span>
                          {item.duplicate_ref_count > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-600/30 px-1.5 py-0.5 text-[11px] font-extrabold text-rose-200">
                              <AlertTriangle className="h-3 w-3" />
                              DUP REF ({item.duplicate_ref_count})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDateTime(item.created_at)}
                      </td>
                      <td className="px-3 py-3 font-bold uppercase">
                        <span
                          className={
                            item.status === 'approved'
                              ? 'text-emerald-400'
                              : item.status === 'rejected'
                                ? 'text-rose-400'
                                : 'text-amber-300'
                          }
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setReviewItem(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{item.status === 'pending' ? 'Review Slip' : 'View'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredQueue.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No payment requests match the &quot;{queueFilter}&quot; filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: USER & LICENSE DIRECTORY ==================== */}
        {tab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
                {(
                  [
                    ['pending', 'Pending'],
                    ['trial', 'Trial'],
                    ['activated', 'Activated'],
                    ['expiring3d', 'Expiring ≤3d'],
                    ['expired', 'Expired'],
                    ['suspended', 'Suspended'],
                    ['all', 'All'],
                  ] as Array<[UserDirectoryFilter, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setUserFilter(key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                      userFilter === key ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search username, phone, shop..."
                  aria-label="Search users"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111b2e]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-900/80 text-slate-400">
                  <tr>
                    <th className="px-4 py-3">User / Business</th>
                    <th className="px-3 py-3">Status &amp; Expiry</th>
                    <th className="px-3 py-3">Active Device Lock</th>
                    <th className="px-3 py-3 text-right">Total Paid</th>
                    <th className="px-4 py-3 text-right">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredUsers.map((u) => {
                    const eff = computeEffectiveStatus(u, nowMs);
                    const remDays = Math.ceil((Date.parse(u.license_expires_at) - nowMs) / 86400_000);
                    const paid = paidByUser.get(u.id) || { mmk: 0, thb: 0 };
                    const isOnline =
                      Boolean(u.active_device_id) &&
                      Boolean(u.last_seen_at) &&
                      nowMs - Date.parse(u.last_seen_at!) < 15 * 60_000;
                    return (
                      <tr key={u.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-bold text-white">
                            {u.full_name}{' '}
                            {pendingUserIds.has(u.id) && (
                              <span className="ml-1 text-[11px] font-bold text-violet-300">(Pending Slip)</span>
                            )}
                          </p>
                          <p className="font-mono text-slate-400">
                            @{u.username} · {u.phone}
                          </p>
                          {u.business_name && <p className="text-slate-400">{u.business_name}</p>}
                          {u.admin_notes && (
                            <p className="mt-0.5 text-[11px] text-amber-300/90">Note: {u.admin_notes}</p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <p
                            className={`font-bold uppercase ${
                              eff === 'active'
                                ? 'text-emerald-400'
                                : eff === 'trial'
                                  ? 'text-sky-400'
                                  : eff === 'suspended'
                                    ? 'text-rose-400'
                                    : 'text-amber-400'
                            }`}
                          >
                            {u.is_lifetime ? 'Lifetime VIP' : eff}
                          </p>
                          <p className="font-mono text-slate-300 tabular-nums">
                            {u.is_lifetime
                              ? 'Never expires'
                              : remDays > 0
                                ? `${remDays}d left (${formatDateTime(u.license_expires_at)})`
                                : `Expired (${formatDateTime(u.license_expires_at)})`}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          {u.active_device_id ? (
                            <div>
                              <p className="font-semibold text-white">
                                {u.active_device_info || 'Locked Device'}{' '}
                                {isOnline && <span className="text-emerald-400">· Online</span>}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                                Seen: {formatDateTime(u.last_seen_at)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-slate-500">Logged Out</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {paid.mmk > 0 && <p className="text-emerald-300">{formatMoney(paid.mmk, 'MMK')}</p>}
                          {paid.thb > 0 && <p className="text-sky-300">{formatMoney(paid.thb, 'THB')}</p>}
                          {paid.mmk === 0 && paid.thb === 0 && <span className="text-slate-500">0</span>}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setProfileTarget(u)}
                              data-testid={`admin-view-profile-${u.username}`}
                              title={`View Profile for @${u.username}`}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 font-semibold text-rose-200 hover:bg-rose-500/25 whitespace-nowrap"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Profile</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setExtendTarget(u);
                                setCustomDays('7');
                                setExtendReason('');
                              }}
                              className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap"
                            >
                              +Days
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setManualTarget(u);
                                const first = plans.find((p) => p.is_active) || plans[0];
                                if (first) {
                                  setManualPlanId(first.id);
                                  setManualCurrency('MMK');
                                  setManualAmount(String(first.price_mmk));
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap"
                            >
                              <Crown className="h-3 w-3" />
                              <span>VIP</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleForceLogout(u)}
                              title="Force Logout / Reset Device Lock"
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
                            >
                              <Smartphone className="h-3 w-3" />
                              <span>Reset Device</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyFollowUp(u)}
                              title="Copy Renewal Follow-Up Message"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 font-semibold text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                            >
                              <ClipboardCopy className="h-3 w-3" />
                              <span>Copy Msg</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNotesTarget(u);
                                setNotesDraft(u.admin_notes || '');
                              }}
                              title="Private CRM Notes"
                              aria-label={`Edit CRM notes for ${u.username}`}
                              className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
                            >
                              <StickyNote className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openSetPasswordModal(u)}
                              data-testid={`admin-set-password-${u.username}`}
                              title={isMy ? `စကားဝှက် သတ်မှတ်မည် (@${u.username})` : `Set Password for @${u.username}`}
                              aria-label={`Set password for ${u.username}`}
                              className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/15 px-2 py-1 font-semibold text-violet-200 hover:bg-violet-500/25 whitespace-nowrap"
                            >
                              <KeyRound className="h-3 w-3" />
                              <span>Set PW</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSuspendTarget(u);
                                setSuspendReason(u.suspended_reason || '');
                              }}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-semibold whitespace-nowrap ${
                                eff === 'suspended'
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                  : 'border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                              }`}
                            >
                              {eff === 'suspended' ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>Unsuspend</span>
                                </>
                              ) : (
                                <>
                                  <Ban className="h-3 w-3" />
                                  <span>Suspend</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteUserModal(u)}
                              data-testid={`admin-delete-user-${u.username}`}
                              title={isMy ? `အကောင့် အပြီးတိုင် ဖျက်မည် (@${u.username})` : `Delete User @${u.username}`}
                              aria-label={`Delete user ${u.username}`}
                              className="inline-flex items-center gap-1 rounded-md border border-red-500/50 bg-red-600/20 px-2 py-1 font-semibold text-red-200 hover:bg-red-600/35 whitespace-nowrap"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        No users match the selected filter and search query.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: NO-CODE COMMERCIAL SETTINGS ==================== */}
        {tab === 'settings' && (
          <AdminSettingsTab
            plans={plans}
            accounts={accounts}
            trialConfig={trialConfig}
            supportContacts={supportContacts}
            announcements={announcements}
            approvedPayments={allPayments.filter((p) => p.status === 'approved')}
            auditLogs={auditLogs}
            onReload={loadAdminData}
            onNotify={notify}
          />
        )}
      </div>

      {/* SLIP REVIEW MODAL */}
      {reviewItem && (
        <SlipViewerModal
          item={reviewItem}
          onClose={() => setReviewItem(null)}
          onProcessed={async (msg) => {
            setReviewItem(null);
            notify(msg);
            await loadAdminData();
          }}
        />
      )}

      {/* EXTEND DAYS MODAL */}
      {extendTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111b2e] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">Extend Trial / License · @{extendTarget.username}</h3>
              <button type="button" onClick={() => setExtendTarget(null)} aria-label="Close extend modal">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {[3, 7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => void handleQuickExtend(extendTarget, d, `Quick +${d}d extension`)}
                  className="rounded-lg border border-indigo-500/40 bg-indigo-500/20 px-3.5 py-2 font-mono text-xs font-bold text-indigo-100 hover:bg-indigo-500/35"
                >
                  +{d} Days
                </button>
              ))}
            </div>
            <div className="border-t border-slate-800 pt-3 space-y-2.5">
              <label className="block text-xs text-slate-300">Custom Days (positive or negative)</label>
              <input
                type="number"
                value={customDays}
                onChange={(e) => setCustomDays(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white"
              />
              <input
                type="text"
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
                placeholder="Reason (optional)"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => void handleQuickExtend(extendTarget, parseInt(customDays, 10) || 7, extendReason)}
                className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-bold text-white hover:bg-indigo-500"
              >
                Apply Custom Days
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL DIRECT VIP ACTIVATION MODAL */}
      {manualTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111b2e] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">Manual VIP Activation · @{manualTarget.username}</h3>
              <button type="button" onClick={() => setManualTarget(null)} aria-label="Close manual activation modal">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Subscription Plan</label>
              <select
                value={manualPlanId}
                onChange={(e) => {
                  setManualPlanId(e.target.value);
                  const pl = plans.find((x) => x.id === e.target.value);
                  if (pl) setManualAmount(String(manualCurrency === 'THB' ? pl.price_thb : pl.price_mmk));
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.is_lifetime ? 'Lifetime' : `${p.duration_days}d`})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Currency</label>
                <select
                  value={manualCurrency}
                  onChange={(e) => {
                    const cur = e.target.value as PaymentCurrency;
                    setManualCurrency(cur);
                    const pl = plans.find((x) => x.id === manualPlanId);
                    if (pl) setManualAmount(String(cur === 'THB' ? pl.price_thb : pl.price_mmk));
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="MMK">MMK</option>
                  <option value="THB">THB</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Amount Recorded</label>
                <input
                  type="number"
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Note</label>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleManualActivateSubmit()}
              className="w-full rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
            >
              Confirm Direct Activation &amp; Log Revenue
            </button>
          </div>
        </div>
      )}

      {/* SUSPEND / UNSUSPEND MODAL */}
      {suspendTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111b2e] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                {suspendTarget.license_status === 'suspended' ? 'Unsuspend' : 'Suspend'} @{suspendTarget.username}
              </h3>
              <button type="button" onClick={() => setSuspendTarget(null)} aria-label="Close suspend modal">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <textarea
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Reason for suspension / restoration..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => void handleSuspensionSubmit()}
              className={`w-full rounded-lg py-2.5 text-xs font-bold text-white ${
                suspendTarget.license_status === 'suspended'
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : 'bg-rose-600 hover:bg-rose-500'
              }`}
            >
              {suspendTarget.license_status === 'suspended' ? 'Restore Account Access' : 'Suspend & Force Logout'}
            </button>
          </div>
        </div>
      )}

      {/* PRIVATE CRM NOTES MODAL */}
      {notesTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111b2e] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">Private Admin CRM Notes · @{notesTarget.username}</h3>
              <button type="button" onClick={() => setNotesTarget(null)} aria-label="Close CRM notes modal">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <textarea
              rows={4}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Internal notes hidden from customer..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => void handleSaveNotes()}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
            >
              Save Private Note
            </button>
          </div>
        </div>
      )}

      {/* INDIVIDUAL USER PROFILE PREVIEW MODAL */}
      {profileTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Profile for ${profileTarget.username}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setProfileTarget(null)}
        >
          <div className="w-full max-w-[440px]" onClick={(e) => e.stopPropagation()}>
            <UserProfileView
              isModal
              onBack={() => setProfileTarget(null)}
              onAdminSetPassword={
                profileTarget.role !== 'admin' ? () => openSetPasswordModal(profileTarget) : undefined
              }
              onAdminDeleteUser={
                profileTarget.role !== 'admin' ? () => openDeleteUserModal(profileTarget) : undefined
              }
              subject={{
                userId: profileTarget.id,
                username: profileTarget.username,
                fullName: profileTarget.full_name,
                businessName: profileTarget.business_name,
                phone: profileTarget.phone,
                email: profileTarget.email,
                role: profileTarget.role,
                licenseStatus: profileTarget.license_status,
                isLifetime: profileTarget.is_lifetime,
                licenseExpiresAt: profileTarget.license_expires_at,
              }}
            />
          </div>
        </div>
      )}

      {/* ADMIN SET / RESET USER PASSWORD MODAL */}
      {passwordTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-set-pw-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-violet-500/35 bg-[#111b2e] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h3 id="admin-set-pw-title" className="text-base font-extrabold text-white">
                    {isMy ? 'User စကားဝှက် သတ်မှတ်မည်' : 'Set User Password'}
                  </h3>
                  <p className="font-mono text-xs text-slate-400">
                    {passwordTarget.full_name} · @{passwordTarget.username}
                    {passwordTarget.phone ? ` · ${passwordTarget.phone}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                aria-label="Close set password modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {adminPwError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200 space-y-2"
              >
                <p>{adminPwError}</p>
                {adminPwError.includes('PGRST202') && (
                  <button
                    type="button"
                    onClick={() => void handleCopyUpgradeSql()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/25 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-500/40"
                  >
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                    <span>{isMy ? 'Supabase SQL Editor တွင် Run ရန် SQL ကူးယူမည်' : 'Copy Upgrade SQL for Supabase'}</span>
                  </button>
                )}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="admin-new-pw-input" className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                    {isMy ? 'စကားဝှက်အသစ် (≥၆ လုံး)' : 'New Password (min 6 chars)'}
                  </label>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleGenerateTempPassword}
                      className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-bold text-violet-200 hover:bg-violet-500/25 whitespace-nowrap"
                    >
                      <Shuffle className="h-3 w-3 shrink-0" />
                      <span>{isMy ? 'အလိုအလျောက်ဖန်တီး' : 'Generate'}</span>
                    </button>
                    {adminNewPassword && (
                      <button
                        type="button"
                        onClick={() => void handleCopyTempPassword()}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                      >
                        <Copy className="h-3 w-3 shrink-0" />
                        <span>Copy</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="relative">
                  <input
                    id="admin-new-pw-input"
                    type={showAdminNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={adminNewPassword}
                    onChange={(e) => {
                      setAdminNewPassword(e.target.value);
                      setAdminPwError(null);
                    }}
                    placeholder={isMy ? 'စကားဝှက်အသစ် ရိုက်ထည့်ပါ...' : 'Enter new password...'}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-3 pr-10 font-mono text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminNewPw((v) => !v)}
                    aria-label={showAdminNewPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showAdminNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="admin-confirm-pw-input" className="mb-1.5 block text-xs font-semibold text-slate-300">
                  {isMy ? 'စကားဝှက်အသစ် ထပ်မံအတည်ပြုပါ' : 'Confirm New Password'}
                </label>
                <input
                  id="admin-confirm-pw-input"
                  type={showAdminNewPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={adminConfirmPassword}
                  onChange={(e) => {
                    setAdminConfirmPassword(e.target.value);
                    setAdminPwError(null);
                  }}
                  placeholder={isMy ? 'စကားဝှက်အသစ် ထပ်ရိုက်ပါ...' : 'Re-enter new password...'}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={adminForceLogoutOnPw}
                  onChange={(e) => setAdminForceLogoutOnPw(e.target.checked)}
                  className="mt-0.5 rounded border-slate-600 bg-slate-800 text-violet-500 focus:ring-violet-500"
                />
                <span>
                  {isMy
                    ? 'လက်ရှိဝင်ထားသော စက်မှ ချက်ချင်းထွက်စေမည် (User သည် Password အသစ်ဖြင့် ပြန်ဝင်ရမည်)'
                    : 'Force logout active device lock immediately (user must sign in with the new password)'}
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                {isMy ? 'မလုပ်ပါ' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={adminPwSubmitting}
                data-testid="admin-confirm-set-password-btn"
                onClick={() => void handleAdminSetPasswordSubmit()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {adminPwSubmitting
                    ? isMy
                      ? 'သတ်မှတ်နေသည်...'
                      : 'Saving...'
                    : isMy
                      ? 'စကားဝှက် သတ်မှတ်မည်'
                      : 'Save New Password'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN PERMANENTLY DELETE USER MODAL */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-delete-user-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-500/45 bg-[#111b2e] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-600/20 text-red-400">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 id="admin-delete-user-title" className="text-base font-extrabold text-white">
                    {isMy ? 'User အကောင့် အပြီးတိုင် ဖျက်မည်' : 'Permanently Delete User'}
                  </h3>
                  <p className="font-mono text-xs text-red-300">
                    {deleteTarget.full_name} · @{deleteTarget.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close delete user modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-red-500/35 bg-red-950/40 p-3.5 text-xs text-red-200 space-y-1">
              <p className="font-bold text-red-100 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>
                  {isMy
                    ? 'သတိပြုရန် — ဤလုပ်ဆောင်ချက်ကို ပြန်ပြင်၍ မရပါ။'
                    : 'Warning — This action cannot be undone.'}
                </span>
              </p>
              <p className="text-red-200/90 leading-relaxed">
                {isMy
                  ? `အကောင့် @${deleteTarget.username} (${deleteTarget.phone || '—'}) ၏ Login အချက်အလက်၊ လိုင်စင်နှင့် ငွေပေးချေမှုမှတ်တမ်းအားလုံးကို အပြီးတိုင် ဖျက်သိမ်းပါမည်။`
                  : `This will permanently remove @${deleteTarget.username} (${deleteTarget.phone || '—'}), including their login credentials, license, and payment history.`}
              </p>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200 space-y-2"
              >
                <p>{deleteError}</p>
                {deleteError.includes('PGRST202') && (
                  <button
                    type="button"
                    onClick={() => void handleCopyUpgradeSql()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/25 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-500/40"
                  >
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                    <span>{isMy ? 'Supabase SQL Editor တွင် Run ရန် SQL ကူးယူမည်' : 'Copy Upgrade SQL for Supabase'}</span>
                  </button>
                )}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="admin-delete-reason" className="mb-1 block text-xs font-semibold text-slate-300">
                  {isMy ? 'ဖျက်ရသည့် အကြောင်းပြချက် (ရွေးချယ်)' : 'Reason (optional, saved in audit log)'}
                </label>
                <input
                  id="admin-delete-reason"
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder={isMy ? 'ဥပမာ - Duplicate account / Test account' : 'e.g. Duplicate or test account'}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="admin-delete-confirm" className="mb-1 block text-xs font-semibold text-slate-300">
                  {isMy ? (
                    <>
                      အတည်ပြုရန် <span className="font-mono font-extrabold text-red-300">{deleteTarget.username}</span> ဟု ရိုက်ထည့်ပါ
                    </>
                  ) : (
                    <>
                      Type <span className="font-mono font-extrabold text-red-300">{deleteTarget.username}</span> to confirm
                    </>
                  )}
                </label>
                <input
                  id="admin-delete-confirm"
                  type="text"
                  autoComplete="off"
                  value={deleteConfirmInput}
                  onChange={(e) => {
                    setDeleteConfirmInput(e.target.value);
                    setDeleteError(null);
                  }}
                  placeholder={deleteTarget.username}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white placeholder:text-slate-600 focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                {isMy ? 'မဖျက်ပါ' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={
                  deleteSubmitting ||
                  validateAdminDeleteConfirmation({
                    targetUsername: deleteTarget.username,
                    typedConfirmation: deleteConfirmInput,
                    lang,
                  }) !== null
                }
                data-testid="admin-confirm-delete-user-btn"
                onClick={() => void handleAdminDeleteUserSubmit()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {deleteSubmitting
                    ? isMy
                      ? 'ဖျက်နေသည်...'
                      : 'Deleting...'
                    : isMy
                      ? 'အပြီးတိုင် ဖျက်မည်'
                      : 'Delete Permanently'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
