// The custom-field boundary, asserted against a field that knows nothing about us.
//
// WHY A REAL BROWSER, AND WHY IT IS LESS OPTIONAL HERE THAN ANYWHERE ELSE IN THIS
// PACKAGE. Every property below is a property of a live document: whether a value
// arrived as a DOM property or as a stringified attribute, whether an element upgraded
// in place, what a shadow root contains, and what a box measures. An approximated
// document answers the first by echoing what the test just wrote and the last by
// returning zero — and the shadow boundary, which is the whole subject of this file, is
// exactly what JSDOM approximates worst.
//
// THE CENTRAL CASE IS THE COLD ONE AND IT IS WRITTEN THAT WAY ON PURPOSE. The known pitfall, verified here against `@vue/runtime-dom@3.5.41`: Vue's `patchProp` decides
// between a property and an attribute in `shouldSetAsProp`, whose last line is
// `return key in el`. Before a custom element upgrades that is `false` for every property
// in the contract, so an unforced binding calls `setAttribute` and an object arrives as
// the characters `[object Object]`. After the definition registers, the same binding
// starts working. So a test that defines the element and then mounts passes whether the
// binding is right or wrong, and only the other order can tell them apart. Every property
// assertion in this file mounts FIRST and defines AFTERWARDS.
//
// THE FIXTURE IMPORTS NOTHING OF OURS. `fixtures/stub-field.js` is written from
// `spec/protocol/12-authoring-channel.md` and extends `HTMLElement`. That is the claim
// under test: a third party who has read the specification and nothing else gets a
// working field. A fixture built on our substrate would establish that our substrate
// works with our studio, which nobody doubted.

import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, getCurrentInstance, h, nextTick } from 'vue';
import { FormRoot } from '../src/components.js';
import { FIELD_CHANGE_EVENT, PUSHED_PROPERTIES } from '../src/index.js';
import {
  FIELD_CHANGE_EVENT as SPEC_FIELD_CHANGE_EVENT,
  IndifferentField,
  PUSHED_PROPERTIES as SPEC_PUSHED_PROPERTIES,
  StubField,
  defineStubField,
  nextStubTag,
} from './fixtures/stub-field.js';

const WIDE = Object.freeze({ width: 1024, height: 800 });

/**
 * A schema with one custom field between two ordinary ones.
 *
 * THE ORDINARY FIELDS ARE NOT DECORATION. AUTHORING-008 forbids blocking the rest of a
 * form on a custom field whose element is not defined, and a fixture holding only the
 * custom field could not tell a form that kept rendering from a form that had nothing
 * else to render.
 *
 * @param {string} tag
 * @param {{description?: string}} [options]
 * @returns {object}
 */
function schemaWithCustomField(tag, options = {}) {
  return {
    type: 'object',
    required: ['title', 'hotspots'],
    properties: {
      title: {
        type: 'string',
        'x-grout': { field: 'string', label: 'deck.title.label', order: 10 },
      },
      hotspots: {
        type: 'array',
        'x-grout': {
          field: 'custom',
          label: 'deck.hotspots.label',
          element: tag,
          order: 20,
          ...(options.description === undefined
            ? {}
            : { description: 'deck.hotspots.description' }),
        },
      },
      notes: {
        type: 'string',
        'x-grout': { field: 'string', label: 'deck.notes.label', order: 30 },
      },
    },
  };
}

/**
 * Mount a form.
 *
 * `installedWidget` defaults to a record carrying the tag, because the interesting
 * default is the one where the widget is properly installed — the not-installed case is
 * reached by passing an empty record deliberately, which is what makes it a case rather
 * than an accident of the harness.
 *
 * @param {string} tag
 * @param {object} [props]
 * @returns {object}
 */
