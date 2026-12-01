import type { AdminPaymentQueueItem, LicenseStatus, SupportContacts } from './types';

const DEVICE_KEY = 'app_device_id';
const LEGACY_DEVICE_KEY = 'saas_device_id_v1';
const SESSION_TOKEN_KEY = 'saas_session_token_v1';

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server-device-id';
  let id = localStorage.getItem(DEVICE_KEY) || localStorage.getItem(LEGACY_DEVICE_KEY);
  if (!id || id.length < 8) {
    id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
  localStorage.setItem(DEVICE_KEY, id);
  return id;
}

export function getDeviceInfo(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome|CriOS/i.test(ua)
      ? 'Chrome'
      : /Safari/i.test(ua)
        ? 'Safari'
        : /Firefox|FxiOS/i.test(ua)
          ? 'Firefox'
          : 'Browser';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone/i.test(ua)
      ? 'iPhone'
      : /iPad/i.test(ua)
        ? 'iPad'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Mac/i.test(ua)
            ? 'macOS'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Device';
  return `${browser} on ${os}`;
}

export function getStoredSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(SESSION_TOKEN_KEY);
}

export function setStoredSessionToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) localStorage.setItem(SESSION_TOKEN_KEY, token);
  else localStorage.removeItem(SESSION_TOKEN_KEY);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, '').trim();
}

export function validateUsername(username: string): string | null {
  const clean = username.trim();
  if (clean.length < 4 || clean.length > 24) {
    return 'Username must be 4–24 characters (letters, numbers, underscore).';
  }
  if (!/^[a-zA-Z0-9_]+$/.test(clean)) {
    return 'Username can only contain letters, numbers, and underscores.';
  }
  return null;
}

