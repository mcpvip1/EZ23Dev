-- ============================================================================
-- REUSABLE COMMERCIAL SaaS AUTH, LICENSE & ADMIN KIT — SUPABASE SCHEMA (v3.1)
-- ============================================================================
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. UTILITY TRIGGER FUNCTION
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. CORE TABLES
-- ----------------------------------------------------------------------------

-- 2.1 Global System Settings (Configurable Trial Days, Admin Contact Links)
CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_system_settings_updated_at ON public.system_settings;
CREATE TRIGGER trg_system_settings_updated_at
  BEFORE UPDATE ON public.system_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.2 User Profiles, License State & Strict Single-Device Lock
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  business_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email text NOT NULL,
  role text NOT NULL DEFAULT 'user'
    CHECK (role IN ('user', 'admin')),

  -- Server-Side License Truth
  license_status text NOT NULL DEFAULT 'trial'
    CHECK (license_status IN ('trial', 'active', 'expired', 'suspended')),
  trial_started_at timestamptz NOT NULL DEFAULT now(),
  license_expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  is_lifetime boolean NOT NULL DEFAULT false,
  suspended_reason text DEFAULT '',

  -- Strict Single-Device Lock
  active_device_id text,
  active_device_info text,
  active_session_token uuid,
  last_login_at timestamptz,
  last_seen_at timestamptz,

  -- Private Admin CRM Notes
  admin_notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower
  ON public.profiles (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_phone_nonempty
  ON public.profiles (lower(trim(phone)))
  WHERE trim(phone) <> '';
CREATE INDEX IF NOT EXISTS idx_profiles_license_status
  ON public.profiles (license_status);
CREATE INDEX IF NOT EXISTS idx_profiles_license_expires_at
  ON public.profiles (license_expires_at);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.3 Subscription Plans (Admin No-Code Pricing Manager)
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  name_my text NOT NULL DEFAULT '',
  description text DEFAULT '',
  duration_days integer NOT NULL CHECK (duration_days > 0),
  price_mmk numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_mmk >= 0),
  price_thb numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_thb >= 0),
  is_lifetime boolean NOT NULL DEFAULT false,
  is_popular boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_plans_updated_at ON public.subscription_plans;
CREATE TRIGGER trg_plans_updated_at
  BEFORE UPDATE ON public.subscription_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.4 Payment Receiving Accounts (KBZPay, WavePay, PromptPay, Bank QR)
CREATE TABLE IF NOT EXISTS public.payment_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  account_name text NOT NULL,
  account_number text NOT NULL,
  currency text NOT NULL DEFAULT 'MMK'
    CHECK (currency IN ('MMK', 'THB', 'USD', 'CNY')),
  qr_image_url text DEFAULT '',
  instructions text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_payment_accounts_updated_at ON public.payment_accounts;
CREATE TRIGGER trg_payment_accounts_updated_at
  BEFORE UPDATE ON public.payment_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.5 Payment Slip Requests (Pending -> Approved / Rejected)
CREATE TABLE IF NOT EXISTS public.payment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  payment_account_id uuid REFERENCES public.payment_accounts(id) ON DELETE SET NULL,

  plan_name_snapshot text NOT NULL,
  duration_days integer NOT NULL CHECK (duration_days > 0),
  is_lifetime boolean NOT NULL DEFAULT false,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'MMK'
    CHECK (currency IN ('MMK', 'THB', 'USD', 'CNY')),

  sender_account_name text NOT NULL,
  sender_phone text DEFAULT '',
  transaction_ref text NOT NULL,
  slip_image_path text DEFAULT '',
  user_note text DEFAULT '',

  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  reject_reason text DEFAULT '',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_requests_user_id
  ON public.payment_requests (user_id);
CREATE INDEX IF NOT EXISTS idx_payment_requests_status
  ON public.payment_requests (status);
CREATE INDEX IF NOT EXISTS idx_payment_requests_tx_ref_lower
  ON public.payment_requests (lower(trim(transaction_ref)));
CREATE INDEX IF NOT EXISTS idx_payment_requests_created_at
  ON public.payment_requests (created_at DESC);

DROP TRIGGER IF EXISTS trg_payment_requests_updated_at ON public.payment_requests;
CREATE TRIGGER trg_payment_requests_updated_at
  BEFORE UPDATE ON public.payment_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.6 Immutable Admin Audit Logs
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target_user
  ON public.admin_audit_logs (target_user_id);

-- 2.7 Global Announcements Banner
CREATE TABLE IF NOT EXISTS public.app_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  message text NOT NULL,
  level text NOT NULL DEFAULT 'info'
    CHECK (level IN ('info', 'warning', 'success', 'danger')),
  is_active boolean NOT NULL DEFAULT true,
  starts_at timestamptz DEFAULT now(),
  ends_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_announcements_updated_at ON public.app_announcements;
CREATE TRIGGER trg_announcements_updated_at
  BEFORE UPDATE ON public.app_announcements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. SECURITY HELPERS & TRIGGERS
-- ----------------------------------------------------------------------------