function mount(tag, props = {}) {
  const Harness = defineComponent({
    name: 'CustomFieldHarness',
    setup: () => () =>
      h(FormRoot, {
        formSchema: schemaWithCustomField(tag, props),
        ready: true,
        installedWidget: { customFieldTags: [tag] },
        catalogs: {
          field: {
            bundle: {
              'deck.title.label': 'Deck title',
              'deck.hotspots.label': 'Hotspots',
              'deck.hotspots.description': 'Where the clickable regions go',
              'deck.notes.label': 'Notes',
            },
          },
        },
        ...props,
      }),
  });
  return render(Harness);
}

/** @returns {Element | null} */
const host = () => document.querySelector('.wn-custom-field__host');

/** The wrapper the studio owns for the custom field. */
const wrapper = () => host()?.closest('.wn-field') ?? null;

/**
 * Let the definition promise, the slot's reaction to it, and the re-render all happen.
 *
 * TWO TICKS, AND THE SECOND ONE IS NOT SUPERSTITION. `customElements.whenDefined`
 * resolves during `define()`, so its reaction is queued as a microtask; the reaction sets
 * a ref, which queues the framework's flush as a FURTHER microtask. A single
 * `await nextTick()` taken after `define()` therefore resumes BEFORE the flush and reads
 * the document as it was — which passes for every assertion about a value and fails only
 * for the ones about what is on screen. That is the same class of mistake an earlier change recorded
 * about asserting across a re-render, reached by a different route.
 */
async function settle() {
  await nextTick();
  await nextTick();
}

/** Attempt a publish and wait for the chrome it produces. */
async function publish() {
  document.querySelector('form').requestSubmit();
  await settle();
}

describe('the two halves agree about the contract before anything is asserted through it', () => {
  it('pushes exactly the properties the specification lists, by two independent readings', () => {
    // ANTI-VACUITY OF A DIFFERENT KIND, AND THE MOST VALUABLE ASSERTION IN THIS FILE.
    // `src/custom-field/bindings.js` and `test/fixtures/stub-field.js` were written from
    // the same specification text and neither imports the other's list. Two independent
    // readings agreeing is evidence; one list imported twice is a tautology.
    expect([...PUSHED_PROPERTIES]).toEqual([...SPEC_PUSHED_PROPERTIES]);
  });

  it('listens for exactly the event type the specification fixes', () => {
    // CHANNEL-001's reasoning applied to AUTHORING-012: an unnamed event is not a
    // contract, and two conformant implementations can miss each other entirely while
    // satisfying every other requirement. This is the one join where that would happen
    // silently — the field dispatches, the studio hears nothing, and the value simply
    // never commits.
    expect(FIELD_CHANGE_EVENT).toBe(SPEC_FIELD_CHANGE_EVENT);
    expect(FIELD_CHANGE_EVENT).toBe('webnubs:field-change');
  });
});

describe('a third-party field mounts inside the studio at all', () => {
  it('renders the host element and the field opens an accessible root inside it', async () => {
    // ANTI-VACUITY, FIRST AND BEFORE ANY ABSENCE IS BELIEVED. Every case below reads
    // something out of this element or out of that root. A slot that rendered nothing
    // would satisfy several of them by having nothing to be wrong.
    const tag = nextStubTag();
    mount(tag);
    defineStubField(tag);
    await settle();

    const element = host();
    expect(element).not.toBeNull();
    expect(element.tagName.toLowerCase()).toBe(tag);
    expect(element).toBeInstanceOf(StubField);
    // Open, which is normative: axe-core cannot traverse a closed root at all, so a
    // closed one would put the gating automated accessibility tier out of reach.
    expect(element.shadowRoot).not.toBeNull();
    expect(element.shadowRoot.querySelector('[data-stub-control]')).not.toBeNull();
  });
});

