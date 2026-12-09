// The label association, asserted one property per test.
//
// ONE PROPERTY PER TEST BECAUSE A FAILURE HAS TO NAME THE PROPERTY. "The chrome is
// wrong" is not a finding anybody can act on; "the description identifier comes
// after the error identifier" is a one-line fix. SCHEMA-05 and FORM-015 put all of
// this on the host precisely so that it can be audited once, and an audit that
// reports a single boolean has not been done.
//
// WHY A REAL BROWSER. Everything here is a relationship in the accessibility tree
// or a measurement of a real layout: which element a `for` resolves to, what a
// reference list contains after the framework has rendered it, whether a label
// wrapped to two lines at 320 pixels. An approximated document answers the first
// two by echoing what the test just wrote, and the third by returning zero.
//
// WHAT "THE ACCESSIBLE NAME" MEANS HERE, STATED RATHER THAN IMPLIED. This file does
// not compute an accessible name — computing one correctly is a specification, and
// a test that reimplemented it would be asserting against its own reading of that
// specification rather than against the platform's. What it asserts instead is the
// two inputs the platform's computation uses on this path: that the `for`
// association resolves to exactly this control, and that the label's EXPOSED text —
// its text with `aria-hidden` subtrees removed, which is the part the computation
// keeps — is exactly the resolved label. The automated accessibility tier in the
// conformance suite is what asserts the computed name itself, in the tool built for
// it.

import { describe, expect, it, beforeEach } from 'vitest';
// `vitest/browser` rather than `@vitest/browser/context`: the latter is deprecated
// in 4.1 and is removed in the next major. Same object, current specifier.
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, reactive } from 'vue';
import { FormRoot } from '../src/components.js';
import { completeSchema } from './fixtures/schema.js';

const REFLOW = Object.freeze({ width: 320, height: 800 });
const WIDE = Object.freeze({ width: 1024, height: 800 });

function mount(props) {
  const Harness = defineComponent({
    name: 'ChromeHarness',
    setup: () => () => h(FormRoot, props),
  });
  return render(Harness);
}

const controls = () => [...document.querySelectorAll('.wn-control')];

/**
 * Attempt a publish, and wait for the chrome that results.
 *
 * THE AWAIT IS NOT INCIDENTAL. A publish attempt sets error state, and the error
 * elements it produces do not exist until the framework has re-rendered — so a test
 * that asserted immediately after the submit would find no error, conclude the field
 * was valid, and pass. That is not a hypothetical: three cases in this file did
 * exactly that before the wait went in.
 */
async function publish() {
  document.querySelector('form').requestSubmit();
  await nextTick();
}

/**
 * The label's text as the accessible-name computation would keep it: `aria-hidden`
 * subtrees removed, whitespace collapsed.
 *
 * @param {Element} label
 * @returns {string}
 */
function exposedText(label) {
  const copy = label.cloneNode(true);
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent.replaceAll(/\s+/g, ' ').trim();
}

/** @param {Element} control @returns {Element | null} */
const labelFor = (control) => document.querySelector(`label[for="${control.id}"]`);

/** @param {Element} control @returns {string[]} */
const describedBy = (control) =>
  (control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);

/**
 * Two fields whose RESOLVED labels are byte-identical. Different property names,
 * different catalog keys, one string.
 *
 * This is the adjacency case and it is not pathological: it is what a repeatable
 * group produces once per item, for every field it contains. A label-derived
 * identifier collides here, silently, and the second control ends up pointing at the
 * first control's label.
 */
function twinLabelSchema() {
  return {
    type: 'object',
    required: ['front', 'back'],
    properties: {
      front: { type: 'string', 'x-grout': { field: 'string', label: 'card.a.label', order: 10 } },
      back: { type: 'string', 'x-grout': { field: 'string', label: 'card.b.label', order: 20 } },
    },
  };
}

const TWIN_CATALOG = Object.freeze({ 'card.a.label': 'Term', 'card.b.label': 'Term' });

beforeEach(async () => {
  await page.viewport(WIDE.width, WIDE.height);
});

