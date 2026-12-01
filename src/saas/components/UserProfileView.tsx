import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Receipt,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useLang } from '../../i18n';
import { useSaas } from '../SaasContext';
import {
  computeRemainingMs,
  deriveProfilePlanLabel,
  formatMoney,
  formatProfileTimestamp,
  formatSaasErrorMessage,
  resolveProfileContactDisplay,
  validatePasswordChange,
} from '../saasLogic';
import {
  changeCurrentUserPassword,
  fetchUserPaymentHistory,
  getSlipSignedUrl,
} from '../saasService';
import type { LicenseStatus, PaymentRequest, UserRole } from '../types';

export interface ProfileSubject {
  userId: string;
  username: string;
  fullName: string;
  businessName?: string;
  phone?: string;
  email?: string;
  role: UserRole;
  licenseStatus: LicenseStatus;
  isLifetime: boolean;
  licenseExpiresAt: string;
}

interface UserProfileViewProps {
  /** If omitted, renders the currently signed-in user's own profile in full-page mode. */
  subject?: ProfileSubject;
  /** When true, renders as a compact modal overlay (used by Admin inspecting a specific user). */
  isModal?: boolean;
  /** Custom back/close handler. Defaults to returning from 'profile' route in SaasContext. */
  onBack?: () => void;
  /** Optional Admin callback to manually assign/reset this user's password. */
  onAdminSetPassword?: () => void;
  /** Optional Admin callback to permanently delete this user account. */
  onAdminDeleteUser?: () => void;
}