describe('every push reaches the element as a property, including before it upgrades', () => {
  it('delivers an object as an object when the element was mounted before it was defined', async () => {
    const tag = nextStubTag();

    // MOUNTED FIRST. At this point nothing is registered under `tag`, so the element the
    // framework creates is a plain HTMLElement and `'siblings' in el` is false — which is
    // precisely the state in which an unforced binding calls `setAttribute`.
    mount(tag, { config: { title: 'Anatomy', notes: 'draft', hotspots: [{ x: 1 }] } });
    await nextTick();

    expect(customElements.get(tag)).toBeUndefined();
    const element = host();
    expect(element).not.toBeInstanceOf(StubField);

    // DEFINED AFTERWARDS. The element upgrades in place; the expando properties written
    // during the window above are own properties and survive it.
    defineStubField(tag);
    await settle();

    const received = host().received();

    // The failing shape this case exists for, named explicitly so the failure message
    // says what went wrong rather than merely that something did.
    expect(typeof received.siblings).not.toBe('string');
    expect(received.siblings).toEqual({ title: 'Anatomy', notes: 'draft' });

    // And the attribute form is absent, which is the other side of the same coin: a
    // binding that fell through would leave one behind.
    expect(host().hasAttribute('siblings')).toBe(false);
  });

  it('delivers the booleans as booleans rather than as the strings they stringify to', async () => {
    // `required` and `invalid` are the two that survive a stringification LOOKING right:
    // `String(false)` is `"false"`, which is truthy, so a field branching on an attribute
    // would treat every optional field as required and every valid value as invalid.
    const tag = nextStubTag();
    mount(tag);
    await nextTick();
    defineStubField(tag);
    await settle();

    const received = host().received();
    expect(typeof received.required).toBe('boolean');
    expect(received.required).toBe(true);
    expect(typeof received.invalid).toBe('boolean');
    expect(received.invalid).toBe(false);
  });

  it('pushes the locale and the two preferences rather than leaving the field to find them', async () => {
    // AUTHORING-021/022. The host is the only party that knows which locale and which
    // preferences the person at the keyboard actually chose: the document around an
    // embedded authoring tool belongs to whoever embedded it, and its language attribute
    // describes that system's interface rather than the content being authored.
    const tag = nextStubTag();
    mount(tag, { locale: 'cy', preferences: { reducedMotion: true, contrast: 'more' } });
    await nextTick();
    defineStubField(tag);
    await settle();

    const received = host().received();
    expect(received.locale).toBe('cy');
    expect(received.reducedMotion).toBe(true);
    expect(received.contrast).toBe('more');
  });
});

describe('the value moves property in, event out, and synchronously', () => {
  it('commits a change the field reports and round-trips the new value back as a property', async () => {
    const tag = nextStubTag();
    /** @type {Array<{pointer: string, value: unknown}>} */
    const changes = [];

    const Harness = defineComponent({
      name: 'ValueHarness',
      setup: () => () =>
        h(FormRoot, {
          formSchema: schemaWithCustomField(tag),
          ready: true,
          installedWidget: { customFieldTags: [tag] },
          config: { hotspots: 'before' },
          onChange: (change) => changes.push(change),
        }),
    });
    render(Harness);
    defineStubField(tag);
    await settle();

    // The field reports a change the way AUTHORING-012 fixes: its own event type, the
    // new value on the event, dispatched synchronously from its own input handler.
    host().dispatchEvent(new CustomEvent(FIELD_CHANGE_EVENT, { detail: { value: 'after' } }));

    // COMMITTED IN THE SAME TASK, WITH NO AWAIT BETWEEN THE DISPATCH AND THIS LINE.
    // AUTHORING-013 forbids routing a value change over the authoring channel, and a
    // round trip would put a microtask here — which is what makes a conditionally visible
    // field appear a frame after the value that reveals it.
    expect(changes).toEqual([{ pointer: '/hotspots', value: 'after' }]);

    // And it comes back the other way as a property, so the field and the studio hold one
    // value rather than two that agree for now.
    await nextTick();
    expect(host().value).toBe('after');
  });
});

