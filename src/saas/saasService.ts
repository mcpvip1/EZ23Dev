import {
  getDeviceInfo,
  getOrCreateDeviceId,
  getStoredSessionToken,
  normalizePhone,
  SaasServiceError,
  setStoredSessionToken,
  toSaasError,
} from './saasLogic';
import {
  loadSandboxState,
  resetSandboxState,
  sandboxAdminApprovePayment,
  sandboxAdminDeleteUser,
  sandboxAdminExtendLicense,
  sandboxAdminForceLogoutDevice,
  sandboxAdminGetDashboardStats,
  sandboxAdminGetPaymentQueue,
  sandboxAdminManualActivate,
  sandboxAdminRejectPayment,
  sandboxAdminSetUserPassword,
  sandboxAdminSetUserSuspension,
  sandboxChangePassword,
  sandboxCheckRegistrationAvailable,
  sandboxClaimDeviceSession,
  sandboxFetchUserPaymentHistory,
  sandboxLoginWithIdentifier,
  sandboxRegisterUser,
  sandboxReleaseDeviceSession,
  sandboxSubmitPaymentRequest,
  sandboxVerifySessionAndLicense,
  saveSandboxState,
  subscribeSandboxRealtime,
} from './sandboxStore';
import { blobToDataUrl, compressSlipImage, validateImageFile } from './slipUpload';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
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

export { isSupabaseConfigured };

// ============================================================================
// PUBLIC / AUTH / SESSION RPCs
// ============================================================================

export async function checkRegistrationAvailable(
  username: string,
  phone: string,
): Promise<RegistrationAvailability> {
  const sb = getSupabaseClient();
  if (!sb) return sandboxCheckRegistrationAvailable(username, phone);
  const { data, error } = await sb.rpc('check_registration_available', {
    p_username: username.trim().toLowerCase(),
    p_phone: normalizePhone(phone),
  });
  if (error) throw toSaasError(error, 'Failed to check registration availability');
  return data as RegistrationAvailability;
}

export async function registerUser(input: RegisterInput): Promise<ClaimSessionResponse> {
  const deviceId = getOrCreateDeviceId();
  const deviceInfo = getDeviceInfo();
  const sb = getSupabaseClient();
  if (!sb) {
    const res = sandboxRegisterUser(input, deviceId, deviceInfo);
    if (res.allowed && res.session_token) setStoredSessionToken(res.session_token);
    return res;
  }

  const cleanUser = input.username.trim().toLowerCase();
  const cleanPhone = normalizePhone(input.phone);
  const avail = await checkRegistrationAvailable(cleanUser, cleanPhone);
  if (!avail.username_available) throw new SaasServiceError('Username already taken', 'USERNAME_TAKEN');
  if (!avail.phone_available) throw new SaasServiceError('Phone number already registered', 'PHONE_TAKEN');

  const syntheticEmail = `u_${cleanPhone.replace(/[^0-9]/g, '')}_${Date.now().toString(36)}@app.local`;
  const { data: signUpData, error: signUpErr } = await sb.auth.signUp({
    email: syntheticEmail,
    password: input.password,
    options: {
      data: {
        username: cleanUser,
        phone: cleanPhone,
        full_name: input.fullName.trim(),
        business_name: (input.businessName || '').trim(),
      },
    },
  });
  if (signUpErr) throw toSaasError(signUpErr, 'Registration failed');

  // If Supabase "Confirm email" is still toggled ON, signUp returns user without session.
  if (!signUpData.session) {
    throw new SaasServiceError(
      'Supabase "Confirm email" is enabled. Please turn it OFF in Authentication → Providers → Email.',
      'EMAIL_CONFIRMATION_REQUIRED',
    );
  }

  return claimCurrentDevice();
}

export async function loginWithIdentifier(
  identifier: string,
  password: string,
): Promise<ClaimSessionResponse> {
  const deviceId = getOrCreateDeviceId();
  const deviceInfo = getDeviceInfo();
  const sb = getSupabaseClient();
  if (!sb) {
    const res = sandboxLoginWithIdentifier(identifier, password, deviceId, deviceInfo);
    if (res.allowed && res.session_token) setStoredSessionToken(res.session_token);
    return res;
  }

  const { data: resolvedEmail, error: resErr } = await sb.rpc('resolve_login_email', {
    p_identifier: identifier.trim(),
  });
  if (resErr) throw toSaasError(resErr, 'Failed to resolve login account');
  if (!resolvedEmail) throw new SaasServiceError('Account not found', 'ACCOUNT_NOT_FOUND');

  const { error: signInErr } = await sb.auth.signInWithPassword({
    email: resolvedEmail as string,
    password,
  });
  if (signInErr) {
    const msg = (signInErr.message || '').toLowerCase();
    if (msg.includes('email not confirmed')) {
      throw new SaasServiceError(signInErr.message, 'EMAIL_CONFIRMATION_REQUIRED');
    }
    if (msg.includes('invalid login credentials')) {
      throw new SaasServiceError('Incorrect password', 'INVALID_CREDENTIALS');
    }
    throw toSaasError(signInErr, 'Incorrect password');
  }

  return claimCurrentDevice();
}

