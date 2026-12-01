import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRENT_RELEASE,
  checkForAppUpdate,
  formatVersionBadge,
  isNewerRelease,
  parseRemoteReleaseJson,
} from './appVersion';

test('CURRENT_RELEASE matches EZ2D3D Pro V1.1 Build 2a with Myanmar changelog', () => {
  assert.equal(CURRENT_RELEASE.versionName, 'EZ2D3D Pro V1.1');
  assert.equal(CURRENT_RELEASE.build, 'Build 2a');
  assert.equal(formatVersionBadge(CURRENT_RELEASE), 'EZ2D3D Pro V1.1 · Build 2a');
  assert.ok(CURRENT_RELEASE.changelogMy.length >= 2);
});

test('parseRemoteReleaseJson validates valid release manifest and rejects malformed/HTML payloads', () => {
  assert.equal(parseRemoteReleaseJson(null), null);
  assert.equal(parseRemoteReleaseJson('<!doctype html>'), null);
  assert.equal(parseRemoteReleaseJson({ versionName: 'Only Name' }), null);

  const parsed = parseRemoteReleaseJson({
    versionName: 'EZ2D3D Pro V1.2',
    build: 'Build 2b',
    releaseSequence: 102,
    releaseDate: '2026-12-05',
    changelogMy: ['အမြန်နှုန်း မြှင့်တင်ထားသည်', ''],
  });
  assert.ok(parsed);
  assert.equal(parsed.versionName, 'EZ2D3D Pro V1.2');
  assert.equal(parsed.build, 'Build 2b');
  assert.equal(parsed.releaseSequence, 102);
  assert.deepEqual(parsed.changelogMy, ['အမြန်နှုန်း မြှင့်တင်ထားသည်']);
});

test('isNewerRelease detects newer builds and avoids downgrades or identical releases', () => {
  assert.equal(isNewerRelease(CURRENT_RELEASE, { ...CURRENT_RELEASE }), false);

  // Newer build with higher sequence
  assert.equal(
    isNewerRelease(CURRENT_RELEASE, {
      ...CURRENT_RELEASE,
      build: 'Build 2b',
      releaseSequence: CURRENT_RELEASE.releaseSequence + 1,
    }),
    true,
  );

  // Hotfix with same sequence but updated build label
  assert.equal(
    isNewerRelease(CURRENT_RELEASE, {
      ...CURRENT_RELEASE,
      build: 'Build 2b',
      releaseSequence: CURRENT_RELEASE.releaseSequence,
    }),
    true,
  );

  // Older cached CDN rollback should NOT trigger false update prompt
  assert.equal(
    isNewerRelease(CURRENT_RELEASE, {
      ...CURRENT_RELEASE,
      versionName: 'EZ2D3D Pro V1.0',
      build: 'Build 1a',
      releaseSequence: CURRENT_RELEASE.releaseSequence - 1,
    }),
    false,
  );
});

test('checkForAppUpdate detects remote update and rejects non-JSON responses', async () => {
  const mockNewFetch = (async () =>
    new Response(
      JSON.stringify({
        versionName: 'EZ2D3D Pro V1.2',
        build: 'Build 3a',
        releaseSequence: CURRENT_RELEASE.releaseSequence + 1,
        releaseDate: '2026-12-10',
        changelogMy: ['စာရင်းချုပ်အသစ် ထည့်သွင်းထားပါသည်'],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )) as unknown as typeof fetch;

  const resNew = await checkForAppUpdate(mockNewFetch, CURRENT_RELEASE);
  assert.equal(resNew.status, 'update-available');
  if (resNew.status === 'update-available') {
    assert.equal(resNew.remote.versionName, 'EZ2D3D Pro V1.2');
    assert.equal(resNew.remote.build, 'Build 3a');
  }

  const mockHtmlFetch = (async () =>
    new Response('<html><body>Portal</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    })) as unknown as typeof fetch;

  const resHtml = await checkForAppUpdate(mockHtmlFetch, CURRENT_RELEASE);
  assert.equal(resHtml.status, 'error');
});
