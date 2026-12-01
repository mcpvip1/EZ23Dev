import { computeEffectiveStatus, normalizePhone } from './saasLogic';
import type {
  AdminAuditLog,
  AdminDashboardStats,
  AdminPaymentQueueItem,
  AppAnnouncement,
  ClaimSessionResponse,
  LicenseStatus,
  PaymentAccount,
  PaymentCurrency,
  PaymentRequest,
  PaymentRequestStatus,
  RegisterInput,
  RegistrationAvailability,
  SaasProfile,
  SubmitPaymentInput,
  SubscriptionPlan,
  SupportContacts,
  TrialConfig,
  VerifySessionResponse,
} from './types';

const STORAGE_KEY = 'easy2d_saas_sandbox_v1';

interface SandboxCredential {
  userId: string;
  email: string;
  password: string;
}

export interface SandboxState {
  currentUserId: string | null;
  trialConfig: TrialConfig;
  supportContacts: SupportContacts;
  profiles: SaasProfile[];
  credentials: SandboxCredential[];
  plans: SubscriptionPlan[];
  paymentAccounts: PaymentAccount[];
  paymentRequests: PaymentRequest[];
  auditLogs: AdminAuditLog[];
  announcements: AppAnnouncement[];
  slipBlobs: Record<string, string>; // slip_image_path -> data URL
}

type RealtimeListener = (payload: { table: 'profiles' | 'profiles_delete' | 'payment_requests'; record: unknown }) => void;
const listeners = new Set<RealtimeListener>();

