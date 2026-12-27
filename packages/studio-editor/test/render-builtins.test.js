// The whole editor comes out, and it comes out in a real browser.
//
// EVERY ASSERTION IN THIS FILE IS ABOUT SOMETHING AN APPROXIMATED DOCUMENT GETS
// WRONG QUIETLY. Reflow is a measurement of a real layout; text spacing is a
// measurement of what happens to that layout when somebody's stylesheet changes four
// properties; truncation is a computed style; focusability is a property of the
// document's own focus model. JSDOM and happy-dom answer all four, and they answer
// them by returning zero — which satisfies a naive check in exactly the direction
// that hides the failure.
//
// SO THE ANTI-VACUITY ASSERTION COMES FIRST AND COUNTS PER FIELD TYPE. A render that
// silently produced nothing would satisfy "no field overflows its box", "nothing is
// truncated" and "no control is focusable while busy" simultaneously and forever.
// The first block establishes that every one of the seven built-in controls this
// build implements is actually on the page, and every later block is only evidence
// because that one passes.

import { describe, expect, it, beforeEach } from 'vitest';
// `vitest/browser` rather than `@vitest/browser/context`: the latter is deprecated
// in 4.1 and is removed in the next major. Same object, current specifier.
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick } from 'vue';
import { COMPONENT_NAMES } from '../src/adapt/builtins.js';
import { assertLibraryTotal, STUDIO_LIBRARY } from '../src/library.js';
import UnbuiltField from '../src/fields/UnbuiltField.vue';
import { FormRoot } from '../src/components.js';
import { firstMessage, validateField } from '../src/index.js';
import { completeSchema, typedEnumSchema } from './fixtures/schema.js';

/** The seven the plan implements. `markdown`, `group`, `repeat` and `custom` are later plans. */
const SIMPLE_FIELDS = Object.freeze([
  'string',
  'text',
  'number',
  'boolean',
  'enum',
  'url',
  'asset-ref',
]);

/** The narrow viewport 1.4.10 Reflow names, and the tall one the suite runs at otherwise. */
const REFLOW = Object.freeze({ width: 320, height: 800 });
const WIDE = Object.freeze({ width: 1024, height: 800 });

function mount(props) {
  const Harness = defineComponent({
    name: 'FormRootHarness',
    setup: () => () => h(FormRoot, props),
  });
  return render(Harness);
}

const controls = () => [...document.querySelectorAll('.wn-control')];
const fieldsOfType = (type) => [...document.querySelectorAll(`[data-wn-field="${type}"]`)];

beforeEach(async () => {
  // Restored between tests, so a viewport left narrow by the reflow case cannot
  // silently become the environment every later case is measured in.
  await page.viewport(WIDE.width, WIDE.height);
});

describe('the form rendered at all, one control per built-in field type', () => {
  it('renders at least one control for each of the seven simple field types', async () => {
    mount({ formSchema: completeSchema(), ready: true });

    // Per type, and reported as a list, so a failure names the field type whose
    // component stopped rendering rather than a total that is merely lower.
    const missing = SIMPLE_FIELDS.filter((type) => fieldsOfType(type).length === 0);
    expect(missing).toEqual([]);
  });

  it('renders one label element per control', () => {
    mount({ formSchema: completeSchema(), ready: true });

    expect(controls().length).toBeGreaterThanOrEqual(SIMPLE_FIELDS.length);
    expect(document.querySelectorAll('label').length).toBe(controls().length);
  });

  it('renders something loud rather than nothing for a field whose element is absent', () => {
    mount({ formSchema: completeSchema(), ready: true });

    // THE FLOOR WAS FIVE, THEN ONE, AND IS NOW ZERO: `.wn-unbuilt` no longer renders at
    // all, because `custom` has since been implemented and the vocabulary has no twelfth name
    // left. The assertion is replaced rather than deleted, because the PROPERTY it was
    // protecting has not gone away — a field must never be silently omitted, since a
    // value an author cannot supply and cannot see is missing is exactly the defect that
    // surfaces weeks later as content that renders wrong.
    //
    // The fixture's `custom` field names `wn-hotspot-canvas` and this form was mounted
    // with no install record, so the tag is not in the registry and the slot renders its
    // error state. That is the same guarantee at the next layer down.
    expect(document.querySelectorAll('.wn-unbuilt').length).toBe(0);

    const unavailable = document.querySelectorAll('.wn-custom-field--unavailable');
    expect(unavailable.length).toBe(1);

    // Loud, and specific: the element tag appears verbatim, so an administrator reading
    // this has the name to take to a vendor (AUTHORING-006).
    expect(unavailable[0].textContent).toContain('wn-hotspot-canvas');

    // And it renders NO control and NO label element, so it cannot be mistaken for an
    // implementation and cannot leave a dangling label target.
    expect(unavailable[0].querySelector('input, select, textarea, label')).toBeNull();
  });
});