describe('a field is given the whole configuration and its own place in it', () => {
  it('pushes the root value as `config` and the field pointer as `path`', async () => {
    const tag = nextStubTag();
    mount(tag, { config: { title: 'Anatomy', notes: 'draft', hotspots: [{ x: 1 }] } });
    defineStubField(tag);
    await settle();

    const received = host().received();

    // AUTHORING-032. Objects, not strings, and the field's own value is in there too: this
    // is the whole document the form holds, not the sibling set with a different name.
    expect(received.config).toEqual({ title: 'Anatomy', notes: 'draft', hotspots: [{ x: 1 }] });
    expect(received.path).toBe('/hotspots');
    expect(host().hasAttribute('config')).toBe(false);
  });

  it('gives a field inside a repeat item the image above it and its own item pointer', async () => {
    // THE CASE SIBLINGS COULD NOT SERVE. Inside one region the sibling set is that region's
    // title and nothing else; the image is a field of the widget and the other regions are
    // other items. An object value, in a repeat item, is also the first of its kind here.
    const tag = nextStubTag();
    /** @type {Array<{pointer: string, value: unknown}>} */
    const changes = [];
    const config = {
      image: 'https://example.test/flower.png',
      regions: [
        { title: 'Stamen', placement: { x: 10, y: 10 } },
        { title: 'Petal', placement: { x: 60, y: 40 } },
      ],
    };
    const Harness = defineComponent({
      name: 'RepeatHarness',
      setup: () => () =>
        h(FormRoot, {
          formSchema: {
            type: 'object',
            properties: {
              image: {
                type: 'string',
                'x-grout': { field: 'string', label: 'w.image', order: 10 },
              },
              regions: {
                type: 'array',
                'x-grout': { field: 'repeat', label: 'w.regions', order: 20 },
                items: {
                  type: 'object',
                  properties: {
                    title: {
                      type: 'string',
                      'x-grout': { field: 'string', label: 'w.title', order: 10 },
                    },
                    placement: {
                      type: 'object',
                      'x-grout': { field: 'custom', label: 'w.placement', element: tag, order: 20 },
                    },
                  },
                },
              },
            },
          },
          ready: true,
          installedWidget: { customFieldTags: [tag] },
          config,
          onChange: (change) => changes.push(change),
        }),
    });
    render(Harness);
    defineStubField(tag);
    await settle();

    const hosts = [...document.querySelectorAll('.wn-custom-field__host')];
    expect(hosts.length).toBeGreaterThan(0);
    for (const element of hosts) {
      const received = element.received();
      const [, index] = /^\/regions\/(\d+)\/placement$/.exec(received.path) ?? [];
      expect(index, `path was ${received.path}`).toBeDefined();
      expect(received.config.image).toBe(config.image);
      expect(received.config.regions).toHaveLength(2);
      expect(received.value).toEqual(config.regions[Number(index)].placement);
      expect(received.siblings).toEqual({ title: config.regions[Number(index)].title });
    }

    const first = hosts[0];
    const path = first.received().path;
    first.dispatchEvent(new CustomEvent(FIELD_CHANGE_EVENT, { detail: { value: { x: 1, y: 2 } } }));
    expect(changes).toEqual([{ pointer: path, value: { x: 1, y: 2 } }]);
  });

  it('pushes the new configuration when a field elsewhere in the form changes', async () => {
    const tag = nextStubTag();
    mount(tag, { config: { title: 'Anatomy', hotspots: [] } });
    defineStubField(tag);
    await settle();

    await page.getByLabelText('Notes').fill('a late note');
    await nextTick();

    expect(host().received().config.notes).toBe('a late note');
  });

  it('keeps the form whole when a field writes into the config it was given', async () => {
    // AUTHORING-033 is the field's duty. This is the host's side of it: what a field is
    // handed is a copy, so a field that breaks the rule damages its own view and nothing else.
    const tag = nextStubTag();
    mount(tag, { config: { title: 'Anatomy', hotspots: [] } });
    defineStubField(tag);
    await settle();

    host().config.title = 'overwritten by the field';
    await page.getByLabelText('Notes').fill('a note');
    await nextTick();

    expect(host().received().config).toEqual({ title: 'Anatomy', notes: 'a note', hotspots: [] });
  });

  it('hands every custom field of one form the same copy, made once per change', async () => {
    // One copy of the document per edit, not one per field per edit: a form with a control
    // in each of many repeated items would otherwise clone the whole document that many times
    // on every keystroke.
    const first = nextStubTag();
    const second = nextStubTag();
    const field = (element, order) => ({
      type: 'string',
      'x-grout': { field: 'custom', label: 'deck.hotspots.label', element, order },
    });
    const Harness = defineComponent({
      name: 'TwoFieldsHarness',
      setup: () => () =>
        h(FormRoot, {
          formSchema: { type: 'object', properties: { a: field(first, 10), b: field(second, 20) } },
          ready: true,
          installedWidget: { customFieldTags: [first, second] },
          config: { a: 'one', b: 'two' },
        }),
    });
    render(Harness);
    defineStubField(first);
    defineStubField(second);
    await settle();

    const [one, two] = [...document.querySelectorAll('.wn-custom-field__host')];
    expect(one.config).toEqual({ a: 'one', b: 'two' });
    expect(two.config).toBe(one.config);

    const before = one.config;
    one.dispatchEvent(new CustomEvent(FIELD_CHANGE_EVENT, { detail: { value: 'changed' } }));
    await nextTick();

    expect(one.config).not.toBe(before);
    expect(one.config).toEqual({ a: 'changed', b: 'two' });
    expect(two.config).toBe(one.config);
  });
});

