// The author page's plain modules under node: resources/studio/save.js and theme-save.js, and
// the server-side runner's source. The document and opening functions moved to @webnubs/editor
// with their tests.
//
// Run from apps/php-host: node --test tests/js/studio.test.mjs
//
// None of them imports anything, so they run here exactly as they run in the page.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { discardContent, publishContent, saveContent } from '../../resources/studio/save.js';
import { saveTheme } from '../../resources/studio/theme-save.js';
import { placeholderAsset, sampleRecording, sampleVideo } from '../../resources/studio/placeholder.js';

const TARGET = Object.freeze({ url: '/author/content/c/widgets/w', csrfToken: 'token-123' });

/** A fetch that records its calls and answers with the given responder. */
function fakeFetch(responder) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    return responder(url, init);
  };
  impl.calls = calls;
  return impl;
}

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
  };
}

// saveContent ---------------------------------------------------------------------------------

test('saveContent sends one PUT with the token, credentials and a body holding the whole content', async () => {
  const fetchImpl = fakeFetch(() => response(200, { ok: true }));

  await saveContent(fetchImpl, TARGET, { widgets: [] });

  assert.equal(fetchImpl.calls.length, 1);
  const [{ url, init }] = fetchImpl.calls;
  assert.equal(url, TARGET.url);
  assert.equal(init.method, 'PUT');
  assert.equal(init.credentials, 'same-origin');
  assert.equal(init.headers['X-CSRF-TOKEN'], 'token-123');
  assert.equal(init.headers.Accept, 'application/json');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.equal(init.body, '{"content":{"widgets":[]}}');
});

test('saveContent answers ok only for a 200 whose body is exactly {ok: true}', async () => {
  assert.deepEqual(await saveContent(fakeFetch(() => response(200, { ok: true })), TARGET, { widgets: [] }), {
    ok: true,
  });
  assert.deepEqual(
    await saveContent(fakeFetch(() => response(200, { ok: true, extra: 1 })), TARGET, { widgets: [] }),
    { ok: false, reason: 'transport', status: 200 },
  );
  assert.deepEqual(
    await saveContent(fakeFetch(() => response(200, { ok: 'true' })), TARGET, { widgets: [] }),
    { ok: false, reason: 'transport', status: 200 },
  );
});

test('saveContent passes a refusal of the exact shape through', async () => {
  const refusal = { ok: false, reason: 'needs-attention', problems: [{ pointer: '/stem', message: 'needs a value' }] };

  assert.deepEqual(await saveContent(fakeFetch(() => response(200, refusal)), TARGET, { widgets: [] }), refusal);
});

test("saveContent passes the host's whole-document refusal through, with its message and whole-document pointers", async () => {
  const refusal = {
    ok: false,
    reason: 'invalid',
    rule: 'envelope:config-slot-missing',
    message: 'The settings lack a slot. Nothing was saved.',
    problems: [{ rule: 'envelope:config-slot-missing', pointer: '/widgets/0/slots/1', message: 'The settings lack a slot.', widgetId: 'stepper-a' }],
  };

  assert.deepEqual(await saveContent(fakeFetch(() => response(200, refusal)), TARGET, { widgets: [] }), {
    ok: false,
    reason: 'invalid',
    message: 'The settings lack a slot. Nothing was saved.',
    problems: [{ pointer: '/widgets/0/slots/1', message: 'The settings lack a slot.' }],
  });
});

test('saveContent turns a wrong-shape 200 into transport', async () => {
  for (const body of [
    { ok: false, reason: 'invalid' },
    { ok: false, reason: '', problems: [] },
    { ok: false, reason: 'invalid', problems: [{ pointer: 1, message: 'x' }] },
    { ok: false, reason: 'invalid', problems: [{ pointer: '', message: 'x', extra: 1 }] },
    { ok: false, reason: 'invalid', problems: {} },
    [],
    null,
    'not json at all',
  ]) {
    const fetchImpl = fakeFetch(() =>
      body === 'not json at all'
        ? { ok: true, status: 200, json: async () => JSON.parse('not json') }
        : response(200, body),
    );
    assert.deepEqual(await saveContent(fetchImpl, TARGET, { widgets: [] }), {
      ok: false,
      reason: 'transport',
      status: 200,
    });
  }
});