describe('the component library covers every name the adapter can emit', () => {
  it('maps every name to a real control rather than to the placeholder', () => {
    // ANTI-VACUITY, AND IT HAS TO COME FIRST. An empty library contains no
    // placeholder either, so "does not contain the placeholder" is satisfied by a
    // library that failed to build. This line is what makes the next one evidence.
    expect(Object.keys(STUDIO_LIBRARY).length).toBe(COMPONENT_NAMES.length);

    // THE PROPERTY IS PLACEHOLDER-ABSENCE, AND IT REPLACED AN ASSERTION THAT HAD
    // BECOME ARITHMETIC. `STUDIO_LIBRARY` fills `COMPONENT_NAMES` with `UnbuiltField`
    // and then overwrites every entry, so a check computed from `IMPLEMENTED_COMPONENTS`
    // was satisfied by the map's own construction rather than by any fact about the
    // components — it read as evidence and was a subtraction of one list from another.
    // This one fails the day a name enters the vocabulary with no control behind it.
    //
    // BY IDENTITY RATHER THAN BY NAME STRING. A component whose `name` option happened
    // to match would satisfy a string comparison; only the module object itself is the
    // thing the render library would actually resolve and render.
    //
    // `fields/UnbuiltField.vue` IS RETAINED RATHER THAN DELETED, and it has stopped
    // being a stub. It is the SAFETY NET for a thirteenth field type: a name added to
    // the vocabulary lands on a visible placeholder rather than on nothing, and a name
    // mapped to nothing is resolved by the render library as a globally registered
    // component — a string in a widget's schema selecting code in the embedding
    // application. Deleting the file would remove the net and leave the hazard.
    expect(Object.values(STUDIO_LIBRARY)).not.toContain(UnbuiltField);
  });

  it('fires against a library that is short by one name', () => {
    // Proven against a manufactured violation rather than by breaking the real map.
    // An unmapped name is not an empty slot: the render library falls through to
    // resolving it as a globally registered component, which is a widget's schema
    // selecting code in the host application.
    expect(() => assertLibraryTotal({}, ['WnStringField'])).toThrow(/WnStringField/);
    expect(() => assertLibraryTotal({ WnGhost: {} }, [])).toThrow(/WnGhost/);
  });
});

