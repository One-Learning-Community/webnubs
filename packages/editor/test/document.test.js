// The editor's plain document functions, under node: labels at a pointer, folding an edit into
// the document, setting one entry's config in a preview document, and listing invalid fields.
// Moved with document.js from grout-host's author page; the cases are unchanged.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

import { applyChange, labelKeyAt, localProblems, readAt, withEntryConfig } from '../src/document.js';

const MCQ_SCHEMA = JSON.parse(readFileSync(new URL('../../../widgets/mcq/form-schema.json', import.meta.url), 'utf8'));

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

test('localProblems names a missing required property at its own pointer, not its object\'s', () => {
  const verdict = {
    valid: false,
    errors: [
      { instancePath: '', keyword: 'required', message: 'Instance does not have required property "stem".' },
      { instancePath: '/options/0', keyword: 'required', message: 'Instance does not have required property "a/b".' },
      { instancePath: '/options', message: 'Items did not match schema.' },
    ],
  };
  const asked = [];
  const messageFor = (pointer, value) => {
    asked.push([pointer, value]);
    return pointer === '/stem' ? 'Question needs a value.' : null;
  };

  assert.deepEqual(localProblems(verdict, { options: [{}] }, messageFor), [
    { pointer: '/stem', message: 'Question needs a value.' },
    { pointer: '/options/0/a~1b', message: 'Instance does not have required property "a/b".' },
  ]);
  assert.deepEqual(asked[0], ['/stem', undefined]);
});

test("withEntryConfig sets the entry's tokens when given, removes them for {}, and leaves them otherwise", () => {
  const content = { widgets: [{ widgetId: 'a', config: {}, configVersion: 1, tokens: { '--old': '1px' } }, { widgetId: 'b' }] };

  assert.deepEqual(withEntryConfig(content, 'a', {}, 1, { '--x': '2px' }).widgets[0].tokens, { '--x': '2px' });
  assert.equal('tokens' in withEntryConfig(content, 'a', {}, 1, {}).widgets[0], false);
  assert.deepEqual(withEntryConfig(content, 'a', {}, 1).widgets[0].tokens, { '--old': '1px' });
  assert.deepEqual(withEntryConfig(content, 'a', {}, 1, { '--x': '2px' }).widgets[1], { widgetId: 'b' });
});
