// The chrome the studio owns across a shadow boundary, one obligation per test.
//
// ONE OBLIGATION PER TEST BECAUSE EACH FAILS INDEPENDENTLY AND EACH FAILS SILENTLY.
// `12-authoring-channel.md` §8 writes AUTHORING-018, -019 and -020 as three requirements
// rather than one for exactly that reason, and a test file that reported a single boolean
// about "the chrome" would not have audited any of them.
//
// THE PROBLEM THIS FILE IS ABOUT, STATED ONCE. A custom field renders inside an open
// shadow root; the studio renders the label, the description and the error AROUND it,
// because FORM-015 makes that a host's job for every field. Those two facts together
// produce the one genuinely hard thing on this surface: the visible chrome and the
// control it describes are in different node trees, and A11Y-001 forbids the ARIA IDREF
// that would ordinarily join them. A11Y-002 supplies the substitution — the host passes
// the text across as a string-valued property and the field applies it inside its own
// root — and the three requirements below are what that substitution costs the host.
//
// WHAT "HIDDEN FROM ASSISTIVE TECHNOLOGY" IS ASSERTED AS, STATED RATHER THAN IMPLIED.
// This file does not compute an accessible name; computing one correctly is a
// specification, and a test that reimplemented it would be asserting against its own
// reading of that specification rather than against the platform's. What it asserts is
// the input the computation uses on this path: that every chrome element carries
// `aria-hidden="true"`, and that the wrapper's exposed text — its text with `aria-hidden`
// subtrees removed, which is the part the computation keeps — is empty. The automated
// accessibility tier in the conformance suite is what asserts the computed name itself,
// in the tool built for it.

import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick } from 'vue';
import { FormRoot } from '../src/components.js';
import { defineStubField, nextStubTag } from './fixtures/stub-field.js';

const REFLOW = Object.freeze({ width: 320, height: 800 });
const WIDE = Object.freeze({ width: 1024, height: 800 });

/** UI-SPEC A-3 fixes the rail at `--wn-invalid-rail-width`, which `tokens.css` sets to 3px. */
const RAIL_WIDTH = '3px';
/** `--wn-danger` is `#b3261e`. Computed styles come back as `rgb()`. */
const DANGER = 'rgb(179, 38, 30)';

/**
 * Roughly three times the English length, which is the ratio UI-SPEC E2's long-text row
 * asks for. Real German compounds and a right-to-left script are both still unverified —
 * see this plan's summary for what this backstop does and does not establish.
 */
const LONG_LABEL =
  'Interaktive Bildschirmbereiche für die Zuordnungsaufgabe festlegen und beschriften';
const LONG_DESCRIPTION =
  'Legen Sie hier die anklickbaren Bildschirmbereiche fest, beschriften Sie jeden ' +
  'einzelnen Bereich verständlich und überprüfen Sie anschließend die Reihenfolge, ' +
  'in der sie den Lernenden vorgelesen werden.';

/**
 * @param {string} tag
 * @param {{label?: string, description?: string}} [text]
 * @returns {object}
 */
function schemaWithCustomField(tag) {
  return {
    type: 'object',
    required: ['hotspots'],
    properties: {
      hotspots: {
        type: 'array',
        'x-grout': {
          field: 'custom',
          label: 'deck.hotspots.label',
          description: 'deck.hotspots.description',
          element: tag,
          order: 10,
        },
      },
    },
  };
}

/**
 * @param {string} tag
 * @param {{label?: string, description?: string, formProps?: object}} [options]
 */
function mount(tag, options = {}) {
  const Harness = defineComponent({
    name: 'CustomChromeHarness',
    setup: () => () =>
      h(FormRoot, {
        formSchema: schemaWithCustomField(tag),
        ready: true,
        installedWidget: { customFieldTags: [tag] },
        catalogs: {
          field: {
            bundle: {
              'deck.hotspots.label': options.label ?? 'Hotspots',
              'deck.hotspots.description': options.description ?? 'Where the regions go',
            },
          },
        },
        ...options.formProps,
      }),
  });
  return render(Harness);
}

const host = () => document.querySelector('.wn-custom-field__host');
const wrapper = () => host().closest('.wn-field');

async function settle() {
  await nextTick();
  await nextTick();
}

async function publish() {
  document.querySelector('form').requestSubmit();
  await settle();
}