describe('a typed enum round-trips the schema’s own value', () => {
  // WHAT IS UNDER TEST IS WHAT THE PLATFORM DOES TO A VALUE, so every case here goes
  // through a mounted form and a real `<select>`. Asserting the component's internals
  // would assert the fix rather than the behaviour, and the behaviour is the whole
  // finding: a `<option>` value is a string, the platform coerces on assignment, and a
  // control that writes the coerced form produces content the render-time validator
  // refuses for a type the author never chose.
  //
  // MUTATION-CHECKED. Restoring the old identity mapping —
  // `(raw) => (raw === '' ? undefined : raw)` — with the old `:value="value ?? ''"`
  // binding fails the number, boolean and null cases below. A fixture that passes
  // against both mappings is not testing the round-trip.

  /** Pointer to the members the fixture declares, read out of the fixture itself. */
  const MEMBERS = Object.freeze(
    Object.fromEntries(
      Object.entries(typedEnumSchema().properties).map(([key, subschema]) => [
        `/${key}`,
        subschema.enum,
      ]),
    ),
  );

  /**
   * Mount the typed-enum fixture, collecting every value it writes.
   *
   * The emitted changes are what these cases assert on. What a select DISPLAYS is a
   * string in every implementation, correct and broken alike; what the studio WRITES
   * is the content, and only the second one can carry a type.
   *
   * @param {object} [config]
   * @returns {{changes: Array<{pointer: string, value: unknown}>}}
   */
  function mountEnums(config = {}) {
    const formSchema = typedEnumSchema();
    /** @type {Array<{pointer: string, value: unknown}>} */
    const changes = [];

    // The real validator over the property's own subschema, so the enum-membership
    // complaint in the non-member case is the one a widget's schema actually produces
    // rather than a string a stub was told to return.
    const seam = (pointer, value) => {
      const subschema = formSchema.properties[pointer.slice(1)];
      if (subschema === undefined || value === undefined) return null;
      return firstMessage(validateField(subschema, value));
    };

    const Harness = defineComponent({
      name: 'TypedEnumHarness',
      setup: () => () =>
        h(FormRoot, {
          formSchema,
          config,
          ready: true,
          validateField: seam,
          onChange: (change) => changes.push(change),
        }),
    });
    render(Harness);
    return { changes };
  }

  /** @param {string} pointer @returns {HTMLSelectElement} */
  const selectAt = (pointer) => document.querySelector(`[data-wn-pointer="${pointer}"] select`);
  /** @param {string} pointer @returns {Element} */
  const fieldAt = (pointer) => document.querySelector(`[data-wn-pointer="${pointer}"]`);

  /**
   * Select the member at `member`, counting from the schema's array rather than from
   * the DOM — the unset option occupies DOM position zero, so the two differ by one
   * and a case that confused them would silently assert about its neighbour.
   *
   * @param {string} pointer @param {number} member @returns {Promise<void>}
   */
  async function choose(pointer, member) {
    const select = selectAt(pointer);
    select.selectedIndex = member + 1;
    select.dispatchEvent(new Event('change'));
    await nextTick();
  }

  /** @param {string} pointer @returns {Promise<void>} */
  async function chooseUnset(pointer) {
    const select = selectAt(pointer);
    select.selectedIndex = 0;
    select.dispatchEvent(new Event('change'));
    await nextTick();
  }

  it('renders a select per typed-enum property, each carrying its members plus the unset option', () => {
    // ANTI-VACUITY, AND IT IS FIRST. A block that failed to mount collects no controls,
    // writes nothing, and would satisfy every "no wrong value was written" assertion
    // below forever. The count is per property and reported as a list, so a failure
    // names which enum stopped rendering rather than a total that is merely lower.
    mountEnums();

    const wrong = Object.entries(MEMBERS)
      .map(([pointer, members]) => ({
        pointer,
        expected: members.length + 1,
        actual: selectAt(pointer)?.options.length ?? 0,
      }))
      .filter(({ expected, actual }) => expected !== actual);

    expect(wrong).toEqual([]);
    expect(Object.keys(MEMBERS).length).toBe(6);
  });

  it('writes the schema’s own number for a numeric enum, not its string form', async () => {
    const { changes } = mountEnums();

    // Position one of three, so a mapping that always returned the first member, and
    // one that returned the DOM index, are both distinguishable from the right answer.
    await choose('/count', 1);

    const written = changes.at(-1);
    expect(written.pointer).toBe('/count');
    expect(written.value).toBe(2);
    // EXPLICIT, because `"2"` renders identically and is the entire defect.
    expect(typeof written.value).toBe('number');
  });

  it('writes `false` for a boolean enum and keeps it distinct from unset', async () => {
    const { changes } = mountEnums();

    await choose('/shuffle', 1);
    const chosen = changes.at(-1);
    expect(chosen.value).toBe(false);
    expect(typeof chosen.value).toBe('boolean');

    // The complement, and the two are one case because the defect this closes is
    // exactly the two collapsing into each other.
    await chooseUnset('/shuffle');
    const cleared = changes.at(-1);
    expect(cleared.value).toBeUndefined();
    expect(cleared.value).not.toBe(false);
  });

  it('writes `null` for a null member and `undefined` for unset, and they are not the same', async () => {
    const { changes } = mountEnums();

    await choose('/theme', 1);
    const chosen = changes.at(-1);
    expect(chosen.value).toBeNull();
    expect(typeof chosen.value).toBe('object');

    await chooseUnset('/theme');
    const cleared = changes.at(-1);
    expect(cleared.value).toBeUndefined();

    // `null` is a legal JSON value; unset is the absence of one. A nullish binding
    // reports the same thing for both, which is why this line is written out.
    expect(chosen.value).not.toBe(cleared.value);
  });

  it('shows no selection for a config value absent from the enum, rather than showing it as unset', async () => {
    // The state a migration leaves behind: a value the schema no longer declares.
    mountEnums({ count: 99 });

    const select = selectAt('/count');
    expect(select.selectedIndex).toBe(-1);
    // SPECIFICALLY NOT THE UNSET OPTION. Folding a stale value into "not set" would
    // let an incidental interaction erase a value the author never chose to clear.
    expect(select.options[0].selected).toBe(false);

    // And the field's ordinary error chrome is what speaks, so the author is told
    // the value is wrong rather than shown a control that looks merely empty.
    select.dispatchEvent(new Event('blur'));
    await nextTick();

    const error = fieldAt('/count').querySelector('.wn-field__error-text');
    expect(error).not.toBeNull();
    expect(error.textContent.trim().length).toBeGreaterThan(0);
    expect(fieldAt('/count').getAttribute('data-wn-invalid')).toBe('true');
  });

  it('renders the unset option alone for an empty enum, and unset plus one for a single member', () => {
    mountEnums();

    // Neither is a blank control: there is always something to see and something to
    // return to. SCHEMA-05's `empty` probe, and the arity either side of it.
    expect(selectAt('/none').options.length).toBe(1);
    expect(selectAt('/none').options[0].value).toBe('');

    expect(selectAt('/only').options.length).toBe(2);
  });

  it('writes the same value for either occurrence of a duplicated member', async () => {
    const { changes } = mountEnums();

    await choose('/twice', 0);
    const first = changes.at(-1).value;

    await choose('/twice', 1);
    const second = changes.at(-1).value;

    // ASSERTED ON THE VALUE RATHER THAN THE INDEX. The members are equal, so writing
    // the first position for both is the correct outcome and is unobservable in the
    // published document — which is the point, and is not the same claim as "the
    // control remembers which option was clicked".
    expect(first).toBe('same');
    expect(second).toBe('same');
    expect(second).toBe(first);
  });
});