describe('the host may register a field under a name of its own', () => {
  it('renders and waits on the defined tag, and still resolves against the declared one', async () => {
    // AUTHORING-005: two pinned versions of one widget each bring a class for the same
    // declared tag, and one page can hold only one definition per name.
    const declared = nextStubTag();
    const definedAs = nextStubTag();
    mount(declared, {
      installedWidget: {
        customFieldTags: [declared],
        customFieldElements: { [declared]: definedAs },
      },
      config: { hotspots: 'here' },
    });
    await nextTick();
    expect(host().localName).toBe(definedAs);

    defineStubField(definedAs);
    await settle();

    expect(customElements.get(declared)).toBeUndefined();
    expect(host()).toBeInstanceOf(StubField);
    expect(host().received().value).toBe('here');
  });

  it('shows the packaging error at once for a tag the host registered nothing for', async () => {
    // The host said which names it registered, and this tag is not among them: its class was
    // missing from the authoring module, or the module did not load. There is nothing to wait
    // for, and an element some other party defined under the declared tag is not this
    // field's element (AUTHORING-005, "by no other route").
    const declared = nextStubTag();
    defineStubField(declared);
    mount(declared, {
      installedWidget: { customFieldTags: [declared], customFieldElements: {} },
    });
    await nextTick();

    expect(host()).toBeNull();
    const unavailable = document.querySelector('.wn-custom-field--unavailable');
    expect(unavailable).not.toBeNull();
    expect(unavailable.textContent).toContain(declared);
    expect(unavailable.textContent).toContain('administrator');
  });

  it('treats a mapping to a name that is not a custom element name as no registration', async () => {
    const declared = nextStubTag();
    mount(declared, {
      installedWidget: { customFieldTags: [declared], customFieldElements: { [declared]: 'div' } },
    });
    await nextTick();

    expect(host()).toBeNull();
    expect(document.querySelector('.wn-custom-field--unavailable')).not.toBeNull();
  });
});