export default function UserProfileView({
  subject,
  isModal = false,
  onBack,
  onAdminSetPassword,
  onAdminDeleteUser,
}: UserProfileViewProps) {
  const { lang, setLang } = useLang();
  const isMy = lang === 'my';
  const { session, remainingMs, serverOffsetMs, goBackFromProfile, setRoute } = useSaas();

  const activeSubject: ProfileSubject | null = useMemo(() => {
    if (subject) return subject;
    if (!session) return null;
    return {
      userId: session.userId,
      username: session.username,
      fullName: session.fullName,
      businessName: session.businessName,
      phone: session.phone,
      role: session.role,
      licenseStatus: session.licenseStatus,
      isLifetime: session.isLifetime,
      licenseExpiresAt: session.licenseExpiresAt,
    };
  }, [subject, session]);

  const isSelfMode = !subject;

  const [subView, setSubView] = useState<'profile' | 'payments'>('profile');
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(true);
  const [slipPreviewUrl, setSlipPreviewUrl] = useState<string | null>(null);
  const [slipLoadingId, setSlipLoadingId] = useState<string | null>(null);

  // Change Password modal state
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccessBanner, setPwSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!activeSubject?.userId) return;
    let alive = true;
    setLoadingPayments(true);
    fetchUserPaymentHistory(activeSubject.userId)
      .then((list) => {
        if (alive) setPayments(list);
      })
      .catch(() => {
        if (alive) setPayments([]);
      })
      .finally(() => {
        if (alive) setLoadingPayments(false);
      });
    return () => {
      alive = false;
    };
  }, [activeSubject?.userId]);

  if (!activeSubject) return null;

  const effectiveRemainingMs = isSelfMode
    ? remainingMs
    : activeSubject.role === 'admin' || activeSubject.isLifetime
      ? Number.MAX_SAFE_INTEGER
      : computeRemainingMs(activeSubject.licenseExpiresAt, serverOffsetMs);

  const latestApproved = payments.find((p) => p.status === 'approved');
  const planDisplay = deriveProfilePlanLabel({
    role: activeSubject.role,
    isLifetime: activeSubject.isLifetime,
    status: activeSubject.licenseStatus,
    remainingMs: effectiveRemainingMs,
    latestApprovedPlanName: latestApproved?.plan_name_snapshot,
    latestApprovedDays: latestApproved?.duration_days,
    lang,
  });

  const contactLine = resolveProfileContactDisplay({
    email: activeSubject.email,
    phone: activeSubject.phone,
    fullName: activeSubject.fullName,
    username: activeSubject.username,
  });

  const usernameLine = activeSubject.businessName
    ? `${activeSubject.username} · ${activeSubject.businessName}`
    : activeSubject.username;

  const expiryLine =
    activeSubject.role === 'admin' || activeSubject.isLifetime
      ? isMy
        ? 'တစ်သက်တာ (Lifetime)'
        : 'Lifetime (No Expiry)'
      : formatProfileTimestamp(activeSubject.licenseExpiresAt);

  const handleBackAction = () => {
    if (subView === 'payments') {
      setSubView('profile');
      return;
    }
    if (onBack) {
      onBack();
      return;
    }
    goBackFromProfile();
  };

  const handleOpenSlip = async (req: PaymentRequest) => {
    if (!req.slip_image_path) return;
    setSlipLoadingId(req.id);
    try {
      const url = await getSlipSignedUrl(req.slip_image_path);
      if (url) setSlipPreviewUrl(url);
    } catch {
      // ignore transient slip fetch failure
    } finally {
      setSlipLoadingId(null);
    }
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    const validationErr = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
      lang,
    });
    if (validationErr) {
      setPwError(validationErr);
      return;
    }
    setPwSubmitting(true);
    try {
      await changeCurrentUserPassword(currentPassword, newPassword);
      setShowPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccessBanner(
        isMy
          ? 'စကားဝှက် အောင်မြင်စွာ ပြောင်းလဲပြီးပါပြီ။'
          : 'Password changed successfully.',
      );
      window.setTimeout(() => setPwSuccessBanner(null), 4500);
    } catch (err) {
      setPwError(
        formatSaasErrorMessage(
          err,
          lang,
          isMy ? 'စကားဝှက် ပြောင်းလဲ၍ မရပါ။' : 'Unable to change password.',
        ),
      );
    } finally {
      setPwSubmitting(false);
    }
  };

  const planColorCls =
    planDisplay.tone === 'green'
      ? 'text-[#39c153]'
      : planDisplay.tone === 'amber'
        ? 'text-amber-400'
        : 'text-rose-400';

  const containerCls = isModal
    ? 'relative w-full max-w-[440px] overflow-hidden rounded-3xl border border-white/10 bg-[#2b2c31] text-white shadow-2xl'
    : 'relative flex min-h-dvh w-full flex-col overflow-hidden bg-[#1e1f24] text-white';

  return (
    <div className={containerCls} data-testid="user-profile-view">
      {/* Curved upper charcoal backdrop matching the sleek mobile profile silhouette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[86%] bg-[#2c2d32]"
        style={{ borderBottomLeftRadius: '50% 90px', borderBottomRightRadius: '50% 90px' }}
      />

      {/* Top Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-md items-center justify-between px-5 pt-5 pb-3">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleBackAction}
            data-testid="profile-back-btn"
            aria-label={isMy ? 'နောက်သို့' : 'Back'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <ArrowLeft className="h-6 w-6 stroke-[2.25]" />
          </button>
          <h1 className="text-xl font-extrabold tracking-tight text-white">
            {subView === 'payments'
              ? isMy
                ? 'ငွေပေးချေမှု မှတ်တမ်း'
                : 'Payment History'
              : isMy
                ? 'ပရိုဖိုင်'
                : 'Profile'}
          </h1>
        </div>

        {isModal ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={isMy ? 'ပိတ်မည်' : 'Close'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <div
            className="inline-flex h-8 items-center rounded-lg border border-white/10 bg-[#232428] p-0.5"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => setLang('my')}
              className={`rounded-md px-2 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                lang === 'my' ? 'bg-[#dc1e31] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              မြန်မာ
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`rounded-md px-2 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                lang === 'en' ? 'bg-[#dc1e31] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              EN
            </button>
          </div>
        )}
      </header>

      {/* Main Centered Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-4 pb-10">
        {pwSuccessBanner && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/70 px-4 py-2.5 text-xs font-bold text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{pwSuccessBanner}</span>
          </div>
        )}

        {subView === 'profile' ? (
          <div className="flex flex-1 flex-col items-center">
            {/* Prominent Crimson Circular Avatar Badge */}
            <div className="my-5 flex items-center justify-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#dc1e31] ring-[6px] ring-[#202126] shadow-xl">
                <svg
                  viewBox="0 0 64 64"
                  className="h-16 w-16 text-[#26272c]"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <circle cx="32" cy="23" r="10.5" />
                  <path d="M13 52c2.5-9.5 10-14.5 19-14.5S48.5 42.5 51 52c-5 4.2-11.8 6.5-19 6.5S18 56.2 13 52z" />
                </svg>
              </div>
            </div>

            {/* 5 Stacked Dark Charcoal Info Rows */}
            <div className="mt-4 w-full space-y-3.5">
              {/* Row 1: Primary Contact (Email or Full Name / Phone) */}
              <div className="flex items-center gap-4 rounded-xl border border-white/[0.06] bg-[#323338]/95 px-4 py-3.5 shadow-xs">
                <User className="h-5 w-5 shrink-0 text-white" aria-hidden="true" />
                <span className="truncate text-[15px] font-medium tracking-wide text-slate-100">
                  {contactLine}
                </span>
              </div>

              {/* Row 2: Account Username */}
              <div className="flex items-center gap-4 rounded-xl border border-white/[0.06] bg-[#323338]/95 px-4 py-3.5 shadow-xs">
                <Users className="h-5 w-5 shrink-0 text-white" aria-hidden="true" />
                <span className="truncate text-[15px] font-medium text-slate-100">
                  {usernameLine}
                </span>
              </div>

              {/* Row 3: Expiry Date & Time (YYYY-MM-DD HH:mm:ss) */}
              <div className="flex items-center gap-4 rounded-xl border border-white/[0.06] bg-[#323338]/95 px-4 py-3.5 shadow-xs">
                <Calendar className="h-5 w-5 shrink-0 text-white" aria-hidden="true" />
                <span
                  data-testid="profile-expiry-value"
                  className="font-mono text-[15px] font-medium tabular-nums text-slate-100"
                >
                  {expiryLine}
                </span>
              </div>

              {/* Row 4: Active Plan / License Status (Vibrant Green) */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#323338]/95 px-4 py-3.5 shadow-xs">
                <div className="flex items-center gap-4 min-w-0">
                  {/* Subscription Ribbon Card Icon matching reference */}
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5 shrink-0 text-white"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="4" width="18" height="12" rx="2" />
                    <path d="M3 9h18" />
                    <path d="M9 16v5l3-2 3 2v-5" />
                  </svg>
                  <span
                    data-testid="profile-plan-label"
                    className={`truncate text-[15px] font-semibold ${planColorCls}`}
                  >
                    {planDisplay.label}
                  </span>
                </div>

                {isSelfMode && activeSubject.role !== 'admin' && !activeSubject.isLifetime && (
                  <button
                    type="button"
                    onClick={() => setRoute('upgrade')}
                    className="shrink-0 text-xs font-bold text-slate-300 hover:text-white underline underline-offset-2 whitespace-nowrap"
                  >
                    {isMy ? 'သက်တမ်းတိုး' : 'Renew'}
                  </button>
                )}
              </div>

              {/* Row 5: Clickable Payment History */}
              <button
                type="button"
                onClick={() => setSubView('payments')}
                data-testid="profile-payment-history-btn"
                className="group flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#323338]/95 px-4 py-3.5 text-left shadow-xs transition-colors hover:border-rose-500/40 hover:bg-[#383940] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <div className="flex items-center gap-4 min-w-0">
                  {/* Dollar Cycle Icon matching reference */}
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5 shrink-0 text-white"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                    <path d="M16 16h5v5" />
                    <path d="M12 8v8" />
                    <path d="M14.2 9.6c0-.9-.9-1.6-2.2-1.6s-2.2.7-2.2 1.6.8 1.4 2.2 1.7c1.4.3 2.2.8 2.2 1.8s-1 1.7-2.2 1.7-2.2-.7-2.2-1.6" />
                  </svg>
                  <span className="text-[15px] font-medium text-[#e11d38] underline decoration-[#e11d38]/85 underline-offset-4 group-hover:text-rose-400">
                    {isMy ? 'ငွေပေးချေမှု မှတ်တမ်း' : 'Payment history'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 text-slate-400">
                  {!loadingPayments && payments.length > 0 && (
                    <span className="font-mono text-xs font-bold tabular-nums text-slate-300">
                      {payments.length}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            </div>

            {/* Prominent Bottom Red Pill Action Button */}
            <div className="mt-8 flex w-full flex-col items-center gap-2.5">
              {isSelfMode ? (
                <button
                  type="button"
                  onClick={() => {
                    setPwError(null);
                    setShowPasswordModal(true);
                  }}
                  data-testid="profile-change-password-btn"
                  className="inline-flex h-12 min-w-[216px] items-center justify-center rounded-full bg-[#dc1e31] px-8 text-[15px] font-extrabold tracking-wide text-white shadow-[0_8px_22px_rgba(220,30,49,0.4)] transition-all hover:bg-[#c8182b] active:scale-[0.98] whitespace-nowrap"
                >
                  {isMy ? 'စကားဝှက် ပြောင်းမည်' : 'Change Password'}
                </button>
              ) : onAdminSetPassword || onAdminDeleteUser ? (
                <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
                  {onAdminSetPassword && (
                    <button
                      type="button"
                      onClick={onAdminSetPassword}
                      data-testid="profile-admin-set-password-btn"
                      className="inline-flex h-11 flex-1 min-w-[150px] items-center justify-center gap-2 rounded-full bg-indigo-600 px-5 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(79,70,229,0.35)] transition-all hover:bg-indigo-500 whitespace-nowrap"
                    >
                      <KeyRound className="h-4 w-4 shrink-0" />
                      <span>{isMy ? 'စကားဝှက် သတ်မှတ်မည်' : 'Set Password'}</span>
                    </button>
                  )}
                  {onAdminDeleteUser && (
                    <button
                      type="button"
                      onClick={onAdminDeleteUser}
                      data-testid="profile-admin-delete-user-btn"
                      className="inline-flex h-11 flex-1 min-w-[150px] items-center justify-center gap-2 rounded-full bg-[#dc1e31] px-5 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(220,30,49,0.35)] transition-all hover:bg-[#c8182b] whitespace-nowrap"
                    >
                      <Trash2 className="h-4 w-4 shrink-0" />
                      <span>{isMy ? 'အကောင့် ဖျက်မည်' : 'Delete User'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleBackAction}
                  className="inline-flex h-11 min-w-[180px] items-center justify-center rounded-full bg-[#dc1e31] px-8 text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(220,30,49,0.35)] transition-all hover:bg-[#c8182b] whitespace-nowrap"
                >
                  {isMy ? 'ပိတ်မည်' : 'Close Profile'}
                </button>
              )}
            </div>
          </div>
        ) : (
          /* PAYMENT HISTORY SUB-VIEW */
          <div className="flex flex-1 flex-col space-y-3" data-testid="profile-payment-history-list">
            {loadingPayments ? (
              <div className="py-12 text-center text-xs text-slate-400">
                {isMy ? 'မှတ်တမ်းများ ရယူနေသည်...' : 'Loading payment history…'}
              </div>
            ) : payments.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-white/[0.06] bg-[#323338]/90 p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/5 text-slate-400">
                  <Receipt className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-bold text-slate-200">
                  {isMy ? 'ငွေပေးချေမှု မှတ်တမ်း မရှိသေးပါ။' : 'No payment history yet'}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {isMy
                    ? 'သက်တမ်းတိုး ငွေလွှဲစလစ် တင်သွင်းပြီးပါက ဤနေရာတွင် ကြည့်ရှုနိုင်ပါမည်။'
                    : 'Your submitted subscription slips and approvals will appear here.'}
                </p>
                {isSelfMode && activeSubject.role !== 'admin' && !activeSubject.isLifetime && (
                  <button
                    type="button"
                    onClick={() => setRoute('upgrade')}
                    className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[#dc1e31] px-6 text-xs font-extrabold text-white hover:bg-[#c8182b]"
                  >
                    {isMy ? 'သက်တမ်းတိုးရန် / Upgrade' : 'Upgrade Plan'}
                  </button>
                )}
              </div>
            ) : (
              payments.map((req) => {
                const statusLabel =
                  req.status === 'approved'
                    ? isMy
                      ? 'အတည်ပြုပြီး'
                      : 'Approved'
                    : req.status === 'rejected'
                      ? isMy
                        ? 'ပယ်ချခံရ'
                        : 'Rejected'
                      : isMy
                        ? 'စစ်ဆေးနေဆဲ'
                        : 'Pending';
                const statusCls =
                  req.status === 'approved'
                    ? 'text-[#39c153]'
                    : req.status === 'rejected'
                      ? 'text-rose-400'
                      : 'text-amber-400';

                return (
                  <div
                    key={req.id}
                    className="rounded-xl border border-white/[0.06] bg-[#323338]/95 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-white">
                          {req.plan_name_snapshot}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatProfileTimestamp(req.created_at)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-extrabold tabular-nums text-white">
                          {formatMoney(req.amount, req.currency)}
                        </p>
                        <p className={`text-xs font-bold ${statusCls}`}>{statusLabel}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-xs text-slate-400">
                      <span className="font-mono">
                        Ref: <strong className="text-slate-200">{req.transaction_ref}</strong>
                      </span>
                      {req.slip_image_path && (
                        <button
                          type="button"
                          disabled={slipLoadingId === req.id}
                          onClick={() => void handleOpenSlip(req)}
                          className="inline-flex items-center gap-1 font-bold text-rose-400 hover:text-rose-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>{isMy ? 'စလစ်ကြည့်ရန်' : 'View Slip'}</span>
                        </button>
                      )}
                    </div>

                    {req.status === 'rejected' && req.reject_reason && (
                      <p className="rounded-lg bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                        {isMy ? 'အကြောင်းပြချက်: ' : 'Reason: '}
                        {req.reject_reason}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#2b2c31] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#dc1e31]/20 text-[#ff4d5e]">
                  <KeyRound className="h-4 w-4" />
                </div>
                <h2 id="change-password-title" className="text-base font-extrabold">
                  {isMy ? 'စကားဝှက် ပြောင်းမည်' : 'Change Password'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                aria-label={isMy ? 'ပိတ်မည်' : 'Close'}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitPassword(e)} className="space-y-3.5 p-5">
              {pwError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                  {pwError}
                </div>
              )}

              <div>
                <label
                  htmlFor="profile-current-pw"
                  className="mb-1.5 block text-xs font-bold text-slate-300"
                >
                  {isMy ? 'လက်ရှိ စကားဝှက်' : 'Current Password'}
                </label>
                <div className="relative">
                  <input
                    id="profile-current-pw"
                    type={showCurrentPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#202126] pl-3.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    aria-label={showCurrentPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-new-pw"
                  className="mb-1.5 block text-xs font-bold text-slate-300"
                >
                  {isMy ? 'စကားဝှက် အသစ် (အနည်းဆုံး ၆ လုံး)' : 'New Password (min 6 chars)'}
                </label>
                <div className="relative">
                  <input
                    id="profile-new-pw"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#202126] pl-3.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label={showNewPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-confirm-pw"
                  className="mb-1.5 block text-xs font-bold text-slate-300"
                >
                  {isMy ? 'စကားဝှက် အသစ် အတည်ပြုပါ' : 'Confirm New Password'}
                </label>
                <input
                  id="profile-confirm-pw"
                  type={showNewPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#202126] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="h-10 rounded-full border border-white/10 bg-white/5 px-5 text-xs font-bold text-slate-200 hover:bg-white/10"
                >
                  {isMy ? 'မပြောင်းပါ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="h-10 rounded-full bg-[#dc1e31] px-6 text-xs font-extrabold text-white hover:bg-[#c8182b] disabled:opacity-50"
                >
                  {pwSubmitting
                    ? isMy
                      ? 'ပြောင်းနေသည်...'
                      : 'Updating…'
                    : isMy
                      ? 'သိမ်းဆည်းမည်'
                      : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slip Image Preview Lightbox */}
      {slipPreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setSlipPreviewUrl(null)}
        >
          <div
            className="relative max-h-[88vh] max-w-md overflow-hidden rounded-2xl border border-white/15 bg-[#1e1f24] p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSlipPreviewUrl(null)}
              aria-label={isMy ? 'ပိတ်မည်' : 'Close slip preview'}
              className="absolute right-3 top-3 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={slipPreviewUrl}
              alt={isMy ? 'ငွေလွှဲစလစ်' : 'Payment transfer slip'}
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