describe('the empty state', () => {
  it('renders the empty-state heading and body and no control at all', () => {
    mount({ formSchema: { type: 'object', properties: {} }, ready: true });

    const empty = document.querySelector('.wn-form__empty');
    expect(empty).not.toBeNull();
    expect(empty.querySelector('h2').textContent.trim().length).toBeGreaterThan(0);
    expect(empty.querySelector('p').textContent.trim().length).toBeGreaterThan(0);
    expect(controls()).toEqual([]);
  });
});

describe('the busy state', () => {
  it('marks the form busy and renders field-shaped placeholders', () => {
    mount({ formSchema: completeSchema(), ready: false });

    const form = document.querySelector('form');
    expect(form.getAttribute('aria-busy')).toBe('true');
    expect(document.querySelectorAll('.wn-form__placeholder').length).toBeGreaterThan(0);
  });

  it('leaves nothing focusable while it is busy', () => {
    mount({ formSchema: completeSchema(), ready: false });

    // The document's own focus model rather than a count of elements: a placeholder
    // that had somehow become focusable would take focus here and fail, and no
    // approximated environment answers this question at all.
    const focusable = document.querySelectorAll(
      'form input, form select, form textarea, form button, form a[href], form [tabindex]',
    );
    expect([...focusable]).toEqual([]);

    document.querySelector('.wn-form__placeholder')?.focus();
    expect(document.activeElement).toBe(document.body);
  });

  it('hides the placeholders from assistive technology and gives them no text', () => {
    mount({ formSchema: completeSchema(), ready: false });

    const loading = document.querySelector('.wn-form__loading');
    expect(loading.getAttribute('aria-hidden')).toBe('true');
    expect(loading.textContent.trim()).toBe('');
  });
});

