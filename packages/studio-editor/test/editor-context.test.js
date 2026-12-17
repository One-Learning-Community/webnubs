// A config property literally named `__proto__` survives the editor and reaches the
// published document — WR-04, asserted at the seam that actually publishes.
//
// WHY THIS FILE IS ABOUT ONE KEY. `cloneData` and `setAtPointer` wrote with a bare
// computed member assignment. For every key that is not `__proto__` that is a property
// creation; for that one key it resolves the accessor `Object.prototype` inherits, so
// it creates NO own property and replaces the target's prototype instead. Two failures
// at once, and both are silent: the property is dropped from the document, and the
// document that gets published carries a prototype the content chose.
//
// WHY IT MATTERS HERE RATHER THAN SOMEWHERE ABSTRACT. `materialise('')` is what
// `FormRoot` hands to `props.publish` and to `deriveNeedsAttention`. Whatever the clone
// drops is dropped from the published envelope, and nothing downstream can put it back.
//
// A NODE TEST, AND IT NEEDED NO CONFIG REGISTRATION. The root config's `node` project
// includes `packages/*/test/**/*.test.{js,ts}` by glob and excludes only the explicit
// browser list, so a new node file is picked up by the glob and appears in neither
// mirror. `test/browser-include-mirror.test.js` is the check that says so, and it is run
// against this file's presence rather than reasoned about.
//
// EVERY FIXTURE IS BUILT BY PARSING JSON, AND THAT IS THE ANTI-VACUITY MEASURE RATHER
// THAN A STYLE CHOICE. An object literal `{__proto__: x}` sets the prototype at
// construction and creates no own property at all — so a test written the convenient way
// would be testing an object that never carried the key, and would pass against the
// unfixed code. `parse()` below is the only way a fixture is made in this file, and the
// first describe block asserts that what it produces is what the rest of the file
// assumes.

import { describe, expect, it } from 'vitest';
import { createEditorContext } from '../src/editor-context.js';

/** The one dangerous key, named once. */
const PROTO = '__proto__';

/**
 * A fixture, built the only way that produces the property under test.
 *
 * @param {string} json
 * @returns {Record<string, unknown>}
 */
const parse = (json) => JSON.parse(json);

/**
 * Whether a value is an own DATA property — the question the whole file asks.
 *
 * `Object.hasOwn` is not enough on its own: it would also answer `true` for an
 * accessor, and an accessor is exactly what an unfixed write leaves behind on the
 * prototype it just installed.
 *
 * @param {unknown} target
 * @param {string} key
 * @returns {boolean}
 */
function isOwnData(target, key) {
  const descriptor = Object.getOwnPropertyDescriptor(target, key);
  return descriptor !== undefined && 'value' in descriptor;
}

/**
 * Assert the three things that together mean the key survived, on one object.
 *
 * THE PROTOTYPE ASSERTION IS NOT A BONUS. A replaced prototype is the second half of
 * the defect and it is invisible to a value comparison — an object whose prototype is
 * `{tainted: true}` reports `result.tainted === true` through ordinary property lookup,
 * so a test that only compared values could pass while the object was wrong.
 *
 * @param {unknown} target
 * @param {unknown} value What the key should hold.
 * @returns {void}
 */
function survived(target, value) {
  expect(isOwnData(target, PROTO)).toBe(true);
  expect(Object.getOwnPropertyDescriptor(target, PROTO).value).toStrictEqual(value);
  expect(Object.getPrototypeOf(target)).toBe(Object.prototype);
}

describe('the fixture carries the key it claims to (anti-vacuity)', () => {
  // WITHOUT THIS BLOCK EVERY CASE BELOW IS WORTHLESS. A fixture that never had the
  // property passes a "the property survived" assertion only by failing it, and passes
  // a "the prototype is ordinary" assertion trivially — so the whole file could report
  // green against the unfixed code.

  it('parses __proto__ into an own data property that Object.keys enumerates', () => {
    const config = parse('{"__proto__": {"tainted": true}, "title": "Photosynthesis"}');

    expect(isOwnData(config, PROTO)).toBe(true);
    // `Object.keys` is what `cloneData` iterates, so a key it did not enumerate would
    // never reach the write under test.
    expect(Object.keys(config)).toStrictEqual([PROTO, 'title']);
    // And the parsed object's OWN prototype is untouched: `JSON.parse` creates the
    // property rather than invoking the setter, which is the asymmetry with an object
    // literal that makes this the only correct way to build the fixture.
    expect(Object.getPrototypeOf(config)).toBe(Object.prototype);
  });

  it('is a property an object literal cannot produce, which is why parse() exists', () => {
    // The literal form, recorded so nobody "simplifies" the fixtures above into it.
    const literal = { __proto__: { tainted: true } };

    expect(Object.hasOwn(literal, PROTO)).toBe(false);
    expect(Object.getPrototypeOf(literal)).toStrictEqual({ tainted: true });
  });
});

