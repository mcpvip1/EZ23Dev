import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOfflineLicenseSnapshot,
  evaluateOfflineLicenseSnapshot,
  type OfflineSessionPayload,
} from './offlineLicense';

const BASE_NOW = Date.parse('2026-11-30T10:00:00.000Z');
const DEVICE_A = 'device-a-uuid-12345678';
const DEVICE_B = 'device-b-uuid-87654321';

function makePayload(overrides: Partial<OfflineSessionPayload> = {}): OfflineSessionPayload {
  return {
    userId: 'user-1',
    username: 'ko_min',
    fullName: 'Ko Min',
    businessName: 'Shwe Desk',
    phone: '09421001122',
    role: 'user',
    licenseStatus: 'active',
    isLifetime: false,
    licenseExpiresAt: new Date(BASE_NOW + 5 * 86_400_000).toISOString(),
    pendingPayment: null,
    latestRejectedPayment: null,
    ...overrides,
  };
}

test('offlineLicense allows valid licensed session on matching device while offline', () => {
  const snap = createOfflineLicenseSnapshot({
    session: makePayload(),
    deviceId: DEVICE_A,
    serverOffsetMs: 0,
    clientNowMs: BASE_NOW,
  });

  // 2 days later offline -> still 3 days remaining
  const evalRes = evaluateOfflineLicenseSnapshot(snap, DEVICE_A, BASE_NOW + 2 * 86_400_000);
  assert.equal(evalRes.ok, true);
  if (evalRes.ok) {
    assert.equal(evalRes.hasValidLicense, true);
    assert.equal(evalRes.session.username, 'ko_min');
    assert.equal(evalRes.remainingMs, 3 * 86_400_000);
  }
});

test('offlineLicense blocks device mismatch and tampered localStorage payloads', () => {
  const snap = createOfflineLicenseSnapshot({
    session: makePayload(),
    deviceId: DEVICE_A,
    serverOffsetMs: 0,
    clientNowMs: BASE_NOW,
  });

  const wrongDevice = evaluateOfflineLicenseSnapshot(snap, DEVICE_B, BASE_NOW);
  assert.equal(wrongDevice.ok, false);
  if (!wrongDevice.ok) assert.equal(wrongDevice.reason, 'DEVICE_MISMATCH');

  // Tamper licenseExpiresAt in storage without valid integrity hash
  const tampered = {
    ...snap,
    session: {
      ...snap.session,
      licenseExpiresAt: new Date(BASE_NOW + 365 * 86_400_000).toISOString(),
    },
  };
  const tamperRes = evaluateOfflineLicenseSnapshot(tampered, DEVICE_A, BASE_NOW);
  assert.equal(tamperRes.ok, false);
  if (!tamperRes.ok) assert.equal(tamperRes.reason, 'INTEGRITY_FAILED');
});

test('offlineLicense detects expiry offline and defeats local clock rollback using monotonic watermark', () => {
  const snap = createOfflineLicenseSnapshot({
    session: makePayload({
      licenseExpiresAt: new Date(BASE_NOW + 2 * 86_400_000).toISOString(),
    }),
    deviceId: DEVICE_A,
    serverOffsetMs: 0,
    clientNowMs: BASE_NOW,
    previousHighestObservedMs: BASE_NOW + 3 * 86_400_000, // Already observed past expiry
  });

  // Even if user rolls OS clock backward by 10 days offline, monotonic watermark keeps it expired!
  const rollbackEval = evaluateOfflineLicenseSnapshot(snap, DEVICE_A, BASE_NOW - 10 * 86_400_000);
  assert.equal(rollbackEval.ok, true);
  if (rollbackEval.ok) {
    assert.equal(rollbackEval.hasValidLicense, false);
    assert.equal(rollbackEval.session.licenseStatus, 'expired');
    assert.equal(rollbackEval.remainingMs, 0);
  }
});

test('offlineLicense rejects suspended users and allows lifetime/admin users offline', () => {
  const suspendedSnap = createOfflineLicenseSnapshot({
    session: makePayload({ licenseStatus: 'suspended' }),
    deviceId: DEVICE_A,
    serverOffsetMs: 0,
    clientNowMs: BASE_NOW,
  });
  const suspRes = evaluateOfflineLicenseSnapshot(suspendedSnap, DEVICE_A, BASE_NOW);
  assert.equal(suspRes.ok, false);
  if (!suspRes.ok) assert.equal(suspRes.reason, 'SUSPENDED');

  const lifetimeSnap = createOfflineLicenseSnapshot({
    session: makePayload({
      isLifetime: true,
      licenseExpiresAt: new Date(BASE_NOW - 86_400_000).toISOString(),
    }),
    deviceId: DEVICE_A,
    serverOffsetMs: 0,
    clientNowMs: BASE_NOW,
  });
  const lifeRes = evaluateOfflineLicenseSnapshot(lifetimeSnap, DEVICE_A, BASE_NOW + 100 * 86_400_000);
  assert.equal(lifeRes.ok, true);
  if (lifeRes.ok) {
    assert.equal(lifeRes.hasValidLicense, true);
  }
});