export function validateRegistrationInput(input: {
  username: string;
  phone: string;
  fullName: string;
  password: string;
  confirmPassword: string;
}): string | null {
  const userErr = validateUsername(input.username);
  if (userErr) return userErr;
  const cleanPhone = normalizePhone(input.phone);
  if (cleanPhone.length < 7 || !/^\+?[0-9]{7,16}$/.test(cleanPhone)) {
    return 'Please enter a valid phone number (e.g., 09xxxxxxxxx or +66xxxxxxxxx).';
  }
  if (input.fullName.trim().length < 2) {
    return 'Full name is required (at least 2 characters).';
  }
  if (input.password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  if (input.password !== input.confirmPassword) {
    return 'Passwords do not match.';
  }
  return null;
}

/**
 * Server-time anti-tampering offset:
 * serverOffsetMs = Date.parse(serverNow) - clientNowMs
 */
export function computeServerOffsetMs(serverNowIso: string, clientNowMs = Date.now()): number {
  const parsed = Date.parse(serverNowIso);
  if (!Number.isFinite(parsed)) return 0;
  return parsed - clientNowMs;
}

/**
 * Remaining license milliseconds computed strictly against server-synchronized time.
 */
export function computeRemainingMs(
  expiresAtIso: string,
  serverOffsetMs: number,
  clientNowMs = Date.now(),
): number {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return 0;
  return Math.max(0, expiresMs - (clientNowMs + serverOffsetMs));
}

export type LicenseBadgeTone = 'lifetime' | 'healthy' | 'warning' | 'urgent' | 'pending' | 'expired';

export function getLicenseBadgeTone(params: {
  role: 'user' | 'admin';
  isLifetime: boolean;
  status: LicenseStatus;
  remainingMs: number;
  hasPendingPayment: boolean;
}): LicenseBadgeTone {
  if (params.role === 'admin' || params.isLifetime) return 'lifetime';
  if (params.hasPendingPayment && (params.status === 'expired' || params.remainingMs <= 0)) return 'pending';
  if (params.status === 'expired' || params.remainingMs <= 0) return 'expired';
  if (params.hasPendingPayment) return 'pending';
  const hours = params.remainingMs / (1000 * 60 * 60);
  if (hours <= 24) return 'urgent';
  if (hours <= 72) return 'warning';
  return 'healthy';
}

export function formatCountdown(remainingMs: number, lang: 'en' | 'my' = 'en'): string {
  if (remainingMs <= 0) return lang === 'my' ? 'သက်တမ်းကုန်ဆုံးပြီ' : 'Expired';
  const totalSecs = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;

  if (days >= 1) {
    return lang === 'my' ? `${days} ရက် ${hours} နာရီ ကျန်` : `${days}d ${hours}h left`;
  }
  if (hours >= 1) {
    return lang === 'my' ? `${hours} နာရီ ${mins} မိနစ် ကျန်` : `${hours}h ${mins}m left`;
  }
  return lang === 'my' ? `${mins} မိနစ် ${secs} စက္ကန့်` : `${mins}m ${secs}s left`;
}

export interface LicenseConditionSummary {
  tone: LicenseBadgeTone;
  statusTitle: string;
  countdownText: string;
  expiryLabel: string;
  showRenewCta: boolean;
}

export function getLicenseConditionSummary(params: {
  role: 'user' | 'admin';
  isLifetime: boolean;
  status: LicenseStatus;
  remainingMs: number;
  expiresAtIso: string;
  hasPendingPayment: boolean;
  lang: 'en' | 'my';
}): LicenseConditionSummary {
  const { role, isLifetime, status, remainingMs, expiresAtIso, hasPendingPayment, lang } = params;
  const tone = getLicenseBadgeTone({ role, isLifetime, status, remainingMs, hasPendingPayment });

  if (role === 'admin') {
    return {
      tone,
      statusTitle: lang === 'my' ? 'Admin အကောင့် (အကန့်အသတ်မရှိ)' : 'Administrator License',
      countdownText: lang === 'my' ? 'အကန့်အသတ်မရှိ အသုံးပြုခွင့်' : 'Unlimited Access',
      expiryLabel: lang === 'my' ? 'သက်တမ်းကုန်ဆုံးရက် မရှိပါ' : 'No Expiration',
      showRenewCta: false,
    };
  }

  if (isLifetime) {
    return {
      tone,
      statusTitle: lang === 'my' ? 'Lifetime Pro လိုင်စင်' : 'Lifetime Pro License',
      countdownText: lang === 'my' ? 'တစ်သက်တာ အသုံးပြုခွင့်' : 'Lifetime Active',
      expiryLabel: lang === 'my' ? 'သက်တမ်းကုန်ဆုံးရက် မရှိပါ' : 'Never Expires',
      showRenewCta: false,
    };
  }

  const countdown = formatCountdown(remainingMs, lang);
  const formattedExpiry = formatDateTime(expiresAtIso);

  if (hasPendingPayment) {
    return {
      tone,
      statusTitle: lang === 'my' ? 'ငွေလွှဲစလစ် စစ်ဆေးနေဆဲ' : 'Payment Slip Under Review',
      countdownText: remainingMs > 0 ? countdown : lang === 'my' ? 'Admin အတည်ပြုချက် စောင့်ဆိုင်းနေသည်' : 'Awaiting Admin Approval',
      expiryLabel: formattedExpiry,
      showRenewCta: true,
    };
  }

  if (tone === 'expired') {
    return {
      tone,
      statusTitle: lang === 'my' ? 'လိုင်စင် သက်တမ်းကုန်ဆုံးပြီ' : 'License Expired',
      countdownText: countdown,
      expiryLabel: formattedExpiry,
      showRenewCta: true,
    };
  }

  if (status === 'trial') {
    const title =
      tone === 'urgent'
        ? lang === 'my'
          ? 'အခမဲ့ အစမ်းသုံး (မကြာမီ ကုန်ဆုံးမည်)'
          : 'Free Trial (Expiring Soon)'
        : lang === 'my'
          ? 'အခမဲ့ အစမ်းသုံး လိုင်စင်'
          : 'Free Trial Active';
    return {
      tone,
      statusTitle: title,
      countdownText: countdown,
      expiryLabel: formattedExpiry,
      showRenewCta: true,
    };
  }

  const activeTitle =
    tone === 'urgent'
      ? lang === 'my'
        ? 'Pro လိုင်စင် (မကြာမီ ကုန်ဆုံးမည်)'
        : 'Pro License (Expiring Soon)'
      : tone === 'warning'
        ? lang === 'my'
          ? 'Pro လိုင်စင် (သက်တမ်းတိုးရန် နီးပြီ)'
          : 'Pro License (Renew Soon)'
        : lang === 'my'
          ? 'Pro လိုင်စင် အသုံးပြုနိုင်သည်'
          : 'Pro License Active';

  return {
    tone,
    statusTitle: activeTitle,
    countdownText: countdown,
    expiryLabel: formattedExpiry,
    showRenewCta: true,
  };
}

export function computeEffectiveStatus(
  profile: { role: 'user' | 'admin'; license_status: LicenseStatus; is_lifetime: boolean; license_expires_at: string },
  nowMs: number,
): LicenseStatus {
  if (profile.role === 'admin') return 'active';
  if (profile.license_status === 'suspended') return 'suspended';
  if (profile.is_lifetime) return 'active';
  const exp = Date.parse(profile.license_expires_at);
  if ((profile.license_status === 'trial' || profile.license_status === 'active') && exp <= nowMs) {
    return 'expired';
  }
  return profile.license_status;
}

export function sanitizeContactUrl(raw: string, kind: 'phone' | 'viber' | 'telegram' | 'messenger'): string | null {
  const v = (raw || '').trim();
  if (!v) return null;
  if (kind === 'phone') {
    const clean = v.replace(/[^0-9+]/g, '');
    return clean ? `tel:${clean}` : null;
  }
  if (kind === 'viber') {
    if (/^(viber:\/\/|https?:\/\/)/i.test(v)) return v;
    const digits = v.replace(/[^0-9+]/g, '');
    return digits ? `viber://chat?number=${encodeURIComponent(digits)}` : null;
  }
  if (kind === 'telegram') {
    if (/^https?:\/\//i.test(v)) return v;
    const handle = v.replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '');
    return handle ? `https://t.me/${handle}` : null;
  }
  if (kind === 'messenger') {
    if (/^https?:\/\//i.test(v)) return v;
    const handle = v.replace(/^@/, '').replace(/[^a-zA-Z0-9._-]/g, '');
    return handle ? `https://m.me/${handle}` : null;
  }
  return null;
}

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) and quote CSV fields cleanly.
 */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildRevenueCsv(items: AdminPaymentQueueItem[]): string {
  const headers = [
    'Request ID',
    'Reviewed At',
    'Username',
    'Full Name',
    'Business Name',
    'Phone',
    'Plan',
    'Duration Days',
    'Amount',
    'Currency',
    'Sender Account',
    'Transaction Ref',
    'Status',
  ];
  const rows = items.map((r) => [
    r.request_id,
    r.reviewed_at || r.created_at,
    r.username,
    r.full_name,
    r.business_name,
    r.phone,
    r.plan_name,
    r.is_lifetime ? 'Lifetime' : r.duration_days,
    r.amount,
    r.currency,
    r.sender_account_name,
    r.transaction_ref,
    r.status,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function buildRenewalFollowUpMessage(params: {
  fullName: string;
  username: string;
  remainingDays: number;
  isExpired: boolean;
  contacts: SupportContacts;
}): string {
  const greeting = `မင်္ဂလာပါ ${params.fullName || params.username} ခင်ဗျာ — EASY 2D Pro မှ နှုတ်ခွန်းဆက်သအပ်ပါသည်။`;
  const statusLine = params.isExpired
    ? `လူကြီးမင်း၏ အကောင့် (@${params.username}) သည် သက်တမ်းကုန်ဆုံးသွားပြီဖြစ်ပါ၍ ဆက်လက်အသုံးပြုရန် သက်တမ်းတိုးပေးနိုင်ပါပြီ။`
    : `လူကြီးမင်း၏ အကောင့် (@${params.username}) သည် သက်တမ်း (${Math.max(1, params.remainingDays)} ရက်) သာ ကျန်ရှိတော့ပါသည်။`;
  const contactBits = [
    params.contacts.phone ? `Phone: ${params.contacts.phone}` : '',
    params.contacts.viber ? `Viber: ${params.contacts.viber}` : '',
    params.contacts.telegram ? `Telegram: ${params.contacts.telegram}` : '',
  ].filter(Boolean);
  const footer =
    contactBits.length > 0
      ? `သက်တမ်းတိုးရန် App အတွင်း Upgrade မှတစ်ဆင့် ငွေလွှဲစလစ်တင်နိုင်သလို Admin (${contactBits.join(' / ')}) ထံ တိုက်ရိုက်ဆက်သွယ်နိုင်ပါသည်။`
      : 'သက်တမ်းတိုးရန် App အတွင်း Upgrade မှတစ်ဆင့် ငွေလွှဲစလစ်တင်နိုင်ပါသည်။';

  return `${greeting}\n\n${statusLine}\n${footer}`;
}

export function formatMoney(amount: number, currency: string): string {
  return `${Number(amount || 0).toLocaleString()} ${currency}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export class SaasServiceError extends Error {
  code: string;
  details: string;

  constructor(message: string, code = '', details = '') {
    super(message);
    this.name = 'SaasServiceError';
    this.code = code;
    this.details = details;
  }
}

export function extractErrorInfo(err: unknown): { message: string; code: string; details: string } {
  if (err instanceof SaasServiceError) {
    return { message: err.message, code: err.code, details: err.details };
  }
  if (err instanceof Error) {
    const anyErr = err as Error & { code?: unknown; details?: unknown; status?: unknown };
    return {
      message: err.message || '',
      code: typeof anyErr.code === 'string' ? anyErr.code : anyErr.status ? String(anyErr.status) : '',
      details: typeof anyErr.details === 'string' ? anyErr.details : '',
    };
  }
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    const msg =
      typeof rec.message === 'string'
        ? rec.message
        : typeof rec.error_description === 'string'
          ? rec.error_description
          : typeof rec.error === 'string'
            ? rec.error
            : '';
    const code =
      typeof rec.code === 'string'
        ? rec.code
        : typeof rec.status === 'number' || typeof rec.status === 'string'
          ? String(rec.status)
          : '';
    const details = typeof rec.details === 'string' ? rec.details : typeof rec.hint === 'string' ? rec.hint : '';
    return { message: msg, code, details };
  }
  if (typeof err === 'string') {
    return { message: err, code: '', details: '' };
  }
  return { message: '', code: '', details: '' };
}

export function isTransientNetworkError(err: unknown): boolean {
  const { message, code, details } = extractErrorInfo(err);
  const upperCode = code.toUpperCase();
  if (upperCode === 'NETWORK_ERROR' || upperCode === 'FETCH_ERROR') return true;
  const combined = `${message} ${details}`.toLowerCase();
  return (
    combined.includes('failed to fetch') ||
    combined.includes('networkerror') ||
    combined.includes('network request failed') ||
    combined.includes('load failed') ||
    combined.includes('err_internet_disconnected') ||
    combined.includes('err_network') ||
    combined.includes('err_connection') ||
    combined.includes('fetch failed') ||
    combined.includes('network is unreachable')
  );
}

export function toSaasError(err: unknown, fallback = 'Request failed'): SaasServiceError {
  if (err instanceof SaasServiceError) {
    if (!err.code && isTransientNetworkError(err)) {
      return new SaasServiceError(err.message, 'NETWORK_ERROR', err.details);
    }
    return err;
  }
  const info = extractErrorInfo(err);
  const code = info.code || (isTransientNetworkError(err) ? 'NETWORK_ERROR' : '');
  return new SaasServiceError(info.message || fallback, code, info.details);
}

export function formatSaasErrorMessage(err: unknown, lang: 'en' | 'my', fallback: string): string {
  const { message, code } = extractErrorInfo(err);
  const lowerMsg = message.toLowerCase();
  const upperCode = code.toUpperCase();

  // 1. Missing Supabase schema / tables / RPC functions
  if (
    upperCode === 'PGRST202' ||
    upperCode === 'PGRST205' ||
    upperCode === '42P01' ||
    upperCode === '42883' ||
    lowerMsg.includes('could not find the function') ||
    lowerMsg.includes('could not find the table') ||
    lowerMsg.includes('in the schema cache') ||
    /relation .* does not exist/.test(lowerMsg)
  ) {
    const tag = upperCode || 'SCHEMA_MISSING';
    return lang === 'my'
      ? `Supabase Database ကို မတပ်ဆင်ရသေးပါ။ Supabase SQL Editor တွင် supabase_schema.sql ဖိုင်ကို အရင် Run ပေးပါ။ (${tag})`
      : `Supabase database schema is not installed yet. Please run supabase_schema.sql in your Supabase SQL Editor first. (${tag})`;
  }

  // 2. Supabase "Confirm email" still toggled ON
  if (
    upperCode === 'EMAIL_CONFIRMATION_REQUIRED' ||
    lowerMsg.includes('email not confirmed') ||
    lowerMsg.includes('confirm email')
  ) {
    return lang === 'my'
      ? 'Supabase တွင် "Confirm email" ပွင့်နေသောကြောင့် ချက်ချင်းအကောင့်မဝင်နိုင်ပါ။ Supabase Dashboard → Authentication → Providers → Email တွင် Confirm email ကို ပိတ် (OFF) ပေးပါ။'
      : 'Supabase "Confirm email" is enabled. Please go to Supabase Dashboard → Authentication → Providers → Email and turn Confirm email OFF.';
  }

  // 3. Profile trigger missing
  if (upperCode === 'PROFILE_NOT_FOUND') {
    return lang === 'my'
      ? 'User Profile အလိုအလျောက် မတည်ဆောက်နိုင်ပါ။ Supabase SQL Editor တွင် supabase_schema.sql ကို ပြန် Run ပေးပါ။'
      : 'User profile was not provisioned automatically. Please run supabase_schema.sql in Supabase SQL Editor.';
  }

  // 4. Auth rate limit
  if (upperCode === 'OVER_EMAIL_SEND_RATE_LIMIT' || lowerMsg.includes('rate limit')) {
    return lang === 'my'
      ? 'အကြိမ်ရေ များသွားသောကြောင့် ခဏစောင့်ပြီး ပြန်ကြိုးစားပါ။ Supabase Email Provider တွင် Confirm email ကို ပိတ်ထားရန် စစ်ဆေးပါ။'
      : 'Too many requests (rate limit). Please wait a moment and ensure "Confirm email" is turned OFF in Supabase Auth.';
  }

  // 5. Duplicate username / phone
  if (
    lowerMsg.includes('username already taken') ||
    lowerMsg.includes('idx_profiles_username_lower') ||
    upperCode === 'USERNAME_TAKEN'
  ) {
    return lang === 'my'
      ? 'ဤ Username ကို အသုံးပြုပြီးဖြစ်ပါသည်။ အခြား Username ရွေးချယ်ပါ။'
      : 'Username is already taken. Please choose another.';
  }
  if (
    lowerMsg.includes('phone number already registered') ||
    lowerMsg.includes('phone already registered') ||
    lowerMsg.includes('idx_profiles_phone_nonempty') ||
    upperCode === 'PHONE_TAKEN'
  ) {
    return lang === 'my'
      ? 'ဤဖုန်းနံပါတ်ဖြင့် အကောင့်ဖွင့်ပြီးဖြစ်ပါသည်။'
      : 'Phone number is already registered.';
  }

  // 6. Login credential errors
  if (upperCode === 'ACCOUNT_NOT_FOUND' || lowerMsg === 'account not found') {
    return lang === 'my'
      ? 'အကောင့်မတွေ့ရှိပါ။ Username သို့မဟုတ် ဖုန်းနံပါတ်ကို ပြန်စစ်ပါ။'
      : 'Account not found. Please check your username or phone number.';
  }
  if (
    upperCode === 'INVALID_CREDENTIALS' ||
    lowerMsg === 'incorrect password' ||
    lowerMsg.includes('invalid login credentials')
  ) {
    return lang === 'my' ? 'စကားဝှက် (Password) မှားယွင်းနေပါသည်။' : 'Incorrect password.';
  }

  // 7. Offline login / registration guard
  if (upperCode === 'OFFLINE_AUTH_REQUIRED') {
    return lang === 'my'
      ? 'အကောင့်ဝင်ရန် နှင့် လိုင်စင်စစ်ဆေးရန် အင်တာနက် ချိတ်ဆက်မှု လိုအပ်ပါသည်။ အကောင့်ဝင်ပြီးပါက Offline ဖြင့် ဆက်လက်အသုံးပြုနိုင်ပါသည်။'
      : 'An internet connection is required to sign in and verify your license. Once signed in, you can use the app online or offline.';
  }

  // 8. Network / fetch failure
  if (isTransientNetworkError(err)) {
    return lang === 'my'
      ? 'Supabase Server နှင့် ချိတ်ဆက်မရပါ။ အင်တာနက် သို့မဟုတ် VITE_SUPABASE_URL ကို ပြန်စစ်ပါ။'
      : 'Unable to reach Supabase server. Please check your internet connection and VITE_SUPABASE_URL.';
  }

  if (message) {
    return code && !message.includes(code) ? `${message} (${code})` : message;
  }
  return fallback;
}

/**
 * Formats an ISO timestamp strictly as `YYYY-MM-DD HH:mm:ss` (matching the Profile display style).
 */
export function formatProfileTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Resolves the primary user contact line cleanly without leaking internal synthetic `@app.local` emails.
 */
export function resolveProfileContactDisplay(params: {
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
  username: string;
}): string {
  const email = (params.email || '').trim();
  if (email && !email.toLowerCase().endsWith('@app.local')) {
    return email;
  }
  const phone = (params.phone || '').trim();
  const fullName = (params.fullName || '').trim();
  if (fullName && phone) return `${fullName} · ${phone}`;
  if (phone) return phone;
  if (fullName) return fullName;
  return params.username;
}

export interface ProfilePlanDisplay {
  label: string;
  tone: 'green' | 'amber' | 'rose';
}

/**
 * Derives the concise subscription / plan line displayed on the User Profile screen
 * (e.g., "Premium - 30 Days", "Trial - 6 Days", "VIP Pro - Lifetime").
 */
export function deriveProfilePlanLabel(params: {
  role: 'user' | 'admin';
  isLifetime: boolean;
  status: LicenseStatus;
  remainingMs: number;
  latestApprovedPlanName?: string | null;
  latestApprovedDays?: number | null;
  lang: 'en' | 'my';
}): ProfilePlanDisplay {
  const { role, isLifetime, status, remainingMs, latestApprovedPlanName, latestApprovedDays, lang } = params;

  if (role === 'admin') {
    return {
      label: lang === 'my' ? 'Admin - တစ်သက်တာ' : 'Admin - Lifetime',
      tone: 'green',
    };
  }

  if (status === 'suspended') {
    return {
      label: lang === 'my' ? 'အကောင့် ပိတ်ထားသည်' : 'Account Suspended',
      tone: 'rose',
    };
  }

  if (isLifetime) {
    return {
      label: lang === 'my' ? 'VIP Pro - တစ်သက်တာ' : 'VIP Pro - Lifetime',
      tone: 'green',
    };
  }

  if (status === 'expired' || remainingMs <= 0) {
    return {
      label: lang === 'my' ? 'သက်တမ်းကုန်ဆုံးပြီ' : 'Expired',
      tone: 'rose',
    };
  }

  const remainingDays = Math.max(1, Math.ceil(remainingMs / 86_400_000));

  if (status === 'trial') {
    return {
      label:
        lang === 'my'
          ? `အစမ်းသုံး - ${remainingDays} ရက်ကျန်`
          : `Trial - ${remainingDays} ${remainingDays === 1 ? 'Day' : 'Days'}`,
      tone: remainingDays <= 2 ? 'amber' : 'green',
    };
  }

  const cleanPlan = (latestApprovedPlanName || '').trim();
  if (cleanPlan && latestApprovedDays && latestApprovedDays > 0) {
    return {
      label:
        lang === 'my'
          ? `${cleanPlan} - ${latestApprovedDays} ရက်`
          : `${cleanPlan} - ${latestApprovedDays} Days`,
      tone: 'green',
    };
  }

  return {
    label:
      lang === 'my'
        ? `Premium - ${remainingDays} ရက်ကျန်`
        : `Premium - ${remainingDays} ${remainingDays === 1 ? 'Day' : 'Days'}`,
    tone: remainingDays <= 3 ? 'amber' : 'green',
  };
}

/**
 * Validates current, new, and confirmation passwords for self-service password change.
 */
export function validatePasswordChange(params: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  lang?: 'en' | 'my';
}): string | null {
  const isMy = params.lang === 'my';
  if (!params.currentPassword) {
    return isMy ? 'လက်ရှိ စကားဝှက် ရိုက်ထည့်ပါ။' : 'Please enter your current password.';
  }
  if (params.newPassword.length < 6) {
    return isMy
      ? 'စကားဝှက်အသစ်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
      : 'New password must be at least 6 characters.';
  }
  if (params.newPassword === params.currentPassword) {
    return isMy
      ? 'စကားဝှက်အသစ်သည် ယခင်စကားဝှက်နှင့် မတူညီရပါ။'
      : 'New password must be different from your current password.';
  }
  if (params.newPassword !== params.confirmPassword) {
    return isMy ? 'စကားဝှက်အသစ် နှစ်ခု မကိုက်ညီပါ။' : 'New passwords do not match.';
  }
  return null;
}

/**
 * Validates new & confirmation password when Main Admin manually assigns a password to a user.
 */
export function validateAdminSetPassword(params: {
  newPassword: string;
  confirmPassword: string;
  lang?: 'en' | 'my';
}): string | null {
  const isMy = params.lang === 'my';
  if (params.newPassword.length < 6) {
    return isMy
      ? 'စကားဝှက်အသစ်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
      : 'New password must be at least 6 characters.';
  }
  if (params.newPassword.length > 128) {
    return isMy
      ? 'စကားဝှက်သည် ၁၂၈ လုံးထက် မကျော်ရပါ။'
      : 'Password must be 128 characters or fewer.';
  }
  if (params.newPassword !== params.confirmPassword) {
    return isMy ? 'စကားဝှက် နှစ်ခု မကိုက်ညီပါ။' : 'Passwords do not match.';
  }
  return null;
}

/**
 * Verifies exact username confirmation before Main Admin permanently deletes a user account.
 */
export function validateAdminDeleteConfirmation(params: {
  targetUsername: string;
  typedConfirmation: string;
  lang?: 'en' | 'my';
}): string | null {
  const isMy = params.lang === 'my';
  const expected = params.targetUsername.trim().toLowerCase();
  const actual = params.typedConfirmation.trim().replace(/^@/, '').toLowerCase();
  if (!expected || actual !== expected) {
    return isMy
      ? `အတည်ပြုရန် "${params.targetUsername}" ဟု တိကျစွာ ရိုက်ထည့်ပါ။`
      : `Type "${params.targetUsername}" to confirm permanent deletion.`;
  }
  return null;
}

/**
 * Generates an unambiguous, readable random password using Web Crypto for Admin quick assignment.
 */
export function generateSecureTempPassword(length = 8): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const targetLen = Math.max(6, Math.min(32, Math.floor(length)));
  const bytes = new Uint8Array(targetLen);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < targetLen; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < targetLen; i += 1) {
    out += charset[bytes[i] % charset.length];
  }
  return out;
}