describe('the studio renders its own chrome whatever the field does with what it is given', () => {
  it('shows the field its own empty presentation and draws the wrapper regardless', async () => {
    // UI-SPEC E2, empty. The studio has no way to draw an empty state INSIDE the field
    // and no business trying: it cannot see in. What it owes is its own wrapper, and the
    // field owes its own emptiness.
    const tag = nextStubTag();
    mount(tag, { config: {} });
    defineStubField(tag);
    await settle();

    const empty = host().shadowRoot.querySelector('[data-stub-empty]');
    expect(empty).not.toBeNull();
    expect(empty.hidden).toBe(false);

    expect(wrapper()).not.toBeNull();
    expect(wrapper().querySelector('.wn-field__label').textContent).toContain('Hotspots');
  });

  it('draws the invalid indication for a field that consumes almost nothing it is pushed', async () => {
    // UI-SPEC E2, partial. The properties of §5 through §9 are what a HOST must supply,
    // not what a FIELD must consume, so a third party who implements `value` and ignores
    // the rest is conformant. AUTHORING-020 is what that costs the studio: the indication
    // is drawn on the studio's own wrapper and the studio never assumes the field
    // reflected anything internally.
    const tag = nextStubTag();
    mount(tag, { validateField: (pointer) => (pointer === '/hotspots' ? 'Pick a region.' : null) });
    defineStubField(tag, IndifferentField);
    await settle();

    expect(host()).toBeInstanceOf(IndifferentField);
    // It received the push and did nothing with it, which is its right.
    expect(host().received().label).toBe('Hotspots');
    expect(host().shadowRoot.querySelector('[data-stub-empty]')).toBeNull();

    await publish();

    // The rail and the text are the studio's, on the studio's element.
    expect(wrapper().classList.contains('wn-field--invalid')).toBe(true);
    expect(wrapper().querySelector('.wn-field__error-text').textContent).toContain(
      'Pick a region.',
    );
  });
});

describe('a field whose element never arrives fails visibly and alone', () => {
  it('names the field and the tag, and never renders an empty region', async () => {
    // AUTHORING-006, AUTHORING-007, AUTHORING-009. The empty region is the failure this
    // specification objects to most consistently, because a blank space in a form is
    // indistinguishable from a design decision — an author fills in what they can see and
    // publishes content missing a value nobody told them about.
    const tag = nextStubTag('wn-never');
    mount(tag, { installedWidget: { customFieldTags: [] } });
    await nextTick();

    expect(host()).toBeNull();

    const unavailable = document.querySelector('.wn-custom-field--unavailable');
    expect(unavailable).not.toBeNull();
    expect(unavailable.textContent).toContain('Hotspots');
    expect(unavailable.textContent).toContain(tag);
    // C-1: the fault is attributed to the packaging and never to the person authoring.
    expect(unavailable.textContent).toContain('administrator');
    // Not an empty region, measured rather than assumed.
    expect(unavailable.getBoundingClientRect().height).toBeGreaterThan(0);
  });

  it('leaves the rest of the form rendered and operable', async () => {
    // AUTHORING-008. The obvious implementation of a bounded wait blocks, and a studio
    // that awaited every custom field's registration before drawing any of the form would
    // turn one vendor's packaging defect into an authoring tool that will not open.
    const tag = nextStubTag('wn-never');
    mount(tag, { installedWidget: { customFieldTags: [] } });
    await nextTick();

    const controls = [...document.querySelectorAll('.wn-control')];
    expect(controls.length).toBe(2);

    controls[0].focus();
    expect(document.activeElement).toBe(controls[0]);
  });
});

describe('a field whose element has not arrived yet shows a placeholder', () => {
  it('draws a field-shaped placeholder rather than an empty box, with the element underneath', async () => {
    // UI-SPEC E2, loading / A-11. The element is rendered rather than withheld, so it
    // upgrades in place the moment its definition registers — withholding it would leave
    // nothing for the studio to push properties at during exactly the window
    // `bindings.js` exists to survive.
    const tag = nextStubTag('wn-slow');
    mount(tag);
    await nextTick();

    expect(customElements.get(tag)).toBeUndefined();
    expect(host()).not.toBeNull();

    const placeholder = document.querySelector('.wn-custom-field__placeholder');
    expect(placeholder).not.toBeNull();
    expect(placeholder.getBoundingClientRect().height).toBeGreaterThan(0);
    // Hidden from assistive technology and carrying no text, so there is nothing to
    // announce and nothing to focus while a definition is still arriving.
    expect(placeholder.getAttribute('aria-hidden')).toBe('true');
    expect(placeholder.textContent.trim()).toBe('');

    // And it goes away when the definition lands, rather than sitting over a working
    // field forever.
    defineStubField(tag);
    await settle();
    expect(document.querySelector('.wn-custom-field__placeholder')).toBeNull();
  });
});

