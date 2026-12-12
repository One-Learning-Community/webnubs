// The author page's plain modules under node: resources/studio/save.js, document.js and
// records.js.
//
// Run from apps/php-host: node --test tests/js/studio.test.mjs
//
// None of them imports anything, so they run here exactly as they run in the page.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { PublishRefused, saveEntry } from '../../resources/studio/save.js';
import { applyChange, labelKeyAt, localProblems, readAt, withEntryConfig } from '../../resources/studio/document.js';
import { recordsFrom } from '../../resources/studio/records.js';
import { saveTheme } from '../../resources/studio/theme-save.js';

const MCQ_SCHEMA = JSON.parse(readFileSync(new URL('../../../../widgets/mcq/form-schema.json', import.meta.url), 'utf8'));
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

// saveEntry ---------------------------------------------------------------------------------

test('saveEntry sends one PUT with the token, credentials and a body that keeps {}', async () => {
  const fetchImpl = fakeFetch(() => response(200, { ok: true }));

  await saveEntry(fetchImpl, TARGET, { config: {}, configVersion: 1 });

  assert.equal(fetchImpl.calls.length, 1);
  const [{ url, init }] = fetchImpl.calls;
  assert.equal(url, TARGET.url);
  assert.equal(init.method, 'PUT');
  assert.equal(init.credentials, 'same-origin');
  assert.equal(init.headers['X-CSRF-TOKEN'], 'token-123');
  assert.equal(init.headers.Accept, 'application/json');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.equal(init.body, '{"config":{},"configVersion":1}');
});

test('saveEntry answers ok only for a 200 whose body is exactly {ok: true}', async () => {
  assert.deepEqual(await saveEntry(fakeFetch(() => response(200, { ok: true })), TARGET, { config: {}, configVersion: 1 }), {
    ok: true,
  });
  assert.deepEqual(
    await saveEntry(fakeFetch(() => response(200, { ok: true, extra: 1 })), TARGET, { config: {}, configVersion: 1 }),
    { ok: false, reason: 'transport', status: 200 },
  );
  assert.deepEqual(
    await saveEntry(fakeFetch(() => response(200, { ok: 'true' })), TARGET, { config: {}, configVersion: 1 }),
    { ok: false, reason: 'transport', status: 200 },
  );
});

test('saveEntry passes a refusal of the exact shape through', async () => {
  const refusal = { ok: false, reason: 'needs-attention', problems: [{ pointer: '/stem', message: 'needs a value' }] };

  assert.deepEqual(await saveEntry(fakeFetch(() => response(200, refusal)), TARGET, { config: {}, configVersion: 1 }), refusal);
});

test('saveEntry turns a wrong-shape 200 into transport', async () => {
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
    assert.deepEqual(await saveEntry(fetchImpl, TARGET, { config: {}, configVersion: 1 }), {
      ok: false,
      reason: 'transport',
      status: 200,
    });
  }
});

test('saveEntry turns 419, 422 and 503 into transport with their status', async () => {
  for (const status of [419, 422, 503, 500, 404]) {
    assert.deepEqual(
      await saveEntry(fakeFetch(() => response(status, { ok: false, reason: 'x', problems: [] })), TARGET, {
        config: {},
        configVersion: 1,
      }),
      { ok: false, reason: 'transport', status },
    );
  }
});

test('saveEntry turns a rejected fetch into transport with a null status, and never throws', async () => {
  const rejecting = async () => {
    throw new TypeError('Failed to fetch');
  };
  assert.deepEqual(await saveEntry(rejecting, TARGET, { config: {}, configVersion: 1 }), {
    ok: false,
    reason: 'transport',
    status: null,
  });

  const throwingSync = () => {
    throw new Error('sync');
  };
  assert.deepEqual(await saveEntry(throwingSync, TARGET, { config: {}, configVersion: 1 }), {
    ok: false,
    reason: 'transport',
    status: null,
  });
});

test('PublishRefused carries the outcome and is an Error', () => {
  const outcome = { ok: false, reason: 'invalid', problems: [] };
  const error = new PublishRefused(outcome);

  assert.ok(error instanceof Error);
  assert.equal(error.name, 'PublishRefused');
  assert.equal(error.outcome, outcome);
});

// labelKeyAt ------------------------------------------------------------------------------