export async function claimCurrentDevice(): Promise<ClaimSessionResponse> {
  const deviceId = getOrCreateDeviceId();
  const deviceInfo = getDeviceInfo();
  const sb = getSupabaseClient();
  if (!sb) {
    const res = sandboxClaimDeviceSession(deviceId, deviceInfo);
    if (res.allowed && res.session_token) setStoredSessionToken(res.session_token);
    return res;
  }

  const { data, error } = await sb.rpc('claim_device_session', {
    p_device_id: deviceId,
    p_device_info: deviceInfo,
  });
  if (error) throw toSaasError(error, 'Failed to claim device session');
  const res = data as ClaimSessionResponse;
  if (!res?.allowed) {
    await sb.auth.signOut();
    setStoredSessionToken(null);
    return res;
  }
  if (res.session_token) setStoredSessionToken(res.session_token);
  return res;
}

export async function logoutCleanly(): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  const sb = getSupabaseClient();
  if (!sb) {
    sandboxReleaseDeviceSession(deviceId);
    setStoredSessionToken(null);
    return;
  }
  try {
    await sb.rpc('release_device_session', { p_device_id: deviceId });
  } catch {
    // Ignore transient network errors when releasing server-side lock during logout
  } finally {
    setStoredSessionToken(null);
    try {
      await sb.auth.signOut();
    } catch {
      try {
        await sb.auth.signOut({ scope: 'local' });
      } catch {
        // Local cleanup best-effort
      }
    }
  }
}

export async function verifySessionAndLicense(): Promise<VerifySessionResponse> {
  const deviceId = getOrCreateDeviceId();
  const token = getStoredSessionToken();
  const sb = getSupabaseClient();
  if (!sb) {
    return sandboxVerifySessionAndLicense(deviceId, token);
  }

  try {
    const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
    if (sessionErr) throw toSaasError(sessionErr, 'Failed to verify session');
    if (!sessionData.session) {
      return { valid_session: false, code: 'NOT_AUTHENTICATED' };
    }

    const { data, error } = await sb.rpc('verify_session_and_license', {
      p_device_id: deviceId,
      p_session_token: token,
    });
    if (error) throw toSaasError(error, 'Failed to verify session');
    return data as VerifySessionResponse;
  } catch (err) {
    throw toSaasError(err, 'Failed to verify session');
  }
}

// ============================================================================
// REALTIME WATCHDOG SUBSCRIPTION
// ============================================================================