-- 3.1 Admin Check (SECURITY DEFINER avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- 3.2 Reusable Valid License Guard (Attach to ANY App's Write RLS Policies!)
CREATE OR REPLACE FUNCTION public.has_valid_license()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND (
        role = 'admin'
        OR (
          license_status IN ('trial', 'active')
          AND (is_lifetime = true OR license_expires_at > now())
        )
      )
  );
$$;

-- 3.3 Auto-Provision Profile + Configurable Trial Days (Default 7 Days) on Signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username text;
  v_full_name text;
  v_business_name text;
  v_phone text;
  v_trial_days integer := 7;
BEGIN
  SELECT COALESCE((value ->> 'default_trial_days')::integer, 7)
  INTO v_trial_days
  FROM public.system_settings
  WHERE key = 'trial_config';

  IF v_trial_days IS NULL OR v_trial_days < 0 THEN
    v_trial_days := 7;
  END IF;

  v_username := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'username'), ''),
    split_part(COALESCE(NEW.email, NEW.id::text), '@', 1)
  );
  v_full_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), v_username);
  v_business_name := COALESCE(trim(NEW.raw_user_meta_data ->> 'business_name'), '');
  v_phone := COALESCE(trim(NEW.raw_user_meta_data ->> 'phone'), '');

  INSERT INTO public.profiles (
    id, username, full_name, business_name, phone, email,
    role, license_status, trial_started_at, license_expires_at, is_lifetime
  )
  VALUES (
    NEW.id, v_username, v_full_name, v_business_name, v_phone, COALESCE(NEW.email, ''),
    'user', 'trial', now(), now() + make_interval(days => v_trial_days), false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3.4 Block Regular Users from Tampering with Protected Profile Columns
CREATE OR REPLACE FUNCTION public.prevent_profile_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR public.is_admin()
     OR current_setting('app.bypass_profile_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.license_status IS DISTINCT FROM OLD.license_status
     OR NEW.license_expires_at IS DISTINCT FROM OLD.license_expires_at
     OR NEW.trial_started_at IS DISTINCT FROM OLD.trial_started_at
     OR NEW.is_lifetime IS DISTINCT FROM OLD.is_lifetime
     OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason
     OR NEW.active_device_id IS DISTINCT FROM OLD.active_device_id
     OR NEW.active_device_info IS DISTINCT FROM OLD.active_device_info
     OR NEW.active_session_token IS DISTINCT FROM OLD.active_session_token
     OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes THEN
    RAISE EXCEPTION 'Unauthorized modification of protected account or license fields';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_self_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_self_escalation();

-- ----------------------------------------------------------------------------
-- 4. USER AUTH, SINGLE-DEVICE LOCK & PAYMENT RPCs
-- ----------------------------------------------------------------------------

-- 4.1 Check Username & Phone Availability Before Signup
CREATE OR REPLACE FUNCTION public.check_registration_available(
  p_username text,
  p_phone text
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'username_available', NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE lower(username) = lower(trim(COALESCE(p_username, '')))
    ),
    'phone_available', NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE trim(COALESCE(p_phone, '')) <> ''
        AND lower(trim(phone)) = lower(trim(p_phone))
    )
  );
$$;

-- 4.2 Resolve Username OR Phone to Synthetic Auth Email
CREATE OR REPLACE FUNCTION public.resolve_login_email(p_identifier text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := lower(trim(COALESCE(p_identifier, '')));
  v_email text;
BEGIN
  IF v_clean = '' THEN RETURN NULL; END IF;

  SELECT email INTO v_email
  FROM public.profiles
  WHERE lower(username) = v_clean
     OR lower(trim(phone)) = v_clean
     OR lower(email) = v_clean
  LIMIT 1;

  RETURN v_email;
END;
$$;

-- 4.3 Claim Strict Single-Device Session After Login
CREATE OR REPLACE FUNCTION public.claim_device_session(
  p_device_id text,
  p_device_info text DEFAULT 'Unknown Device'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_effective_status text;
  v_remaining_secs bigint;
  v_token uuid := gen_random_uuid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('allowed', false, 'code', 'NOT_AUTHENTICATED');
  END IF;

  IF p_device_id IS NULL OR length(trim(p_device_id)) < 8 THEN
    RETURN jsonb_build_object('allowed', false, 'code', 'INVALID_DEVICE_ID');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('allowed', false, 'code', 'PROFILE_NOT_FOUND');
  END IF;

  IF v_prof.license_status = 'suspended' THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'code', 'ACCOUNT_SUSPENDED',
      'reason', COALESCE(v_prof.suspended_reason, ''),
      'message', 'Your account has been suspended by Admin.'
    );
  END IF;

  -- STRICT SINGLE-DEVICE CHECK (1 Account = 1 Active Device)
  IF v_prof.role <> 'admin'
     AND v_prof.active_device_id IS NOT NULL
     AND v_prof.active_device_id <> p_device_id THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'code', 'DEVICE_LOCKED',
      'active_device_info', COALESCE(v_prof.active_device_info, 'Another Device'),
      'last_login_at', v_prof.last_login_at,
      'last_seen_at', v_prof.last_seen_at,
      'message', 'This account is already logged in on another device. Please logout there first.'
    );
  END IF;

  v_effective_status := v_prof.license_status;
  IF v_prof.role <> 'admin'
     AND v_prof.is_lifetime = false
     AND v_effective_status IN ('trial', 'active')
     AND v_prof.license_expires_at <= now() THEN
    v_effective_status := 'expired';
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'on', true);
  UPDATE public.profiles
  SET active_device_id = p_device_id,
      active_device_info = left(COALESCE(NULLIF(trim(p_device_info), ''), 'Unknown Device'), 160),
      active_session_token = v_token,
      last_login_at = now(),
      last_seen_at = now(),
      license_status = v_effective_status
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  v_remaining_secs := CASE
    WHEN v_prof.is_lifetime OR v_prof.role = 'admin' THEN 3153600000
    ELSE GREATEST(0, floor(extract(epoch FROM (v_prof.license_expires_at - now())))::bigint)
  END;

  RETURN jsonb_build_object(
    'allowed', true,
    'code', 'OK',
    'session_token', v_token,
    'server_now', now(),
    'remaining_seconds', v_remaining_secs,
    'profile', jsonb_build_object(
      'id', v_prof.id,
      'username', v_prof.username,
      'full_name', v_prof.full_name,
      'business_name', v_prof.business_name,
      'phone', v_prof.phone,
      'role', v_prof.role,
      'license_status', v_prof.license_status,
      'is_lifetime', v_prof.is_lifetime,
      'trial_started_at', v_prof.trial_started_at,
      'license_expires_at', v_prof.license_expires_at,
      'active_device_id', v_prof.active_device_id,
      'active_device_info', v_prof.active_device_info
    )
  );
