import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import {
  buildRenewalFollowUpMessage,
  buildRevenueCsv,
  computeEffectiveStatus,
  computeRemainingMs,
  computeServerOffsetMs,
  deriveProfilePlanLabel,
  escapeCsvCell,
  extractErrorInfo,
  formatCountdown,
  formatProfileTimestamp,
  formatSaasErrorMessage,
  generateSecureTempPassword,
  getLicenseBadgeTone,
  getLicenseConditionSummary,
  isTransientNetworkError,
  normalizePhone,
  resolveProfileContactDisplay,
  sanitizeContactUrl,
  toSaasError,
  validateAdminDeleteConfirmation,
  validateAdminSetPassword,
  validatePasswordChange,
  validateRegistrationInput,
  validateUsername,
} from './saasLogic.ts';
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
  sandboxFetchUserPaymentHistory,
  sandboxLoginWithIdentifier,
  sandboxRegisterUser,
  sandboxReleaseDeviceSession,
  sandboxResolveLoginEmail,
  sandboxSubmitPaymentRequest,
  sandboxVerifySessionAndLicense,
  subscribeSandboxRealtime,
} from './sandboxStore.ts';

describe('saasLogic pure helpers', () => {
  it('computes server-time offset and resists local clock rollback', () => {
    const trueServerNow = Date.parse('2026-06-10T12:00:00.000Z');
    const rolledBackClientNow = Date.parse('2026-06-01T12:00:00.000Z'); // user set OS clock 9 days back
    const offsetMs = computeServerOffsetMs('2026-06-10T12:00:00.000Z', rolledBackClientNow);
    assert.equal(offsetMs, trueServerNow - rolledBackClientNow);

    // License expired 1 hour before true server time — must show 0 remaining even with rolled-back OS clock
    const remaining = computeRemainingMs('2026-06-10T11:00:00.000Z', offsetMs, rolledBackClientNow);
    assert.equal(remaining, 0);

    // License expires 3 days + 2 hours after true server time
    const remainingActive = computeRemainingMs('2026-06-13T14:00:00.000Z', offsetMs, rolledBackClientNow);
    assert.equal(remainingActive, (3 * 86400 + 2 * 3600) * 1000);
    assert.equal(formatCountdown(remainingActive, 'en'), '3d 2h left');
    assert.equal(formatCountdown(remainingActive, 'my'), '3 ရက် 2 နာရီ ကျန်');
  });

  it('derives license badge tone accurately for every state', () => {
    assert.equal(
      getLicenseBadgeTone({ role: 'admin', isLifetime: false, status: 'active', remainingMs: 0, hasPendingPayment: false }),
      'lifetime',
    );
    assert.equal(
      getLicenseBadgeTone({ role: 'user', isLifetime: true, status: 'active', remainingMs: 0, hasPendingPayment: false }),
      'lifetime',
    );
    assert.equal(
      getLicenseBadgeTone({ role: 'user', isLifetime: false, status: 'expired', remainingMs: 0, hasPendingPayment: true }),
      'pending',
    );
    assert.equal(
      getLicenseBadgeTone({ role: 'user', isLifetime: false, status: 'trial', remainingMs: 12 * 3600_000, hasPendingPayment: false }),
      'urgent',
    );
    assert.equal(
      getLicenseBadgeTone({ role: 'user', isLifetime: false, status: 'trial', remainingMs: 48 * 3600_000, hasPendingPayment: false }),
      'warning',
    );
    assert.equal(
      getLicenseBadgeTone({ role: 'user', isLifetime: false, status: 'active', remainingMs: 120 * 3600_000, hasPendingPayment: false }),
      'healthy',
    );
  });

  it('builds structured bilingual license condition summaries for EZ2D3D Home', () => {
    const sampleExpiry = '2026-07-01T12:00:00.000Z';

    const adminSum = getLicenseConditionSummary({
      role: 'admin',
      isLifetime: false,
      status: 'active',
      remainingMs: 0,
      expiresAtIso: sampleExpiry,
      hasPendingPayment: false,
      lang: 'en',
    });
    assert.equal(adminSum.tone, 'lifetime');
    assert.equal(adminSum.showRenewCta, false);
    assert.ok(adminSum.statusTitle.includes('Administrator'));

    const trialMy = getLicenseConditionSummary({
      role: 'user',
      isLifetime: false,
      status: 'trial',
      remainingMs: 5 * 86400_000,
      expiresAtIso: sampleExpiry,
      hasPendingPayment: false,
      lang: 'my',
    });
    assert.equal(trialMy.tone, 'healthy');
    assert.equal(trialMy.showRenewCta, true);
    assert.ok(trialMy.statusTitle.includes('အစမ်းသုံး'));
    assert.ok(trialMy.countdownText.includes('5 ရက်'));

    const urgentEn = getLicenseConditionSummary({
      role: 'user',
      isLifetime: false,
      status: 'active',
      remainingMs: 6 * 3600_000,
      expiresAtIso: sampleExpiry,
      hasPendingPayment: false,
      lang: 'en',
    });
    assert.equal(urgentEn.tone, 'urgent');
    assert.equal(urgentEn.showRenewCta, true);
    assert.ok(urgentEn.statusTitle.includes('Expiring'));

    const pendingMy = getLicenseConditionSummary({
      role: 'user',
      isLifetime: false,
      status: 'trial',
      remainingMs: 2 * 86400_000,
      expiresAtIso: sampleExpiry,
      hasPendingPayment: true,
      lang: 'my',
    });
    assert.equal(pendingMy.tone, 'pending');
    assert.ok(pendingMy.statusTitle.includes('စစ်ဆေးနေဆဲ'));

    const lifetimeEn = getLicenseConditionSummary({
      role: 'user',
      isLifetime: true,
      status: 'active',
      remainingMs: 0,
      expiresAtIso: sampleExpiry,
      hasPendingPayment: false,
      lang: 'en',
    });
    assert.equal(lifetimeEn.tone, 'lifetime');
    assert.equal(lifetimeEn.showRenewCta, false);
  });

  it('validates usernames, phones, and registration fields', () => {
    assert.equal(validateUsername('ko_min_2d'), null);
    assert.notEqual(validateUsername('ab'), null);
    assert.notEqual(validateUsername('bad user!'), null);
    assert.equal(normalizePhone('09-421 001-122'), '09421001122');

    assert.equal(
      validateRegistrationInput({
        username: 'shop_owner1',
        phone: '09-421009988',
        fullName: 'Ko Kyaw',
        password: 'secret123',
        confirmPassword: 'secret123',
      }),
      null,
    );
    assert.notEqual(
      validateRegistrationInput({
        username: 'shop_owner1',
        phone: '09-421009988',
        fullName: 'Ko Kyaw',
        password: 'secret123',
        confirmPassword: 'wrong',
      }),
      null,
    );
  });

  it('sanitizes contact URLs and blocks unsafe schemes', () => {
    assert.equal(sanitizeContactUrl('09-795001234', 'phone'), 'tel:09795001234');
    assert.equal(sanitizeContactUrl('09795001234', 'viber'), 'viber://chat?number=09795001234');
    assert.equal(sanitizeContactUrl('@easy2dpro', 'telegram'), 'https://t.me/easy2dpro');
    assert.equal(sanitizeContactUrl('javascript:alert(1)', 'telegram'), 'https://t.me/javascriptalert1');
    assert.equal(sanitizeContactUrl('https://m.me/easy2dpro', 'messenger'), 'https://m.me/easy2dpro');
  });

  it('neutralizes CSV spreadsheet formula injection', () => {
    assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"` );
    assert.equal(escapeCsvCell('+12345'), "'+12345");
    assert.equal(escapeCsvCell('-SUM(A1:A2)'), "'-SUM(A1:A2)");
    assert.equal(escapeCsvCell('@evil'), "'@evil");
    assert.equal(escapeCsvCell('Normal Name'), 'Normal Name');

    const csv = buildRevenueCsv([
      {
        request_id: 'req-1',
        user_id: 'u-1',
        username: '=evil',
        full_name: 'Ko, Test',
        business_name: 'Shop',
        phone: '091234567',
        plan_name: '30 Days',
        duration_days: 30,
        is_lifetime: false,
        amount: 25000,
        currency: 'MMK',
        sender_account_name: 'Ko Test',
        sender_phone: '091234567',
        transaction_ref: 'REF123',
        slip_image_path: 'u-1/1.jpg',
        user_note: '',
        status: 'approved',
        reject_reason: '',
        created_at: '2026-06-01T00:00:00Z',
        reviewed_at: '2026-06-01T01:00:00Z',
        user_license_status: 'active',
        user_license_expires_at: '2026-07-01T00:00:00Z',
        duplicate_ref_count: 0,
      },
    ]);
    assert.ok(csv.includes("'=evil"));
    assert.ok(csv.includes('"Ko, Test"'));
  });

  it('computes effective status and renewal follow-up messages', () => {
    const now = Date.parse('2026-06-10T00:00:00Z');
    assert.equal(
      computeEffectiveStatus(
        { role: 'user', license_status: 'trial', is_lifetime: false, license_expires_at: '2026-06-09T00:00:00Z' },
        now,
      ),
      'expired',
    );
    const msg = buildRenewalFollowUpMessage({
      fullName: 'Ko Min',
      username: 'komin',
      remainingDays: 2,
      isExpired: false,
      contacts: { phone: '09111', viber: '', telegram: 'admin', messenger: '' },
    });
    assert.ok(msg.includes('@komin'));
    assert.ok(msg.includes('2 ရက်'));
  });

  it('normalizes plain Supabase PostgrestError objects and formats actionable bilingual messages', () => {
    const rawPostgrestErr = {
      code: 'PGRST202',
      details: 'Searched for the function public.check_registration_available',
      hint: null,
      message: 'Could not find the function public.check_registration_available(p_phone, p_username) in the schema cache',
    };
    const info = extractErrorInfo(rawPostgrestErr);
    assert.equal(info.code, 'PGRST202');
    assert.ok(info.message.includes('check_registration_available'));

    const wrapped = toSaasError(rawPostgrestErr, 'Registration failed');
    assert.ok(wrapped instanceof Error);
    assert.equal(wrapped.code, 'PGRST202');

    const myMsg = formatSaasErrorMessage(wrapped, 'my', 'Registration failed');
    assert.ok(myMsg.includes('supabase_schema.sql'));
    assert.ok(myMsg.includes('PGRST202'));

    const enMsg = formatSaasErrorMessage(wrapped, 'en', 'Registration failed');
    assert.ok(enMsg.includes('supabase_schema.sql'));
    assert.ok(enMsg.includes('PGRST202'));

    const confirmMsg = formatSaasErrorMessage(
      { code: 'EMAIL_CONFIRMATION_REQUIRED', message: 'Confirm email enabled' },
      'my',
      'Registration failed',
    );
    assert.ok(confirmMsg.includes('Confirm email'));

    const unknownMsg = formatSaasErrorMessage({ message: 'Custom DB trigger error', code: 'P0001' }, 'en', 'Fallback');
    assert.equal(unknownMsg, 'Custom DB trigger error (P0001)');
  });

  it('classifies transient network fetch errors accurately without misclassifying auth/license errors', () => {
    const rawFetchTypeError = new TypeError('Failed to fetch');
    assert.equal(isTransientNetworkError(rawFetchTypeError), true);

    const postgrestFetchErr = {
      message: 'TypeError: Failed to fetch',
      details: 'TypeError: Failed to fetch\n    at fetch (...)',
      hint: '',
      code: '',
    };
    assert.equal(isTransientNetworkError(postgrestFetchErr), true);

    const wrapped = toSaasError(postgrestFetchErr, 'Failed to verify session');
    assert.equal(wrapped.code, 'NETWORK_ERROR');
    assert.equal(isTransientNetworkError(wrapped), true);

    const myNetworkMsg = formatSaasErrorMessage(wrapped, 'my', 'Fallback');
    assert.ok(myNetworkMsg.includes('Supabase Server'));
    const enNetworkMsg = formatSaasErrorMessage(wrapped, 'en', 'Fallback');
    assert.ok(enNetworkMsg.includes('Unable to reach Supabase server'));

    assert.equal(isTransientNetworkError(new Error('Load failed')), true);
    assert.equal(isTransientNetworkError(new Error('NetworkError when attempting to fetch resource.')), true);

    // Genuine auth / license / schema errors must NOT be classified as transient network errors
    assert.equal(isTransientNetworkError({ code: 'ACCOUNT_SUSPENDED', message: 'Suspended' }), false);
    assert.equal(isTransientNetworkError({ code: 'FORCE_LOGGED_OUT', message: 'Forced out' }), false);
    assert.equal(isTransientNetworkError({ code: 'DEVICE_LOCKED', message: 'Locked' }), false);
    assert.equal(isTransientNetworkError({ code: 'INVALID_CREDENTIALS', message: 'Incorrect password' }), false);
    assert.equal(isTransientNetworkError({ code: 'PGRST202', message: 'Function not found' }), false);
  });
});