/**
 * Wait for every running transition on an element to finish before measuring it.
 *
 * A COLOUR READ IMMEDIATELY AFTER A CLASS CHANGE IS THE INTERMEDIATE VALUE. UI-SPEC A-13
 * transitions `border-color` over `--wn-motion-duration`, so a reading taken in the same
 * turn as the class change is a correct reading of a real intermediate state and a wrong
 * answer to the question being asked. An earlier change hit this and recorded the fix: awaiting the
 * animations is exact where a sleep is a guess, and it resolves at once under
 * `prefers-reduced-motion`, where the duration is zero and there are no animations.
 *
 * @param {Element} element
 */
async function settleTransitions(element) {
  await Promise.all(element.getAnimations().map((animation) => animation.finished));
}

/**
 * The element's text as the accessible-name computation would keep it: `aria-hidden`
 * subtrees removed, whitespace collapsed.
 *
 * @param {Element} element
 * @returns {string}
 */
function exposedText(element) {
  const copy = element.cloneNode(true);
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent.replaceAll(/\s+/g, ' ').trim();
}

describe('the studio renders its chrome and then hides it from assistive technology', () => {
  it('draws the label and the description visibly and marks every one of them hidden', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const tag = nextStubTag('wn-chrome');
    mount(tag);
    defineStubField(tag);
    await settle();

    // ANTI-VACUITY, FIRST. A wrapper that rendered NO chrome would satisfy every absence
    // assertion in this file — no exposed name, no duplicate label, nothing to compete
    // with the field's own association — while failing FORM-015 outright. A-1 requires
    // the chrome to be rendered EXACTLY AS FOR A BUILT-IN FIELD and then hidden, not
    // omitted.
    const label = wrapper().querySelector('.wn-field__label');
    const description = wrapper().querySelector('.wn-field__description');
    expect(label.textContent).toContain('Hotspots');
    expect(description.textContent).toContain('Where the regions go');
    expect(label.getBoundingClientRect().height).toBeGreaterThan(0);
    expect(description.getBoundingClientRect().height).toBeGreaterThan(0);

    // AUTHORING-018 / A-1. Without this a screen reader user meets the label twice: once
    // as an orphan text node associated with nothing, and once as the accessible name the
    // field gave its own control from the same string.
    expect(label.getAttribute('aria-hidden')).toBe('true');
    expect(description.getAttribute('aria-hidden')).toBe('true');

    // The WRAPPER is not hidden. Hiding it would take the field inside it with it, which
    // is the mirror-image mistake and a worse one.
    expect(wrapper().getAttribute('aria-hidden')).toBeNull();
    expect(host().getAttribute('aria-hidden')).toBeNull();
  });

  it('contributes nothing to the accessible name of the region around the field', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const tag = nextStubTag('wn-chrome');
    mount(tag);
    defineStubField(tag);
    await settle();

    // Everything the studio drew is hidden, and the field's own content lives in a shadow
    // root which is not part of the wrapper's light-DOM text. So what is left is nothing —
    // one visual presentation, one accessible presentation, and the accessible one is
    // entirely the field's, inside its own root, where A11Y-002 puts it.
    expect(exposedText(wrapper())).toBe('');

    // And the label is not a `label` element at all here, because there is no control in
    // this tree for it to name: a `for` pointing at the host would name a wrapper rather
    // than a control, and one pointing at nothing would dangle.
    expect(wrapper().querySelector('label')).toBeNull();
    expect(wrapper().querySelector('.wn-field__label').tagName.toLowerCase()).toBe('p');
  });
});

describe('the studio sets no reference of any kind on the host element', () => {
  it('carries neither a label reference nor a description reference, by attribute name', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const tag = nextStubTag('wn-chrome');
    mount(tag, { formProps: { validateField: () => 'Pick a region.' } });
    defineStubField(tag);
    await publish();

    // AUTHORING-019 / A-2, asserted by NAME rather than by absence of a value, because
    // `aria-describedby=""` is a list of one empty name and would pass a value check.
    //
    // The obvious objection is correct as far as it goes: pointing these at the studio's
    // own label and description IS legal, since both live in the studio's tree and the
    // IDREF resolves. It is still wrong for two reasons that have nothing to do with the
    // shadow boundary. It names the custom element host, which is a wrapper and not a
    // control, so the accessible name lands on something a user cannot operate. And it
    // competes with the association the field made inside its own root, leaving two names
    // for one field with no specified precedence between them.
    expect(host().hasAttribute('aria-labelledby')).toBe(false);
    expect(host().hasAttribute('aria-describedby')).toBe(false);

    // The elements it would have named carry no identifier either, so there is nothing
    // for a later edit to reach for. Asserted while INVALID, which is the state in which
    // the error identifier would exist for a built-in field.
    expect(wrapper().querySelector('.wn-field__description').id).toBe('');
    expect(wrapper().querySelector('.wn-field__error').id).toBe('');
  });
});