END;
$$;

-- 4.4 Release Single-Device Lock on Explicit Logout
CREATE OR REPLACE FUNCTION public.release_device_session(p_device_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_updated integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('released', false, 'code', 'NOT_AUTHENTICATED');
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'on', true);
  UPDATE public.profiles
  SET active_device_id = NULL,
      active_device_info = NULL,
      active_session_token = NULL
  WHERE id = v_uid
    AND (active_device_id = p_device_id OR active_device_id IS NULL);

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN jsonb_build_object('released', v_updated > 0);
END;
$$;

-- 4.5 Verify Session Heartbeat & Server-Time License Status
CREATE OR REPLACE FUNCTION public.verify_session_and_license(
  p_device_id text,
  p_session_token uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_effective_status text;
  v_remaining_secs bigint;
  v_pending_req jsonb;
  v_latest_rejected jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('valid_session', false, 'code', 'NOT_AUTHENTICATED');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid_session', false, 'code', 'PROFILE_NOT_FOUND');
  END IF;

  IF v_prof.license_status = 'suspended' THEN
    RETURN jsonb_build_object(
      'valid_session', false,
      'code', 'ACCOUNT_SUSPENDED',
      'reason', COALESCE(v_prof.suspended_reason, '')
    );
  END IF;

  IF v_prof.role <> 'admin' AND (
     v_prof.active_device_id IS DISTINCT FROM p_device_id
     OR (p_session_token IS NOT NULL AND v_prof.active_session_token IS DISTINCT FROM p_session_token)
  ) THEN
    RETURN jsonb_build_object(
      'valid_session', false,
      'code', 'FORCE_LOGGED_OUT',
      'message', 'Session ended or device lock was reset by Admin.'
    );
  END IF;

  v_effective_status := v_prof.license_status;
  PERFORM set_config('app.bypass_profile_guard', 'on', true);
  IF v_prof.role <> 'admin'
     AND v_prof.is_lifetime = false
     AND v_effective_status IN ('trial', 'active')
     AND v_prof.license_expires_at <= now() THEN
    v_effective_status := 'expired';
    UPDATE public.profiles SET license_status = 'expired', last_seen_at = now() WHERE id = v_uid;
  ELSE
    UPDATE public.profiles SET last_seen_at = now() WHERE id = v_uid;
  END IF;

  v_remaining_secs := CASE
    WHEN v_prof.is_lifetime OR v_prof.role = 'admin' THEN 3153600000
    ELSE GREATEST(0, floor(extract(epoch FROM (v_prof.license_expires_at - now())))::bigint)
  END;

  SELECT jsonb_build_object(
    'id', pr.id, 'plan_name', pr.plan_name_snapshot, 'amount', pr.amount,
    'currency', pr.currency, 'sender_account_name', pr.sender_account_name,
    'transaction_ref', pr.transaction_ref, 'slip_image_path', pr.slip_image_path,
    'created_at', pr.created_at
  ) INTO v_pending_req
  FROM public.payment_requests pr
  WHERE pr.user_id = v_uid AND pr.status = 'pending'
  ORDER BY pr.created_at DESC LIMIT 1;

  SELECT jsonb_build_object(
    'id', pr.id, 'plan_name', pr.plan_name_snapshot,
    'reject_reason', pr.reject_reason, 'reviewed_at', pr.reviewed_at
  ) INTO v_latest_rejected
  FROM public.payment_requests pr
  WHERE pr.user_id = v_uid AND pr.status = 'rejected'
  ORDER BY pr.reviewed_at DESC NULLS LAST LIMIT 1;

  RETURN jsonb_build_object(
    'valid_session', true,
    'server_now', now(),
    'role', v_prof.role,
    'username', v_prof.username,
    'full_name', v_prof.full_name,
    'business_name', v_prof.business_name,
    'phone', v_prof.phone,
    'license_status', v_effective_status,
    'is_lifetime', v_prof.is_lifetime,
    'license_expires_at', v_prof.license_expires_at,
    'remaining_seconds', v_remaining_secs,
    'has_valid_license', (
      v_prof.role = 'admin'
      OR (v_effective_status IN ('trial', 'active') AND (v_prof.is_lifetime OR v_remaining_secs > 0))
    ),
    'pending_payment', v_pending_req,
    'latest_rejected_payment', v_latest_rejected
  );
END;
$$;

-- 4.6 User Submits Payment Slip Request
CREATE OR REPLACE FUNCTION public.submit_payment_request(
  p_plan_id uuid,
  p_payment_account_id uuid,
  p_currency text,
  p_sender_account_name text,
  p_sender_phone text,
  p_transaction_ref text,
  p_slip_image_path text,
  p_user_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan public.subscription_plans%ROWTYPE;
  v_amount numeric(12,2);
  v_existing_pending integer;
  v_req_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT count(*) INTO v_existing_pending
  FROM public.payment_requests
  WHERE user_id = v_uid AND status = 'pending';

  IF v_existing_pending >= 2 THEN
    RAISE EXCEPTION 'You already have pending payment requests awaiting Admin approval.';
  END IF;

  SELECT * INTO v_plan FROM public.subscription_plans WHERE id = p_plan_id AND is_active = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selected subscription plan is not available.'; END IF;

  v_amount := CASE WHEN upper(p_currency) = 'THB' THEN v_plan.price_thb ELSE v_plan.price_mmk END;

  INSERT INTO public.payment_requests (
    user_id, plan_id, payment_account_id,
    plan_name_snapshot, duration_days, is_lifetime, amount, currency,
    sender_account_name, sender_phone, transaction_ref, slip_image_path, user_note, status
  )
  VALUES (
    v_uid, v_plan.id, p_payment_account_id,
    v_plan.name, v_plan.duration_days, v_plan.is_lifetime, v_amount, upper(p_currency),
    trim(p_sender_account_name), trim(COALESCE(p_sender_phone, '')),
    trim(p_transaction_ref), trim(p_slip_image_path), trim(COALESCE(p_user_note, '')), 'pending'
  )
  RETURNING id INTO v_req_id;

  RETURN jsonb_build_object('success', true, 'request_id', v_req_id, 'status', 'pending');
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. ADMIN DASHBOARD RPCs (STRICTLY PROTECTED BY is_admin())
-- ----------------------------------------------------------------------------

-- 5.1 Admin Dashboard KPIs, Revenue & Conversion Rate
CREATE OR REPLACE FUNCTION public.admin_get_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_users bigint;
  v_ever_paid bigint;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;

  SELECT count(*) INTO v_total_users FROM public.profiles WHERE role = 'user';
  SELECT count(DISTINCT user_id) INTO v_ever_paid
  FROM public.payment_requests WHERE status = 'approved';

  RETURN jsonb_build_object(
    'server_now', now(),
    'total_users', v_total_users,
    'trial_users', (
      SELECT count(*) FROM public.profiles
      WHERE role = 'user' AND license_status = 'trial' AND license_expires_at > now()
    ),
    'activated_users', (
      SELECT count(*) FROM public.profiles
      WHERE role = 'user' AND license_status = 'active'
        AND (is_lifetime = true OR license_expires_at > now())
    ),
    'expired_users', (
      SELECT count(*) FROM public.profiles
      WHERE role = 'user' AND is_lifetime = false AND (
        license_status = 'expired'
        OR (license_status IN ('trial', 'active') AND license_expires_at <= now())
      )
    ),
    'suspended_users', (
      SELECT count(*) FROM public.profiles WHERE role = 'user' AND license_status = 'suspended'
    ),
    'expiring_soon_3d', (
      SELECT count(*) FROM public.profiles
      WHERE role = 'user' AND is_lifetime = false
        AND license_status IN ('trial', 'active')
        AND license_expires_at > now()
        AND license_expires_at <= now() + interval '3 days'
    ),
    'pending_payments', (SELECT count(*) FROM public.payment_requests WHERE status = 'pending'),
    'conversion_rate_pct', CASE
      WHEN v_total_users > 0 THEN round((v_ever_paid::numeric / v_total_users::numeric) * 100, 1)
      ELSE 0
    END,
    'revenue_month_mmk', COALESCE((
      SELECT sum(amount) FROM public.payment_requests
      WHERE status = 'approved' AND currency = 'MMK'
        AND date_trunc('month', reviewed_at) = date_trunc('month', now())
    ), 0),
    'revenue_month_thb', COALESCE((
      SELECT sum(amount) FROM public.payment_requests
      WHERE status = 'approved' AND currency = 'THB'
        AND date_trunc('month', reviewed_at) = date_trunc('month', now())
    ), 0),
    'revenue_total_mmk', COALESCE((
      SELECT sum(amount) FROM public.payment_requests WHERE status = 'approved' AND currency = 'MMK'
    ), 0),
    'revenue_total_thb', COALESCE((
      SELECT sum(amount) FROM public.payment_requests WHERE status = 'approved' AND currency = 'THB'
    ), 0)
  );
END;
$$;

-- 5.2 Admin Payment Queue with Automatic Duplicate Ref Detection
CREATE OR REPLACE FUNCTION public.admin_get_payment_queue(p_status text DEFAULT 'pending')
RETURNS TABLE (
  request_id uuid, user_id uuid, username text, full_name text, business_name text, phone text,
  user_license_status text, user_license_expires_at timestamptz,
  plan_name text, duration_days integer, is_lifetime boolean, amount numeric, currency text,
  sender_account_name text, sender_phone text, transaction_ref text, slip_image_path text,
  user_note text, status text, reject_reason text, created_at timestamptz, reviewed_at timestamptz,
  duplicate_ref_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;

  RETURN QUERY
  SELECT
    pr.id, pr.user_id, p.username, p.full_name, p.business_name, p.phone,
    p.license_status, p.license_expires_at,
    pr.plan_name_snapshot, pr.duration_days, pr.is_lifetime, pr.amount, pr.currency,
    pr.sender_account_name, pr.sender_phone, pr.transaction_ref, pr.slip_image_path,
    pr.user_note, pr.status, pr.reject_reason, pr.created_at, pr.reviewed_at,
    (
      SELECT count(*) FROM public.payment_requests pr2
      WHERE lower(trim(pr2.transaction_ref)) = lower(trim(pr.transaction_ref))
        AND pr2.id <> pr.id AND pr2.status IN ('pending', 'approved')
    ) AS duplicate_ref_count
  FROM public.payment_requests pr
  JOIN public.profiles p ON p.id = pr.user_id
  WHERE (p_status = 'all' OR pr.status = p_status)
  ORDER BY CASE WHEN p_status = 'pending' THEN pr.created_at END ASC,
           pr.created_at DESC;
END;
$$;

-- 5.3 Admin Approve Payment Slip (Stacks Remaining Days + Optional Override Days)
CREATE OR REPLACE FUNCTION public.admin_approve_payment(
  p_request_id uuid,
  p_override_days integer DEFAULT NULL,
  p_admin_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_req public.payment_requests%ROWTYPE;
  v_prof public.profiles%ROWTYPE;
  v_grant_days integer;
  v_new_expiry timestamptz;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;

  SELECT * INTO v_req FROM public.payment_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment request not found'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'Already processed (%)', v_req.status; END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_req.user_id FOR UPDATE;

  v_grant_days := COALESCE(p_override_days, v_req.duration_days);
  IF v_req.is_lifetime THEN
    v_new_expiry := now() + interval '100 years';
  ELSE
    v_new_expiry := GREATEST(COALESCE(v_prof.license_expires_at, now()), now())
                    + make_interval(days => v_grant_days);
  END IF;

  UPDATE public.payment_requests
  SET status = 'approved', reviewed_by = v_admin_id, reviewed_at = now()
  WHERE id = p_request_id;

  UPDATE public.profiles
  SET license_status = 'active',
      license_expires_at = v_new_expiry,
      is_lifetime = (is_lifetime OR v_req.is_lifetime),
      admin_notes = CASE WHEN trim(COALESCE(p_admin_note, '')) <> '' THEN trim(p_admin_note) ELSE admin_notes END
  WHERE id = v_req.user_id;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, v_req.user_id, 'APPROVE_PAYMENT',
    jsonb_build_object(
      'request_id', p_request_id, 'plan_name', v_req.plan_name_snapshot,
      'granted_days', v_grant_days, 'is_lifetime', v_req.is_lifetime,
      'amount', v_req.amount, 'currency', v_req.currency,
      'transaction_ref', v_req.transaction_ref, 'new_expires_at', v_new_expiry,
      'note', COALESCE(p_admin_note, '')
    )
  );

  RETURN jsonb_build_object('success', true, 'user_id', v_req.user_id, 'new_expires_at', v_new_expiry);
END;
$$;

-- 5.4 Admin Reject Payment Slip
CREATE OR REPLACE FUNCTION public.admin_reject_payment(
  p_request_id uuid,
  p_reject_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_req public.payment_requests%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;

  SELECT * INTO v_req FROM public.payment_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment request not found'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'Already processed (%)', v_req.status; END IF;

  UPDATE public.payment_requests
  SET status = 'rejected',
      reviewed_by = v_admin_id,
      reviewed_at = now(),
      reject_reason = COALESCE(NULLIF(trim(p_reject_reason), ''), 'Invalid or unreadable payment slip')
  WHERE id = p_request_id;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, v_req.user_id, 'REJECT_PAYMENT',
    jsonb_build_object('request_id', p_request_id, 'transaction_ref', v_req.transaction_ref, 'reject_reason', p_reject_reason)
  );

  RETURN jsonb_build_object('success', true, 'status', 'rejected');
END;
$$;

-- 5.5 Admin Extend Trial or Adjust License Days
CREATE OR REPLACE FUNCTION public.admin_extend_license(
  p_target_user_id uuid,
  p_days integer,
  p_new_status text DEFAULT NULL,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_target_status text;
  v_new_expiry timestamptz;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;
  IF p_days IS NULL OR p_days = 0 THEN RAISE EXCEPTION 'Days must be non-zero'; END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;

  v_target_status := COALESCE(
    NULLIF(trim(p_new_status), ''),
    CASE WHEN v_prof.license_status = 'expired' THEN 'trial' ELSE v_prof.license_status END
  );
  IF v_target_status NOT IN ('trial', 'active') THEN
    RAISE EXCEPTION 'Invalid target license status';
  END IF;

  v_new_expiry := CASE
    WHEN p_days > 0 THEN GREATEST(COALESCE(v_prof.license_expires_at, now()), now()) + make_interval(days => p_days)
    ELSE COALESCE(v_prof.license_expires_at, now()) + make_interval(days => p_days)
  END;

  UPDATE public.profiles
  SET license_status = CASE WHEN v_new_expiry <= now() THEN 'expired' ELSE v_target_status END,
      license_expires_at = v_new_expiry
  WHERE id = p_target_user_id;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, p_target_user_id,
    CASE WHEN v_target_status = 'active' THEN 'ADMIN_EXTEND_ACTIVE' ELSE 'EXTEND_TRIAL' END,
    jsonb_build_object('days_added', p_days, 'new_status', v_target_status, 'new_expires_at', v_new_expiry, 'reason', p_reason)
  );

  RETURN jsonb_build_object('success', true, 'new_expires_at', v_new_expiry);
END;
$$;

-- 5.6 Admin Manual Direct Activation (Cash / Direct Chat Sales Logged to Revenue)
CREATE OR REPLACE FUNCTION public.admin_manual_activate(
  p_target_user_id uuid,
  p_plan_id uuid,
  p_amount numeric,
  p_currency text DEFAULT 'MMK',
  p_note text DEFAULT 'Direct cash/chat sale'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_plan public.subscription_plans%ROWTYPE;
  v_prof public.profiles%ROWTYPE;
  v_new_expiry timestamptz;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;

  SELECT * INTO v_plan FROM public.subscription_plans WHERE id = p_plan_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plan not found'; END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;

  v_new_expiry := CASE
    WHEN v_plan.is_lifetime THEN now() + interval '100 years'
    ELSE GREATEST(COALESCE(v_prof.license_expires_at, now()), now()) + make_interval(days => v_plan.duration_days)
  END;

  INSERT INTO public.payment_requests (
    user_id, plan_id, plan_name_snapshot, duration_days, is_lifetime,
    amount, currency, sender_account_name, sender_phone, transaction_ref,
    slip_image_path, user_note, status, reviewed_by, reviewed_at
  )
  VALUES (
    p_target_user_id, v_plan.id, v_plan.name, v_plan.duration_days, v_plan.is_lifetime,
    COALESCE(p_amount, 0), upper(p_currency), v_prof.full_name, v_prof.phone,
    'MANUAL-' || to_char(now(), 'YYYYMMDD-HH24MISS'),
    '', COALESCE(p_note, ''), 'approved', v_admin_id, now()
  );

  UPDATE public.profiles
  SET license_status = 'active',
      license_expires_at = v_new_expiry,
      is_lifetime = (is_lifetime OR v_plan.is_lifetime)
  WHERE id = p_target_user_id;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, p_target_user_id, 'MANUAL_ACTIVATE',
    jsonb_build_object('plan_name', v_plan.name, 'amount', p_amount, 'currency', upper(p_currency), 'new_expires_at', v_new_expiry, 'note', p_note)
  );

  RETURN jsonb_build_object('success', true, 'new_expires_at', v_new_expiry);
END;
$$;

-- 5.7 Admin Force Logout / Reset Lost Device Lock
CREATE OR REPLACE FUNCTION public.admin_force_logout_device(
  p_target_user_id uuid,
  p_reason text DEFAULT 'Device reset requested by user'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_old_device text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;

  SELECT active_device_info INTO v_old_device FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;

  UPDATE public.profiles
  SET active_device_id = NULL,
      active_device_info = NULL,
      active_session_token = NULL
  WHERE id = p_target_user_id;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, p_target_user_id, 'FORCE_LOGOUT_DEVICE',
    jsonb_build_object('cleared_device_info', COALESCE(v_old_device, ''), 'reason', COALESCE(p_reason, ''))
  );

  RETURN jsonb_build_object('success', true, 'user_id', p_target_user_id);
END;
$$;

-- 5.8 Admin Suspend / Unsuspend Account
CREATE OR REPLACE FUNCTION public.admin_set_user_suspension(
  p_target_user_id uuid,
  p_suspend boolean,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_restored text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin privileges required'; END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
  IF v_prof.role = 'admin' THEN RAISE EXCEPTION 'Cannot suspend an admin account'; END IF;

  IF p_suspend THEN
    UPDATE public.profiles
    SET license_status = 'suspended',
        suspended_reason = trim(COALESCE(p_reason, '')),
        active_device_id = NULL,
        active_device_info = NULL,
        active_session_token = NULL
    WHERE id = p_target_user_id;
    v_restored := 'suspended';
  ELSE
    v_restored := CASE WHEN v_prof.is_lifetime OR v_prof.license_expires_at > now() THEN 'active' ELSE 'expired' END;
    UPDATE public.profiles
    SET license_status = v_restored, suspended_reason = ''
    WHERE id = p_target_user_id;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, p_target_user_id,
    CASE WHEN p_suspend THEN 'SUSPEND_USER' ELSE 'UNSUSPEND_USER' END,
    jsonb_build_object('reason', p_reason, 'new_status', v_restored)
  );

  RETURN jsonb_build_object('success', true, 'new_status', v_restored);
END;
$$;

-- 5.9 Admin Manually Set / Reset a User's Password (Hashes via pgcrypto bcrypt)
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

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Auth account not found';
  END IF;

  IF COALESCE(p_force_logout, true) THEN
    PERFORM set_config('app.bypass_profile_guard', 'on', true);
    UPDATE public.profiles
    SET active_device_id = NULL,
        active_device_info = NULL,
        active_session_token = NULL
    WHERE id = p_target_user_id;

    BEGIN
      DELETE FROM auth.refresh_tokens WHERE user_id = p_target_user_id::text;
    EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
    END;

    BEGIN
      DELETE FROM auth.sessions WHERE user_id = p_target_user_id;
    EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
    END;
  END IF;

  -- Never record plaintext passwords in audit logs
  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, p_target_user_id, 'ADMIN_SET_PASSWORD',
    jsonb_build_object(
      'username', v_prof.username,
      'force_logout', COALESCE(p_force_logout, true)
    )
  );

  RETURN jsonb_build_object('success', true, 'user_id', p_target_user_id, 'force_logout', COALESCE(p_force_logout, true));
END;
$$;

-- 5.10 Admin Permanently Delete User Account (Cascades profile & payment requests)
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

  -- Record immutable audit log before deleting user (target_user_id sets NULL on cascade)
  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, details)
  VALUES (
    v_admin_id, p_target_user_id, 'DELETE_USER',
    jsonb_build_object(
      'deleted_user_id', v_prof.id,
      'username', v_prof.username,
      'full_name', v_prof.full_name,
      'phone', v_prof.phone,
      'reason', trim(COALESCE(p_reason, ''))
    )
  );

  DELETE FROM auth.users WHERE id = p_target_user_id;

  RETURN jsonb_build_object('success', true, 'deleted_user_id', v_prof.id, 'username', v_prof.username);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_announcements ENABLE ROW LEVEL SECURITY;

-- system_settings (Public read for support contacts & trial config; Admin write)
DROP POLICY IF EXISTS "sys_settings_read_all" ON public.system_settings;
CREATE POLICY "sys_settings_read_all" ON public.system_settings
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "sys_settings_admin_write" ON public.system_settings;
CREATE POLICY "sys_settings_admin_write" ON public.system_settings
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- profiles
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- subscription_plans
DROP POLICY IF EXISTS "plans_select_active_or_admin" ON public.subscription_plans;
CREATE POLICY "plans_select_active_or_admin" ON public.subscription_plans
  FOR SELECT TO authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "plans_admin_all" ON public.subscription_plans;
CREATE POLICY "plans_admin_all" ON public.subscription_plans
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- payment_accounts
DROP POLICY IF EXISTS "payment_accounts_select_active_or_admin" ON public.payment_accounts;
CREATE POLICY "payment_accounts_select_active_or_admin" ON public.payment_accounts
  FOR SELECT TO authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "payment_accounts_admin_all" ON public.payment_accounts;
CREATE POLICY "payment_accounts_admin_all" ON public.payment_accounts
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- payment_requests
DROP POLICY IF EXISTS "payment_requests_select_own_or_admin" ON public.payment_requests;
CREATE POLICY "payment_requests_select_own_or_admin" ON public.payment_requests
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "payment_requests_insert_own" ON public.payment_requests;
CREATE POLICY "payment_requests_insert_own" ON public.payment_requests
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = 'pending');
DROP POLICY IF EXISTS "payment_requests_admin_update" ON public.payment_requests;
CREATE POLICY "payment_requests_admin_update" ON public.payment_requests
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- admin_audit_logs
DROP POLICY IF EXISTS "audit_logs_admin_only" ON public.admin_audit_logs;
CREATE POLICY "audit_logs_admin_only" ON public.admin_audit_logs
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- app_announcements
DROP POLICY IF EXISTS "announcements_select_active_or_admin" ON public.app_announcements;
CREATE POLICY "announcements_select_active_or_admin" ON public.app_announcements
  FOR SELECT TO authenticated
  USING (
    (is_active = true AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at >= now()))
    OR public.is_admin()
  );