describe('the could-not-be-built state', () => {
  const problem = Object.freeze({
    artifact: 'form-schema.json',
    reason: 'x-grout.field is not one of the twelve',
  });

  it('names the artifact and the reason', () => {
    mount({ formSchema: completeSchema(), ready: true, problem });

    const text = document.querySelector('.wn-unbuilt-form').textContent;
    expect(text).toContain(problem.artifact);
    expect(text).toContain(problem.reason);
  });

  it('renders no field control, not even a partial form', () => {
    // The schema handed in is the complete, valid fixture. A template that rendered
    // the error BESIDE the form rather than INSTEAD of it would pass the assertion
    // above and fail this one, which is why they are two cases.
    mount({ formSchema: completeSchema(), ready: true, problem });

    expect(controls()).toEqual([]);
    expect(document.querySelector('form')).toBeNull();
  });

  it('carries no stack and no host path', () => {
    // Shared Pattern D: what reaches the studio's error chrome is a structured
    // record of protocol facts, never an `Error`.
    mount({ formSchema: completeSchema(), ready: true, problem });

    const text = document.querySelector('.wn-unbuilt-form').textContent;
    expect(text).not.toMatch(/\bat\s+\S+:\d+:\d+/);
    expect(text).not.toContain('/Users/');
    expect(text).not.toContain('node_modules');
  });
});