describe('every control is associated with its own label', () => {
  it('gives each control a label element whose target is that control', () => {
    mount({ formSchema: completeSchema(), ready: true });

    expect(controls().length).toBeGreaterThan(0);

    const unlabelled = controls().filter((control) => labelFor(control) === null);
    expect(unlabelled.map((control) => control.id)).toEqual([]);
  });

  it('exposes exactly the resolved label as the label element’s text', () => {
    mount({
      formSchema: completeSchema(),
      ready: true,
      catalogs: { field: { bundle: { 'deck.title.label': 'Deck title' } } },
    });

    const [titled] = controls().filter((control) => control.id.includes('title'));
    expect(exposedText(labelFor(titled))).toBe('Deck title');
  });

  it('gives no two controls the same identifier', () => {
    mount({ formSchema: completeSchema(), ready: true });

    const ids = controls().map((control) => control.id);
    expect(ids.filter((id) => id === '')).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('the description reference', () => {
  it('lists the description identifier before the error identifier', async () => {
    mount({
      formSchema: completeSchema(),
      ready: true,
      validateField: (pointer) => (pointer === '/subtitle' ? 'Subtitle is not valid.' : null),
    });
    // `subtitle` is the fixture's one field carrying both a description and, once
    // validated, an error.
    await publish();

    const [subtitle] = controls().filter((control) => control.id.includes('subtitle'));
    const ids = describedBy(subtitle);

    // INDEX POSITIONS, NOT SUBSTRING CONTAINMENT. Both orders contain both
    // identifiers, and only one of them is right — a containment check would pass on
    // the wrong one.
    expect(ids).toHaveLength(2);
    expect(ids.indexOf(`${subtitle.id}-description`)).toBe(0);
    expect(ids.indexOf(`${subtitle.id}-error`)).toBe(1);
  });

  it('names elements that exist', async () => {
    // The dangling-reference case. An identifier in this list that names nothing is
    // announced as silence where a description should have been, and it is invisible
    // to every check that only looks at the attribute.
    mount({
      formSchema: completeSchema(),
      ready: true,
      validateField: (pointer) => (pointer === '/subtitle' ? 'Subtitle is not valid.' : null),
    });
    await publish();

    const referenced = controls().flatMap(describedBy);
    expect(referenced.length).toBeGreaterThan(0);

    const dangling = referenced.filter((id) => document.getElementById(id) === null);
    expect(dangling).toEqual([]);
  });

  it('contributes no entry at all for a field with no description', () => {
    mount({ formSchema: completeSchema(), ready: true });

    // `title` carries no description annotation. The assertion is on the LIST'S
    // LENGTH rather than its content: an empty entry is a dangling pointer that a
    // content check would not notice, because `''` is in no list of identifiers.
    const [title] = controls().filter((control) => control.id.includes('title'));
    expect(describedBy(title)).toEqual([]);
    expect(title.hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('an invalid field', () => {
  const invalid = { formSchema: completeSchema(), ready: true, validateField: () => 'Not valid.' };

  it('carries the invalid marker', async () => {
    mount(invalid);
    await publish();

    const marked = controls().filter((control) => control.getAttribute('aria-invalid') === 'true');
    expect(controls().length).toBeGreaterThan(0);
    expect(marked.length).toBe(controls().length);
  });

  it('makes its error text reachable through the description reference', async () => {
    mount(invalid);
    await publish();

    const [first] = controls();
    const errorId = describedBy(first).at(-1);

    expect(document.getElementById(errorId).textContent).toContain('Not valid.');
  });

  it('shows no error before a blur or a publish attempt', () => {
    // UI-SPEC A-5. An error that appears while somebody is still typing tells them
    // they are wrong before they have finished being right.
    mount(invalid);

    expect(document.querySelectorAll('.wn-field__error')).toHaveLength(0);
    expect(controls().filter((c) => c.getAttribute('aria-invalid') === 'true')).toEqual([]);
  });
});

describe('a required field', () => {
  it('carries the required marker as visible translated text', () => {
    mount({
      formSchema: completeSchema(),
      ready: true,
      catalogs: { chrome: { bundle: { 'studio.field.required': 'Angenrheidiol' } } },
    });

    const markers = [...document.querySelectorAll('.wn-field__required')];
    expect(markers.length).toBeGreaterThan(0);
    // The literal word, from a catalog, and never a bare symbol — an asterisk
    // carries no accessible name and cannot be localised.
    expect(markers.every((node) => node.textContent.trim() === 'Angenrheidiol')).toBe(true);
  });

  it('states the requirement to assistive technology without duplicating it in the name', () => {
    mount({
      formSchema: completeSchema(),
      ready: true,
      catalogs: { field: { bundle: { 'deck.title.label': 'Deck title' } } },
    });

    const [titled] = controls().filter((control) => control.id.includes('title'));

    expect(titled.hasAttribute('required')).toBe(true);
    // The marker is inside the label, so it wraps with it — and hidden from the
    // name, so the field does not announce "required" twice.
    expect(labelFor(titled).querySelector('.wn-field__required')).not.toBeNull();
    expect(exposedText(labelFor(titled))).toBe('Deck title');
  });
});

describe('two fields whose resolved labels are byte-identical', () => {
  const twins = {
    formSchema: twinLabelSchema(),
    ready: true,
    catalogs: { field: { bundle: TWIN_CATALOG } },
  };

  it('resolves both labels to the same string', () => {
    // Anti-vacuity, and it is the whole case: if the two labels differed, everything
    // below would hold for a label-derived identifier too.
    mount(twins);

    const labels = [...document.querySelectorAll('.wn-field__label-text')];
    expect(labels).toHaveLength(2);
    expect(labels[0].textContent).toBe(labels[1].textContent);
    expect(labels[0].textContent).toBe('Term');
  });

  it('still gives them distinct control identifiers', () => {
    mount(twins);

    const [first, second] = controls();
    expect(first.id).not.toBe(second.id);
  });

  it('points each label at its own control', () => {
    mount(twins);

    const [first, second] = controls();
    const labels = [...document.querySelectorAll('label')];

    expect(labels).toHaveLength(2);
    expect(labels[0].getAttribute('for')).toBe(first.id);
    expect(labels[1].getAttribute('for')).toBe(second.id);
    // The failure a colliding identifier actually produces: one control named
    // twice, one control unnamed. Asserted as a set so it cannot pass by accident.
    expect(new Set(labels.map((label) => label.getAttribute('for'))).size).toBe(2);
  });
});

describe('catalogs resolve before the form leaves its busy state', () => {
  it('never renders a raw catalog key on the way through', async () => {
    const keys = ['deck.title.label', 'deck.summary.label', 'deck.difficulty.label'];
    const bundle = Object.fromEntries(keys.map((key, index) => [key, `translated ${index}`]));
    const state = reactive({ ready: false });

    const Harness = defineComponent({
      name: 'ReadyHarness',
      setup: () => () =>
        h(FormRoot, {
          formSchema: completeSchema(),
          ready: state.ready,
          catalogs: { field: { bundle } },
        }),
    });
    render(Harness);

    // While busy there is no field text at all, so there is nothing to flash.
    expect(document.querySelector('.wn-form__loading').textContent.trim()).toBe('');

    state.ready = true;
    await nextTick();

    // At the moment it leaves the busy state, no rendered text equals a key.
    const rendered = [...document.querySelectorAll('.wn-field__label-text')].map((node) =>
      node.textContent.trim(),
    );
    expect(rendered.length).toBeGreaterThan(0);
    expect(rendered.filter((text) => keys.includes(text))).toEqual([]);
    expect(rendered).toContain('translated 0');
  });
});

describe('a locale catalog three times the English length', () => {
  // THE `03-UI-SPEC.md` E8 LONG-TEXT BACKSTOP.
  //
  // WHAT THIS ESTABLISHES: that one synthetic long-locale catalog, at one viewport
  // (320px), wraps to more than one line, stays inside the form column, and forces
  // no horizontal scroll.
  //
  // WHAT IT DOES NOT ESTABLISH, stated so nobody reads more into a green run than is
  // there: it exercises ONE catalog of ONE shape at ONE viewport. A real locale
  // catalog — German compounds, Arabic in a right-to-left document, a language whose
  // script has no spaces to break at — remains unverified, and so does every
  // viewport between 320 and 720 pixels. The held-out visual test the UI contract
  // asks for is still owed.

  const longWord = 'Inhaltsverzeichniseintragsbezeichnung';
  const long = Object.freeze({
    'deck.title.label': `${longWord} ${longWord} ${longWord} und noch mehr Text dazu`,
  });

  it('wraps to more than one line rather than truncating', async () => {
    mount({ formSchema: completeSchema(), ready: true, catalogs: { field: { bundle: long } } });
    await page.viewport(REFLOW.width, REFLOW.height);

    const [titled] = controls().filter((control) => control.id.includes('title'));
    const span = labelFor(titled).querySelector('.wn-field__label-text');

    // A range over the text's own boxes. One client rect is one line; a truncated
    // single line would report exactly one, and so would text that overflowed
    // invisibly.
    const range = document.createRange();
    range.selectNodeContents(span);
    expect(range.getClientRects().length).toBeGreaterThan(1);
  });

  it('keeps the label inside the form column', async () => {
    mount({ formSchema: completeSchema(), ready: true, catalogs: { field: { bundle: long } } });
    await page.viewport(REFLOW.width, REFLOW.height);

    const [titled] = controls().filter((control) => control.id.includes('title'));
    const span = labelFor(titled).querySelector('.wn-field__label-text');
    const form = document.querySelector('form').getBoundingClientRect();

    expect(span.getBoundingClientRect().width).toBeLessThanOrEqual(form.width + 1);
  });

  it('forces no horizontal scroll at a 320 pixel viewport', async () => {
    mount({ formSchema: completeSchema(), ready: true, catalogs: { field: { bundle: long } } });
    await page.viewport(REFLOW.width, REFLOW.height);

    const root = document.documentElement;
    expect(root.clientWidth).toBeLessThanOrEqual(REFLOW.width);
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  });
});