DROP POLICY IF EXISTS "announcements_admin_all" ON public.app_announcements;
CREATE POLICY "announcements_admin_all" ON public.app_announcements
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 7. SUPABASE STORAGE BUCKETS ('payment-slips' PRIVATE + 'payment-qr' PUBLIC)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('payment-slips', 'payment-slips', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('payment-qr',    'payment-qr',    true,  2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- payment-slips policies (user uploads to <uid>/*; own or admin can view)
DROP POLICY IF EXISTS "slips_upload_own_folder" ON storage.objects;
CREATE POLICY "slips_upload_own_folder" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'payment-slips' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "slips_select_own_or_admin" ON storage.objects;
CREATE POLICY "slips_select_own_or_admin" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'payment-slips' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin()));

DROP POLICY IF EXISTS "slips_admin_delete" ON storage.objects;
CREATE POLICY "slips_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'payment-slips' AND public.is_admin());

-- payment-qr policies (anyone can read QR; only admin can upload/update/delete)
DROP POLICY IF EXISTS "qr_public_read" ON storage.objects;
CREATE POLICY "qr_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'payment-qr');

DROP POLICY IF EXISTS "qr_admin_manage" ON storage.objects;
CREATE POLICY "qr_admin_manage" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'payment-qr' AND public.is_admin())
  WITH CHECK (bucket_id = 'payment-qr' AND public.is_admin());

-- ----------------------------------------------------------------------------
-- 8. REALTIME PUBLICATION & RPC GRANTS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_requests;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

GRANT EXECUTE ON FUNCTION public.check_registration_available(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_device_session(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_device_session(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_session_and_license(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_payment_request(uuid, uuid, text, text, text, text, text, text) TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_get_dashboard_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_payment_queue(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_approve_payment(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reject_payment(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_license(uuid, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_manual_activate(uuid, uuid, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_force_logout_device(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_suspension(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_password(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 9. SEED DEFAULT SETTINGS, PLANS & SAMPLE ACCOUNTS
-- ----------------------------------------------------------------------------
INSERT INTO public.system_settings (key, value)
VALUES
  ('trial_config', '{"default_trial_days": 7}'::jsonb),
  ('support_contacts', '{"phone": "09-XXXXXXXXX", "viber": "", "telegram": "", "messenger": ""}'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.subscription_plans (code, name, name_my, description, duration_days, price_mmk, price_thb, is_lifetime, is_popular, sort_order)
VALUES
  ('PRO_30D',   '1 Month Pro',  '၁ လစာ (၃၀ ရက်)',    'Full access for 30 days',     30,  15000,  150, false, false, 1),
  ('PRO_90D',   '3 Months Pro', '၃ လစာ (၉၀ ရက်)',    'Save 15% — Popular choice',   90,  38000,  380, false, true,  2),
  ('PRO_180D',  '6 Months Pro', '၆ လစာ (၁၈၀ ရက်)',   'Save 25% — Semi-annual plan', 180, 68000,  680, false, false, 3),
  ('PRO_365D',  '1 Year Pro',   '၁ နှစ်စာ (၃၆၅ ရက်)', 'Best annual value',          365, 120000, 1200, false, false, 4),
  ('LIFETIME',  'Lifetime VIP', 'တစ်သက်တာ (Lifetime)', 'One-time payment forever',    36500, 350000, 3500, true, false, 5)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.payment_accounts (provider, account_name, account_number, currency, instructions, sort_order)
SELECT v.provider, v.account_name, v.account_number, v.currency, v.instructions, v.sort_order
FROM (
  VALUES
    ('KBZPay',    'UPDATE IN ADMIN PANEL', '09-XXXXXXXXX', 'MMK', 'ငွေလွှဲပြီးပါက စလစ်ပုံနှင့် Transaction ID ကို ဖြည့်သွင်းပေးပါ။', 1),
    ('WavePay',   'UPDATE IN ADMIN PANEL', '09-XXXXXXXXX', 'MMK', 'ငွေလွှဲပြီးပါက စလစ်ပုံနှင့် Transaction ID ကို ဖြည့်သွင်းပေးပါ။', 2),
    ('PromptPay', 'UPDATE IN ADMIN PANEL', '0XX-XXX-XXXX', 'THB', 'Transfer via Thai Mobile Banking & upload slip screenshot.', 3)
) AS v(provider, account_name, account_number, currency, instructions, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.payment_accounts);

COMMIT;

NOTIFY pgrst, 'reload schema';

-- ----------------------------------------------------------------------------
-- 10. PROMOTE YOUR FIRST ADMIN ACCOUNT (RUN AFTER SIGNING UP ONCE)
-- ----------------------------------------------------------------------------
-- UPDATE public.profiles
-- SET role = 'admin', license_status = 'active', is_lifetime = true,
--     license_expires_at = now() + interval '100 years'
-- WHERE lower(username) = lower('your_admin_username');
