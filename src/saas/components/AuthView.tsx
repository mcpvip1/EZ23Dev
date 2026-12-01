import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Phone,
  ShieldAlert,
  Smartphone,
  User,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import PWAInstallButton from '../../components/PWAInstallButton';
import { CURRENT_RELEASE, formatVersionBadge } from '../../lib/appVersion';
import { useLang } from '../../i18n';
import { useSaas } from '../SaasContext';
import {
  formatDateTime,
  formatSaasErrorMessage,
  normalizePhone,
  validateRegistrationInput,
  validateUsername,
} from '../saasLogic';
import { checkRegistrationAvailable } from '../saasService';
import ContactAdminButtons from './ContactAdminButtons';

export default function AuthView() {
  const { lang, setLang } = useLang();
  const {
    isSandbox,
    isOnline,
    trialConfig,
    supportContacts,
    deviceLockedInfo,
    clearDeviceLocked,
    forcedLogoutNotice,
    clearForcedLogoutNotice,
    suspendedReason,
    login,
    register,
    demoSwitchPersona,
    demoSimulateDeviceB,
  } = useSaas();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Registration fields
  const [regUsername, setRegUsername] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regBusinessName, setRegBusinessName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // Live availability check
  const [availStatus, setAvailStatus] = useState<{
    checking: boolean;
    usernameAvailable?: boolean;
    phoneAvailable?: boolean;
  }>({ checking: false });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'register') return;
    const cleanU = regUsername.trim();
    const cleanP = normalizePhone(regPhone);
    if (cleanU.length < 4 && cleanP.length < 7) {
      setAvailStatus({ checking: false });
      return;
    }
    const timer = window.setTimeout(async () => {
      setAvailStatus((prev) => ({ ...prev, checking: true }));
      try {
        const res = await checkRegistrationAvailable(cleanU, cleanP);
        setAvailStatus({
          checking: false,
          usernameAvailable: cleanU.length >= 4 ? res.username_available : undefined,
          phoneAvailable: cleanP.length >= 7 ? res.phone_available : undefined,
        });
      } catch {
        setAvailStatus({ checking: false });
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [mode, regUsername, regPhone]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!identifier.trim()) {
      setErrorMsg(lang === 'my' ? 'Username သို့မဟုတ် ဖုန်းနံပါတ် ထည့်ပါ။' : 'Please enter your username or phone number.');
      return;
    }
    if (!password) {
      setErrorMsg(lang === 'my' ? 'စကားဝှက် (Password) ထည့်ပါ။' : 'Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await login(identifier.trim(), password);
      if (!res.ok && res.error !== 'DEVICE_LOCKED') {
        setErrorMsg(
          formatSaasErrorMessage(
            { message: res.error, code: res.errorCode },
            lang,
            lang === 'my' ? 'အကောင့်ဝင်မရပါ။' : 'Unable to sign in.',
          ),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const valErr = validateRegistrationInput({
      username: regUsername,
      phone: regPhone,
      fullName: regFullName,
      password: regPassword,
      confirmPassword: regConfirmPassword,
    });
    if (valErr) {
      setErrorMsg(valErr);
      return;
    }
    if (availStatus.usernameAvailable === false) {
      setErrorMsg(
        lang === 'my'
          ? 'ဤ Username ကို အသုံးပြုပြီးဖြစ်ပါသည်။ အခြား Username ရွေးချယ်ပါ။'
          : 'Username is already taken. Please choose another.',
      );
      return;
    }
    if (availStatus.phoneAvailable === false) {
      setErrorMsg(
        lang === 'my' ? 'ဤဖုန်းနံပါတ်ဖြင့် အကောင့်ဖွင့်ပြီးဖြစ်ပါသည်။' : 'Phone number is already registered.',
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await register({
        username: regUsername.trim(),
        phone: regPhone.trim(),
        fullName: regFullName.trim(),
        businessName: regBusinessName.trim(),
        password: regPassword,
      });
      if (!res.ok) {
        setErrorMsg(
          formatSaasErrorMessage(
            { message: res.error, code: res.errorCode },
            lang,
            lang === 'my' ? 'အကောင့်သစ်ဖွင့်မရပါ။' : 'Registration failed.',
          ),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const usernameValidationErr = regUsername.trim().length > 0 ? validateUsername(regUsername) : null;

  return (
    <div className="min-h-dvh bg-[#0b1220] text-slate-100 flex flex-col">
      {/* Top minimal bar */}
      <header className="border-b border-slate-800/80 bg-[#0f172a]/90 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-8 items-center justify-center rounded-lg bg-indigo-600 px-2 text-xs font-black tracking-tight text-white">
              2D3D
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-base font-extrabold tracking-tight text-white whitespace-nowrap">
                {CURRENT_RELEASE.versionName}
              </span>
              <span
                data-testid="auth-version-badge"
                className="font-mono text-[11px] font-bold text-indigo-300 whitespace-nowrap"
              >
                {CURRENT_RELEASE.build}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid w-full grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Left Commercial Overview Panel */}
          <section className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#111b2e] p-6 sm:p-8 lg:col-span-6">
            <div className="space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-wide text-indigo-400">
                  {lang === 'my'
                    ? `${trialConfig.default_trial_days} ရက် အခမဲ့ အစမ်းသုံးခွင့်`
                    : `${trialConfig.default_trial_days}-Day Free Commercial Trial`}
                </p>
                <h1
                  className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'my'
                    ? 'Easy 2D3D Pro စီးပွားရေးသုံး စာရင်းကိုင်စနစ်'
                    : 'Easy 2D3D Pro Commercial Bookkeeping & Risk Terminal'}
                </h1>
                <p className="text-sm leading-relaxed text-slate-300">
                  {lang === 'my'
                    ? 'Username သို့မဟုတ် ဖုန်းနံပါတ်ဖြင့် ချက်ချင်းအကောင့်ဖွင့်ပြီး ၇ ရက် အခမဲ့ အစမ်းသုံးနိုင်ပါသည်။ စက်တစ်လုံးလျှင် အကောင့်တစ်ခု စနစ်ဖြင့် လုံခြုံစွာ အသုံးပြုနိုင်ပါသည်။'
                    : 'Register in seconds using your username and phone number — no SMS gateway required. Includes automatic trial activation, strict single-device security, and instant KBZPay/WavePay/PromptPay renewal.'}
                </p>
              </div>

              <div className="space-y-3 border-t border-slate-800 pt-5 text-sm text-slate-300">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">
                      {lang === 'my'
                        ? `အကောင့်သစ်ဖွင့်ပြီးသည်နှင့် ${trialConfig.default_trial_days} ရက် အခမဲ့ အသုံးပြုနိုင်သည်`
                        : `Instant ${trialConfig.default_trial_days}-Day Auto Trial`}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">
                      {lang === 'my' ? 'တစ်အကောင့် = တစ်စက် လုံခြုံရေးစနစ်' : 'Strict Single-Device Session Lock'}
                    </p>
                    <p className="text-xs text-slate-400">
                      {lang === 'my'
                        ? 'အခြားစက်မှ ခိုးဝင်ခြင်းကို တားဆီးပြီး Logout လုပ်ပြီးမှ စက်အသစ်သို့ ပြောင်းနိုင်သည်'
                        : 'Protects your license across devices with instant Realtime watchdog enforcement.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">
                      {lang === 'my' ? 'အကောင့်ဝင်ပြီးပါက Online / Offline ကြိုက်သလို သုံးနိုင်သည်' : 'Works Online & Offline After Sign-In'}
                    </p>
                    <p className="text-xs text-slate-400">
                      {lang === 'my'
                        ? 'အကောင့်အဝင်/အထွက် လိုင်စင်စစ်ချိန်တွင်သာ အင်တာနက်လိုအပ်ပြီး လိုင်စင်သက်တမ်းရှိနေသရွေ့ Offline အသုံးပြုနိုင်ပါသည်'
                        : 'Internet is only needed when signing in or out to verify your license and device lock.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Sandbox Quick Launch Controls */}
            {isSandbox && (
              <div className="mt-6 rounded-xl border border-slate-700/80 bg-[#0d1526] p-4">
                <p className="text-xs font-bold text-slate-200 mb-2">
                  Preview Sandbox Accounts (Password: <code className="font-mono text-indigo-300">password123</code>)
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void demoSwitchPersona('admin')}
                    className="rounded-lg border border-indigo-500/40 bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 transition-colors"
                  >
                    Open Demo Admin (/admin)
                  </button>
                  <button
                    type="button"
                    onClick={() => void demoSwitchPersona('demo_trial')}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors"
                  >
                    Trial User (@demo_trial)
                  </button>
                  <button
                    type="button"
                    onClick={() => void demoSwitchPersona('demo_expired')}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors"
                  >
                    Expired Paywall (@demo_expired)
                  </button>
                  <button
                    type="button"
                    onClick={demoSimulateDeviceB}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors"
                  >
                    Simulate Device B Lock
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Right Auth Card */}
          <section className="rounded-2xl border border-slate-800 bg-[#111b2e] p-6 sm:p-8 lg:col-span-6">
            {/* Mode Switcher */}
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition-colors ${
                  mode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{lang === 'my' ? 'အကောင့်ဝင်ရန်' : 'Sign In'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition-colors ${
                  mode === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{lang === 'my' ? 'အကောင့်သစ်ဖွင့်ရန်' : 'Create Account'}</span>
              </button>
            </div>

            {forcedLogoutNotice && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="flex-1">
                  <p className="font-bold text-amber-100">Session Ended</p>
                  <p className="mt-0.5">{forcedLogoutNotice}</p>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notice"
                  onClick={clearForcedLogoutNotice}
                  className="text-amber-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {suspendedReason && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-100 space-y-2.5">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <div>
                    <p className="font-bold text-rose-200">
                      {lang === 'my' ? 'အကောင့် ယာယီပိတ်သိမ်းထားပါသည်' : 'Account Suspended'}
                    </p>
                    <p className="mt-0.5 text-rose-100/90">{suspendedReason}</p>
                  </div>
                </div>
                <ContactAdminButtons contacts={supportContacts} compact />
              </div>
            )}

            {!isOnline && (
              <div
                data-testid="auth-offline-banner"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-100"
              >
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-bold text-amber-200">
                    {lang === 'my' ? 'လက်ရှိ Offline ဖြစ်နေပါသည်' : 'Currently Offline'}
                  </p>
                  <p className="text-amber-100/90 leading-relaxed">
                    {lang === 'my'
                      ? 'ပထမအကြိမ် အကောင့်ဝင်ရန်နှင့် လိုင်စင်စစ်ဆေးရန် အင်တာနက်လိုအပ်ပါသည်။ အကောင့်ဝင်ပြီးသွားပါက Offline ဖြင့် တိုက်ရိုက်အသုံးပြုနိုင်ပါမည်။'
                      : 'Internet is required once to sign in and verify your license. After sign-in, you can use 2D and 3D offline.'}
                  </p>
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="saas-login-id" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    {lang === 'my' ? 'Username သို့မဟုတ် ဖုန်းနံပါတ်' : 'Username or Phone Number'}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="saas-login-id"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={lang === 'my' ? 'ဥပမာ - demo_trial သို့မဟုတ် 09421001122' : 'e.g. demo_trial or 09421001122'}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900/90 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="saas-login-pw" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    {lang === 'my' ? 'စကားဝှက် (Password)' : 'Password'}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="saas-login-pw"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900/90 py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  <span>
                    {submitting
                      ? lang === 'my'
                        ? 'ဝင်ရောက်နေသည်...'
                        : 'Signing in...'
                      : lang === 'my'
                        ? 'အကောင့်ဝင်ရန်'
                        : 'Sign In'}
                  </span>
                </button>

                <div className="border-t border-slate-800 pt-4">
                  <p className="mb-2 text-xs text-slate-400">
                    {lang === 'my' ? 'အကူအညီလိုအပ်ပါက Admin ထံ ဆက်သွယ်ရန်' : 'Need help or device reset? Contact Admin'}
                  </p>
                  <ContactAdminButtons contacts={supportContacts} compact />
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="saas-reg-username" className="mb-1 block text-xs font-semibold text-slate-300">
                      {lang === 'my' ? 'Username *' : 'Username *'}
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="saas-reg-username"
                        type="text"
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        placeholder="my_shop_2d"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900/90 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    {usernameValidationErr ? (
                      <p className="mt-1 text-xs text-rose-400">{usernameValidationErr}</p>
                    ) : availStatus.usernameAvailable === true ? (
                      <p className="mt-1 text-xs text-emerald-400">Available</p>
                    ) : availStatus.usernameAvailable === false ? (
                      <p className="mt-1 text-xs text-rose-400">Username already taken</p>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="saas-reg-phone" className="mb-1 block text-xs font-semibold text-slate-300">
                      {lang === 'my' ? 'ဖုန်းနံပါတ် (Phone) *' : 'Phone Number *'}
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="saas-reg-phone"
                        type="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="09xxxxxxxxx"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900/90 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    {availStatus.phoneAvailable === false && (
                      <p className="mt-1 text-xs text-rose-400">Phone already registered</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="saas-reg-fullname" className="mb-1 block text-xs font-semibold text-slate-300">
                      {lang === 'my' ? 'အမည်အပြည့်အစုံ (Full Name) *' : 'Full Name *'}
                    </label>
                    <input
                      id="saas-reg-fullname"
                      type="text"
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder={lang === 'my' ? 'ဥပမာ - ဦးအောင်ကျော်' : 'e.g. Ko Min Htet'}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="saas-reg-business" className="mb-1 block text-xs font-semibold text-slate-300">
                      {lang === 'my' ? 'ဆိုင် / လုပ်ငန်းအမည် (Optional)' : 'Business / Desk Name (Optional)'}
                    </label>
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="saas-reg-business"
                        type="text"
                        value={regBusinessName}
                        onChange={(e) => setRegBusinessName(e.target.value)}
                        placeholder={lang === 'my' ? 'ဥပမာ - ရွှေ 2D ဒိုင်' : 'e.g. Shwe 2D Desk'}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900/90 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="saas-reg-pw" className="mb-1 block text-xs font-semibold text-slate-300">
                      {lang === 'my' ? 'စကားဝှက် (min 6) *' : 'Password (min 6) *'}
                    </label>
                    <input
                      id="saas-reg-pw"
                      type="password"
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="saas-reg-pw2" className="mb-1 block text-xs font-semibold text-slate-300">
                      {lang === 'my' ? 'စကားဝှက် အတည်ပြုရန် *' : 'Confirm Password *'}
                    </label>
                    <input
                      id="saas-reg-pw2"
                      type="password"
                      autoComplete="new-password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>
                    {submitting
                      ? lang === 'my'
                        ? 'အကောင့်ဖွင့်နေသည်...'
                        : 'Creating account...'
                      : lang === 'my'
                        ? `${trialConfig.default_trial_days} ရက် အခမဲ့ အစမ်းသုံး အကောင့်ဖွင့်မည်`
                        : `Start ${trialConfig.default_trial_days}-Day Free Trial`}
                  </span>
                </button>
              </form>
            )}
          </section>
        </div>
      </main>

      {/* STRICT SINGLE-DEVICE LOCKED MODAL */}
      {deviceLockedInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="device-locked-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-[#111b2e] p-6 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h2 id="device-locked-title" className="text-lg font-extrabold text-white">
                    {lang === 'my' ? 'အရင်စက်တွင် အကောင့်ဝင်ထားပြီးဖြစ်သည်' : 'Account Locked on Another Device'}
                  </h2>
                  <p className="text-xs text-rose-300 font-semibold">DEVICE_LOCKED · Single-Device Protection</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close device locked dialog"
                onClick={clearDeviceLocked}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-slate-700/80 bg-slate-900/90 p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{lang === 'my' ? 'အရင်ဝင်ထားသောစက်' : 'Active Device'}</span>
                <span className="font-mono font-bold text-white">{deviceLockedInfo.active_device_info}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{lang === 'my' ? 'နောက်ဆုံး Login ချိန်' : 'Last Login Time'}</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatDateTime(deviceLockedInfo.last_login_at)}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs leading-relaxed text-slate-300">
              <p>
                ဤအကောင့်ကို အရင်စက်တွင် အကောင့်ဝင်ထားပြီးဖြစ်ပါသည်။ အရင်စက်မှ{' '}
                <strong className="text-white">အကောင့်ထွက် (Logout)</strong> လုပ်ပြီးမှသာ လက်ရှိစက်တွင်
                ဝင်ရောက်အသုံးပြုနိုင်ပါမည်။ စက်ပျောက်/ပျက်သွားပါက Admin ထံ ဆက်သွယ်၍{' '}
                <strong className="text-white">Device Reset</strong> တောင်းနိုင်ပါသည်။
              </p>
              <p className="text-slate-400">
                This account is already signed in on another device. Please log out from the previous device first to
                use this device, or contact Admin below for a Device Reset.
              </p>
            </div>

            <div className="mt-5 border-t border-slate-800 pt-4">
              <p className="mb-2.5 text-xs font-semibold text-slate-300">
                {lang === 'my' ? 'Admin ထံ ဆက်သွယ်ရန်' : 'Contact Admin for Device Reset'}
              </p>
              <ContactAdminButtons contacts={supportContacts} />
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={clearDeviceLocked}
                className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                {lang === 'my' ? 'နားလည်ပါပြီ' : 'Got It'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Version & Build Footer */}
      <footer className="border-t border-slate-800/70 bg-[#0d1526] px-4 py-3 text-center text-xs text-slate-400">
        <span className="font-mono font-semibold text-slate-300">{formatVersionBadge(CURRENT_RELEASE)}</span>
      </footer>
    </div>
  );
}
