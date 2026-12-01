import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ImagePlus,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useLang } from '../../i18n';
import { copyTextSafe } from '../../lib/clipboard';
import { loadAll, todayISO } from '../../lib/db';
import { useSaas } from '../SaasContext';
import { formatCountdown, formatDateTime, formatMoney } from '../saasLogic';
import {
  fetchPaymentAccounts,
  fetchSubscriptionPlans,
  getSlipSignedUrl,
  submitPaymentRequest,
  uploadPaymentSlip,
} from '../saasService';
import type { PaymentAccount, PaymentCurrency, SubscriptionPlan } from '../types';
import ContactAdminButtons from './ContactAdminButtons';

export default function UpgradePaywallView({ isHardPaywall }: { isHardPaywall: boolean }) {
  const { lang } = useLang();
  const { session, remainingMs, supportContacts, setRoute, logout, refreshSession } = useSaas();

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [currency, setCurrency] = useState<PaymentCurrency>('MMK');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [enlargedQr, setEnlargedQr] = useState<PaymentAccount | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Slip form
  const [senderName, setSenderName] = useState(session?.fullName || '');
  const [senderPhone, setSenderPhone] = useState(session?.phone || '');
  const [txRef, setTxRef] = useState('');
  const [userNote, setUserNote] = useState('');
  const [slipFile, setSlipFile] = useState<File | null>(null);
  const [slipPreview, setSlipPreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showResubmitForm, setShowResubmitForm] = useState(false);

  // Pending slip signed image
  const [pendingSlipUrl, setPendingSlipUrl] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [pList, aList] = await Promise.all([
          fetchSubscriptionPlans(false),
          fetchPaymentAccounts(false),
        ]);
        if (!active) return;
        setPlans(pList);
        setAccounts(aList);
        const popular = pList.find((p) => p.is_popular) || pList[0];
        if (popular) setSelectedPlanId(popular.id);
        const matchingAcct = aList.find((a) => a.currency === 'MMK') || aList[0];
        if (matchingAcct) setSelectedAccountId(matchingAcct.id);
      } finally {
        if (active) setLoadingData(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const path = session?.pendingPayment?.slip_image_path;
    if (!path) {
      setPendingSlipUrl('');
      return;
    }
    let active = true;
    void getSlipSignedUrl(path)
      .then((u) => {
        if (active) setPendingSlipUrl(u);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [session?.pendingPayment?.slip_image_path]);

  const visibleAccounts = accounts.filter((a) => a.currency === currency || accounts.every((x) => x.currency !== currency));
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];

  const handleCurrencyChange = (next: PaymentCurrency) => {
    setCurrency(next);
    const match = accounts.find((a) => a.currency === next);
    if (match) setSelectedAccountId(match.id);
  };

  useEffect(() => {
    return () => {
      if (slipPreview.startsWith('blob:')) {
        URL.revokeObjectURL(slipPreview);
      }
    };
  }, [slipPreview]);

  const handleCopyAccount = async (acct: PaymentAccount) => {
    const ok = await copyTextSafe(acct.account_number);
    if (ok) {
      setCopiedId(acct.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setErrorMsg(null);
    setSlipFile(f);
    const url = URL.createObjectURL(f);
    setSlipPreview(url);
  };

  const handleExportReadOnlyBackup = async () => {
    const d = await loadAll();
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `easy2d-readonly-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !selectedPlan) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!senderName.trim()) {
      setErrorMsg('Please enter the sender account name.');
      return;
    }
    if (!txRef.trim() || txRef.trim().length < 4) {
      setErrorMsg('Please enter the Transaction Ref / last 6 digits.');
      return;
    }
    if (!slipFile) {
      setErrorMsg('Please attach your payment slip screenshot.');
      return;
    }

    setSubmitting(true);
    try {
      const uploaded = await uploadPaymentSlip(session.userId, slipFile);
      await submitPaymentRequest({
        planId: selectedPlan.id,
        paymentAccountId: selectedAccountId || null,
        currency,
        senderAccountName: senderName.trim(),
        senderPhone: senderPhone.trim(),
        transactionRef: txRef.trim(),
        slipImagePath: uploaded.path,
        userNote: userNote.trim(),
      });
      setSuccessMsg(
        `Payment slip uploaded (${Math.round(uploaded.compressedBytes / 1024)} KB) and submitted for Admin approval.`,
      );
      setTxRef('');
      setUserNote('');
      setSlipFile(null);
      setSlipPreview('');
      setShowResubmitForm(false);
      await refreshSession();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!session) return null;

  const hasPending = Boolean(session.pendingPayment);
  const latestRejected = !hasPending ? session.latestRejectedPayment : null;

  return (
    <div className="min-h-dvh bg-[#0b1220] text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-[#0f172a]/95 px-4 py-3 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {!isHardPaywall && (
              <button
                type="button"
                onClick={() => setRoute('home')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">Home</span>
                <span className="hidden sm:inline">{lang === 'my' ? 'EZ2D3D Home သို့ ပြန်သွားမည်' : 'EZ2D3D Home'}</span>
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                {isHardPaywall
                  ? lang === 'my'
                    ? 'သက်တမ်းကုန်ဆုံးသွားပါပြီ — Pro သက်တမ်းတိုးပါ'
                    : 'License Expired — Renew to Continue'
                  : lang === 'my'
                    ? 'Pro သက်တမ်းတိုးရန် / ငွေလွှဲစလစ်တင်ရန်'
                    : 'Upgrade & Renew Subscription'}
              </h1>
              <p className="text-xs text-slate-400 truncate">
                @{session.username} ·{' '}
                {session.isLifetime ? 'Lifetime Pro' : formatCountdown(remainingMs, lang)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isHardPaywall && (
              <button
                type="button"
                onClick={() => void handleExportReadOnlyBackup()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{lang === 'my' ? 'ဒေတာ Backup သိမ်းမည်' : 'Export Data Backup'}</span>
                <span className="sm:hidden">Backup</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setRoute('profile')}
              data-testid="upgrade-profile-btn"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-rose-500/60 hover:bg-slate-700 hover:text-white transition-colors whitespace-nowrap"
            >
              <User className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">{lang === 'my' ? 'ပရိုဖိုင်' : 'Profile'}</span>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-rose-600 hover:border-rose-500 hover:text-white transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === 'my' ? 'ထွက်မည်' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        {/* Pending Verification Card */}
        {hasPending && session.pendingPayment && (
          <section className="rounded-2xl border border-violet-500/40 bg-[#141a33] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
                  <Clock className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-white">
                    {lang === 'my'
                      ? 'ငွေလွှဲစလစ် စစ်ဆေးနေဆဲဖြစ်ပါသည် (Pending Verification)'
                      : 'Payment Slip Pending Admin Verification'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-300">
                    {lang === 'my'
                      ? 'Admin မှ Approve နှိပ်သည်နှင့် လူကြီးမင်း၏ အကောင့်သည် Realtime ချက်ချင်း ပွင့်လာပါမည်။'
                      : 'Your license will unlock automatically via Realtime the moment Admin approves your payment slip.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void refreshSession()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/20 px-3 py-1.5 text-xs font-bold text-violet-100 hover:bg-violet-500/30"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{lang === 'my' ? 'အခြေအနေစစ်မည်' : 'Check Status'}</span>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
              <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-sm md:col-span-7">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Plan</span>
                  <span className="font-bold text-white">{session.pendingPayment.plan_name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Amount</span>
                  <span className="font-mono font-bold text-emerald-300 tabular-nums">
                    {formatMoney(session.pendingPayment.amount, session.pendingPayment.currency)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Sender Name</span>
                  <span className="font-semibold text-white">{session.pendingPayment.sender_account_name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Transaction Ref</span>
                  <span className="font-mono font-bold text-indigo-300">
                    {session.pendingPayment.transaction_ref}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Submitted At</span>
                  <span className="font-mono text-xs text-slate-300 tabular-nums">
                    {formatDateTime(session.pendingPayment.created_at)}
                  </span>
                </div>
                <div className="pt-3 border-t border-slate-800">
                  <p className="mb-2 text-xs text-slate-400">Need faster confirmation? Contact Admin:</p>
                  <ContactAdminButtons contacts={supportContacts} compact />
                </div>
              </div>

              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 p-3 md:col-span-5">
                {pendingSlipUrl ? (
                  <img
                    src={pendingSlipUrl}
                    alt="Submitted payment slip preview"
                    referrerPolicy="no-referrer"
                    className="max-h-56 w-auto rounded-lg object-contain border border-slate-700"
                  />
                ) : (
                  <p className="text-xs text-slate-400">Slip uploaded securely</p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Latest Rejection Card with 1-click Re-submit */}
        {latestRejected && (
          <section className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                <div>
                  <h2 className="text-sm font-extrabold text-rose-100">
                    {lang === 'my'
                      ? 'ယခင်ငွေလွှဲစလစ်ကို ငြင်းပယ်ထားပါသည်'
                      : 'Previous Payment Slip Rejected'}
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {latestRejected.reject_reason}
                  </p>
                  <p className="mt-0.5 text-xs text-rose-200/80">
                    Plan: {latestRejected.plan_name} · Reviewed {formatDateTime(latestRejected.reviewed_at)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResubmitForm(true)}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 transition-colors"
              >
                {lang === 'my' ? 'စလစ်အသစ် ပြန်တင်မည်' : 'Re-submit Slip'}
              </button>
            </div>
          </section>
        )}

        {/* Plans + Payment Accounts + Slip Form */}
        {(!hasPending || showResubmitForm) && (
          <>
            {/* Step 1: Select Plan */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-white">
                    1. {lang === 'my' ? 'သက်တမ်း Plan ရွေးချယ်ပါ' : 'Choose Subscription Plan'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {lang === 'my'
                      ? 'လက်ကျန်ရက်များရှိပါက သက်တမ်းအသစ်ပေါ် ထပ်ပေါင်းပေးပါမည်'
                      : 'Early renewals preserve and stack all remaining active days.'}
                  </p>
                </div>

                <div
                  className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-1"
                  role="group"
                  aria-label="Currency"
                >
                  {(['MMK', 'THB'] as PaymentCurrency[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => handleCurrencyChange(cur)}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors ${
                        currency === cur ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {cur === 'MMK' ? 'MMK (ကျပ်)' : 'THB (฿)'}
                    </button>
                  ))}
                </div>
              </div>

              {loadingData ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-36 animate-pulse rounded-xl border border-slate-800 bg-slate-900/70" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {plans.map((plan) => {
                    const selected = plan.id === selectedPlan?.id;
                    const price = currency === 'THB' ? plan.price_thb : plan.price_mmk;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlanId(plan.id)}
                        className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                          selected
                            ? 'border-indigo-400 bg-indigo-600/20 ring-1 ring-indigo-400'
                            : 'border-slate-800 bg-[#111b2e] hover:border-slate-600'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-white">
                              {lang === 'my' && plan.name_my ? plan.name_my : plan.name}
                            </span>
                            {plan.is_popular && (
                              <span className="text-[11px] font-bold text-amber-300">Popular</span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-400">{plan.description}</p>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-800/80">
                          <p className="font-mono text-xl font-extrabold text-white tabular-nums">
                            {Number(price).toLocaleString()} <span className="text-xs text-slate-400">{currency}</span>
                          </p>
                          <p className="text-xs text-slate-400">
                            {plan.is_lifetime ? 'One-time · Forever' : `${plan.duration_days} days access`}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Step 2 & 3: Payment Accounts + Upload Slip Form */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Step 2: Receiving Accounts & QR */}
              <section className="space-y-3 rounded-2xl border border-slate-800 bg-[#111b2e] p-5 lg:col-span-5">
                <h2 className="text-base font-extrabold text-white">
                  2. {lang === 'my' ? 'ငွေလွှဲရန် အကောင့်များ' : 'Transfer to Receiving Account'}
                </h2>
                <p className="text-xs text-slate-400">
                  {lang === 'my'
                    ? 'အကောင့်နံပါတ် Copy ကူး၍ သို့မဟုတ် QR စကင်န်ဖတ်၍ ငွေလွှဲပေးပါ။'
                    : 'Tap Copy to grab the account number or click QR to enlarge.'}
                </p>

                <div className="space-y-3">
                  {visibleAccounts.map((acct) => {
                    const active = acct.id === selectedAccountId;
                    return (
                      <div
                        key={acct.id}
                        className={`rounded-xl border p-4 transition-colors ${
                          active
                            ? 'border-indigo-400/70 bg-slate-900/90'
                            : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => setSelectedAccountId(acct.id)}
                            className="text-left flex-1"
                          >
                            <p className="text-sm font-extrabold text-white">
                              {acct.provider} · <span className="text-indigo-300">{acct.currency}</span>
                            </p>
                            <p className="mt-0.5 text-xs text-slate-300">{acct.account_name}</p>
                            <p className="mt-1 font-mono text-base font-bold text-emerald-300 tabular-nums">
                              {acct.account_number}
                            </p>
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleCopyAccount(acct)}
                              aria-label={`Copy ${acct.provider} account number`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                            >
                              {copiedId === acct.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                            {acct.qr_image_url && (
                              <button
                                type="button"
                                onClick={() => setEnlargedQr(acct)}
                                aria-label={`Enlarge ${acct.provider} QR Code`}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                                <span>QR</span>
                              </button>
                            )}
                          </div>
                        </div>
                        {acct.instructions && (
                          <p className="mt-2 border-t border-slate-800 pt-2 text-xs text-slate-400">
                            {acct.instructions}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Step 3: Submit Transfer Details & Compressed Slip */}
              <section className="rounded-2xl border border-slate-800 bg-[#111b2e] p-5 lg:col-span-7">
                <h2 className="text-base font-extrabold text-white">
                  3. {lang === 'my' ? 'ငွေလွှဲစလစ် တင်သွင်းပါ' : 'Submit Payment Slip'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {selectedPlan
                    ? `Selected: ${selectedPlan.name} — ${formatMoney(
                        currency === 'THB' ? selectedPlan.price_thb : selectedPlan.price_mmk,
                        currency,
                      )}`
                    : 'Choose a plan above'}
                </p>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-200"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && (
                  <div
                    role="status"
                    className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-200"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmitSlip} className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="slip-sender-name" className="mb-1 block text-xs font-semibold text-slate-300">
                        {lang === 'my' ? 'ငွေလွှဲသူ အကောင့်အမည် *' : 'Sender Account Name *'}
                      </label>
                      <input
                        id="slip-sender-name"
                        type="text"
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="e.g. Ko Min Htet"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="slip-sender-phone" className="mb-1 block text-xs font-semibold text-slate-300">
                        {lang === 'my' ? 'ငွေလွှဲသူ ဖုန်းနံပါတ်' : 'Sender Phone'}
                      </label>
                      <input
                        id="slip-sender-phone"
                        type="tel"
                        value={senderPhone}
                        onChange={(e) => setSenderPhone(e.target.value)}
                        placeholder="09xxxxxxxxx"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="slip-tx-ref" className="mb-1 block text-xs font-semibold text-slate-300">
                        {lang === 'my' ? 'Transaction ID / နောက်ဆုံး ၆ လုံး *' : 'Transaction Ref / Last 6 Digits *'}
                      </label>
                      <input
                        id="slip-tx-ref"
                        type="text"
                        value={txRef}
                        onChange={(e) => setTxRef(e.target.value)}
                        placeholder="e.g. 884512"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="slip-account-select" className="mb-1 block text-xs font-semibold text-slate-300">
                        {lang === 'my' ? 'ငွေလွှဲထားသော အကောင့်' : 'Receiving Account Used'}
                      </label>
                      <select
                        id="slip-account-select"
                        value={selectedAccountId}
                        onChange={(e) => setSelectedAccountId(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.provider} ({a.account_number})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Slip Upload Dropzone */}
                  <div>
                    <label htmlFor="slip-file-input" className="mb-1 block text-xs font-semibold text-slate-300">
                      {lang === 'my'
                        ? 'ငွေလွှဲစလစ် Screenshot * (<= 500KB အလိုအလျောက်ချုံ့ပေးမည်)'
                        : 'Payment Slip Screenshot * (Auto-compressed <= 500KB)'}
                    </label>
                    <label
                      htmlFor="slip-file-input"
                      className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-600 bg-slate-900/70 p-4 text-center hover:border-indigo-400 transition-colors"
                    >
                      {slipPreview ? (
                        <div className="flex flex-col items-center gap-2">
                          <img
                            src={slipPreview}
                            alt="Selected payment slip"
                            className="max-h-40 rounded-lg border border-slate-700 object-contain"
                          />
                          <span className="text-xs font-semibold text-indigo-300">
                            {slipFile?.name} · Click to replace
                          </span>
                        </div>
                      ) : (
                        <>
                          <ImagePlus className="h-7 w-7 text-slate-400" />
                          <span className="text-xs font-semibold text-slate-200">
                            {lang === 'my' ? 'စလစ်ပုံ ရွေးချယ်ရန် နှိပ်ပါ (JPG / PNG / WEBP)' : 'Click to upload slip screenshot (JPG / PNG / WEBP)'}
                          </span>
                        </>
                      )}
                      <input
                        id="slip-file-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label htmlFor="slip-note" className="mb-1 block text-xs font-semibold text-slate-300">
                      {lang === 'my' ? 'မှတ်ချက် (Optional)' : 'Note (Optional)'}
                    </label>
                    <input
                      id="slip-note"
                      type="text"
                      value={userNote}
                      onChange={(e) => setUserNote(e.target.value)}
                      placeholder={lang === 'my' ? 'ဥပမာ - KBZPay မှ လွှဲပြီးပါပြီ' : 'Optional transfer note'}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !selectedPlan}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {submitting
                        ? lang === 'my'
                          ? 'ပုံချုံ့ပြီး တင်သွင်းနေသည်...'
                          : 'Compressing & Submitting...'
                        : lang === 'my'
                          ? 'ငွေလွှဲစလစ် တင်သွင်းမည်'
                          : 'Submit Payment Slip'}
                    </span>
                  </button>
                </form>
              </section>
            </div>
          </>
        )}
      </main>

      {/* Enlargeable QR Code Modal */}
      {enlargedQr && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${enlargedQr.provider} QR Code`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          onClick={() => setEnlargedQr(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#111b2e] p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                {enlargedQr.provider} QR Code
              </h3>
              <button
                type="button"
                aria-label="Close QR modal"
                onClick={() => setEnlargedQr(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={enlargedQr.qr_image_url}
              alt={`${enlargedQr.provider} QR code`}
              referrerPolicy="no-referrer"
              className="mx-auto max-h-80 w-full rounded-xl bg-white object-contain p-2"
            />
            <p className="mt-3 font-mono text-base font-bold text-emerald-300">
              {enlargedQr.account_number}
            </p>
            <p className="text-xs text-slate-300">{enlargedQr.account_name}</p>
          </div>
        </div>
      )}
    </div>
  );
}