export function subscribeSandboxRealtime(fn: RealtimeListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emitRealtime(table: 'profiles' | 'profiles_delete' | 'payment_requests', record: unknown): void {
  listeners.forEach((fn) => {
    try {
      fn({ table, record });
    } catch {
      // ignore subscriber failure
    }
  });
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function makeQrSvgDataUrl(label: string, accent: string, acct: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="360" viewBox="0 0 320 360">
    <rect width="320" height="360" rx="18" fill="#ffffff"/>
    <rect x="0" y="0" width="320" height="58" rx="18" fill="${accent}"/>
    <rect x="0" y="38" width="320" height="20" fill="${accent}"/>
    <text x="160" y="36" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="700" fill="#ffffff">${label}</text>
    <rect x="52" y="78" width="216" height="216" rx="10" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>
    <g fill="#0f172a">
      <rect x="70" y="96" width="52" height="52" rx="4"/><rect x="80" y="106" width="32" height="32" fill="#ffffff"/><rect x="88" y="114" width="16" height="16"/>
      <rect x="198" y="96" width="52" height="52" rx="4"/><rect x="208" y="106" width="32" height="32" fill="#ffffff"/><rect x="216" y="114" width="16" height="16"/>
      <rect x="70" y="224" width="52" height="52" rx="4"/><rect x="80" y="234" width="32" height="32" fill="#ffffff"/><rect x="88" y="242" width="16" height="16"/>
      <rect x="138" y="104" width="14" height="14"/><rect x="160" y="104" width="14" height="14"/><rect x="138" y="126" width="36" height="14"/>
      <rect x="80" y="164" width="18" height="18"/><rect x="108" y="164" width="26" height="14"/><rect x="148" y="154" width="26" height="26" fill="${accent}"/>
      <rect x="184" y="164" width="24" height="14"/><rect x="218" y="164" width="24" height="24"/>
      <rect x="80" y="194" width="34" height="14"/><rect x="128" y="190" width="20" height="20"/><rect x="160" y="194" width="28" height="16"/>
      <rect x="140" y="224" width="20" height="20"/><rect x="172" y="224" width="18" height="36"/><rect x="202" y="224" width="40" height="16"/>
      <rect x="140" y="256" width="24" height="16"/><rect x="204" y="252" width="38" height="20"/>
    </g>
    <text x="160" y="322" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="#0f172a">${acct}</text>
    <text x="160" y="342" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#64748b">EASY 2D Pro Commercial Billing</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeSampleSlipSvg(params: {
  provider: string;
  amount: string;
  sender: string;
  ref: string;
  date: string;
}): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="580" viewBox="0 0 420 580">
    <rect width="420" height="580" fill="#f1f5f9"/>
    <rect x="22" y="22" width="376" height="536" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
    <rect x="22" y="22" width="376" height="92" rx="18" fill="#0f172a"/>
    <rect x="22" y="88" width="376" height="26" fill="#0f172a"/>
    <text x="210" y="58" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="700" fill="#ffffff">${params.provider} Transfer Receipt</text>
    <text x="210" y="84" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#94a3b8">Payment Successful · Verified Slip</text>
    <circle cx="210" cy="158" r="28" fill="#dcfce7"/>
    <path d="M196 158 l10 10 l18 -20" stroke="#16a34a" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="210" y="216" text-anchor="middle" font-family="monospace" font-size="28" font-weight="800" fill="#0f172a">${params.amount}</text>
    <line x1="52" y1="244" x2="368" y2="244" stroke="#e2e8f0" stroke-dasharray="5 5"/>
    <text x="56" y="284" font-family="sans-serif" font-size="13" fill="#64748b">Sender Name</text>
    <text x="364" y="284" text-anchor="end" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">${params.sender}</text>
    <text x="56" y="324" font-family="sans-serif" font-size="13" fill="#64748b">Transaction Ref</text>
    <text x="364" y="324" text-anchor="end" font-family="monospace" font-size="15" font-weight="700" fill="#4f46e5">${params.ref}</text>
    <text x="56" y="364" font-family="sans-serif" font-size="13" fill="#64748b">Transfer Time</text>
    <text x="364" y="364" text-anchor="end" font-family="monospace" font-size="13" font-weight="600" fill="#0f172a">${params.date}</text>
    <text x="56" y="404" font-family="sans-serif" font-size="13" fill="#64748b">Recipient</text>
    <text x="364" y="404" text-anchor="end" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">EASY 2D Pro Official</text>
    <rect x="52" y="444" width="316" height="72" rx="10" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="210" y="474" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="600" fill="#475569">Sandbox Demo Transfer Slip</text>
    <text x="210" y="496" text-anchor="middle" font-family="monospace" font-size="11" fill="#64748b">REF: ${params.ref} · STATUS: COMPLETED</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createInitialSandboxState(nowMs = Date.now()): SandboxState {
  const isoOffset = (days: number, hours = 0) =>
    new Date(nowMs + days * 86400_000 + hours * 3600_000).toISOString();

  const adminId = '00000000-0000-4000-8000-000000000001';
  const trialId = '00000000-0000-4000-8000-000000000002';
  const expiredId = '00000000-0000-4000-8000-000000000003';
  const activeId = '00000000-0000-4000-8000-000000000004';
  const expiringId = '00000000-0000-4000-8000-000000000005';
  const suspendedId = '00000000-0000-4000-8000-000000000006';
  const pendingUserId = '00000000-0000-4000-8000-000000000007';

  const plan30 = '10000000-0000-4000-8000-000000000001';
  const plan90 = '10000000-0000-4000-8000-000000000002';
  const plan180 = '10000000-0000-4000-8000-000000000003';
  const plan365 = '10000000-0000-4000-8000-000000000004';
  const planLife = '10000000-0000-4000-8000-000000000005';

  const acctKbz = '20000000-0000-4000-8000-000000000001';
  const acctWave = '20000000-0000-4000-8000-000000000002';
  const acctPrompt = '20000000-0000-4000-8000-000000000003';

  const slipPath1 = `${pendingUserId}/slip_kbz_992145.jpg`;
  const slipPath2 = `${expiredId}/slip_dup_992145.jpg`;
  const slipPath3 = `${activeId}/slip_approved_441209.jpg`;

  return {
    currentUserId: null,
    trialConfig: { default_trial_days: 7 },
    supportContacts: {
      phone: '09-795001234',
      viber: '09795001234',
      telegram: 'easy2dpro_admin',
      messenger: 'easy2dpro.official',
    },
    profiles: [
      {
        id: adminId,
        username: 'admin',
        full_name: 'Admin Owner',
        business_name: 'EASY 2D Pro HQ',
        phone: '09795001234',
        email: 'u_09795001234@app.local',
        role: 'admin',
        license_status: 'active',
        trial_started_at: isoOffset(-180),
        license_expires_at: isoOffset(36500),
        is_lifetime: true,
        suspended_reason: '',
        active_device_id: null,
        active_device_info: null,
        active_session_token: null,
        last_login_at: isoOffset(0, -1),
        last_seen_at: isoOffset(0, 0),
        admin_notes: 'Primary commercial administrator',
        created_at: isoOffset(-180),
        updated_at: isoOffset(0),
      },
      {
        id: trialId,
        username: 'demo_trial',
        full_name: 'Ko Min Htet',
        business_name: 'Shwe 2D Counter',
        phone: '09421001122',
        email: 'u_09421001122@app.local',
        role: 'user',
        license_status: 'trial',
        trial_started_at: isoOffset(-1),
        license_expires_at: isoOffset(6, 5),
        is_lifetime: false,
        suspended_reason: '',
        active_device_id: null,
        active_device_info: null,
        active_session_token: null,
        last_login_at: isoOffset(0, -2),
        last_seen_at: isoOffset(0, -1),
        admin_notes: 'Interested in 3 Months Pro plan',
        created_at: isoOffset(-1),
        updated_at: isoOffset(0),
      },
      {
        id: expiredId,
        username: 'demo_expired',
        full_name: 'Ma Su Myat',
        business_name: 'Yadanar Agency',
        phone: '09451002233',
        email: 'u_09451002233@app.local',
        role: 'user',
        license_status: 'expired',
        trial_started_at: isoOffset(-12),
        license_expires_at: isoOffset(-2),
        is_lifetime: false,
        suspended_reason: '',
        active_device_id: null,
        active_device_info: null,
        active_session_token: null,
        last_login_at: isoOffset(-2),
        last_seen_at: isoOffset(-2),
        admin_notes: 'Trial ended 2 days ago — follow up on Viber',
        created_at: isoOffset(-12),
        updated_at: isoOffset(-2),
      },
      {
        id: activeId,
        username: 'ko_aung',
        full_name: 'U Aung Kyaw',
        business_name: 'Mandalay Main Desk',
        phone: '09250008899',
        email: 'u_09250008899@app.local',
        role: 'user',
        license_status: 'active',
        trial_started_at: isoOffset(-60),
        license_expires_at: isoOffset(74),
        is_lifetime: false,
        suspended_reason: '',
        active_device_id: 'device-aung-desktop-01',
        active_device_info: 'Chrome on Windows',
        active_session_token: makeUuid(),
        last_login_at: isoOffset(0, -1),
        last_seen_at: new Date(nowMs - 4 * 60_000).toISOString(),
        admin_notes: 'VIP early renewer, pays via KBZPay',
        created_at: isoOffset(-60),
        updated_at: isoOffset(0),
      },
      {
        id: expiringId,
        username: 'thura_desk',
        full_name: 'Ko Thura Zaw',
        business_name: 'Bago Express 2D',
        phone: '09788003344',
        email: 'u_09788003344@app.local',
        role: 'user',
        license_status: 'active',
        trial_started_at: isoOffset(-35),
        license_expires_at: isoOffset(1, 14),
        is_lifetime: false,
        suspended_reason: '',
        active_device_id: 'device-thura-phone-01',
        active_device_info: 'Safari on iPhone',
        active_session_token: makeUuid(),
        last_login_at: isoOffset(0, -3),
        last_seen_at: isoOffset(0, -2),
        admin_notes: 'Expires in <2 days',
        created_at: isoOffset(-35),
        updated_at: isoOffset(0),
      },
      {
        id: suspendedId,
        username: 'blocked_acc',
        full_name: 'Suspended Demo',
        business_name: 'Test Desk',
        phone: '09911009900',
        email: 'u_09911009900@app.local',
        role: 'user',
        license_status: 'suspended',
        trial_started_at: isoOffset(-20),
        license_expires_at: isoOffset(10),
        is_lifetime: false,
        suspended_reason: 'Repeated fake payment slip submissions.',
        active_device_id: null,
        active_device_info: null,
        active_session_token: null,
        last_login_at: isoOffset(-5),
        last_seen_at: isoOffset(-5),
        admin_notes: 'Suspended pending verification',
        created_at: isoOffset(-20),
        updated_at: isoOffset(-5),
      },
      {
        id: pendingUserId,
        username: 'nandar_2d',
        full_name: 'Ma Nandar Win',
        business_name: 'Yangon Central 2D',
        phone: '09440007766',
        email: 'u_09440007766@app.local',
        role: 'user',
        license_status: 'trial',
        trial_started_at: isoOffset(-6),
        license_expires_at: isoOffset(0, 18),
        is_lifetime: false,
        suspended_reason: '',
        active_device_id: 'device-nandar-01',
        active_device_info: 'Chrome on Android',
        active_session_token: makeUuid(),
        last_login_at: isoOffset(0, -1),
        last_seen_at: new Date(nowMs - 6 * 60_000).toISOString(),
        admin_notes: 'Submitted 3-month slip today',
        created_at: isoOffset(-6),
        updated_at: isoOffset(0),
      },
    ],
    credentials: [
      { userId: adminId, email: 'u_09795001234@app.local', password: 'password123' },
      { userId: trialId, email: 'u_09421001122@app.local', password: 'password123' },
      { userId: expiredId, email: 'u_09451002233@app.local', password: 'password123' },
      { userId: activeId, email: 'u_09250008899@app.local', password: 'password123' },
      { userId: expiringId, email: 'u_09788003344@app.local', password: 'password123' },
      { userId: suspendedId, email: 'u_09911009900@app.local', password: 'password123' },
      { userId: pendingUserId, email: 'u_09440007766@app.local', password: 'password123' },
    ],
    plans: [
      {
        id: plan30,
        code: 'PRO_30D',
        name: '1 Month Pro',
        name_my: '၁ လစာ (၃၀ ရက်)',
        description: 'Full access for 30 days',
        duration_days: 30,
        price_mmk: 15000,
        price_thb: 150,
        is_lifetime: false,
        is_popular: false,
        is_active: true,
        sort_order: 1,
      },
      {
        id: plan90,
        code: 'PRO_90D',
        name: '3 Months Pro',
        name_my: '၃ လစာ (၉၀ ရက်)',
        description: 'Save 15% — Popular choice',
        duration_days: 90,
        price_mmk: 38000,
        price_thb: 380,
        is_lifetime: false,
        is_popular: true,
        is_active: true,
        sort_order: 2,
      },
      {
        id: plan180,
        code: 'PRO_180D',
        name: '6 Months Pro',
        name_my: '၆ လစာ (၁၈၀ ရက်)',
        description: 'Save 25% — Semi-annual plan',
        duration_days: 180,
        price_mmk: 68000,
        price_thb: 680,
        is_lifetime: false,
        is_popular: false,
        is_active: true,
        sort_order: 3,
      },
      {
        id: plan365,
        code: 'PRO_365D',
        name: '1 Year Pro',
        name_my: '၁ နှစ်စာ (၃၆၅ ရက်)',
        description: 'Best annual value',
        duration_days: 365,
        price_mmk: 120000,
        price_thb: 1200,
        is_lifetime: false,
        is_popular: false,
        is_active: true,
        sort_order: 4,
      },
      {
        id: planLife,
        code: 'LIFETIME',
        name: 'Lifetime VIP',
        name_my: 'တစ်သက်တာ (Lifetime)',
        description: 'One-time payment forever',
        duration_days: 36500,
        price_mmk: 350000,
        price_thb: 3500,
        is_lifetime: true,
        is_popular: false,
        is_active: true,
        sort_order: 5,
      },
    ],
    paymentAccounts: [
      {
        id: acctKbz,
        provider: 'KBZPay',
        account_name: 'U Kyaw Zin (EASY 2D Pro)',
        account_number: '09-795001234',
        currency: 'MMK',
        qr_image_url: makeQrSvgDataUrl('KBZPay Official', '#1d4ed8', '09-795001234'),
        instructions: 'ငွေလွှဲပြီးပါက စလစ်ပုံနှင့် Transaction ID နောက်ဆုံး ၆ လုံးကို ဖြည့်သွင်းပေးပါ။',
        is_active: true,
        sort_order: 1,
      },
      {
        id: acctWave,
        provider: 'WavePay',
        account_name: 'U Kyaw Zin (EASY 2D Pro)',
        account_number: '09-421009876',
        currency: 'MMK',
        qr_image_url: makeQrSvgDataUrl('WavePay Official', '#ca8a04', '09-421009876'),
        instructions: 'ငွေလွှဲပြီးပါက စလစ်ပုံနှင့် Transaction ID ကို ဖြည့်သွင်းပေးပါ။',
        is_active: true,
        sort_order: 2,
      },
      {
        id: acctPrompt,
        provider: 'PromptPay',
        account_name: 'KYAW ZIN THAI ACC',
        account_number: '081-234-5678',
        currency: 'THB',
        qr_image_url: makeQrSvgDataUrl('Thai PromptPay', '#0f766e', '081-234-5678'),
        instructions: 'Transfer via Thai Mobile Banking & upload slip screenshot.',
        is_active: true,
        sort_order: 3,
      },
    ],
    paymentRequests: [
      {
        id: '30000000-0000-4000-8000-000000000001',
        user_id: pendingUserId,
        plan_id: plan90,
        payment_account_id: acctKbz,
        plan_name_snapshot: '3 Months Pro',
        duration_days: 90,
        is_lifetime: false,
        amount: 38000,
        currency: 'MMK',
        sender_account_name: 'Nandar Win',
        sender_phone: '09440007766',
        transaction_ref: '992145',
        slip_image_path: slipPath1,
        user_note: 'KBZPay 3 လစာ လွှဲပြီးပါပြီ',
        status: 'pending',
        reviewed_by: null,
        reviewed_at: null,
        reject_reason: '',
        created_at: isoOffset(0, -2),
        updated_at: isoOffset(0, -2),
      },
      {
        id: '30000000-0000-4000-8000-000000000002',
        user_id: expiredId,
        plan_id: plan30,
        payment_account_id: acctKbz,
        plan_name_snapshot: '1 Month Pro',
        duration_days: 30,
        is_lifetime: false,
        amount: 15000,
        currency: 'MMK',
        sender_account_name: 'Su Myat',
        sender_phone: '09451002233',
        transaction_ref: '992145', // Intentional duplicate ref to demonstrate Duplicate Ref Alert!
        slip_image_path: slipPath2,
        user_note: '1 month renewal slip',
        status: 'pending',
        reviewed_by: null,
        reviewed_at: null,
        reject_reason: '',
        created_at: isoOffset(0, -1),
        updated_at: isoOffset(0, -1),
      },
      {
        id: '30000000-0000-4000-8000-000000000003',
        user_id: activeId,
        plan_id: plan90,
        payment_account_id: acctKbz,
        plan_name_snapshot: '3 Months Pro',
        duration_days: 90,
        is_lifetime: false,
        amount: 38000,
        currency: 'MMK',
        sender_account_name: 'U Aung Kyaw',
        sender_phone: '09250008899',
        transaction_ref: '441209',
        slip_image_path: slipPath3,
        user_note: '',
        status: 'approved',
        reviewed_by: adminId,
        reviewed_at: isoOffset(-3),
        reject_reason: '',
        created_at: isoOffset(-3),
        updated_at: isoOffset(-3),
      },
      {
        id: '30000000-0000-4000-8000-000000000004',
        user_id: expiringId,
        plan_id: plan30,
        payment_account_id: acctPrompt,
        plan_name_snapshot: '1 Month Pro',
        duration_days: 30,
        is_lifetime: false,
        amount: 150,
        currency: 'THB',
        sender_account_name: 'Thura Zaw',
        sender_phone: '09788003344',
        transaction_ref: 'TH881203',
        slip_image_path: slipPath3,
        user_note: 'Paid via PromptPay',
        status: 'approved',
        reviewed_by: adminId,
        reviewed_at: isoOffset(-29),
        reject_reason: '',
        created_at: isoOffset(-29),
        updated_at: isoOffset(-29),
      },
      {
        id: '30000000-0000-4000-8000-000000000005',
        user_id: activeId,
        plan_id: plan180,
        payment_account_id: acctWave,
        plan_name_snapshot: '6 Months Pro',
        duration_days: 180,
        is_lifetime: false,
        amount: 68000,
        currency: 'MMK',
        sender_account_name: 'U Aung Kyaw',
        sender_phone: '09250008899',
        transaction_ref: 'WV772011',
        slip_image_path: slipPath3,
        user_note: '',
        status: 'approved',
        reviewed_by: adminId,
        reviewed_at: isoOffset(-62),
        reject_reason: '',
        created_at: isoOffset(-62),
        updated_at: isoOffset(-62),
      },
      {
        id: '30000000-0000-4000-8000-000000000006',
        user_id: expiringId,
        plan_id: plan90,
        payment_account_id: acctPrompt,
        plan_name_snapshot: '3 Months Pro',
        duration_days: 90,
        is_lifetime: false,
        amount: 380,
        currency: 'THB',
        sender_account_name: 'Thura Zaw',
        sender_phone: '09788003344',
        transaction_ref: 'TH660192',
        slip_image_path: slipPath3,
        user_note: '',
        status: 'approved',
        reviewed_by: adminId,
        reviewed_at: isoOffset(-95),
        reject_reason: '',
        created_at: isoOffset(-95),
        updated_at: isoOffset(-95),
      },
      {
        id: '30000000-0000-4000-8000-000000000007',
        user_id: expiredId,
        plan_id: plan30,
        payment_account_id: acctWave,
        plan_name_snapshot: '1 Month Pro',
        duration_days: 30,
        is_lifetime: false,
        amount: 15000,
        currency: 'MMK',
        sender_account_name: 'Su Myat',
        sender_phone: '09451002233',
        transaction_ref: 'OLD00123',
        slip_image_path: slipPath2,
        user_note: '',
        status: 'rejected',
        reviewed_by: adminId,
        reviewed_at: isoOffset(-4),
        reject_reason: 'စလစ်ပုံ မကြည်လင်ပါ (Slip screenshot is blurry)',
        created_at: isoOffset(-4),
        updated_at: isoOffset(-4),
      },
    ],
    auditLogs: [
      {
        id: makeUuid(),
        admin_id: adminId,
        target_user_id: activeId,
        action: 'APPROVE_PAYMENT',
        details: { plan_name: '3 Months Pro', granted_days: 90, amount: 38000, currency: 'MMK', transaction_ref: '441209' },
        created_at: isoOffset(-3),
        admin_username: 'admin',
        target_username: 'ko_aung',
      },
      {
        id: makeUuid(),
        admin_id: adminId,
        target_user_id: expiredId,
        action: 'REJECT_PAYMENT',
        details: { transaction_ref: 'OLD00123', reject_reason: 'စလစ်ပုံ မကြည်လင်ပါ' },
        created_at: isoOffset(-4),
        admin_username: 'admin',
        target_username: 'demo_expired',
      },
      {
        id: makeUuid(),
        admin_id: adminId,
        target_user_id: suspendedId,
        action: 'SUSPEND_USER',
        details: { reason: 'Repeated fake payment slip submissions.' },
        created_at: isoOffset(-5),
        admin_username: 'admin',
        target_username: 'blocked_acc',
      },
    ],
    announcements: [
      {
        id: '40000000-0000-4000-8000-000000000001',
        title: '3 Months Pro Promo',
        message: '၃ လစာ Pro Plan ဝယ်ယူသူတိုင်း 15% သက်သာခွင့် ရရှိပါမည်။ KBZPay / WavePay / PromptPay ဖြင့် ချက်ချင်းသက်တမ်းတိုးနိုင်ပါသည်။',
        level: 'info',
        is_active: true,
        starts_at: isoOffset(-7),
        ends_at: isoOffset(30),
        created_by: adminId,
        created_at: isoOffset(-7),
      },
    ],
    slipBlobs: {
      [slipPath1]: makeSampleSlipSvg({
        provider: 'KBZPay',
        amount: '38,000 MMK',
        sender: 'Nandar Win',
        ref: '992145',
        date: new Date(nowMs - 2 * 3600_000).toISOString().slice(0, 16).replace('T', ' '),
      }),
      [slipPath2]: makeSampleSlipSvg({
        provider: 'KBZPay',
        amount: '15,000 MMK',
        sender: 'Su Myat',
        ref: '992145',
        date: new Date(nowMs - 1 * 3600_000).toISOString().slice(0, 16).replace('T', ' '),
      }),
      [slipPath3]: makeSampleSlipSvg({
        provider: 'KBZPay',
        amount: '38,000 MMK',
        sender: 'U Aung Kyaw',
        ref: '441209',
        date: new Date(nowMs - 3 * 86400_000).toISOString().slice(0, 16).replace('T', ' '),
      }),
    },
  };
}

let memoryState: SandboxState | null = null;

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadSandboxState(): SandboxState {
  if (memoryState) return memoryState;
  if (hasLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SandboxState;
        if (parsed && Array.isArray(parsed.profiles) && Array.isArray(parsed.plans)) {
          memoryState = parsed;
          return parsed;
        }
      }
    } catch {
      // fall through to fresh seed
    }
  }
  memoryState = createInitialSandboxState();
  saveSandboxState(memoryState);
  return memoryState;
}