/** The marker the impostor renders. Unmistakable, inert, and present nowhere else. */
const IMPOSTOR_MARKER = 'data-wn-impostor';

/**
 * Mount a custom field for a tag a globally registered Vue component also claims.
 *
 * THE COLLISION IS MANUFACTURED RATHER THAN WAITED FOR, which is the only way this case
 * can fail. `render-builtins.test.js` reaches the same arrangement for the library's own
 * fall-through: a violation is proven against one that was built on purpose, because a
 * test that merely omitted the colliding registration would pass forever while proving
 * nothing about resolution order.
 *
 * The impostor is what an embedder ends up with WITHOUT MALICE. An application that
 * embeds this studio and happens to have `app.component('acme-hotspot-picker', …)`
 * registered for its own reasons has done nothing wrong and has no way to know it now
 * occupies a widget's position in somebody's form.
 *
 * @returns {{tag: string, impostor: object, app: object}}
 */
function mountColliding() {
  const tag = nextStubTag('wn-collide');
  defineStubField(tag);

  const impostor = defineComponent({
    name: 'EmbedderOwnComponent',
    // Inert and unmistakable: its presence anywhere in the document is unambiguous
    // evidence of substitution, and it renders a plain element so that a fallthrough
    // `class` would land on it exactly as it would on the custom element.
    setup: () => () => h('div', { [IMPOSTOR_MARKER]: '' }, 'the embedder’s own component'),
  });

  /** @type {any} */
  let app = null;

  const Harness = defineComponent({
    name: 'ShadowingHarness',
    setup() {
      // The app the test itself mounts, captured so the registration can be asserted on
      // the very instance under test rather than on one the test hopes is the same.
      app = getCurrentInstance()?.appContext.app ?? null;
      return () =>
        h(FormRoot, {
          formSchema: schemaWithCustomField(tag),
          ready: true,
          installedWidget: { customFieldTags: [tag] },
          config: { hotspots: 'a picked region' },
          catalogs: {
            field: {
              bundle: {
                'deck.title.label': 'Deck title',
                'deck.hotspots.label': 'Hotspots',
                'deck.notes.label': 'Notes',
              },
            },
          },
        });
    },
  });

  render(Harness, { global: { components: { [tag]: impostor } } });
  return { tag, impostor, app };
}