test('saveContent turns 419, 422 and 503 into transport with their status', async () => {
  for (const status of [419, 422, 503, 500, 404]) {
    assert.deepEqual(
      await saveContent(fakeFetch(() => response(status, { ok: false, reason: 'x', problems: [] })), TARGET, {
        config: {},
        configVersion: 1,
      }),
      { ok: false, reason: 'transport', status },
    );
  }
});

test('saveContent turns a rejected fetch into transport with a null status, and never throws', async () => {
  const rejecting = async () => {
    throw new TypeError('Failed to fetch');
  };
  assert.deepEqual(await saveContent(rejecting, TARGET, { widgets: [] }), {
    ok: false,
    reason: 'transport',
    status: null,
  });

  const throwingSync = () => {
    throw new Error('sync');
  };
  assert.deepEqual(await saveContent(throwingSync, TARGET, { widgets: [] }), {
    ok: false,
    reason: 'transport',
    status: null,
  });
});

// the server-side runner ---------------------------------------------------------------------

test("the server-side runner imports the editor's built open entry", () => {
  const runner = readFileSync(new URL('../../scripts/run-migrations.mjs', import.meta.url), 'utf8');

  assert.match(runner, /recordsFrom\(await import\(input\.recordsModule\)\)/);
  assert.match(runner, /await import\(pathToFileURL\(openEntryFile\)\.href\)/);
  assert.doesNotMatch(runner, /resources\/studio|studio-harness|registerHooks/);
});