test('labelKeyAt reads the x-grout label key at a pointer', () => {
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/stem'), 'mcq.stem.label');
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/options'), 'mcq.options.label');
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/options/0/id'), 'mcq.option.id.label');
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/feedbackBands/3/feedback'), 'mcq.band.feedback.label');
  assert.equal(labelKeyAt(MCQ_SCHEMA, ''), null);
});

test('labelKeyAt follows a same-document $ref into $defs and unescapes tokens', () => {
  const schema = {
    type: 'object',
    $defs: { card: { type: 'object', properties: { 'a/b~c': { type: 'string', 'x-grout': { label: 'card.odd' } } } } },
    properties: {
      cards: { type: 'array', items: { $ref: '#/$defs/card' } },
      one: { $ref: '#/$defs/card' },
    },
  };

  assert.equal(labelKeyAt(schema, '/cards/2/a~1b~0c'), 'card.odd');
  assert.equal(labelKeyAt(schema, '/one/a~1b~0c'), 'card.odd');
});

test('labelKeyAt answers null for inherited, unknown and accessor-bearing positions', () => {
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/constructor'), null);
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/__proto__'), null);
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/toString'), null);
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/nope'), null);
  assert.equal(labelKeyAt(MCQ_SCHEMA, '/stem/deeper'), null);
  assert.equal(labelKeyAt({ properties: { a: { $ref: '#/$defs/toString' } } }, '/a'), null);
  assert.equal(labelKeyAt(null, '/a'), null);
  assert.equal(labelKeyAt(MCQ_SCHEMA, 7), null);

  let ran = false;
  const getter = {
    properties: {
      get a() {
        ran = true;
        return { 'x-grout': { label: 'never' } };
      },
    },
  };
  assert.equal(labelKeyAt(getter, '/a'), null);
  const labelGetter = {
    properties: {
      a: {
        'x-grout': {
          get label() {
            ran = true;
            return 'never';
          },
        },
      },
    },
  };
  assert.equal(labelKeyAt(labelGetter, '/a'), null);
  assert.equal(ran, false, 'no accessor was invoked');
});

// applyChange -----------------------------------------------------------------------------

test('applyChange writes a scalar and never mutates its input', () => {
  const config = { stem: 'a', options: [{ id: 'x' }] };
  const frozen = JSON.stringify(config);

  const next = applyChange(config, { pointer: '/stem', value: 'b' });

  assert.deepEqual(next, { stem: 'b', options: [{ id: 'x' }] });
  assert.equal(JSON.stringify(config), frozen);
  assert.notEqual(next.options, config.options, 'a fresh structure, not shared');
});

test('applyChange creates containers under an absent parent as the editor does', () => {
  assert.deepEqual(applyChange({}, { pointer: '/bands/0/from', value: 0 }), { bands: [{ from: 0 }] });
  assert.deepEqual(applyChange({}, { pointer: '/a/b', value: 1 }), { a: { b: 1 } });
  assert.deepEqual(applyChange(undefined, { pointer: '/0', value: 'z' }), ['z']);
  assert.deepEqual(applyChange({ 'a/b': { '~': 1 } }, { pointer: '/a~1b/~0', value: 2 }), { 'a/b': { '~': 2 } });
});

test('applyChange replaces a subtree on an ancestor write, and the whole document at ""', () => {
  const config = { options: [{ id: 'x' }, { id: 'y' }] };

  assert.deepEqual(applyChange(config, { pointer: '/options', value: [{ id: 'y' }] }), { options: [{ id: 'y' }] });
  assert.deepEqual(applyChange(config, { pointer: '', value: { other: true } }), { other: true });
});

test('applyChange keeps {} and {"0": "z"} objects', () => {
  const empty = applyChange({ a: 1 }, { pointer: '/a', value: {} });
  assert.equal(JSON.stringify(empty), '{"a":{}}');
  const numeric = applyChange({}, { pointer: '/m', value: { 0: 'z' } });
  assert.equal(JSON.stringify(numeric), '{"m":{"0":"z"}}');
  assert.ok(!Array.isArray(numeric.m));
});