export function saveSandboxState(state: SandboxState): void {
  memoryState = state;
  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function resetSandboxState(nowMs = Date.now()): SandboxState {
  const fresh = createInitialSandboxState(nowMs);
  saveSandboxState(fresh);
  return fresh;
}

function requireAdmin(state: SandboxState): SaasProfile {
  const admin = state.profiles.find((p) => p.id === state.currentUserId && p.role === 'admin');
  if (!admin) throw new Error('Admin privileges required');
  return admin;
}

// ============================================================================
// SANDBOX RPC IMPLEMENTATIONS (1:1 MATCH WITH SECTION 3 SUPABASE RPCs)
// ============================================================================

export function sandboxCheckRegistrationAvailable(username: string, phone: string): RegistrationAvailability {
  const s = loadSandboxState();
  const u = username.trim().toLowerCase();
  const p = normalizePhone(phone).toLowerCase();
  return {
    username_available: !s.profiles.some((x) => x.username.toLowerCase() === u),
    phone_available: !p || !s.profiles.some((x) => x.phone.trim() !== '' && normalizePhone(x.phone).toLowerCase() === p),
  };
}

export function sandboxResolveLoginEmail(identifier: string): string | null {
  const s = loadSandboxState();
  const clean = identifier.trim().toLowerCase();
  const cleanPhone = normalizePhone(identifier).toLowerCase();
  if (!clean) return null;
  const prof = s.profiles.find(
    (p) =>
      p.username.toLowerCase() === clean ||
      normalizePhone(p.phone).toLowerCase() === cleanPhone ||
      p.email.toLowerCase() === clean,
  );
  return prof ? prof.email : null;
}

export function sandboxRegisterUser(input: RegisterInput, deviceId: string, deviceInfo: string, nowMs = Date.now()): ClaimSessionResponse {
  const s = loadSandboxState();
  const cleanUser = input.username.trim().toLowerCase();
  const cleanPhone = normalizePhone(input.phone);
  const avail = sandboxCheckRegistrationAvailable(cleanUser, cleanPhone);
  if (!avail.username_available) throw new Error('Username already taken');
  if (!avail.phone_available) throw new Error('Phone number already registered');

  const userId = makeUuid();
  const email = `u_${cleanPhone.replace(/[^0-9]/g, '')}_${nowMs.toString(36)}@app.local`;
  const trialDays = Math.max(0, Number(s.trialConfig.default_trial_days ?? 7));
  const nowIso = new Date(nowMs).toISOString();
  const expIso = new Date(nowMs + trialDays * 86400_000).toISOString();

  const prof: SaasProfile = {
    id: userId,
    username: cleanUser,
    full_name: input.fullName.trim() || cleanUser,
    business_name: (input.businessName || '').trim(),
    phone: cleanPhone,
    email,
    role: 'user',
    license_status: 'trial',
    trial_started_at: nowIso,
    license_expires_at: expIso,
    is_lifetime: false,
    suspended_reason: '',
    active_device_id: null,
    active_device_info: null,
    active_session_token: null,
    last_login_at: null,
    last_seen_at: null,
    admin_notes: '',
    created_at: nowIso,
    updated_at: nowIso,
  };

  s.profiles.unshift(prof);
  s.credentials.push({ userId, email, password: input.password });
  s.currentUserId = userId;
  saveSandboxState(s);

  return sandboxClaimDeviceSession(deviceId, deviceInfo, nowMs);
}

export function sandboxLoginWithIdentifier(
  identifier: string,
  password: string,
  deviceId: string,
  deviceInfo: string,
  nowMs = Date.now(),
): ClaimSessionResponse {
  const s = loadSandboxState();
  const email = sandboxResolveLoginEmail(identifier);
  if (!email) throw new Error('Account not found');
  const cred = s.credentials.find((c) => c.email.toLowerCase() === email.toLowerCase());
  if (!cred || cred.password !== password) throw new Error('Incorrect password');

  s.currentUserId = cred.userId;
  saveSandboxState(s);
  const res = sandboxClaimDeviceSession(deviceId, deviceInfo, nowMs);
  if (!res.allowed) {
    s.currentUserId = null;
    saveSandboxState(s);
  }
  return res;
}

export function sandboxClaimDeviceSession(
  deviceId: string,
  deviceInfo = 'Unknown Device',
  nowMs = Date.now(),
): ClaimSessionResponse {
  const s = loadSandboxState();
  if (!s.currentUserId) return { allowed: false, code: 'NOT_AUTHENTICATED' };
  if (!deviceId || deviceId.trim().length < 8) return { allowed: false, code: 'INVALID_DEVICE_ID' };

  const prof = s.profiles.find((p) => p.id === s.currentUserId);
  if (!prof) return { allowed: false, code: 'PROFILE_NOT_FOUND' };

  if (prof.license_status === 'suspended') {
    return {
      allowed: false,
      code: 'ACCOUNT_SUSPENDED',
      reason: prof.suspended_reason || '',
      message: 'Your account has been suspended by Admin.',
    };
  }

  if (prof.role !== 'admin' && prof.active_device_id && prof.active_device_id !== deviceId) {
    return {
      allowed: false,
      code: 'DEVICE_LOCKED',
      active_device_info: prof.active_device_info || 'Another Device',
      last_login_at: prof.last_login_at,
      last_seen_at: prof.last_seen_at,
      message: 'This account is already logged in on another device. Please logout there first.',
    };
  }

  const effectiveStatus = computeEffectiveStatus(prof, nowMs);
  const token = makeUuid();
  const nowIso = new Date(nowMs).toISOString();

  prof.active_device_id = deviceId;
  prof.active_device_info = (deviceInfo || 'Unknown Device').trim().slice(0, 160);
  prof.active_session_token = token;
  prof.last_login_at = nowIso;
  prof.last_seen_at = nowIso;
  prof.license_status = effectiveStatus;
  prof.updated_at = nowIso;
  saveSandboxState(s);

  const remainingSeconds =
    prof.is_lifetime || prof.role === 'admin'
      ? 3153600000
      : Math.max(0, Math.floor((Date.parse(prof.license_expires_at) - nowMs) / 1000));

  return {
    allowed: true,
    code: 'OK',
    session_token: token,
    server_now: nowIso,
    remaining_seconds: remainingSeconds,
    profile: {
      id: prof.id,
      username: prof.username,
      full_name: prof.full_name,
      business_name: prof.business_name,
      phone: prof.phone,
      role: prof.role,
      license_status: prof.license_status,
      is_lifetime: prof.is_lifetime,
      trial_started_at: prof.trial_started_at,
      license_expires_at: prof.license_expires_at,
      active_device_id: prof.active_device_id,
      active_device_info: prof.active_device_info,
    },
  };
}

export function sandboxReleaseDeviceSession(deviceId: string): { released: boolean } {
  const s = loadSandboxState();
  const prof = s.profiles.find((p) => p.id === s.currentUserId);
  let released = false;
  if (prof && (prof.active_device_id === deviceId || prof.active_device_id === null)) {
    prof.active_device_id = null;
    prof.active_device_info = null;
    prof.active_session_token = null;
    prof.updated_at = new Date().toISOString();
    released = true;
  }
  s.currentUserId = null;
  saveSandboxState(s);
  return { released };
}

export function sandboxVerifySessionAndLicense(
  deviceId: string,
  sessionToken: string | null,
  nowMs = Date.now(),
): VerifySessionResponse {
  const s = loadSandboxState();
  if (!s.currentUserId) return { valid_session: false, code: 'NOT_AUTHENTICATED' };

  const prof = s.profiles.find((p) => p.id === s.currentUserId);
  if (!prof) return { valid_session: false, code: 'PROFILE_NOT_FOUND' };

  if (prof.license_status === 'suspended') {
    return {
      valid_session: false,
      code: 'ACCOUNT_SUSPENDED',
      reason: prof.suspended_reason || '',
    };
  }

  if (
    prof.role !== 'admin' &&
    (prof.active_device_id !== deviceId || (sessionToken && prof.active_session_token !== sessionToken))
  ) {
    return {
      valid_session: false,
      code: 'FORCE_LOGGED_OUT',
      message: 'Session ended or device lock was reset by Admin.',
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const effectiveStatus = computeEffectiveStatus(prof, nowMs);
  prof.license_status = effectiveStatus;
  prof.last_seen_at = nowIso;
  saveSandboxState(s);

  const remainingSecs =
    prof.is_lifetime || prof.role === 'admin'
      ? 3153600000
      : Math.max(0, Math.floor((Date.parse(prof.license_expires_at) - nowMs) / 1000));

  const userReqs = s.paymentRequests
    .filter((r) => r.user_id === prof.id)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const pending = userReqs.find((r) => r.status === 'pending');
  const rejected = userReqs
    .filter((r) => r.status === 'rejected')
    .sort((a, b) => Date.parse(b.reviewed_at || b.created_at) - Date.parse(a.reviewed_at || a.created_at))[0];

  return {
    valid_session: true,
    server_now: nowIso,
    role: prof.role,
    username: prof.username,
    full_name: prof.full_name,
    business_name: prof.business_name,
    phone: prof.phone,
    license_status: effectiveStatus,
    is_lifetime: prof.is_lifetime,
    license_expires_at: prof.license_expires_at,
    remaining_seconds: remainingSecs,
    has_valid_license:
      prof.role === 'admin' ||
      ((effectiveStatus === 'trial' || effectiveStatus === 'active') && (prof.is_lifetime || remainingSecs > 0)),
    pending_payment: pending
      ? {
          id: pending.id,
          plan_name: pending.plan_name_snapshot,
          amount: pending.amount,
          currency: pending.currency,
          sender_account_name: pending.sender_account_name,
          transaction_ref: pending.transaction_ref,
          slip_image_path: pending.slip_image_path,
          created_at: pending.created_at,
        }
      : null,
    latest_rejected_payment: rejected
      ? {
          id: rejected.id,
          plan_name: rejected.plan_name_snapshot,
          reject_reason: rejected.reject_reason,
          reviewed_at: rejected.reviewed_at,
        }
      : null,
  };
}

export function sandboxSubmitPaymentRequest(input: SubmitPaymentInput, nowMs = Date.now()): { success: true; request_id: string; status: 'pending' } {
  const s = loadSandboxState();
  if (!s.currentUserId) throw new Error('Authentication required');

  const pendingCount = s.paymentRequests.filter(
    (r) => r.user_id === s.currentUserId && r.status === 'pending',
  ).length;
  if (pendingCount >= 2) {
    throw new Error('You already have pending payment requests awaiting Admin approval.');
  }

  const plan = s.plans.find((p) => p.id === input.planId && p.is_active);
  if (!plan) throw new Error('Selected subscription plan is not available.');

  const amount = input.currency === 'THB' ? plan.price_thb : plan.price_mmk;
  const nowIso = new Date(nowMs).toISOString();
  const req: PaymentRequest = {
    id: makeUuid(),
    user_id: s.currentUserId,
    plan_id: plan.id,
    payment_account_id: input.paymentAccountId,
    plan_name_snapshot: plan.name,
    duration_days: plan.duration_days,
    is_lifetime: plan.is_lifetime,
    amount,
    currency: input.currency,
    sender_account_name: input.senderAccountName.trim(),
    sender_phone: (input.senderPhone || '').trim(),
    transaction_ref: input.transactionRef.trim(),
    slip_image_path: input.slipImagePath.trim(),
    user_note: (input.userNote || '').trim(),
    status: 'pending',
    reviewed_by: null,
    reviewed_at: null,
    reject_reason: '',
    created_at: nowIso,
    updated_at: nowIso,
  };

  s.paymentRequests.unshift(req);
  saveSandboxState(s);
  emitRealtime('payment_requests', req);

  return { success: true, request_id: req.id, status: 'pending' };
}

export function sandboxAdminGetDashboardStats(nowMs = Date.now()): AdminDashboardStats {
  const s = loadSandboxState();
  requireAdmin(s);

  const users = s.profiles.filter((p) => p.role === 'user');
  const totalUsers = users.length;
  const approvedReqs = s.paymentRequests.filter((r) => r.status === 'approved');
  const everPaid = new Set(approvedReqs.map((r) => r.user_id)).size;

  const nowDate = new Date(nowMs);
  const isThisMonth = (iso: string | null) => {
    if (!iso) return false;
    const d = new Date(iso);
    return d.getUTCFullYear() === nowDate.getUTCFullYear() && d.getUTCMonth() === nowDate.getUTCMonth();
  };

  const trialUsers = users.filter(
    (p) => p.license_status === 'trial' && Date.parse(p.license_expires_at) > nowMs,
  ).length;
  const activatedUsers = users.filter(
    (p) => p.license_status === 'active' && (p.is_lifetime || Date.parse(p.license_expires_at) > nowMs),
  ).length;
  const expiredUsers = users.filter(
    (p) =>
      !p.is_lifetime &&
      (p.license_status === 'expired' ||
        ((p.license_status === 'trial' || p.license_status === 'active') &&
          Date.parse(p.license_expires_at) <= nowMs)),
  ).length;
  const suspendedUsers = users.filter((p) => p.license_status === 'suspended').length;
  const expiringSoon3d = users.filter((p) => {
    if (p.is_lifetime) return false;
    if (p.license_status !== 'trial' && p.license_status !== 'active') return false;
    const exp = Date.parse(p.license_expires_at);
    return exp > nowMs && exp <= nowMs + 3 * 86400_000;
  }).length;

  return {
    server_now: new Date(nowMs).toISOString(),
    total_users: totalUsers,
    trial_users: trialUsers,
    activated_users: activatedUsers,
    expired_users: expiredUsers,
    suspended_users: suspendedUsers,
    expiring_soon_3d: expiringSoon3d,
    pending_payments: s.paymentRequests.filter((r) => r.status === 'pending').length,
    conversion_rate_pct: totalUsers > 0 ? Math.round((everPaid / totalUsers) * 1000) / 10 : 0,
    revenue_month_mmk: approvedReqs
      .filter((r) => r.currency === 'MMK' && isThisMonth(r.reviewed_at))
      .reduce((acc, r) => acc + r.amount, 0),
    revenue_month_thb: approvedReqs
      .filter((r) => r.currency === 'THB' && isThisMonth(r.reviewed_at))
      .reduce((acc, r) => acc + r.amount, 0),
    revenue_total_mmk: approvedReqs
      .filter((r) => r.currency === 'MMK')
      .reduce((acc, r) => acc + r.amount, 0),
    revenue_total_thb: approvedReqs
      .filter((r) => r.currency === 'THB')
      .reduce((acc, r) => acc + r.amount, 0),
  };
}

export function sandboxAdminGetPaymentQueue(status: PaymentRequestStatus | 'all' = 'pending'): AdminPaymentQueueItem[] {
  const s = loadSandboxState();
  requireAdmin(s);

  const filtered = s.paymentRequests.filter((r) => status === 'all' || r.status === status);
  filtered.sort((a, b) =>
    status === 'pending'
      ? Date.parse(a.created_at) - Date.parse(b.created_at)
      : Date.parse(b.created_at) - Date.parse(a.created_at),
  );

  return filtered.map((pr) => {
    const prof = s.profiles.find((p) => p.id === pr.user_id);
    const refNorm = pr.transaction_ref.trim().toLowerCase();
    const dupCount = s.paymentRequests.filter(
      (other) =>
        other.id !== pr.id &&
        (other.status === 'pending' || other.status === 'approved') &&
        other.transaction_ref.trim().toLowerCase() === refNorm,
    ).length;

    return {
      request_id: pr.id,
      user_id: pr.user_id,
      username: prof?.username || 'unknown',
      full_name: prof?.full_name || '',
      business_name: prof?.business_name || '',
      phone: prof?.phone || '',
      user_license_status: prof?.license_status || 'expired',
      user_license_expires_at: prof?.license_expires_at || pr.created_at,
      plan_name: pr.plan_name_snapshot,
      duration_days: pr.duration_days,
      is_lifetime: pr.is_lifetime,
      amount: pr.amount,
      currency: pr.currency,
      sender_account_name: pr.sender_account_name,
      sender_phone: pr.sender_phone,
      transaction_ref: pr.transaction_ref,
      slip_image_path: pr.slip_image_path,
      user_note: pr.user_note,
      status: pr.status,
      reject_reason: pr.reject_reason,
      created_at: pr.created_at,
      reviewed_at: pr.reviewed_at,
      duplicate_ref_count: dupCount,
    };
  });
}

export function sandboxAdminApprovePayment(
  requestId: string,
  overrideDays: number | null = null,
  adminNote = '',
  nowMs = Date.now(),
): { success: true; user_id: string; new_expires_at: string } {
  const s = loadSandboxState();
  const admin = requireAdmin(s);
  const req = s.paymentRequests.find((r) => r.id === requestId);
  if (!req) throw new Error('Payment request not found');
  if (req.status !== 'pending') throw new Error(`Already processed (${req.status})`);

  const prof = s.profiles.find((p) => p.id === req.user_id);
  if (!prof) throw new Error('User not found');

  const grantDays = overrideDays && overrideDays > 0 ? overrideDays : req.duration_days;
  const nowIso = new Date(nowMs).toISOString();
  const baseMs = Math.max(Date.parse(prof.license_expires_at) || nowMs, nowMs);
  const newExpiry = req.is_lifetime
    ? new Date(nowMs + 36500 * 86400_000).toISOString()
    : new Date(baseMs + grantDays * 86400_000).toISOString();

  req.status = 'approved';
  req.reviewed_by = admin.id;
  req.reviewed_at = nowIso;
  req.updated_at = nowIso;

  prof.license_status = 'active';
  prof.license_expires_at = newExpiry;
  prof.is_lifetime = prof.is_lifetime || req.is_lifetime;
  if (adminNote.trim()) prof.admin_notes = adminNote.trim();
  prof.updated_at = nowIso;

  s.auditLogs.unshift({
    id: makeUuid(),
    admin_id: admin.id,
    target_user_id: prof.id,
    action: 'APPROVE_PAYMENT',
    details: {
      request_id: requestId,
      plan_name: req.plan_name_snapshot,
      granted_days: grantDays,
      is_lifetime: req.is_lifetime,
      amount: req.amount,
      currency: req.currency,
      transaction_ref: req.transaction_ref,
      new_expires_at: newExpiry,
      note: adminNote,
    },
    created_at: nowIso,
    admin_username: admin.username,
    target_username: prof.username,
  });

  saveSandboxState(s);
  emitRealtime('payment_requests', req);
  emitRealtime('profiles', prof);

  return { success: true, user_id: prof.id, new_expires_at: newExpiry };
}

export function sandboxAdminRejectPayment(
  requestId: string,
  rejectReason: string,
  nowMs = Date.now(),
): { success: true; status: 'rejected' } {
  const s = loadSandboxState();
  const admin = requireAdmin(s);
  const req = s.paymentRequests.find((r) => r.id === requestId);
  if (!req) throw new Error('Payment request not found');
  if (req.status !== 'pending') throw new Error(`Already processed (${req.status})`);

  const nowIso = new Date(nowMs).toISOString();
  const reason = rejectReason.trim() || 'Invalid or unreadable payment slip';
  req.status = 'rejected';
  req.reviewed_by = admin.id;
  req.reviewed_at = nowIso;
  req.reject_reason = reason;
  req.updated_at = nowIso;

  const target = s.profiles.find((p) => p.id === req.user_id);
  s.auditLogs.unshift({
    id: makeUuid(),
    admin_id: admin.id,
    target_user_id: req.user_id,
    action: 'REJECT_PAYMENT',
    details: { request_id: requestId, transaction_ref: req.transaction_ref, reject_reason: reason },
    created_at: nowIso,
    admin_username: admin.username,
    target_username: target?.username,
  });

  saveSandboxState(s);
  emitRealtime('payment_requests', req);
  return { success: true, status: 'rejected' };
}

export function sandboxAdminExtendLicense(
  targetUserId: string,
  days: number,
  newStatus: LicenseStatus | null = null,
  reason = '',
  nowMs = Date.now(),
): { success: true; new_expires_at: string } {
  const s = loadSandboxState();
  const admin = requireAdmin(s);
  if (!days || days === 0) throw new Error('Days must be non-zero');
  const prof = s.profiles.find((p) => p.id === targetUserId);
  if (!prof) throw new Error('User not found');

  const targetStatus: LicenseStatus =
    newStatus || (prof.license_status === 'expired' ? 'trial' : prof.license_status);
  if (targetStatus !== 'trial' && targetStatus !== 'active') {
    throw new Error('Invalid target license status');
  }

  const currentExp = Date.parse(prof.license_expires_at) || nowMs;
  const newExpMs = days > 0 ? Math.max(currentExp, nowMs) + days * 86400_000 : currentExp + days * 86400_000;
  const newExpIso = new Date(newExpMs).toISOString();
  const nowIso = new Date(nowMs).toISOString();

  prof.license_status = newExpMs <= nowMs ? 'expired' : targetStatus;
  prof.license_expires_at = newExpIso;
  prof.updated_at = nowIso;

  s.auditLogs.unshift({
    id: makeUuid(),
    admin_id: admin.id,
    target_user_id: targetUserId,
    action: targetStatus === 'active' ? 'ADMIN_EXTEND_ACTIVE' : 'EXTEND_TRIAL',
    details: { days_added: days, new_status: targetStatus, new_expires_at: newExpIso, reason },
    created_at: nowIso,
    admin_username: admin.username,
    target_username: prof.username,
  });

  saveSandboxState(s);
  emitRealtime('profiles', prof);
  return { success: true, new_expires_at: newExpIso };
}

export function sandboxAdminManualActivate(
  targetUserId: string,
  planId: string,
  amount: number,
  currency: PaymentCurrency = 'MMK',
  note = 'Direct cash/chat sale',
  nowMs = Date.now(),
): { success: true; new_expires_at: string } {
  const s = loadSandboxState();
  const admin = requireAdmin(s);
  const plan = s.plans.find((p) => p.id === planId);
  if (!plan) throw new Error('Plan not found');
  const prof = s.profiles.find((p) => p.id === targetUserId);
  if (!prof) throw new Error('User not found');

  const nowIso = new Date(nowMs).toISOString();
  const baseMs = Math.max(Date.parse(prof.license_expires_at) || nowMs, nowMs);
  const newExpIso = plan.is_lifetime
    ? new Date(nowMs + 36500 * 86400_000).toISOString()
    : new Date(baseMs + plan.duration_days * 86400_000).toISOString();

  const stamp = nowIso.replace(/[-:T]/g, '').slice(0, 14);
  s.paymentRequests.unshift({
    id: makeUuid(),
    user_id: targetUserId,
    plan_id: plan.id,
    payment_account_id: null,
    plan_name_snapshot: plan.name,
    duration_days: plan.duration_days,
    is_lifetime: plan.is_lifetime,
    amount: Number(amount || 0),
    currency,
    sender_account_name: prof.full_name,
    sender_phone: prof.phone,
    transaction_ref: `MANUAL-${stamp}`,
    slip_image_path: '',
    user_note: note,
    status: 'approved',
    reviewed_by: admin.id,
    reviewed_at: nowIso,
    reject_reason: '',
    created_at: nowIso,
    updated_at: nowIso,
  });

  prof.license_status = 'active';
  prof.license_expires_at = newExpIso;
  prof.is_lifetime = prof.is_lifetime || plan.is_lifetime;
  prof.updated_at = nowIso;

  s.auditLogs.unshift({
    id: makeUuid(),
    admin_id: admin.id,
    target_user_id: targetUserId,
    action: 'MANUAL_ACTIVATE',
    details: { plan_name: plan.name, amount, currency, new_expires_at: newExpIso, note },
    created_at: nowIso,
    admin_username: admin.username,
    target_username: prof.username,
  });

  saveSandboxState(s);
  emitRealtime('profiles', prof);
  return { success: true, new_expires_at: newExpIso };
}

export function sandboxAdminForceLogoutDevice(
  targetUserId: string,
  reason = 'Device reset requested by user',
  nowMs = Date.now(),
): { success: true; user_id: string } {
  const s = loadSandboxState();
  const admin = requireAdmin(s);
  const prof = s.profiles.find((p) => p.id === targetUserId);
  if (!prof) throw new Error('User not found');

  const oldDevice = prof.active_device_info || '';
  const nowIso = new Date(nowMs).toISOString();
  prof.active_device_id = null;
  prof.active_device_info = null;
  prof.active_session_token = null;
  prof.updated_at = nowIso;

  s.auditLogs.unshift({
    id: makeUuid(),
    admin_id: admin.id,
    target_user_id: targetUserId,
    action: 'FORCE_LOGOUT_DEVICE',
    details: { cleared_device_info: oldDevice, reason },
    created_at: nowIso,
    admin_username: admin.username,
    target_username: prof.username,
  });

  saveSandboxState(s);
  emitRealtime('profiles', prof);
  return { success: true, user_id: targetUserId };
}

export function sandboxAdminSetUserSuspension(
  targetUserId: string,
  suspend: boolean,
  reason = '',
  nowMs = Date.now(),
): { success: true; new_status: LicenseStatus } {
  const s = loadSandboxState();
  const admin = requireAdmin(s);
  const prof = s.profiles.find((p) => p.id === targetUserId);
  if (!prof) throw new Error('User not found');
  if (prof.role === 'admin') throw new Error('Cannot suspend an admin account');

  const nowIso = new Date(nowMs).toISOString();
  let newStatus: LicenseStatus;
  if (suspend) {
    prof.license_status = 'suspended';
    prof.suspended_reason = reason.trim();
    prof.active_device_id = null;
    prof.active_device_info = null;
    prof.active_session_token = null;
    newStatus = 'suspended';
  } else {
    newStatus = prof.is_lifetime || Date.parse(prof.license_expires_at) > nowMs ? 'active' : 'expired';
    prof.license_status = newStatus;
    prof.suspended_reason = '';
  }
  prof.updated_at = nowIso;

  s.auditLogs.unshift({
    id: makeUuid(),
    admin_id: admin.id,
    target_user_id: targetUserId,
    action: suspend ? 'SUSPEND_USER' : 'UNSUSPEND_USER',
    details: { reason, new_status: newStatus },
    created_at: nowIso,
    admin_username: admin.username,
    target_username: prof.username,
  });

  saveSandboxState(s);
  emitRealtime('profiles', prof);
  return { success: true, new_status: newStatus };
}

export function sandboxFetchUserPaymentHistory(targetUserId?: string): PaymentRequest[] {
  const s = loadSandboxState();
  const uid = targetUserId || s.currentUserId;
  if (!uid) return [];
  // Non-admins can only read their own payment history
  if (targetUserId && targetUserId !== s.currentUserId) {
    requireAdmin(s);
  }
  return s.paymentRequests
    .filter((r) => r.user_id === uid)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

export function sandboxChangePassword(currentPassword: string, newPassword: string): { success: true } {
  const s = loadSandboxState();
  if (!s.currentUserId) throw new Error('Authentication required');
  const cred = s.credentials.find((c) => c.userId === s.currentUserId);
  if (!cred) throw new Error('Account credentials not found');
  if (cred.password !== currentPassword) {
    throw new Error('Incorrect current password');
  }
  if (newPassword.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }
  cred.password = newPassword;
  saveSandboxState(s);
  return { success: true };
}

export function sandboxAdminSetUserPassword(
  targetUserId: string,
  newPassword: string,
  forceLogout = true,
  nowMs = Date.now(),
): { success: true; user_id: string; force_logout: boolean } {
  const s = loadSandboxState();
  const admin = requireAdmin(s);
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }
  if (newPassword.length > 128) {
    throw new Error('Password is too long (max 128 characters)');
  }

  const prof = s.profiles.find((p) => p.id === targetUserId);
  if (!prof) throw new Error('User not found');
  if (prof.role === 'admin' && prof.id !== admin.id) {
    throw new Error('Cannot reset another admin account password');
  }

  const cred = s.credentials.find((c) => c.userId === targetUserId);
  if (cred) {
    cred.password = newPassword;
  } else {
    s.credentials.push({ userId: prof.id, email: prof.email, password: newPassword });
  }

  const nowIso = new Date(nowMs).toISOString();
  if (forceLogout) {
    prof.active_device_id = null;
    prof.active_device_info = null;
    prof.active_session_token = null;
  }
  prof.updated_at = nowIso;

  // Never log plaintext passwords in audit logs
  s.auditLogs.unshift({
    id: makeUuid(),
    admin_id: admin.id,
    target_user_id: targetUserId,
    action: 'ADMIN_SET_PASSWORD',
    details: { username: prof.username, force_logout: forceLogout },
    created_at: nowIso,
    admin_username: admin.username,
    target_username: prof.username,
  });

  saveSandboxState(s);
  if (forceLogout) {
    emitRealtime('profiles', prof);
  }
  return { success: true, user_id: targetUserId, force_logout: forceLogout };
}

export function sandboxAdminDeleteUser(
  targetUserId: string,
  reason = '',
  nowMs = Date.now(),
): { success: true; deleted_user_id: string; username: string } {
  const s = loadSandboxState();
  const admin = requireAdmin(s);

  const profIdx = s.profiles.findIndex((p) => p.id === targetUserId);
  if (profIdx < 0) throw new Error('User not found');
  const prof = s.profiles[profIdx];
  if (prof.role === 'admin' || prof.id === admin.id) {
    throw new Error('Cannot delete an admin account');
  }

  const nowIso = new Date(nowMs).toISOString();
  const cleanReason = reason.trim();

  s.auditLogs.unshift({
    id: makeUuid(),
    admin_id: admin.id,
    target_user_id: null,
    action: 'DELETE_USER',
    details: {
      deleted_user_id: prof.id,
      username: prof.username,
      full_name: prof.full_name,
      phone: prof.phone,
      reason: cleanReason,
    },
    created_at: nowIso,
    admin_username: admin.username,
    target_username: prof.username,
  });

  // Cascade delete profile, credentials, payment requests, and stored slip blobs
  s.profiles.splice(profIdx, 1);
  s.credentials = s.credentials.filter((c) => c.userId !== targetUserId);
  s.paymentRequests = s.paymentRequests.filter((r) => r.user_id !== targetUserId);
  const slipPrefix = `${targetUserId}/`;
  Object.keys(s.slipBlobs).forEach((key) => {
    if (key.startsWith(slipPrefix)) {
      delete s.slipBlobs[key];
    }
  });

  saveSandboxState(s);
  emitRealtime('profiles_delete', { id: prof.id, username: prof.username });
  return { success: true, deleted_user_id: prof.id, username: prof.username };
}