describe('sandboxStore full SaaS RPC state machine', () => {
  const fixedNow = Date.parse('2026-06-10T10:00:00.000Z');

  beforeEach(() => {
    resetSandboxState(fixedNow);
  });

  it('registers a new user with automatic 7-day trial and resolves login by username or phone', () => {
    const availBefore = sandboxCheckRegistrationAvailable('new_agent', '09-888777666');
    assert.equal(availBefore.username_available, true);
    assert.equal(availBefore.phone_available, true);

    const reg = sandboxRegisterUser(
      {
        username: 'new_agent',
        phone: '09-888777666',
        fullName: 'Ko New Agent',
        businessName: 'Yangon 2D Hub',
        password: 'password123',
      },
      'device-alpha-0001',
      'Chrome on Windows',
      fixedNow,
    );

    assert.equal(reg.allowed, true);
    assert.ok(reg.profile);
    assert.equal(reg.profile.license_status, 'trial');
    assert.equal(reg.remaining_seconds, 7 * 86400);
    assert.equal(reg.profile.active_device_id, 'device-alpha-0001');

    const emailByUser = sandboxResolveLoginEmail('new_agent');
    const emailByPhone = sandboxResolveLoginEmail('09-888777666');
    assert.ok(emailByUser && emailByUser.startsWith('u_09888777666_'));
    assert.equal(emailByUser, emailByPhone);

    const availAfter = sandboxCheckRegistrationAvailable('new_agent', '09888777666');
    assert.equal(availAfter.username_available, false);
    assert.equal(availAfter.phone_available, false);
  });

  it('enforces strict single-device lock, releases on logout, and supports admin force-logout', () => {
    // Login on Device A
    const loginA = sandboxLoginWithIdentifier(
      'demo_trial',
      'password123',
      'device-aaa-1111',
      'Chrome on Windows',
      fixedNow,
    );
    assert.equal(loginA.allowed, true);
    const tokenA = loginA.allowed ? loginA.session_token : '';

    // Attempt login on Device B -> MUST BE BLOCKED with DEVICE_LOCKED
    const loginB = sandboxLoginWithIdentifier(
      'demo_trial',
      'password123',
      'device-bbb-2222',
      'Safari on iPhone',
      fixedNow + 60_000,
    );
    assert.equal(loginB.allowed, false);
    if (!loginB.allowed) {
      assert.equal(loginB.code, 'DEVICE_LOCKED');
      assert.equal(loginB.active_device_info, 'Chrome on Windows');
    }

    // Re-login on Device A succeeds, then clean logout releases the lock
    const reloginA = sandboxLoginWithIdentifier(
      'demo_trial',
      'password123',
      'device-aaa-1111',
      'Chrome on Windows',
      fixedNow + 120_000,
    );
    assert.equal(reloginA.allowed, true);
    const rel = sandboxReleaseDeviceSession('device-aaa-1111');
    assert.equal(rel.released, true);

    // Now Device B can cleanly claim the session
    const loginBAfter = sandboxLoginWithIdentifier(
      'demo_trial',
      'password123',
      'device-bbb-2222',
      'Safari on iPhone',
      fixedNow + 180_000,
    );
    assert.equal(loginBAfter.allowed, true);
    assert.ok(loginBAfter.profile);
    const tokenB = loginBAfter.session_token ?? null;
    const userId = loginBAfter.profile.id;

    // Verify Device B heartbeat is valid
    const verifyOk = sandboxVerifySessionAndLicense('device-bbb-2222', tokenB, fixedNow + 240_000);
    assert.equal(verifyOk.valid_session, true);
    if (verifyOk.valid_session) {
      assert.equal(verifyOk.has_valid_license, true);
    }

    // Admin force-logout clears device lock and triggers realtime + invalidates old token
    let realtimeHits = 0;
    const unsub = subscribeSandboxRealtime((ev) => {
      if (ev.table === 'profiles') realtimeHits += 1;
    });
    sandboxLoginWithIdentifier('admin', 'password123', 'admin-dev-0001', 'Chrome on macOS', fixedNow + 300_000);
    const forced = sandboxAdminForceLogoutDevice(userId, 'Lost phone', fixedNow + 310_000);
    assert.equal(forced.success, true);
    assert.ok(realtimeHits >= 1);
    unsub();

    // Old Device A token is no longer valid if verified under demo_trial
    const state = loadSandboxState();
    const prof = state.profiles.find((p) => p.id === userId);
    assert.equal(prof?.active_device_id, null);
    assert.equal(prof?.active_session_token, null);
    assert.notEqual(tokenA, '');
  });

  it('handles slip submission, duplicate ref alert, approval stacking, rejection, extend, VIP manual activate, and suspend', () => {
    // 1. Seeded pending queue already has duplicate ref 992145
    sandboxLoginWithIdentifier('admin', 'password123', 'admin-dev-0001', 'Chrome on macOS', fixedNow);
    const initialQueue = sandboxAdminGetPaymentQueue('pending');
    const dupItem = initialQueue.find((q) => q.transaction_ref === '992145');
    assert.ok(dupItem, 'Expected seeded duplicate transaction ref 992145');
    assert.ok(dupItem.duplicate_ref_count >= 1, 'Expected duplicate_ref_count >= 1');

    // 2. Demo Trial user submits a new slip
    const trialLogin = sandboxLoginWithIdentifier('demo_trial', 'password123', 'dev-trial-9999', 'Chrome on Android', fixedNow);
    assert.equal(trialLogin.allowed, true);
    assert.ok(trialLogin.profile);
    const trialUserId = trialLogin.profile.id;
    const originalExpiryMs = Date.parse(trialLogin.profile.license_expires_at);

    const plans = loadSandboxState().plans;
    const plan30 = plans.find((p) => p.duration_days === 30 && !p.is_lifetime)!;
    const acct = loadSandboxState().paymentAccounts[0];

    const sub = sandboxSubmitPaymentRequest(
      {
        planId: plan30.id,
        paymentAccountId: acct.id,
        currency: 'MMK',
        senderAccountName: 'Ko Min Htet',
        senderPhone: '09421001122',
        transactionRef: 'KBZ-UNIQUE-778899',
        slipImagePath: `${trialUserId}/slip_test.jpg`,
        userNote: 'Paid for 1 month',
      },
      fixedNow + 1000,
    );
    assert.equal(sub.status, 'pending');

    // 3. Admin approves with +35 override days -> stacks onto remaining trial time!
    sandboxLoginWithIdentifier('admin', 'password123', 'admin-dev-0001', 'Chrome on macOS', fixedNow + 2000);
    const approved = sandboxAdminApprovePayment(sub.request_id, 35, 'VIP bonus +5d', fixedNow + 3000);
    assert.equal(approved.success, true);
    assert.equal(Date.parse(approved.new_expires_at), originalExpiryMs + 35 * 86400_000);

    // 4. Reject seeded duplicate request
    const rej = sandboxAdminRejectPayment(dupItem.request_id, 'Duplicate slip detected', fixedNow + 4000);
    assert.equal(rej.status, 'rejected');

    // 5. Extend license +7 days
    const ext = sandboxAdminExtendLicense(trialUserId, 7, 'active', 'Goodwill extension', fixedNow + 5000);
    assert.equal(Date.parse(ext.new_expires_at), Date.parse(approved.new_expires_at) + 7 * 86400_000);

    // 6. Manual Direct VIP Activation on expired user
    const expiredUser = loadSandboxState().profiles.find((p) => p.username === 'demo_expired')!;
    const manual = sandboxAdminManualActivate(expiredUser.id, plan30.id, 25000, 'MMK', 'Cash sale', fixedNow + 6000);
    assert.equal(manual.success, true);
    assert.equal(Date.parse(manual.new_expires_at), fixedNow + 6000 + 30 * 86400_000);

    // 7. Suspend & Unsuspend
    const susp = sandboxAdminSetUserSuspension(expiredUser.id, true, 'Policy check', fixedNow + 7000);
    assert.equal(susp.new_status, 'suspended');
    const unsusp = sandboxAdminSetUserSuspension(expiredUser.id, false, 'Cleared', fixedNow + 8000);
    assert.equal(unsusp.new_status, 'active');

    // 8. Dashboard KPI Stats accuracy
    const stats = sandboxAdminGetDashboardStats(fixedNow + 9000);
    assert.ok(stats.total_users >= 6);
    assert.ok(stats.revenue_total_mmk >= 40000);
    assert.ok(stats.conversion_rate_pct > 0 && stats.conversion_rate_pct <= 100);
    assert.ok(stats.activated_users >= 2);
    assert.equal(typeof stats.server_now, 'string');
  });

  it('formats profile info cleanly, isolates payment history per user, and verifies password changes', () => {
    // Pure helpers
    assert.match(formatProfileTimestamp('2026-12-27T10:16:47.000Z'), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    assert.equal(
      resolveProfileContactDisplay({
        email: 'u_09421001122@app.local',
        phone: '09421001122',
        fullName: 'Ko Min Htet',
        username: 'demo_trial',
      }),
      'Ko Min Htet · 09421001122',
    );
    assert.equal(
      resolveProfileContactDisplay({
        email: 'moezygn2019@gmail.com',
        phone: '09421001122',
        fullName: 'Moe',
        username: 'moezygn2019',
      }),
      'moezygn2019@gmail.com',
    );

    const planEn = deriveProfilePlanLabel({
      role: 'user',
      isLifetime: false,
      status: 'active',
      remainingMs: 30 * 86_400_000,
      latestApprovedPlanName: 'Premium',
      latestApprovedDays: 30,
      lang: 'en',
    });
    assert.equal(planEn.label, 'Premium - 30 Days');
    assert.equal(planEn.tone, 'green');

    assert.ok(validatePasswordChange({ currentPassword: '', newPassword: 'newpassword', confirmPassword: 'newpassword', lang: 'en' }));
    assert.ok(validatePasswordChange({ currentPassword: 'oldpassword', newPassword: '123', confirmPassword: '123', lang: 'en' }));
    assert.ok(validatePasswordChange({ currentPassword: 'password123', newPassword: 'password123', confirmPassword: 'password123', lang: 'en' }));
    assert.ok(validatePasswordChange({ currentPassword: 'password123', newPassword: 'newpass123', confirmPassword: 'different', lang: 'en' }));
    assert.equal(validatePasswordChange({ currentPassword: 'password123', newPassword: 'newpass123', confirmPassword: 'newpass123', lang: 'en' }), null);

    // Sandbox payment history isolation & password update
    const login = sandboxLoginWithIdentifier('demo_trial', 'password123', 'dev-prof-1111', 'Chrome', fixedNow);
    assert.equal(login.allowed, true);
    const otherUser = loadSandboxState().profiles.find((p) => p.username === 'ko_aung')!;
    assert.throws(() => sandboxFetchUserPaymentHistory(otherUser.id), /Admin privileges required/i);

    assert.throws(() => sandboxChangePassword('wrongpass', 'newpass123'), /Incorrect current password/i);
    assert.deepEqual(sandboxChangePassword('password123', 'newpass123'), { success: true });
    sandboxReleaseDeviceSession('dev-prof-1111');
    const relogin = sandboxLoginWithIdentifier('demo_trial', 'newpass123', 'dev-prof-2222', 'Chrome', fixedNow + 1000);
    assert.equal(relogin.allowed, true);
  });

  it('allows Main Admin to manually set user passwords with strict admin guards and force-logout', () => {
    // Pure validation & temp password generator checks
    assert.ok(validateAdminSetPassword({ newPassword: '123', confirmPassword: '123', lang: 'my' }));
    assert.ok(validateAdminSetPassword({ newPassword: 'newpass99', confirmPassword: 'mismatch', lang: 'en' }));
    assert.equal(validateAdminSetPassword({ newPassword: 'newpass99', confirmPassword: 'newpass99', lang: 'en' }), null);
    const tempPw = generateSecureTempPassword(10);
    assert.equal(tempPw.length, 10);
    assert.match(tempPw, /^[A-Za-z0-9]+$/);

    const target = loadSandboxState().profiles.find((p) => p.username === 'ko_aung')!;
    assert.ok(target.active_device_id, 'Expected seeded ko_aung to have an active device lock');

    // Non-admin user cannot reset another user's password
    sandboxLoginWithIdentifier('demo_trial', 'password123', 'dev-nonadmin-01', 'Chrome', fixedNow);
    assert.throws(() => sandboxAdminSetUserPassword(target.id, 'hacked123', true), /Admin privileges required/i);

    // Main Admin sets password for ko_aung with forceLogout = true
    sandboxLoginWithIdentifier('admin', 'password123', 'admin-dev-0001', 'Chrome on macOS', fixedNow + 1000);
    assert.throws(() => sandboxAdminSetUserPassword(target.id, '123', true), /at least 6 characters/i);
    const res = sandboxAdminSetUserPassword(target.id, 'AdminAssigned2026', true, fixedNow + 2000);
    assert.equal(res.success, true);
    assert.equal(res.force_logout, true);

    const stateAfter = loadSandboxState();
    const updatedTarget = stateAfter.profiles.find((p) => p.id === target.id)!;
    assert.equal(updatedTarget.active_device_id, null);
    assert.equal(updatedTarget.active_session_token, null);

    // Audit log must record ADMIN_SET_PASSWORD without leaking plaintext password
    const latestAudit = stateAfter.auditLogs[0];
    assert.equal(latestAudit.action, 'ADMIN_SET_PASSWORD');
    assert.equal(latestAudit.target_username, 'ko_aung');
    assert.ok(!JSON.stringify(latestAudit.details).includes('AdminAssigned2026'));

    // Old password fails, new password succeeds
    assert.throws(
      () => sandboxLoginWithIdentifier('ko_aung', 'password123', 'dev-aung-new-01', 'Chrome', fixedNow + 3000),
      /Incorrect password/i,
    );
    const newLogin = sandboxLoginWithIdentifier('ko_aung', 'AdminAssigned2026', 'dev-aung-new-01', 'Chrome', fixedNow + 4000);
    assert.equal(newLogin.allowed, true);
  });

  it('allows Main Admin to permanently delete regular users while protecting admin accounts', () => {
    assert.ok(validateAdminDeleteConfirmation({ targetUsername: 'blocked_acc', typedConfirmation: '', lang: 'my' }));
    assert.ok(validateAdminDeleteConfirmation({ targetUsername: 'blocked_acc', typedConfirmation: 'wrong', lang: 'en' }));
    assert.equal(validateAdminDeleteConfirmation({ targetUsername: 'blocked_acc', typedConfirmation: '@BLOCKED_ACC', lang: 'en' }), null);

    const initialState = loadSandboxState();
    const adminProf = initialState.profiles.find((p) => p.role === 'admin')!;
    const targetUser = initialState.profiles.find((p) => p.username === 'demo_expired')!;
    const initialUserCount = initialState.profiles.filter((p) => p.role === 'user').length;
    assert.ok(initialState.paymentRequests.some((r) => r.user_id === targetUser.id));

    // Non-admin cannot delete users
    sandboxLoginWithIdentifier('demo_trial', 'password123', 'dev-nonadmin-02', 'Chrome', fixedNow);
    assert.throws(() => sandboxAdminDeleteUser(targetUser.id, 'Unauthorized'), /Admin privileges required/i);

    // Main Admin cannot delete admin account
    sandboxLoginWithIdentifier('admin', 'password123', 'admin-dev-0001', 'Chrome on macOS', fixedNow + 1000);
    assert.throws(() => sandboxAdminDeleteUser(adminProf.id, 'Self delete attempt'), /Cannot delete an admin account/i);

    // Main Admin deletes demo_expired permanently
    const delRes = sandboxAdminDeleteUser(targetUser.id, 'Cleanup inactive demo account', fixedNow + 2000);
    assert.deepEqual(delRes, { success: true, deleted_user_id: targetUser.id, username: 'demo_expired' });

    const stateAfter = loadSandboxState();
    assert.equal(stateAfter.profiles.some((p) => p.id === targetUser.id), false);
    assert.equal(stateAfter.credentials.some((c) => c.userId === targetUser.id), false);
    assert.equal(stateAfter.paymentRequests.some((r) => r.user_id === targetUser.id), false);
    assert.equal(
      Object.keys(stateAfter.slipBlobs).some((k) => k.startsWith(`${targetUser.id}/`)),
      false,
    );

    const statsAfter = sandboxAdminGetDashboardStats(fixedNow + 3000);
    assert.equal(statsAfter.total_users, initialUserCount - 1);

    // Audit log preserves deleted user's username and reason
    const latestAudit = stateAfter.auditLogs[0];
    assert.equal(latestAudit.action, 'DELETE_USER');
    assert.equal(latestAudit.target_username, 'demo_expired');
    assert.equal(latestAudit.details.reason, 'Cleanup inactive demo account');

    // Deleted user cannot log in anymore
    assert.throws(
      () => sandboxLoginWithIdentifier('demo_expired', 'password123', 'dev-del-01', 'Chrome', fixedNow + 4000),
      /Account not found/i,
    );
  });
});