describe('the invalid indication is drawn on the wrapper the studio owns', () => {
  it('measures the danger rail on the wrapper and finds no rail on the host', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const tag = nextStubTag('wn-chrome');
    mount(tag, { formProps: { validateField: () => 'Pick at least one region.' } });
    defineStubField(tag);

    // Before the publish attempt there is no indication at all (UI-SPEC A-5): a field
    // shows no error before its first blur or the first Publish.
    await settle();
    expect(wrapper().classList.contains('wn-field--invalid')).toBe(false);

    await publish();
    await settleTransitions(wrapper());

    const style = getComputedStyle(wrapper());
    expect(style.borderInlineStartWidth).toBe(RAIL_WIDTH);
    expect(style.borderInlineStartColor).toBe(DANGER);

    // AUTHORING-020's honest half: the studio cannot paint inside another party's shadow
    // root — it has no selector that crosses, and the specification gives it no mechanism
    // and deliberately requires no `::part()` to exist. So the indication is where the
    // studio owns the pixels, and NOT on the host element, which is the thing a reader
    // would otherwise assume had been styled.
    const hostStyle = getComputedStyle(host());
    expect(hostStyle.borderInlineStartWidth).toBe('0px');

    // The error text is below the control rather than above it, and it is the studio's.
    const error = wrapper().querySelector('.wn-field__error');
    expect(error.textContent).toContain('Pick at least one region.');
    expect(error.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      host().getBoundingClientRect().bottom,
    );

    // And the field was told, as a property, so it can reflect the same verdict inside
    // its own root if it wants to. It is never the SOURCE of one (AUTHORING-017).
    expect(host().received().invalid).toBe(true);
    expect(host().received().errorMessage).toBe('Pick at least one region.');
  });
});

describe('a localized label three times the English length still lays out', () => {
  it('does not clip, does not overlap, and does not scroll the document sideways at 320px', async () => {
    await page.viewport(REFLOW.width, REFLOW.height);
    const tag = nextStubTag('wn-chrome');
    mount(tag, { label: LONG_LABEL, description: LONG_DESCRIPTION });
    defineStubField(tag);
    await settle();

    const label = wrapper().querySelector('.wn-field__label');
    const description = wrapper().querySelector('.wn-field__description');

    // Anti-vacuity: the long strings are actually on screen. A component that dropped
    // them would satisfy every measurement below.
    expect(label.textContent).toContain(LONG_LABEL);
    expect(description.textContent).toContain(LONG_DESCRIPTION);
    expect(label.getBoundingClientRect().height).toBeGreaterThan(0);

    // NOT CLIPPED. A fixed-height row is the standard way to fail this and it fails it
    // invisibly, by cutting text off rather than by erroring.
    for (const element of [wrapper(), label, description, host()]) {
      expect(element.scrollHeight).toBeLessThanOrEqual(element.clientHeight + 1);
      expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1);
    }

    // NOT OVERLAPPING. Read as a stack: each box begins at or below the end of the one
    // before it. A wrapper whose children collided would still measure as unclipped.
    const boxes = [label, description, host()].map((element) => element.getBoundingClientRect());
    for (let index = 1; index < boxes.length; index += 1) {
      expect(boxes[index].top).toBeGreaterThanOrEqual(boxes[index - 1].bottom - 1);
    }

    // NO HORIZONTAL SCROLL, at the wrapper and at the document. WCAG 1.4.10 is about the
    // second one, and a wrapper that reflowed correctly inside a document that did not
    // would still be a failure.
    expect(wrapper().getBoundingClientRect().width).toBeLessThanOrEqual(REFLOW.width);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  });
});
