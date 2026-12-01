import type { LicenseStatus, PendingPaymentSummary, RejectedPaymentSummary, UserRole } from './types';

export interface OfflineSessionPayload {
  userId: string;
  username: string;
  fullName: string;
  businessName: string;
  phone: string;
  role: UserRole;
  licenseStatus: LicenseStatus;
  isLifetime: boolean;
  licenseExpiresAt: string;
  pendingPayment: PendingPaymentSummary | null;
  latestRejectedPayment: RejectedPaymentSummary | null;
}

export interface OfflineLicenseSnapshot {
  schemaVersion: 1;
  deviceId: string;
  serverOffsetMs: number;
  lastVerifiedServerMs: number;
  highestObservedMs: number;
  session: OfflineSessionPayload;
  integrityHash: string;
}

const OFFLINE_LICENSE_KEY = 'ez2d3d_offline_license_v1';
const INTEGRITY_PEPPER = 'ez2d3d-pro-offline-guard-v1';

/**
 * Synchronous deterministic integrity digest (FNV-1a 64-bit split across two 32-bit lanes)
 * bound to deviceId + license expiry + role + status to detect casual localStorage editing.
 */
export function computeOfflineIntegrityHash(input: {
  deviceId: string;
  userId: string;
  username: string;
  role: UserRole;
  licenseStatus: LicenseStatus;
  isLifetime: boolean;
  licenseExpiresAt: string;
  lastVerifiedServerMs: number;
}): string {
  const canonical = [
    INTEGRITY_PEPPER,
    input.deviceId,
    input.userId,
    input.username.toLowerCase(),
    input.role,
    input.licenseStatus,
    input.isLifetime ? '1' : '0',
    input.licenseExpiresAt,
    String(Math.floor(input.lastVerifiedServerMs)),
  ].join('|');

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i += 1) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function createOfflineLicenseSnapshot(params: {
  session: OfflineSessionPayload;
  deviceId: string;
  serverOffsetMs: number;
  clientNowMs?: number;
  previousHighestObservedMs?: number;
}): OfflineLicenseSnapshot {
  const now = params.clientNowMs ?? Date.now();
  const serverNowMs = Math.floor(now + params.serverOffsetMs);
  const highestObservedMs = Math.max(serverNowMs, Math.floor(params.previousHighestObservedMs ?? 0));

  const integrityHash = computeOfflineIntegrityHash({
    deviceId: params.deviceId,
    userId: params.session.userId,
    username: params.session.username,
    role: params.session.role,
    licenseStatus: params.session.licenseStatus,
    isLifetime: params.session.isLifetime,
    licenseExpiresAt: params.session.licenseExpiresAt,
    lastVerifiedServerMs: serverNowMs,
  });

  return {
    schemaVersion: 1,
    deviceId: params.deviceId,
    serverOffsetMs: params.serverOffsetMs,
    lastVerifiedServerMs: serverNowMs,
    highestObservedMs,
    session: { ...params.session },
    integrityHash,
  };
}

export type OfflineLicenseEvaluation =
  | {
      ok: true;
      session: OfflineSessionPayload & { hasValidLicense: boolean };
      serverOffsetMs: number;
      remainingMs: number;
      hasValidLicense: boolean;
      effectiveNowMs: number;
    }
  | {
      ok: false;
      reason: 'MISSING' | 'DEVICE_MISMATCH' | 'INTEGRITY_FAILED' | 'SUSPENDED';
    };

/**
 * Evaluates a cached offline license snapshot strictly against the current device ID,
 * integrity digest, and monotonic anti-clock-rollback watermark.
 */
