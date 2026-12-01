import releaseData from '../../release.json';

export interface AppReleaseInfo {
  versionName: string;
  version: string;
  build: string;
  releaseSequence: number;
  releaseDate: string;
  changelogMy: string[];
  changelogEn: string[];
}

export const CURRENT_RELEASE: AppReleaseInfo = {
  versionName: String(releaseData.versionName || 'EZ2D3D Pro V1.1'),
  version: String(releaseData.version || '1.1.0'),
  build: String(releaseData.build || 'Build 2a'),
  releaseSequence: Number(releaseData.releaseSequence || 101),
  releaseDate: String(releaseData.releaseDate || ''),
  changelogMy: Array.isArray(releaseData.changelogMy)
    ? releaseData.changelogMy.map((item) => String(item))
    : [],
  changelogEn: Array.isArray(releaseData.changelogEn)
    ? releaseData.changelogEn.map((item) => String(item))
    : [],
};

/**
 * Formats the standard concise badge shown on Login and EZ2D3D Home.
 * Example: "EZ2D3D Pro V1.1 · Build 2a"
 */
export function formatVersionBadge(release: Pick<AppReleaseInfo, 'versionName' | 'build'> = CURRENT_RELEASE): string {
  const name = release.versionName.trim();
  const build = release.build.trim();
  return build ? `${name} · ${build}` : name;
}

/**
 * Strictly validates an untrusted JSON payload fetched from `/version.json`.
 * Rejects HTML error pages, captive portals, or malformed payloads.
 */
export function parseRemoteReleaseJson(raw: unknown): AppReleaseInfo | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const versionName = typeof rec.versionName === 'string' ? rec.versionName.trim() : '';
  const build = typeof rec.build === 'string' ? rec.build.trim() : '';
  if (!versionName || !build) return null;

  const version = typeof rec.version === 'string' && rec.version.trim() ? rec.version.trim() : versionName;
  const releaseSequence =
    typeof rec.releaseSequence === 'number' && Number.isFinite(rec.releaseSequence)
      ? rec.releaseSequence
      : 0;
  const releaseDate = typeof rec.releaseDate === 'string' ? rec.releaseDate.trim() : '';

  const changelogMy = Array.isArray(rec.changelogMy)
    ? rec.changelogMy
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim())
    : [];
  const changelogEn = Array.isArray(rec.changelogEn)
    ? rec.changelogEn
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim())
    : [];

  return {
    versionName,
    version,
    build,
    releaseSequence,
    releaseDate,
    changelogMy,
    changelogEn,
  };
}

/**
 * Determines whether a validated remote release should prompt the user to update.
 * - If both carry positive `releaseSequence`, strictly requires `remote.releaseSequence > current.releaseSequence`
 *   (or same sequence with changed build/versionName in hotfix deploys).
 * - Otherwise compares normalized `versionName` or `build` inequality.
 */
export function isNewerRelease(current: AppReleaseInfo, remote: AppReleaseInfo): boolean {
  const curName = current.versionName.trim().toLowerCase();
  const remName = remote.versionName.trim().toLowerCase();
  const curBuild = current.build.trim().toLowerCase();
  const remBuild = remote.build.trim().toLowerCase();

  if (curName === remName && curBuild === remBuild) {
    return remote.releaseSequence > current.releaseSequence;
  }

  if (current.releaseSequence > 0 && remote.releaseSequence > 0) {
    if (remote.releaseSequence < current.releaseSequence) {
      return false;
    }
    return true;
  }

  return curName !== remName || curBuild !== remBuild;
}

export type UpdateCheckResult =
  | { status: 'offline' }
  | { status: 'up-to-date'; remote: AppReleaseInfo }
  | { status: 'update-available'; remote: AppReleaseInfo }
  | { status: 'error' };

export async function checkForAppUpdate(
  fetchImpl: typeof fetch = fetch,
  current: AppReleaseInfo = CURRENT_RELEASE,
): Promise<UpdateCheckResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline' };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 7000) : null;

  try {
    const res = await fetchImpl(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
      signal: controller?.signal,
    });
    if (!res.ok) return { status: 'error' };
    const ct = res.headers.get('content-type') || '';
    if (ct && !ct.toLowerCase().includes('json')) {
      return { status: 'error' };
    }
    const raw = await res.json();
    const remote = parseRemoteReleaseJson(raw);
    if (!remote) return { status: 'error' };

    if (isNewerRelease(current, remote)) {
      return { status: 'update-available', remote };
    }
    return { status: 'up-to-date', remote };
  } catch {
    return { status: 'error' };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

let swUpdateCallback: ((reloadPage?: boolean) => Promise<void>) | null = null;

export function registerSwUpdateHandler(fn: (reloadPage?: boolean) => Promise<void>): void {
  swUpdateCallback = fn;
}

/**
 * Applies a detected Cloudflare Pages update by activating any waiting Service Worker,
 * clearing stale runtime caches, and reloading the page cleanly to fetch the new build.
 */
export async function applyAppUpdate(): Promise<void> {
  try {
    if (swUpdateCallback) {
      await swUpdateCallback(true);
    }
  } catch {
    // fallback to manual cache refresh + reload below
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
    }
  } catch {
    // ignore SW errors in restricted frames
  }

  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
    }
  } catch {
    // ignore cache errors
  }

  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}