test('the server-side runner opens through resolveBundle, as the editor does, before openEntry', () => {
  const runner = readFileSync(new URL('../../scripts/run-migrations.mjs', import.meta.url), 'utf8');

  assert.match(runner, /\{ BUNDLE_STATE, openEntry, recordsFrom, resolveBundle \} = await import\(/);
  assert.match(runner, /await resolveBundle\(/);
  assert.ok(runner.indexOf('await resolveBundle(') < runner.indexOf('openEntry(\n'), 'openEntry runs only on a ready bundle');
});

// saveTheme ---------------------------------------------------------------------------------

const THEME_TARGET = Object.freeze({ url: '/author/widgets/theme', csrfToken: 'token-456' });

test('saveTheme sends one PUT of exactly {path, values, authorTheming}, with the token', async () => {
  const fetchImpl = fakeFetch(() => response(200, { ok: true }));
  await saveTheme(fetchImpl, THEME_TARGET, { path: 'widgets/x.js', values: {}, authorTheming: false, extra: 1 });
  assert.equal(fetchImpl.calls.length, 1);
  const { url, init } = fetchImpl.calls[0];
  assert.equal(url, '/author/widgets/theme');
  assert.equal(init.method, 'PUT');
  assert.equal(init.credentials, 'same-origin');
  assert.equal(init.headers['X-CSRF-TOKEN'], 'token-456');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.equal(init.body, '{"path":"widgets/x.js","values":{},"authorTheming":false}');
});

test('saveTheme answers ok only for a 200 whose body is exactly {ok: true}', async () => {
  assert.deepEqual(
    await saveTheme(fakeFetch(() => response(200, { ok: true })), THEME_TARGET, { path: 'p', values: {}, authorTheming: true }),
    { ok: true },
  );
  assert.deepEqual(
    await saveTheme(fakeFetch(() => response(200, { ok: true, more: 1 })), THEME_TARGET, { path: 'p', values: {}, authorTheming: true }),
    { ok: false, reason: 'transport', status: 200 },
  );
});

test("saveTheme passes the server's reason through for a 422, and turns anything else into transport", async () => {
  assert.deepEqual(
    await saveTheme(fakeFetch(() => response(422, { ok: false, reason: 'not-installed' })), THEME_TARGET, { path: 'p', values: {}, authorTheming: true }),
    { ok: false, reason: 'not-installed', status: 422 },
  );
  assert.deepEqual(
    await saveTheme(fakeFetch(() => response(419, 'not json')), THEME_TARGET, { path: 'p', values: {}, authorTheming: true }),
    { ok: false, reason: 'transport', status: 419 },
  );
  const rejecting = async () => {
    throw new TypeError('offline');
  };
  assert.deepEqual(await saveTheme(rejecting, THEME_TARGET, { path: 'p', values: {}, authorTheming: true }), {
    ok: false,
    reason: 'transport',
    status: null,
  });
});


// publishContent --------------------------------------------------------------------------

test('publishContent posts {} with the token and answers ok only for a 200 {ok: true}', async () => {
  const fetchImpl = fakeFetch(() => response(200, { ok: true }));
  assert.deepEqual(await publishContent(fetchImpl, { url: '/p', csrfToken: 't' }), { ok: true });
  const [{ url, init }] = fetchImpl.calls;
  assert.equal(url, '/p');
  assert.equal(init.method, 'POST');
  assert.equal(init.body, '{}');
  assert.equal(init.headers['X-CSRF-TOKEN'], 't');
  assert.equal(init.credentials, 'same-origin');
});

test("publishContent passes the host's refusal through, and never throws", async () => {
  const refusal = { ok: false, rule: 'MIGRATE-044', message: 'Needs attention.', problems: [{ pointer: '/widgets/0/config/stem', message: 'x', rule: 'MIGRATE-044' }] };
  assert.deepEqual(await publishContent(fakeFetch(() => response(200, refusal)), { url: '/p', csrfToken: 't' }), {
    ok: false,
    message: 'Needs attention.',
    problems: [{ pointer: '/widgets/0/config/stem', message: 'x' }],
  });

  const rejecting = async () => {
    throw new TypeError('Failed to fetch');
  };
  assert.deepEqual(await publishContent(rejecting, { url: '/p', csrfToken: 't' }), { ok: false, reason: 'transport', status: null });
  assert.deepEqual(
    await publishContent(fakeFetch(() => ({ ok: true, status: 200, json: async () => JSON.parse('nope') })), { url: '/p', csrfToken: 't' }),
    { ok: false, reason: 'transport', status: 200 },
  );
  assert.deepEqual(await publishContent(fakeFetch(() => response(503, { ok: false })), { url: '/p', csrfToken: 't' }), {
    ok: false,
    reason: 'transport',
    status: 503,
  });
});

// discardContent --------------------------------------------------------------------------

test('discardContent posts {} with the token, answers ok for a 200 {ok: true}, and never throws', async () => {
  const fetchImpl = fakeFetch(() => response(200, { ok: true }));
  assert.deepEqual(await discardContent(fetchImpl, { url: '/d', csrfToken: 't' }), { ok: true });
  const [{ url, init }] = fetchImpl.calls;
  assert.equal(url, '/d');
  assert.equal(init.method, 'POST');
  assert.equal(init.body, '{}');
  assert.equal(init.headers['X-CSRF-TOKEN'], 't');

  const rejecting = async () => {
    throw new TypeError('Failed to fetch');
  };
  assert.deepEqual(await discardContent(rejecting, { url: '/d', csrfToken: 't' }), { ok: false, reason: 'transport', status: null });
});

// ── The placeholder image the author page's "Choose an asset" offers ──────────────────────────

const PLACEHOLDER = Object.freeze({ url: 'https://host.test/placeholder', maxSide: 4000 });

test('placeholderAsset: the address this host draws at, with the record that vouches for it', () => {
  assert.deepEqual(placeholderAsset(PLACEHOLDER, 800, 600), {
    asset: {
      src: 'https://host.test/placeholder/800x600',
      alt: 'Placeholder image, 800 by 600',
    },
    attribution: {
      title: 'Placeholder image, 800 by 600',
      author: 'WebNubs contributors',
      license: 'Apache-2.0',
    },
  });
});

test('placeholderAsset: a size typed as text is read as a whole number', () => {
  assert.equal(placeholderAsset(PLACEHOLDER, '320', ' 200 ').asset.src, 'https://host.test/placeholder/320x200');
});

test('placeholderAsset: nothing for a size this host will not draw', () => {
  for (const [width, height] of [
    [0, 600],
    [800, 0],
    [4001, 600],
    [800, 4001],
    [12.5, 600],
    [-5, 600],
    ['', 600],
    ['abc', 600],
    [NaN, 600],
    [undefined, 600],
    ['1e3', 600],
    ['0800', 600],
  ]) {
    assert.equal(placeholderAsset(PLACEHOLDER, width, height), null, `${width} by ${height}`);
  }
  assert.notEqual(placeholderAsset(PLACEHOLDER, 4000, 1), null);
});

test('placeholderAsset: nothing when the host offers no placeholder', () => {
  assert.equal(placeholderAsset(null, 800, 600), null);
  assert.equal(placeholderAsset(undefined, 800, 600), null);
});

test('sampleRecording: this host\'s one recording, with the record that vouches for it', () => {
  assert.deepEqual(
    sampleRecording({ ...PLACEHOLDER, recording: 'https://host.test/demo-media/three-notes.wav' }),
    {
      asset: {
        src: 'https://host.test/demo-media/three-notes.wav',
        transcript:
          'Three notes played one after another, each for two seconds:\n\n' +
          '1. a **low** note (C);\n2. a middle note (E);\n3. a high note (G).\n\nNobody speaks.',
      },
      attribution: { title: 'Three notes', author: 'WebNubs contributors', license: 'Apache-2.0' },
    },
  );
});

test('sampleRecording: nothing where the host offers none', () => {
  for (const placeholder of [null, undefined, PLACEHOLDER, { ...PLACEHOLDER, recording: '' }, { ...PLACEHOLDER, recording: 7 }]) {
    assert.equal(sampleRecording(placeholder), null);
  }
});

test('sampleVideo: this host\'s one video, with its captions, poster, transcript and record', () => {
  const picked = sampleVideo({
    ...PLACEHOLDER,
    video: 'https://host.test/demo-media/counting.mp4',
    captions: {
      en: 'https://host.test/demo-media/counting.en.vtt',
      es: 'https://host.test/demo-media/counting.es.vtt',
    },
  });
  assert.deepEqual(picked.asset.tracks, [
    { src: 'https://host.test/demo-media/counting.en.vtt', lang: 'en', label: 'English' },
    { src: 'https://host.test/demo-media/counting.es.vtt', lang: 'es', label: 'Español', kind: 'subtitles' },
  ]);
  assert.equal(picked.asset.src, 'https://host.test/demo-media/counting.mp4');
  assert.equal(picked.asset.poster, 'https://host.test/placeholder/640x360');
  assert.match(picked.asset.transcript, /Nobody speaks/);
  assert.deepEqual(picked.attribution, {
    title: 'Test pattern with a counter',
    author: 'WebNubs contributors',
    license: 'Apache-2.0',
  });
});

test('sampleVideo: nothing where the host offers none, and no track without a caption file', () => {
  for (const placeholder of [null, undefined, PLACEHOLDER, { ...PLACEHOLDER, video: '' }]) {
    assert.equal(sampleVideo(placeholder), null);
  }
  assert.deepEqual(
    sampleVideo({ ...PLACEHOLDER, video: 'https://host.test/demo-media/counting.mp4' }).asset.tracks,
    [],
  );
});