describe('the clone keeps a __proto__ property as an own data property (WR-04)', () => {
  it('materialises an unedited config with the key intact and the prototype ordinary', () => {
    const config = parse('{"__proto__": {"tainted": true}, "title": "Photosynthesis"}');
    const editor = createEditorContext({ config });

    // No edits, so this is `cloneData` and nothing else.
    const published = editor.materialise('');

    survived(published, { tainted: true });
    expect(published.title).toBe('Photosynthesis');
  });

  it('keeps a nested occurrence, so the recursion is covered and not only the top level', () => {
    const config = parse('{"card": {"__proto__": {"tainted": true}, "text": "A hint."}}');
    const editor = createEditorContext({ config });

    const published = editor.materialise('');

    // The outer object is ordinary and the inner one is where the key lives — a fix
    // applied only at the entry point would pass the case above and fail here.
    expect(Object.getPrototypeOf(published)).toBe(Object.prototype);
    survived(published.card, { tainted: true });
    expect(published.card.text).toBe('A hint.');
  });
});

describe('a pointer write keeps the key too (WR-04)', () => {
  // `setAtPointer`'s tokens are unescaped fragments of edit-map pointers, which derive
  // from schema property names — so a widget declaring a property named `__proto__`
  // hands this walk the token directly. `write` is safe on its own account (a pointer
  // begins with `/`, and `state.edits` has a null prototype); the hazard is in
  // `materialise`, where the pointer is split back into tokens and walked.

  it('writes through a terminal __proto__ token and materialises it', () => {
    const editor = createEditorContext({ config: parse('{"title": "Photosynthesis"}') });

    editor.write(`/${PROTO}`, { tainted: true });
    const published = editor.materialise('');

    survived(published, { tainted: true });
    expect(published.title).toBe('Photosynthesis');
  });

  it('creates an intermediate container under a __proto__ token without touching Object.prototype', () => {
    // THE WORST FORM OF THE DEFECT, AND THE ONE THE REVIEW DID NOT NAME. Fixing only
    // the assignments leaves the intermediate READ as `current['__proto__']`, which
    // answers `Object.prototype` — an object, so the "is there already a container
    // here" test says yes, the walk descends into it, and the terminal write lands on
    // `Object.prototype` itself. That is not a lost property; it is global prototype
    // pollution from authored content.
    const editor = createEditorContext({ config: parse('{"title": "Photosynthesis"}') });

    editor.write(`/${PROTO}/deep`, 'from the content');
    const published = editor.materialise('');

    // Nothing leaked onto every object in the realm. Asserted on a fresh literal and
    // through a descriptor, so neither a shadowing own property nor an accessor hides it.
    expect(Object.getOwnPropertyDescriptor(Object.prototype, 'deep')).toBeUndefined();
    expect('deep' in {}).toBe(false);

    // And the value went where the pointer said.
    expect(isOwnData(published, PROTO)).toBe(true);
    expect(Object.getPrototypeOf(published)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(published, PROTO).value.deep).toBe('from the content');
  });
});

describe('it reaches the published document (WR-04)', () => {
  // THE CASE WORTH HAVING IF ONLY ONE SURVIVES REVIEW. `FormRoot` calls
  // `editor.materialise('')` and hands the result to `props.publish`, so this drives
  // the exported surface end to end: a config in, an ordinary author edit, the
  // published document out.

  it('publishes an edited config that still carries the key', () => {
    const config = parse(
      '{"__proto__": {"tainted": true}, "title": "Photosynthesis", "notes": ""}',
    );
    const editor = createEditorContext({ config });

    // What an author does: change one ordinary field.
    editor.write('/title', 'Respiration');

    const published = editor.materialise('');

    survived(published, { tainted: true });
    expect(published.title).toBe('Respiration');
    expect(published.notes).toBe('');

    // THE PUBLISHED OBJECT IS ORDINARY DATA ALL THE WAY OUT. `JSON.stringify` is what
    // an envelope writer reaches for next, and the key survives that too: it is
    // serialised as an ordinary member and parsed back as an own data property. So the
    // property reaches the stored document rather than merely the in-memory one, which
    // is the difference between "the clone is correct" and "the author's content was
    // published".
    expect(JSON.stringify(published)).toContain(`"${PROTO}"`);
    const roundTripped = JSON.parse(JSON.stringify(published));
    survived(roundTripped, { tainted: true });
    expect(roundTripped.title).toBe('Respiration');
  });
});