export function evaluateOfflineLicenseSnapshot(
  snapshot: OfflineLicenseSnapshot | null,
  currentDeviceId: string,
  clientNowMs = Date.now(),
): OfflineLicenseEvaluation {
  if (!snapshot || snapshot.schemaVersion !== 1 || !snapshot.session?.userId) {
    return { ok: false, reason: 'MISSING' };
  }

  if (!currentDeviceId || snapshot.deviceId !== currentDeviceId) {
    return { ok: false, reason: 'DEVICE_MISMATCH' };
  }

  const expectedHash = computeOfflineIntegrityHash({
    deviceId: snapshot.deviceId,
    userId: snapshot.session.userId,
    username: snapshot.session.username,
    role: snapshot.session.role,
    licenseStatus: snapshot.session.licenseStatus,
    isLifetime: snapshot.session.isLifetime,
    licenseExpiresAt: snapshot.session.licenseExpiresAt,
    lastVerifiedServerMs: snapshot.lastVerifiedServerMs,
  });

  if (snapshot.integrityHash !== expectedHash) {
    return { ok: false, reason: 'INTEGRITY_FAILED' };
  }

  if (snapshot.session.licenseStatus === 'suspended') {
    return { ok: false, reason: 'SUSPENDED' };
  }

  const estimatedServerNowMs = clientNowMs + snapshot.serverOffsetMs;
  const effectiveNowMs = Math.max(
    estimatedServerNowMs,
    snapshot.lastVerifiedServerMs,
    snapshot.highestObservedMs,
  );

  const isUnlimited = snapshot.session.role === 'admin' || snapshot.session.isLifetime;
  const expiresMs = Date.parse(snapshot.session.licenseExpiresAt);
  const remainingMs = isUnlimited
    ? Number.MAX_SAFE_INTEGER
    : Number.isFinite(expiresMs)
      ? Math.max(0, expiresMs - effectiveNowMs)
      : 0;

  const hasValidLicense = isUnlimited || remainingMs > 0;
  const derivedStatus: LicenseStatus =
    !isUnlimited && !hasValidLicense && (snapshot.session.licenseStatus === 'trial' || snapshot.session.licenseStatus === 'active')
      ? 'expired'
      : snapshot.session.licenseStatus;

  return {
    ok: true,
    session: {
      ...snapshot.session,
      licenseStatus: derivedStatus,
      hasValidLicense,
    },
    serverOffsetMs: snapshot.serverOffsetMs,
    remainingMs,
    hasValidLicense,
    effectiveNowMs,
  };
}

export function loadOfflineLicenseSnapshot(): OfflineLicenseSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(OFFLINE_LICENSE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineLicenseSnapshot;
    if (!parsed || parsed.schemaVersion !== 1 || !parsed.session) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveOfflineLicenseSnapshot(params: {
  session: OfflineSessionPayload;
  deviceId: string;
  serverOffsetMs: number;
  clientNowMs?: number;
}): OfflineLicenseSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const existing = loadOfflineLicenseSnapshot();
    const prevWatermark =
      existing && existing.session.userId === params.session.userId && existing.deviceId === params.deviceId
        ? existing.highestObservedMs
        : 0;
    const snap = createOfflineLicenseSnapshot({
      ...params,
      previousHighestObservedMs: prevWatermark,
    });
    localStorage.setItem(OFFLINE_LICENSE_KEY, JSON.stringify(snap));
    return snap;
  } catch {
    return null;
  }
}

/**
 * Advances the monotonic observed timestamp watermark while the user runs offline
 * so rolling the OS clock backward cannot resurrect an expired license.
 */
export function touchOfflineWatermark(clientNowMs = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    const snap = loadOfflineLicenseSnapshot();
    if (!snap) return;
    const estimatedServerNow = Math.floor(clientNowMs + snap.serverOffsetMs);
    if (estimatedServerNow > snap.highestObservedMs) {
      snap.highestObservedMs = estimatedServerNow;
      localStorage.setItem(OFFLINE_LICENSE_KEY, JSON.stringify(snap));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearOfflineLicenseSnapshot(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(OFFLINE_LICENSE_KEY);
  } catch {
    // ignore
  }
}