describe('the partial state', () => {
  it('renders a field whose optional value is absent as unset, and still open', () => {
    // `passMark` is optional and carries a default; `subtitle` is optional with
    // neither. Both are absent from this config.
    mount({ formSchema: completeSchema(), config: { title: 'A deck' }, ready: true });

    const [subtitle] = fieldsOfType('string').filter((node) =>
      node.querySelector('input')?.id.includes('subtitle'),
    );
    expect(subtitle.querySelector('input').value).toBe('');
    expect(subtitle.querySelector('input').disabled).toBe(false);
  });

  it('writes an emptied optional text field as absent, and an emptied required one as empty', async () => {
    // An author who clears an optional name means "use the default". Written as `""` it
    // failed the property's `minLength: 1` and blocked publishing (flashcard side names,
    // 2026-12-14 review). A required field keeps `""`, so its error still says why.
    /** @type {Array<{pointer: string, value: unknown}>} */
    const changes = [];
    mount({
      formSchema: completeSchema(),
      config: { title: 'A deck', subtitle: 'Old' },
      ready: true,
      onChange: (change) => changes.push(change),
    });
    const inputOf = (name) =>
      fieldsOfType('string')
        .map((node) => node.querySelector('input'))
        .find((input) => input?.id.includes(name));

    for (const name of ['subtitle', 'title']) {
      const input = inputOf(name);
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
    await nextTick();

    const last = (pointer) => changes.filter((change) => change.pointer === pointer).at(-1);
    expect(last('/subtitle')).toBeDefined();
    expect(last('/subtitle').value).toBeUndefined();
    expect(last('/title').value).toBe('');
  });

  it('renders a required defaultless field left unset as an ordinary open field', () => {
    // MIG-03's boundary, made visible: a required field a migration could not fill
    // still OPENS. It gates publishing and it does not gate rendering, and it shows
    // no error before its first blur or the first publish attempt (UI-SPEC A-5).
    mount({ formSchema: completeSchema(), config: {}, ready: true });

    const required = [...document.querySelectorAll('.wn-control[required]')];
    expect(required.length).toBeGreaterThan(0);

    for (const control of required) {
      expect(control.disabled).toBe(false);
      expect(control.getAttribute('aria-invalid')).toBeNull();
    }
    expect(document.querySelectorAll('.wn-field__error')).toHaveLength(0);
  });

  it('shows the value the config does carry', () => {
    // The complement. Without it, "unset" above is satisfied by a form that renders
    // every field empty regardless of the content.
    mount({ formSchema: completeSchema(), config: { title: 'A deck' }, ready: true });

    const titled = controls().filter((control) => control.value === 'A deck');
    expect(titled).toHaveLength(1);
  });
});

describe('reflow to a 320 pixel viewport', () => {
  it('does not scroll horizontally', async () => {
    mount({ formSchema: completeSchema(), config: {}, ready: true });
    await page.viewport(REFLOW.width, REFLOW.height);

    const root = document.documentElement;

    // Measured numbers, not a class name and not a media query. A class asserts
    // that somebody wrote a rule; this asserts what the rule did.
    expect(root.clientWidth).toBeLessThanOrEqual(REFLOW.width);
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  });

  it('keeps every control inside the column rather than clipping it', async () => {
    mount({ formSchema: completeSchema(), config: {}, ready: true });
    await page.viewport(REFLOW.width, REFLOW.height);

    const form = document.querySelector('form').getBoundingClientRect();
    const overflowing = controls()
      .map((control) => ({ control, box: control.getBoundingClientRect() }))
      .filter(({ box }) => box.width > form.width + 1);

    expect(overflowing.map(({ control }) => control.id)).toEqual([]);
  });
});

describe('text spacing (WCAG 1.4.12)', () => {
  /**
   * Applied through `insertRule` rather than by assigning markup, which keeps this
   * file inside the same no-markup-strings rule the package it tests lives under.
   */
  function applyTextSpacing() {
    const style = document.createElement('style');
    document.head.append(style);
    style.sheet.insertRule('.wn-studio, .wn-studio * { line-height: 1.5 !important; }');
    style.sheet.insertRule('.wn-studio, .wn-studio * { letter-spacing: 0.12em !important; }');
    style.sheet.insertRule('.wn-studio, .wn-studio * { word-spacing: 0.16em !important; }');
    style.sheet.insertRule('.wn-studio p, .wn-studio label { margin-block: 2em !important; }');
    return style;
  }

  it('clips nothing when line, letter, word and paragraph spacing all increase', async () => {
    mount({ formSchema: completeSchema(), config: {}, ready: true });
    await page.viewport(REFLOW.width, REFLOW.height);

    const style = applyTextSpacing();
    try {
      const rows = [...document.querySelectorAll('.wn-field')];
      expect(rows.length).toBeGreaterThan(0);

      // MEASURED. A row whose content exceeded its box would report a scroll size
      // larger than its client size — which is exactly what a fixed row height
      // produces, and it is the standard way to fail this criterion.
      const clipped = rows.filter(
        (row) => row.scrollHeight > row.clientHeight + 1 || row.scrollWidth > row.clientWidth + 1,
      );
      expect(clipped).toEqual([]);

      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    } finally {
      style.remove();
    }
  });
});

describe('nothing truncates', () => {
  it('gives no label, description or error a computed ellipsis', async () => {
    mount({
      formSchema: completeSchema(),
      config: {},
      ready: true,
      validateField: () => 'a verdict, so an error element exists to check',
    });

    // The error elements only exist once something has been validated, and they do
    // not exist until the framework has re-rendered after it. Both steps are needed;
    // without the wait this block asserted about two element kinds and silently
    // skipped the third, which is the vacuous version of exactly this check.
    document.querySelector('form').requestSubmit();
    await nextTick();

    const byKind = {
      label: [...document.querySelectorAll('.wn-field__label-text')],
      description: [...document.querySelectorAll('.wn-field__description')],
      error: [...document.querySelectorAll('.wn-field__error-text')],
    };

    // Per kind, so a missing kind is a failure rather than a smaller total.
    const absent = Object.entries(byKind)
      .filter(([, nodes]) => nodes.length === 0)
      .map(([kind]) => kind);
    expect(absent).toEqual([]);

    const truncated = Object.values(byKind)
      .flat()
      .filter((node) => globalThis.getComputedStyle(node).textOverflow === 'ellipsis');
    expect(truncated).toEqual([]);
  });
});

describe("the asset field's pick button", () => {
  const assetField = () => document.querySelector('[data-wn-field="asset-ref"]');

  it('is disabled, with the note, when the embedder supplied no picker', () => {
    mount({ formSchema: completeSchema(), ready: true });

    expect(assetField().querySelector('.wn-asset-ref__pick').disabled).toBe(true);
    expect(assetField().querySelector('.wn-asset-ref__note')).not.toBeNull();
  });

  it("is enabled, without the note, and writes the picker's choice", async () => {
    const changes = [];
    mount({
      formSchema: completeSchema(),
      ready: true,
      pickAsset: async () => ({
        outcome: 'chosen',
        asset: {
          src: 'https://x.test/cover.svg',
          alt: 'A heron on a post',
          // Not a member this field declares, so it is not written.
          transcript: 'Nothing is said.',
        },
      }),
      onChange: (change) => changes.push(change),
    });

    const button = assetField().querySelector('.wn-asset-ref__pick');
    expect(button.disabled).toBe(false);
    expect(assetField().querySelector('.wn-asset-ref__note')).toBeNull();

    button.click();
    await expect
      .poll(() => assetField().querySelector('input').value)
      .toBe('https://x.test/cover.svg');
    expect(changes.at(-1)).toEqual({
      pointer: '/cover',
      value: { src: 'https://x.test/cover.svg', alt: 'A heron on a post' },
    });
    // The description that came with the file is in its own box, for the author to change.
    expect(assetField().querySelector('[data-wn-pointer="/cover/alt"] input').value).toBe(
      'A heron on a post',
    );
  });

  it('empties a detail the new file did not bring, and keeps one typed after a hand edit', async () => {
    const changes = [];
    mount({
      formSchema: completeSchema(),
      config: { cover: { src: 'https://x.test/old.svg', alt: 'The old picture' } },
      ready: true,
      pickAsset: async () => ({ outcome: 'chosen', asset: { src: 'https://x.test/new.svg' } }),
      onChange: (change) => changes.push(change),
    });

    // Typing a new address by hand leaves the description alone.
    const address = assetField().querySelector('[data-wn-pointer="/cover/src"] input');
    address.value = 'https://x.test/typed.svg';
    address.dispatchEvent(new Event('input', { bubbles: true }));
    expect(changes.at(-1)).toEqual({ pointer: '/cover/src', value: 'https://x.test/typed.svg' });
    expect(assetField().querySelector('[data-wn-pointer="/cover/alt"] input').value).toBe(
      'The old picture',
    );

    // Choosing a file replaces the block: the old words described the old file.
    assetField().querySelector('.wn-asset-ref__pick').click();
    await expect
      .poll(() => assetField().querySelector('[data-wn-pointer="/cover/src"] input').value)
      .toBe('https://x.test/new.svg');
    expect(changes.at(-1)).toEqual({ pointer: '/cover', value: { src: 'https://x.test/new.svg' } });
    expect(assetField().querySelector('[data-wn-pointer="/cover/alt"] input').value).toBe('');
  });
});

describe('an optional asset that holds nothing is absent', () => {
  const schema = {
    type: 'object',
    properties: {
      image: {
        type: 'object',
        required: ['src', 'alt'],
        'x-grout': { field: 'asset-ref', label: 'card.image' },
        properties: {
          src: { type: 'string', 'x-grout': { field: 'url', label: 'card.image.src' } },
          alt: { type: 'string', 'x-grout': { field: 'string', label: 'card.image.alt' } },
        },
      },
    },
  };
  // A seam that calls every empty member a hole, as the real one does for a required member.
  const needed = (pointer, value) =>
    value === undefined || value === '' ? `${pointer} is needed` : null;
  const at = (pointer) => document.querySelector(`[data-wn-pointer="${pointer}"]`);
  const type = async (pointer, text) => {
    const input = at(pointer).querySelector('input');
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
  };
  const leave = async (pointer, to = null) => {
    at(pointer)
      .querySelector('input')
      .dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: to }));
    at(pointer).querySelector('input').dispatchEvent(new FocusEvent('blur'));
    await nextTick();
  };
  const invalid = (pointer) => at(pointer).getAttribute('data-wn-invalid') === 'true';

  function mountOptional(config) {
    const changes = [];
    mount({
      formSchema: schema,
      config,
      ready: true,
      validateField: needed,
      onChange: (change) => changes.push(change),
    });
    return changes;
  }

  it('reports nothing for its members while it is empty', async () => {
    mountOptional({});
    await leave('/image/src');
    await leave('/image/alt');
    expect(invalid('/image/src')).toBe(false);
    expect(invalid('/image/alt')).toBe(false);
  });

  it('counts its members once anything is typed into one', async () => {
    mountOptional({});
    await type('/image/alt', 'A heron on a post');
    await leave('/image/src', at('/image/alt').querySelector('input'));
    expect(invalid('/image/src')).toBe(true);
  });

  it('goes back to absent, with what it had reported, when emptied and left', async () => {
    const changes = mountOptional({ image: { src: '', alt: 'A heron on a post' } });
    await leave('/image/src', at('/image/alt').querySelector('input'));
    expect(invalid('/image/src')).toBe(true);

    await type('/image/alt', '');
    await leave('/image/alt');
    expect(changes.at(-1)).toEqual({ pointer: '/image', value: undefined });
    expect(invalid('/image/src')).toBe(false);
    expect(at('/image/alt').querySelector('input').value).toBe('');
  });

  it('does not take away something stored there that is not an asset', async () => {
    // A bare address is what content held before an asset became an object. It is wrong, and
    // it is the author's to see and replace, not to lose by tabbing through.
    const changes = mountOptional({ image: 'https://x.test/old.svg' });
    await leave('/image/src');
    expect(changes).toEqual([]);
  });

  it('is left alone when it is required', async () => {
    const required = { ...schema, required: ['image'] };
    const changes = [];
    mount({
      formSchema: required,
      config: { image: { src: '', alt: '' } },
      ready: true,
      validateField: needed,
      onChange: (change) => changes.push(change),
    });
    await leave('/image/src');
    expect(invalid('/image/src')).toBe(true);
    expect(changes).toEqual([]);
  });
});

