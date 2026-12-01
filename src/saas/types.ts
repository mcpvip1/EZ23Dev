export type UserRole = 'user' | 'admin';
export type LicenseStatus = 'trial' | 'active' | 'expired' | 'suspended';
export type PaymentCurrency = 'MMK' | 'THB' | 'USD' | 'CNY';
export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';
export type AnnouncementLevel = 'info' | 'warning' | 'success' | 'danger';

export interface SupportContacts {
  phone: string;
  viber: string;
  telegram: string;
  messenger: string;
}

export interface TrialConfig {
  default_trial_days: number;
}

export interface SaasProfile {
  id: string;
  username: string;
  full_name: string;
  business_name: string;
  phone: string;
  email: string;
  role: UserRole;
  license_status: LicenseStatus;
  trial_started_at: string;
  license_expires_at: string;
  is_lifetime: boolean;
  suspended_reason: string;
  active_device_id: string | null;
  active_device_info: string | null;
  active_session_token: string | null;
  last_login_at: string | null;
  last_seen_at: string | null;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  name_my: string;
  description: string;
  duration_days: number;
  price_mmk: number;
  price_thb: number;
  is_lifetime: boolean;
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface PaymentAccount {
  id: string;
  provider: string;
  account_name: string;
  account_number: string;
  currency: PaymentCurrency;
  qr_image_url: string;
  instructions: string;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface PaymentRequest {
  id: string;
  user_id: string;
  plan_id: string | null;
  payment_account_id: string | null;
  plan_name_snapshot: string;
  duration_days: number;
  is_lifetime: boolean;
  amount: number;
  currency: PaymentCurrency;
  sender_account_name: string;
  sender_phone: string;
  transaction_ref: string;
  slip_image_path: string;
  user_note: string;
  status: PaymentRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reject_reason: string;
  created_at: string;
  updated_at: string;
}

export interface AdminPaymentQueueItem {
  request_id: string;
  user_id: string;
  username: string;
  full_name: string;
  business_name: string;
  phone: string;
  user_license_status: LicenseStatus;
  user_license_expires_at: string;
  plan_name: string;
  duration_days: number;
  is_lifetime: boolean;
  amount: number;
  currency: PaymentCurrency;
  sender_account_name: string;
  sender_phone: string;
  transaction_ref: string;
  slip_image_path: string;
  user_note: string;
  status: PaymentRequestStatus;
  reject_reason: string;
  created_at: string;
  reviewed_at: string | null;
  duplicate_ref_count: number;
}

export interface AdminAuditLog {
  id: string;
  admin_id: string | null;
  target_user_id: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
  admin_username?: string;
  target_username?: string;
}

export interface AppAnnouncement {
  id: string;
  title: string;
  message: string;
  level: AnnouncementLevel;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at?: string;
}

export interface PendingPaymentSummary {
  id: string;
  plan_name: string;
  amount: number;
  currency: PaymentCurrency;
  sender_account_name: string;
  transaction_ref: string;
  slip_image_path: string;
  created_at: string;
}

export interface RejectedPaymentSummary {
  id: string;
  plan_name: string;
  reject_reason: string;
  reviewed_at: string | null;
}

export interface ClaimSessionResponse {
  allowed: boolean;
  code: 'OK' | 'NOT_AUTHENTICATED' | 'INVALID_DEVICE_ID' | 'PROFILE_NOT_FOUND' | 'ACCOUNT_SUSPENDED' | 'DEVICE_LOCKED';
  session_token?: string;
  server_now?: string;
  remaining_seconds?: number;
  active_device_info?: string;
  last_login_at?: string | null;
  last_seen_at?: string | null;
  reason?: string;
  message?: string;
  profile?: {
    id: string;
    username: string;
    full_name: string;
    business_name: string;
    phone: string;
    role: UserRole;
    license_status: LicenseStatus;
    is_lifetime: boolean;
    trial_started_at: string;
    license_expires_at: string;
    active_device_id: string | null;
    active_device_info: string | null;
  };
}

export interface VerifySessionResponse {
  valid_session: boolean;
  code?: 'NOT_AUTHENTICATED' | 'PROFILE_NOT_FOUND' | 'ACCOUNT_SUSPENDED' | 'FORCE_LOGGED_OUT';
  reason?: string;
  message?: string;
  server_now?: string;
  role?: UserRole;
  username?: string;
  full_name?: string;
  business_name?: string;
  phone?: string;
  license_status?: LicenseStatus;
  is_lifetime?: boolean;
  license_expires_at?: string;
  remaining_seconds?: number;
  has_valid_license?: boolean;
  pending_payment?: PendingPaymentSummary | null;
  latest_rejected_payment?: RejectedPaymentSummary | null;
}

export interface AdminDashboardStats {
  server_now: string;
  total_users: number;
  trial_users: number;
  activated_users: number;
  expired_users: number;
  suspended_users: number;
  expiring_soon_3d: number;
  pending_payments: number;
  conversion_rate_pct: number;
  revenue_month_mmk: number;
  revenue_month_thb: number;
  revenue_total_mmk: number;
  revenue_total_thb: number;
}

export interface DeviceLockedInfo {
  active_device_info: string;
  last_login_at: string | null;
  last_seen_at: string | null;
  message?: string;
}

export interface RegistrationAvailability {
  username_available: boolean;
  phone_available: boolean;
}

export interface RegisterInput {
  username: string;
  phone: string;
  fullName: string;
  businessName?: string;
  password: string;
}

export interface SubmitPaymentInput {
  planId: string;
  paymentAccountId: string | null;
  currency: PaymentCurrency;
  senderAccountName: string;
  senderPhone: string;
  transactionRef: string;
  slipImagePath: string;
  userNote?: string;
}