export function subscribeProfileWatchdog(
  userId: string,
  onProfileChange: (row: Partial<SaasProfile>) => void,
  onPaymentChange?: () => void,
  onProfileDeleted?: () => void,
): () => void {
  const sb = getSupabaseClient();
  if (!sb) {
    return subscribeSandboxRealtime(({ table, record }) => {
      if (table === 'profiles_delete') {
        const d = record as { id?: string };
        if (d.id === userId) onProfileDeleted?.();
      } else if (table === 'profiles') {
        const p = record as SaasProfile;
        if (p.id === userId) onProfileChange(p);
      } else if (table === 'payment_requests' && onPaymentChange) {
        onPaymentChange();
      }
    });
  }

  const channel = sb
    .channel(`saas-watchdog-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          onProfileDeleted?.();
          return;
        }
        onProfileChange(payload.new as Partial<SaasProfile>);
      },
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'payment_requests', filter: `user_id=eq.${userId}` },
      () => {
        onPaymentChange?.();
      },
    )
    .subscribe();

  return () => {
    void sb.removeChannel(channel).catch(() => {});
  };
}

// ============================================================================
// COMMERCIAL DATA (SETTINGS, PLANS, ACCOUNTS, ANNOUNCEMENTS, SLIPS)
// ============================================================================

export async function fetchSystemSettings(): Promise<{
  trialConfig: TrialConfig;
  supportContacts: SupportContacts;
}> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    return { trialConfig: { ...s.trialConfig }, supportContacts: { ...s.supportContacts } };
  }

  const { data, error } = await sb.from('system_settings').select('key, value');
  if (error) throw toSaasError(error);

  let trialConfig: TrialConfig = { default_trial_days: 7 };
  let supportContacts: SupportContacts = { phone: '', viber: '', telegram: '', messenger: '' };
  (data || []).forEach((row: { key: string; value: Record<string, unknown> }) => {
    if (row.key === 'trial_config' && row.value) {
      trialConfig = { default_trial_days: Number(row.value.default_trial_days ?? 7) };
    }
    if (row.key === 'support_contacts' && row.value) {
      supportContacts = {
        phone: String(row.value.phone || ''),
        viber: String(row.value.viber || ''),
        telegram: String(row.value.telegram || ''),
        messenger: String(row.value.messenger || ''),
      };
    }
  });
  return { trialConfig, supportContacts };
}

export async function fetchSubscriptionPlans(includeInactive = false): Promise<SubscriptionPlan[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    return s.plans
      .filter((p) => includeInactive || p.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  }
  let q = sb.from('subscription_plans').select('*').order('sort_order', { ascending: true });
  if (!includeInactive) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) throw toSaasError(error);
  return (data || []) as SubscriptionPlan[];
}

export async function fetchPaymentAccounts(includeInactive = false): Promise<PaymentAccount[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    return s.paymentAccounts
      .filter((a) => includeInactive || a.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  }
  let q = sb.from('payment_accounts').select('*').order('sort_order', { ascending: true });
  if (!includeInactive) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) throw toSaasError(error);
  return (data || []) as PaymentAccount[];
}

export async function fetchAnnouncements(includeInactive = false): Promise<AppAnnouncement[]> {
  const sb = getSupabaseClient();
  const nowMs = Date.now();
  if (!sb) {
    const s = loadSandboxState();
    return s.announcements.filter((a) => {
      if (includeInactive) return true;
      if (!a.is_active) return false;
      if (a.starts_at && Date.parse(a.starts_at) > nowMs) return false;
      if (a.ends_at && Date.parse(a.ends_at) < nowMs) return false;
      return true;
    });
  }
  let q = sb.from('app_announcements').select('*').order('created_at', { ascending: false });
  if (!includeInactive) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) throw toSaasError(error);
  return (data || []) as AppAnnouncement[];
}

export async function uploadPaymentSlip(userId: string, file: File): Promise<{ path: string; compressedBytes: number }> {
  const blob = await compressSlipImage(file, 1200, 0.75);
  const path = `${userId}/${Date.now()}.jpg`;
  const sb = getSupabaseClient();
  if (!sb) {
    const dataUrl = await blobToDataUrl(blob);
    const s = loadSandboxState();
    s.slipBlobs[path] = dataUrl;
    saveSandboxState(s);
    return { path, compressedBytes: blob.size };
  }

  const { error } = await sb.storage.from('payment-slips').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw toSaasError(error);
  return { path, compressedBytes: blob.size };
}

export async function getSlipSignedUrl(slipImagePath: string): Promise<string> {
  if (!slipImagePath) return '';
  if (slipImagePath.startsWith('data:') || /^https?:\/\//i.test(slipImagePath)) return slipImagePath;
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    return s.slipBlobs[slipImagePath] || '';
  }
  const { data, error } = await sb.storage.from('payment-slips').createSignedUrl(slipImagePath, 300);
  if (error) throw toSaasError(error);
  return data.signedUrl;
}

export async function uploadPaymentQrImage(file: File): Promise<string> {
  validateImageFile(file, 2);
  const blob = await compressSlipImage(file, 900, 0.85);
  const sb = getSupabaseClient();
  if (!sb) {
    return blobToDataUrl(blob);
  }
  const filePath = `qr-${Date.now()}.jpg`;
  const { error } = await sb.storage.from('payment-qr').upload(filePath, blob, {
    contentType: 'image/jpeg',
    upsert: true,
  });
  if (error) throw toSaasError(error);
  const { data } = sb.storage.from('payment-qr').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function submitPaymentRequest(input: SubmitPaymentInput): Promise<{ success: boolean; request_id: string }> {
  const sb = getSupabaseClient();
  if (!sb) return sandboxSubmitPaymentRequest(input);
  const { data, error } = await sb.rpc('submit_payment_request', {
    p_plan_id: input.planId,
    p_payment_account_id: input.paymentAccountId,
    p_currency: input.currency,
    p_sender_account_name: input.senderAccountName,
    p_sender_phone: input.senderPhone,
    p_transaction_ref: input.transactionRef,
    p_slip_image_path: input.slipImagePath,
    p_user_note: input.userNote || '',
  });
  if (error) throw toSaasError(error);
  return data as { success: boolean; request_id: string };
}

export async function fetchUserPaymentHistory(targetUserId?: string): Promise<PaymentRequest[]> {
  const sb = getSupabaseClient();
  if (!sb) return sandboxFetchUserPaymentHistory(targetUserId);

  let uid = targetUserId;
  if (!uid) {
    const { data: sessionData } = await sb.auth.getSession();
    uid = sessionData.session?.user?.id;
  }
  if (!uid) return [];

  const { data, error } = await sb
    .from('payment_requests')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw toSaasError(error, 'Failed to load payment history');
  return (data || []) as PaymentRequest[];
}

export async function changeCurrentUserPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    sandboxChangePassword(currentPassword, newPassword);
    return;
  }

  const { data: userData, error: userErr } = await sb.auth.getUser();
  if (userErr || !userData.user?.email) {
    throw new SaasServiceError('Authentication required', 'NOT_AUTHENTICATED');
  }

  // Re-verify the current password before applying the password update
  const { error: verifyErr } = await sb.auth.signInWithPassword({
    email: userData.user.email,
    password: currentPassword,
  });
  if (verifyErr) {
    throw new SaasServiceError('Incorrect current password', 'INVALID_CREDENTIALS');
  }

  const { error: updateErr } = await sb.auth.updateUser({ password: newPassword });
  if (updateErr) throw toSaasError(updateErr, 'Failed to update password');
}

// ============================================================================
// ADMIN OPERATIONS (STRICTLY PROTECTED BY is_admin() IN DB & SANDBOX)
// ============================================================================

export async function adminGetDashboardStats(): Promise<AdminDashboardStats> {
  const sb = getSupabaseClient();
  if (!sb) return sandboxAdminGetDashboardStats();
  const { data, error } = await sb.rpc('admin_get_dashboard_stats');
  if (error) throw toSaasError(error);
  return data as AdminDashboardStats;
}

export async function adminGetPaymentQueue(status: PaymentRequestStatus | 'all' = 'pending'): Promise<AdminPaymentQueueItem[]> {
  const sb = getSupabaseClient();
  if (!sb) return sandboxAdminGetPaymentQueue(status);
  const { data, error } = await sb.rpc('admin_get_payment_queue', { p_status: status });
  if (error) throw toSaasError(error);
  return (data || []) as AdminPaymentQueueItem[];
}

export async function adminApprovePayment(
  requestId: string,
  overrideDays: number | null = null,
  adminNote = '',
): Promise<{ success: boolean; new_expires_at: string }> {
  const sb = getSupabaseClient();
  if (!sb) return sandboxAdminApprovePayment(requestId, overrideDays, adminNote);
  const { data, error } = await sb.rpc('admin_approve_payment', {
    p_request_id: requestId,
    p_override_days: overrideDays,
    p_admin_note: adminNote,
  });
  if (error) throw toSaasError(error);
  return data as { success: boolean; new_expires_at: string };
}

export async function adminRejectPayment(requestId: string, rejectReason: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    sandboxAdminRejectPayment(requestId, rejectReason);
    return;
  }
  const { error } = await sb.rpc('admin_reject_payment', {
    p_request_id: requestId,
    p_reject_reason: rejectReason,
  });
  if (error) throw toSaasError(error);
}

export async function adminGetAllProfiles(): Promise<SaasProfile[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    return [...s.profiles].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }
  const { data, error } = await sb.from('profiles').select('*').order('created_at', { ascending: false });
  if (error) throw toSaasError(error);
  return (data || []) as SaasProfile[];
}

export async function adminExtendLicense(
  targetUserId: string,
  days: number,
  newStatus: LicenseStatus | null = null,
  reason = '',
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    sandboxAdminExtendLicense(targetUserId, days, newStatus, reason);
    return;
  }
  const { error } = await sb.rpc('admin_extend_license', {
    p_target_user_id: targetUserId,
    p_days: days,
    p_new_status: newStatus,
    p_reason: reason,
  });
  if (error) throw toSaasError(error);
}

export async function adminManualActivate(
  targetUserId: string,
  planId: string,
  amount: number,
  currency: PaymentCurrency,
  note: string,
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    sandboxAdminManualActivate(targetUserId, planId, amount, currency, note);
    return;
  }
  const { error } = await sb.rpc('admin_manual_activate', {
    p_target_user_id: targetUserId,
    p_plan_id: planId,
    p_amount: amount,
    p_currency: currency,
    p_note: note,
  });
  if (error) throw toSaasError(error);
}

export async function adminForceLogoutDevice(targetUserId: string, reason = 'Device reset by Admin'): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    sandboxAdminForceLogoutDevice(targetUserId, reason);
    return;
  }
  const { error } = await sb.rpc('admin_force_logout_device', {
    p_target_user_id: targetUserId,
    p_reason: reason,
  });
  if (error) throw toSaasError(error);
}

export async function adminSetUserSuspension(targetUserId: string, suspend: boolean, reason = ''): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    sandboxAdminSetUserSuspension(targetUserId, suspend, reason);
    return;
  }
  const { error } = await sb.rpc('admin_set_user_suspension', {
    p_target_user_id: targetUserId,
    p_suspend: suspend,
    p_reason: reason,
  });
  if (error) throw toSaasError(error);
}

export async function adminSetUserPassword(
  targetUserId: string,
  newPassword: string,
  forceLogout = true,
): Promise<{ success: boolean; user_id: string; force_logout: boolean }> {
  const sb = getSupabaseClient();
  if (!sb) {
    return sandboxAdminSetUserPassword(targetUserId, newPassword, forceLogout);
  }
  const { data, error } = await sb.rpc('admin_set_user_password', {
    p_target_user_id: targetUserId,
    p_new_password: newPassword,
    p_force_logout: forceLogout,
  });
  if (error) throw toSaasError(error, 'Failed to set user password');
  return data as { success: boolean; user_id: string; force_logout: boolean };
}

export async function adminDeleteUser(
  targetUserId: string,
  reason = '',
): Promise<{ success: boolean; deleted_user_id: string; username: string }> {
  const sb = getSupabaseClient();
  if (!sb) {
    return sandboxAdminDeleteUser(targetUserId, reason);
  }
  const { data, error } = await sb.rpc('admin_delete_user', {
    p_target_user_id: targetUserId,
    p_reason: reason,
  });
  if (error) throw toSaasError(error, 'Failed to delete user account');
  return data as { success: boolean; deleted_user_id: string; username: string };
}

export async function adminSaveUserNotes(targetUserId: string, adminNotes: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    const prof = s.profiles.find((p) => p.id === targetUserId);
    if (prof) {
      prof.admin_notes = adminNotes;
      prof.updated_at = new Date().toISOString();
      saveSandboxState(s);
    }
    return;
  }
  const { error } = await sb.from('profiles').update({ admin_notes: adminNotes }).eq('id', targetUserId);
  if (error) throw toSaasError(error);
}

export async function adminUpsertPlan(plan: Partial<SubscriptionPlan> & { code: string; name: string }): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    const idx = plan.id ? s.plans.findIndex((p) => p.id === plan.id) : -1;
    const next: SubscriptionPlan = {
      id: plan.id || crypto.randomUUID(),
      code: plan.code.trim().toUpperCase(),
      name: plan.name.trim(),
      name_my: (plan.name_my || '').trim(),
      description: (plan.description || '').trim(),
      duration_days: Math.max(1, Number(plan.duration_days || 30)),
      price_mmk: Math.max(0, Number(plan.price_mmk || 0)),
      price_thb: Math.max(0, Number(plan.price_thb || 0)),
      is_lifetime: Boolean(plan.is_lifetime),
      is_popular: Boolean(plan.is_popular),
      is_active: plan.is_active ?? true,
      sort_order: Number(plan.sort_order ?? s.plans.length + 1),
    };
    if (idx >= 0) s.plans[idx] = next;
    else s.plans.push(next);
    saveSandboxState(s);
    return;
  }
  const { error } = await sb.from('subscription_plans').upsert(plan);
  if (error) throw toSaasError(error);
}

export async function adminUpsertPaymentAccount(
  account: Partial<PaymentAccount> & { provider: string; account_name: string; account_number: string },
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    const idx = account.id ? s.paymentAccounts.findIndex((a) => a.id === account.id) : -1;
    const next: PaymentAccount = {
      id: account.id || crypto.randomUUID(),
      provider: account.provider.trim(),
      account_name: account.account_name.trim(),
      account_number: account.account_number.trim(),
      currency: account.currency || 'MMK',
      qr_image_url: account.qr_image_url || '',
      instructions: account.instructions || '',
      is_active: account.is_active ?? true,
      sort_order: Number(account.sort_order ?? s.paymentAccounts.length + 1),
    };
    if (idx >= 0) s.paymentAccounts[idx] = next;
    else s.paymentAccounts.push(next);
    saveSandboxState(s);
    return;
  }
  const { error } = await sb.from('payment_accounts').upsert(account);
  if (error) throw toSaasError(error);
}

export async function adminSaveSystemSettings(
  trialConfig: TrialConfig,
  supportContacts: SupportContacts,
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    s.trialConfig = { default_trial_days: Math.max(0, Number(trialConfig.default_trial_days || 7)) };
    s.supportContacts = { ...supportContacts };
    saveSandboxState(s);
    return;
  }
  const { error } = await sb.from('system_settings').upsert([
    { key: 'trial_config', value: trialConfig },
    { key: 'support_contacts', value: supportContacts },
  ]);
  if (error) throw toSaasError(error);
}

export async function adminUpsertAnnouncement(
  ann: Partial<AppAnnouncement> & { title: string; message: string },
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    const idx = ann.id ? s.announcements.findIndex((a) => a.id === ann.id) : -1;
    const next: AppAnnouncement = {
      id: ann.id || crypto.randomUUID(),
      title: ann.title.trim(),
      message: ann.message.trim(),
      level: ann.level || 'info',
      is_active: ann.is_active ?? true,
      starts_at: ann.starts_at || new Date().toISOString(),
      ends_at: ann.ends_at || null,
      created_by: s.currentUserId,
      created_at: ann.created_at || new Date().toISOString(),
    };
    if (idx >= 0) s.announcements[idx] = next;
    else s.announcements.unshift(next);
    saveSandboxState(s);
    return;
  }
  const { error } = await sb.from('app_announcements').upsert(ann);
  if (error) throw toSaasError(error);
}

export async function adminDeleteAnnouncement(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    s.announcements = s.announcements.filter((a) => a.id !== id);
    saveSandboxState(s);
    return;
  }
  const { error } = await sb.from('app_announcements').delete().eq('id', id);
  if (error) throw toSaasError(error);
}

export async function adminGetAuditLogs(): Promise<AdminAuditLog[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const s = loadSandboxState();
    return s.auditLogs.map((log) => ({
      ...log,
      admin_username: log.admin_username || s.profiles.find((p) => p.id === log.admin_id)?.username || 'admin',
      target_username:
        log.target_username ||
        s.profiles.find((p) => p.id === log.target_user_id)?.username ||
        (typeof log.details?.username === 'string' ? log.details.username : '') ||
        '—',
    }));
  }
  const { data, error } = await sb
    .from('admin_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(120);
  if (error) throw toSaasError(error);
  return (data || []) as AdminAuditLog[];
}

// ============================================================================
// SANDBOX PREVIEW SWITCHER HELPERS (NEVER CALLED WHEN SUPABASE IS CONFIGURED)
// ============================================================================

export function sandboxQuickSwitchUser(username: string): ClaimSessionResponse {
  const deviceId = getOrCreateDeviceId();
  const deviceInfo = getDeviceInfo();
  const s = loadSandboxState();
  const prof = s.profiles.find((p) => p.username === username);
  if (!prof) throw new Error(`Demo user '${username}' not found`);
  // Clear lock for quick demo persona switching in preview
  prof.active_device_id = null;
  prof.active_device_info = null;
  prof.active_session_token = null;
  s.currentUserId = prof.id;
  saveSandboxState(s);
  const res = sandboxClaimDeviceSession(deviceId, deviceInfo);
  if (res.allowed && res.session_token) setStoredSessionToken(res.session_token);
  return res;
}

export function sandboxSimulateDeviceBConflict(): ClaimSessionResponse {
  const s = loadSandboxState();
  // Attempt to login as 'ko_aung' (currently locked on Chrome on Windows) using a different Device B ID
  const target = s.profiles.find((p) => p.username === 'ko_aung');
  if (target) {
    target.active_device_id = 'device-a-primary-locked';
    target.active_device_info = 'Chrome on Windows (Device A)';
    target.last_login_at = new Date(Date.now() - 12 * 60_000).toISOString();
    saveSandboxState(s);
  }
  return sandboxLoginWithIdentifier(
    'ko_aung',
    'password123',
    `simulated-device-b-${Date.now()}`,
    'Safari on iPhone (Device B)',
  );
}

export function sandboxResetAll(): void {
  resetSandboxState();
  setStoredSessionToken(null);
}