describe('the whole document after each change', () => {
  it('emits `content` with the edited value folded into the config', async () => {
    const documents = [];
    mount({
      formSchema: completeSchema(),
      config: { cover: { src: 'https://x.test/old.svg' }, homepage: 'https://x.test/' },
      ready: true,
      pickAsset: async () => ({ outcome: 'chosen', asset: { src: 'https://x.test/new.svg' } }),
      onContent: (content) => documents.push(content),
    });

    document.querySelector('[data-wn-field="asset-ref"] .wn-asset-ref__pick').click();
    await expect.poll(() => documents.length).toBeGreaterThan(0);
    expect(documents.at(-1)).toMatchObject({
      cover: { src: 'https://x.test/new.svg' },
      homepage: 'https://x.test/',
    });
  });
});

describe('short values keep a natural width', () => {
  const widthOf = (type) =>
    fieldsOfType(type)[0].querySelector('.wn-control').getBoundingClientRect().width;

  it('draws a number and a choice narrower than the column, and text across it', () => {
    mount({ formSchema: completeSchema(), config: {}, ready: true });
    const column = document.querySelector('form').getBoundingClientRect().width;
    expect(column).toBeGreaterThan(800);
    expect(widthOf('number')).toBeLessThan(column / 2);
    expect(widthOf('enum')).toBeLessThan(column / 2);
    expect(widthOf('string')).toBeGreaterThan(column * 0.8);
  });

  it('keeps a choice with a long option inside the column at 320 pixels', async () => {
    const long = 'An option whose text runs far wider than a phone screen can show '.repeat(3);
    mount({
      formSchema: {
        type: 'object',
        properties: {
          pick: {
            type: 'string',
            enum: ['short', long],
            'x-grout': { field: 'enum', label: 'Pick', order: 10 },
          },
        },
      },
      config: { pick: long },
      ready: true,
    });
    await page.viewport(REFLOW.width, REFLOW.height);
    const field = fieldsOfType('enum')[0].getBoundingClientRect();
    expect(widthOf('enum')).toBeLessThanOrEqual(field.width + 1);
  });
});