describe('a global component named identically to an installed tag does not substitute for the element', () => {
  it('registered both the component and the element, so there is a real collision to resolve', async () => {
    // ANTI-VACUITY, AND IT IS THE ASSERTION THAT MAKES THE THREE BELOW CAPABLE OF
    // FAILING. A shadowing test that never managed to register the colliding component —
    // because the harness dropped the option, because the key was camelised on the way
    // in, because a stub took the name first — proves nothing about resolution order and
    // passes exactly as loudly as one that did.
    const { tag, impostor, app } = mountColliding();
    await settle();

    expect(app).not.toBeNull();
    // The GETTER form of the public registration API, read off the app the test mounted.
    expect(app.component(tag)).toBe(impostor);

    // And the element really is defined under the same name, so the two are genuinely
    // competing for one string rather than one of them being absent.
    expect(customElements.get(tag)).toBeDefined();
    expect(app.component(tag)).not.toBe(customElements.get(tag));
  });

  it('mounts the custom element the install record verified', async () => {
    // SCHEMA-02, and the whole of `mount.js`'s provenance argument: the element rendering
    // a custom field was registered as a consequence of loading the administrator-installed
    // bundle and BY NO OTHER ROUTE. Vue's component registry is a store the embedding
    // application can write to, so a lookup that consults it converts that proof into a
    // preference.
    const { tag } = mountColliding();
    await settle();

    const element = host();
    expect(element).not.toBeNull();

    // BY CONSTRUCTOR IDENTITY AND NOT BY TAG NAME. A substituted component could render
    // an element of the same name — `h(tag, …)` inside the impostor would do it — so a
    // `tagName` comparison is satisfiable by the thing this case exists to exclude. The
    // constructor is read out of the CUSTOM ELEMENT registry under the install-verified
    // tag, which is the only registry `mount.js` argues the element may come from.
    expect(element).toBeInstanceOf(customElements.get(tag));
    expect(element).toBeInstanceOf(StubField);
    // A property only the custom element carries, as the second independent reading.
    expect(element.shadowRoot).not.toBeNull();
    expect(typeof element.received).toBe('function');
  });

  it('leaves the embedder’s component out of the document entirely', async () => {
    // The other side of the same coin. `adapt/builtins.js` and `library.js` close this
    // fall-through for the layout tree — "a string in a widget's schema selecting code in
    // the embedding application" — and this is the third application of that argument, on
    // the one path that mounts third-party code.
    mountColliding();
    await settle();

    expect(document.querySelector(`[${IMPOSTOR_MARKER}]`)).toBeNull();
  });

  it('still pushes the studio’s properties at what it mounted', async () => {
    // A FIX THAT BYPASSED THE REGISTRY BY ALSO BYPASSING THE PROPERTY PUSH WOULD PASS THE
    // THREE ABOVE. The host is produced outside the template now, so the bindings are
    // carried by hand rather than by `v-bind` — which is exactly the kind of change that
    // silently drops a key.
    mountColliding();
    await settle();

    const received = host().received();
    expect(received.label).toBe('Hotspots');
    expect(received.value).toBe('a picked region');
    // The forced-property discipline survives too: an attribute here would mean the
    // binding fell through to `setAttribute`. See `custom-field/bindings.js`.
    expect(host().hasAttribute('label')).toBe(false);
  });
});

describe('the studio imposes no sizing on the field beyond a block-level full-width box', () => {
  it('leaves the host to size itself and introduces no inner scroller', async () => {
    // AUTHORING-010 / A-10. A host that fixed a custom field's height would break the
    // first field whose label wraps to two lines in German and every field an author
    // zooms to 200% — and it would break them INVISIBLY, by clipping, because a fixed
    // height clips rather than errors.
    await page.viewport(WIDE.width, WIDE.height);
    const tag = nextStubTag();
    mount(tag, { config: { hotspots: 'a value long enough to give the control some height' } });
    defineStubField(tag);
    await settle();

    const element = host();
    const style = getComputedStyle(element);

    expect(style.display).toBe('block');
    expect(style.overflowX).toBe('visible');
    expect(style.overflowY).toBe('visible');
    // Measured rather than read off the stylesheet: a scroller introduced by any rule at
    // all, from any file, shows here.
    expect(element.scrollHeight).toBeLessThanOrEqual(element.clientHeight);
    expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth);

    // Full inline size, which is the MINIMUM a host must impose rather than a concession:
    // a custom element with no host styling is `display: inline`, and an inline box
    // cannot lay out a field.
    //
    // MEASURED AGAINST THE WRAPPER'S CONTENT BOX AND NOT ITS BORDER BOX. `FieldChrome`
    // always draws the invalid rail — transparent until it is not, so that turning it on
    // does not shift the column — and pads inside it, so the wrapper's bounding rectangle
    // is eleven pixels wider than the space a child can occupy. Comparing against the
    // rectangle asserts that the field overflows its parent, which is the opposite of the
    // claim.
    const parent = element.parentElement;
    const parentStyle = getComputedStyle(parent);
    const contentWidth =
      parent.clientWidth -
      parseFloat(parentStyle.paddingInlineStart) -
      parseFloat(parentStyle.paddingInlineEnd);

    expect(Math.round(element.getBoundingClientRect().width)).toBe(Math.round(contentWidth));
  });
});