test('applyChange writes __proto__ and constructor as own data and never touches a prototype', () => {
  const next = applyChange({}, { pointer: '/__proto__/polluted', value: 'yes' });
  assert.equal({}.polluted, undefined, 'Object.prototype is untouched');
  assert.ok(Object.hasOwn(next, '__proto__'));
  assert.equal(Object.getPrototypeOf(next), Object.prototype);
  assert.equal(JSON.stringify(next), '{"__proto__":{"polluted":"yes"}}');

  const ctor = applyChange({}, { pointer: '/constructor', value: 1 });
  assert.ok(Object.hasOwn(ctor, 'constructor'));
  assert.equal(ctor.constructor, 1);

  const parsed = JSON.parse('{"__proto__":{"a":1}}');
  const cloned = applyChange(parsed, { pointer: '/b', value: 2 });
  assert.equal(JSON.stringify(cloned), '{"__proto__":{"a":1},"b":2}');
  assert.equal(Object.getPrototypeOf(cloned), Object.prototype);
});

test('applyChange clones the written value in, so nothing aliases the caller', () => {
  const value = { id: 'x' };
  const next = applyChange({}, { pointer: '/o', value });
  value.id = 'mutated';
  assert.equal(next.o.id, 'x');
});

// withEntryConfig -------------------------------------------------------------------------

test('withEntryConfig replaces only the named entry\'s config and configVersion', () => {
  const content = {
    schemaVersion: 1,
    contentInstanceId: 'c',
    widgets: [
      { widgetId: 'a', module: { path: './a' }, config: { x: 1 }, configVersion: 2, slots: [] },
      { widgetId: 'b', module: { path: './b' }, config: { y: 1 }, configVersion: 1 },
    ],
  };
  const frozen = JSON.stringify(content);

  const next = withEntryConfig(content, 'a', {}, 1);

  assert.equal(JSON.stringify(content), frozen, 'the input is untouched');
  assert.equal(
    JSON.stringify(next),
    '{"schemaVersion":1,"contentInstanceId":"c","widgets":[{"widgetId":"a","module":{"path":"./a"},"config":{},"configVersion":1,"slots":[]},{"widgetId":"b","module":{"path":"./b"},"config":{"y":1},"configVersion":1}]}',
  );
  assert.equal(next.widgets[1], content.widgets[1], 'other entries are passed through');
});

// readAt and localProblems ----------------------------------------------------------------

test('readAt reads own data at a pointer and nothing inherited', () => {
  const config = { options: [{ id: '' }], 'a/b': { '~': 1 } };
  assert.equal(readAt(config, '/options/0/id'), '');
  assert.equal(readAt(config, '/a~1b/~0'), 1);
  assert.equal(readAt(config, ''), config);
  assert.equal(readAt(config, '/constructor'), undefined);
  assert.equal(readAt(config, '/options/5/id'), undefined);
  assert.equal(readAt(null, '/x'), undefined);
});

test('localProblems names each invalid pointer once, in the field chrome\'s words when there are some', () => {
  const config = { options: [{ id: '' }], stem: 'x' };
  const verdict = {
    valid: false,
    errors: [
      { instancePath: '/options/0/id', message: 'must NOT have fewer than 1 characters' },
      { instancePath: '/options/0/id', message: 'duplicate of the same pointer' },
      { instancePath: '/feedbackBands', message: 'must contain at least 1 valid item(s)' },
    ],
  };
  const asked = [];
  const messageFor = (pointer, value) => {
    asked.push([pointer, value]);
    return pointer === '/options/0/id' ? 'Option ID needs at least 1 character.' : null;
  };

  assert.deepEqual(localProblems(verdict, config, messageFor), [
    { pointer: '/options/0/id', message: 'Option ID needs at least 1 character.' },
    { pointer: '/feedbackBands', message: 'must contain at least 1 valid item(s)' },
  ]);
  assert.deepEqual(asked[0], ['/options/0/id', '']);
});

test('localProblems never answers an empty list for a refused form', () => {
  assert.deepEqual(localProblems({ valid: true, errors: [] }, {}, () => null), [
    { pointer: '', message: 'Some fields are marked as not valid in the form.' },
  ]);
});