describe('an ordinary config is unaffected by the descriptor discipline', () => {
  // A FIX THAT BROKE NORMAL CLONING WOULD FAIL HERE AND NOWHERE ELSE ABOVE. Every case
  // so far is about one key; this one is about all the others.

  it('round-trips through the clone and a pointer write unchanged', () => {
    const config = parse(
      '{"title": "Photosynthesis", "shuffle": false, "hints": [{"text": "A quick check.", "weight": 1}, {"text": "Another.", "weight": 0.5}], "nothing": null}',
    );
    const editor = createEditorContext({ config });

    expect(editor.materialise('')).toStrictEqual({
      title: 'Photosynthesis',
      shuffle: false,
      hints: [
        { text: 'A quick check.', weight: 1 },
        { text: 'Another.', weight: 0.5 },
      ],
      nothing: null,
    });

    // A write into the array, so the branch that kept index assignment is exercised:
    // an array routed through a property definition would still hold the value and
    // would stop tracking `length`.
    editor.write('/hints/1/weight', 0.75);
    const published = editor.materialise('');

    expect(Array.isArray(published.hints)).toBe(true);
    expect(published.hints.length).toBe(2);
    expect(published.hints[1]).toStrictEqual({ text: 'Another.', weight: 0.75 });

    // The clone is plain data with ordinary descriptors — `defineOwn` asks for
    // writable, enumerable and configurable precisely so this stays true.
    const descriptor = Object.getOwnPropertyDescriptor(published, 'title');
    expect(descriptor).toStrictEqual({
      value: 'Photosynthesis',
      writable: true,
      enumerable: true,
      configurable: true,
    });
    expect(Object.keys(published)).toStrictEqual(['title', 'shuffle', 'hints', 'nothing']);
  });

  it('leaves an appended array index and a fresh nested object working', () => {
    const editor = createEditorContext({ config: parse('{}') });

    editor.write('/hints/0/text', 'A quick check.');
    const published = editor.materialise('');

    // The container-choice rule is untouched: a decimal token makes an array and
    // anything else makes an object.
    expect(Array.isArray(published.hints)).toBe(true);
    expect(published.hints).toStrictEqual([{ text: 'A quick check.' }]);
  });
});

describe('reveal handlers', () => {
  it('calls every reveal handler with the pointer', () => {
    const editor = createEditorContext();
    const seen = [];
    editor.onReveal((pointer) => seen.push(['a', pointer]));
    editor.onReveal((pointer) => seen.push(['b', pointer]));
    editor.reveal('/cards/3/front');
    expect(seen).toEqual([
      ['a', '/cards/3/front'],
      ['b', '/cards/3/front'],
    ]);
  });

  it('stops calling a handler once it unregisters', () => {
    const editor = createEditorContext();
    const seen = [];
    const off = editor.onReveal((pointer) => seen.push(pointer));
    off();
    editor.reveal('/cards/0/front');
    expect(seen).toEqual([]);
  });

  it('keeps calling the rest when one handler throws', () => {
    const editor = createEditorContext();
    const seen = [];
    editor.onReveal(() => {
      throw new Error('a broken group');
    });
    editor.onReveal((pointer) => seen.push(pointer));
    editor.reveal('/cards/1/front');
    expect(seen).toEqual(['/cards/1/front']);
  });
});

describe('reindexing a group’s errors', () => {
  it('moves each error to its item’s new index and drops a removed item’s', () => {
    const editor = createEditorContext();
    editor.state.errors['/cards/0/front'] = 'zero';
    editor.state.errors['/cards/2/front'] = 'two';
    editor.state.errors['/cards/10/back'] = 'ten';
    editor.state.errors['/cardsX/0/front'] = 'other group';
    editor.reindexErrors('/cards', (at) => (at === 0 ? null : at - 1));
    expect({ ...editor.state.errors }).toEqual({
      '/cards/1/front': 'two',
      '/cards/9/back': 'ten',
      '/cardsX/0/front': 'other group',
    });
  });

  it('swaps two items’ errors without losing either', () => {
    const editor = createEditorContext();
    editor.state.errors['/cards/1/front'] = 'one';
    editor.state.errors['/cards/2/front'] = 'two';
    editor.reindexErrors('/cards', (at) => (at === 1 ? 2 : at === 2 ? 1 : at));
    expect({ ...editor.state.errors }).toEqual({ '/cards/2/front': 'one', '/cards/1/front': 'two' });
  });
});