test('localProblems drops a wrapper error on an ancestor of a listed pointer', () => {
  const verdict = {
    valid: false,
    errors: [
      { instancePath: '', message: 'Property "options" does not match schema.' },
      { instancePath: '/options', message: 'Items did not match schema.' },
      { instancePath: '/options/0', message: 'Property "id" does not match schema.' },
      { instancePath: '/options/0/id', message: 'String is too short (0 < 1).' },
      { instancePath: '/feedbackBands', message: 'Array has too few items.' },
    ],
  };

  assert.deepEqual(
    localProblems(verdict, {}, () => null).map((p) => p.pointer),
    ['/options/0/id', '/feedbackBands'],
  );
});

// recordsFrom -------------------------------------------------------------------------------

test('recordsFrom returns a migrations entry\'s `migrations` export exactly as exported', () => {
  const records = [{ version: 2, changelog: 'c', migrate: (c) => c }];
  assert.equal(recordsFrom({ migrations: records }), records);
  // The binding is only read here. A missing or non-array `migrations` is refused one step
  // later, by the reference studio's resolveBundle, on the page and in the server-side runner
  // alike (next test), so the author sees the could-not-be-built state naming the artifact.
  assert.equal(recordsFrom({ records }), undefined);
  assert.equal(recordsFrom({ migrations: 'x' }), 'x');
});

test('the page\'s loadInputs and the server-side runner both take records through recordsFrom', () => {
  const open = readFileSync(new URL('../../resources/studio/open.js', import.meta.url), 'utf8');
  const runner = readFileSync(new URL('../../scripts/run-migrations.mjs', import.meta.url), 'utf8');

  assert.match(open, /import \{ recordsFrom \} from '\.\/records\.js';/);
  assert.match(open, /migrations = recordsFrom\(await import\(/);
  assert.doesNotMatch(open, /\)\)\.migrations/, 'loadInputs reads the binding itself again');
  assert.match(runner, /recordsFrom\(await import\(input\.recordsModule\)\)/);
  assert.match(runner, /new URL\('records\.js', studioUrl\)/);
  assert.match(runner, /new URL\('open\.js', studioUrl\)/);
});

test('the server-side runner opens through resolveBundle, as the page does, before openEntry', () => {
  const page = readFileSync(new URL('../../resources/studio/AuthorPage.vue', import.meta.url), 'utf8');
  const runner = readFileSync(new URL('../../scripts/run-migrations.mjs', import.meta.url), 'utf8');

  assert.match(page, /import \{ BUNDLE_STATE, resolveBundle \} from '\.\.\/\.\.\/\.\.\/studio-harness\/src\/bundle\.js';/);
  assert.match(page, /resolveBundle\(\(\) => loadInputs\(data\.files\)/);
  assert.match(runner, /new URL\('bundle\.js', harnessUrl\)/);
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

// the entry's tokens ------------------------------------------------------------------------

test('saveEntry sends tokens when given, and no tokens key when not', async () => {
  const withTokens = fakeFetch(() => response(200, { ok: true }));
  await saveEntry(withTokens, TARGET, { config: {}, configVersion: 1, tokens: { '--x': '1px' } });
  assert.equal(withTokens.calls[0].init.body, '{"config":{},"configVersion":1,"tokens":{"--x":"1px"}}');

  const empty = fakeFetch(() => response(200, { ok: true }));
  await saveEntry(empty, TARGET, { config: {}, configVersion: 1, tokens: {} });
  assert.equal(empty.calls[0].init.body, '{"config":{},"configVersion":1,"tokens":{}}');

  const without = fakeFetch(() => response(200, { ok: true }));
  await saveEntry(without, TARGET, { config: {}, configVersion: 1 });
  assert.equal(without.calls[0].init.body, '{"config":{},"configVersion":1}');
});

test("withEntryConfig sets the entry's tokens when given, removes them for {}, and leaves them otherwise", () => {
  const content = { widgets: [{ widgetId: 'a', config: {}, configVersion: 1, tokens: { '--old': '1px' } }, { widgetId: 'b' }] };

  assert.deepEqual(withEntryConfig(content, 'a', {}, 1, { '--x': '2px' }).widgets[0].tokens, { '--x': '2px' });
  assert.equal('tokens' in withEntryConfig(content, 'a', {}, 1, {}).widgets[0], false);
  assert.deepEqual(withEntryConfig(content, 'a', {}, 1).widgets[0].tokens, { '--old': '1px' });
  assert.deepEqual(withEntryConfig(content, 'a', {}, 1, { '--x': '2px' }).widgets[1], { widgetId: 'b' });
});
