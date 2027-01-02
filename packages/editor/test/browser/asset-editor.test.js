// The whole-asset editor in a browser: children made in place, containers opened a level down,
// the Children settings, a type that fails to load, and the document check() hands back. The
// viewer is a stand-in that renders nothing; the forms, the asset model and the check are real.

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, ref, unref } from 'vue';
import { validateEnvelopeStructure } from '@webnubs/content-validate/envelope-structure';
import { validateSlotAgreement } from '@webnubs/content-validate/slot-agreement';
import WebNubsEditor from '../../src/WebNubsEditor.vue';

const fixture = (name) => new URL(`../fixtures/${name}`, import.meta.url).href;
const STEPPER = 'https://cdn.test/stepper.js';
const CARD = 'https://cdn.test/card.js';
const TYPES = [
  { module: STEPPER, name: 'Stepper', package: '@webnubs/widget-container', container: true },
  { module: CARD, name: 'Card', package: '@acme/widget-card', container: false },
];
const QUIZ = 'https://cdn.test/quiz.js';
// Its `provider` is required and has a default, which the editor writes in.
const CLIP = 'https://cdn.test/clip.js';
const CLIP_TYPE = { module: CLIP, name: 'Clip', package: '@acme/widget-clip', container: false };
// A stepper whose steps each have a required `pace` with a default.
const PACED = 'https://cdn.test/paced.js';
const SCHEMAS = { [PACED]: 'paced-stepper-schema.json', [CLIP]: 'clip-schema.json', [STEPPER]: 'stepper-schema.json', [CARD]: 'form-schema.json', [QUIZ]: 'quiz-schema.json' };
const fakeViewer = async () => ({
  createViewer: () => ({ boot: async () => {}, destroy() {} }),
  loadWidgetClasses: async () => new Map(),
  checkConfigWith: () => [],
});
// An older version of the card, which an entry may still be pinned to: not one of the types an
// author may add, but its host still loads it and names it.
const OLD_CARD = 'https://cdn.test/card-1.0.0.js';
const loadWidget = (failing = []) => async (key) => {
  if (failing.includes(key)) throw new Error('HTTP 500');
  const schemaKey = key === OLD_CARD ? CARD : key;
  return {
    module: {
      path: key,
      configVersion: 2,
      customFieldTags: [],
      reference: { url: key, integrity: 'sha256-x' },
      ...(key === OLD_CARD ? { name: 'Card' } : {}),
    },
    files: { formSchema: fixture(SCHEMAS[schemaKey]), catalog: schemaKey === CARD || schemaKey === QUIZ ? fixture('catalog.json') : null, migrations: null },
    tokens: null,
  };
};
const stepper = (widgetId, extra = {}) => ({
  widgetId,
  module: { url: STEPPER, integrity: 'sha256-x' },
  configVersion: 2,
  config: { steps: [] },
  slots: [],
  ...extra,
});

const unmounts = [];
afterEach(() => unmounts.splice(0).forEach((u) => u()));

function mount(content, options = {}) {
  const emitted = [];
  const editor = ref(null);
  const Harness = defineComponent({
    setup: () => () =>
      h(WebNubsEditor, {
        ref: editor,
        content,
        widgetTypes: options.types ?? TYPES,
        loadWidget: loadWidget(options.failing),
        locale: options.locale ?? 'en',
        preview: { origins: {}, manifest: {} },
        problems: unref(options.problems) ?? null,
        loadViewer: options.loadViewer ?? fakeViewer,
        onContent: (doc) => emitted.push(doc),
      }, options.actions ? { actions: options.actions } : undefined),
  });
  const { unmount } = render(Harness);
  unmounts.push(unmount);
  return { emitted, editor };
}

const wait = async (ms = 30) => {
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, ms));
  await nextTick();
};
const until = async (find) => {
  for (let i = 0; i < 100; i += 1) {
    const found = find();
    if (found) return found;
    await wait(20);
  }
  throw new Error('never appeared');
};
const button = (text, root = document) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const typeInto = async (input, value) => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await wait();
};

async function addStepHolding(typeName) {
  const filled = document.querySelectorAll('.wn-slot--filled, .wn-slot__failed').length;
  (await until(() => [...document.querySelectorAll('.wn-repeat__add')].at(-1))).click();
  await wait();
  const select = await until(() => [...document.querySelectorAll('.wn-slot__select')].at(-1));
  select.value = [...TYPES, CLIP_TYPE].find((t) => t.name === typeName).module;
  select.dispatchEvent(new Event('change'));
  await wait();
  button('Add', select.closest('.wn-slot__choose')).click();
  // The child is made after its type loads, which takes as long as the machine takes: wait for
  // the slot to fill (or to say the type failed), never a fixed delay.
  await until(() => document.querySelectorAll('.wn-slot--filled, .wn-slot__failed').length > filled);
  await wait();
}

const envelope = (doc) => ({ schemaVersion: 1, contentInstanceId: 'i', ...doc });
const fieldsFor = (entry) => (entry.module.url === STEPPER ? [{ pattern: '/steps/*/slot', containers: true }] : []);

describe('the whole-asset editor', () => {
  it('makes a child in place, labels it, and hands back a document that holds together', async () => {
    const { emitted, editor } = mount({ widgets: [stepper('root')] });
    await addStepHolding('Card');
    const label = await until(() => document.querySelector('.wn-asset__child input'));
    await typeInto(label, 'First question');
    await typeInto(await until(() => document.querySelector('[data-wn-pointer="/title"] .wn-control')), 'Photosynthesis');
    const audience = document.querySelector('[data-wn-pointer="/audience"] .wn-control');
    audience.value = audience.options[1].value;
    audience.dispatchEvent(new Event('change', { bubbles: true }));
    await wait();
    for (const select of document.querySelectorAll('.wn-children select')) {
      select.value = select.options[1].value;
      select.dispatchEvent(new Event('change'));
    }
    await wait();
    const verdict = await editor.value.check();
    expect(verdict.ok, JSON.stringify(verdict)).toBe(true);
    const doc = emitted.at(-1);
    expect(doc.widgets).toHaveLength(2);
    expect(doc.widgets[0].slots[0].label).toBe('First question');
    expect(validateEnvelopeStructure(envelope(doc)).valid).toBe(true);
    expect(validateSlotAgreement(envelope(doc), fieldsFor).valid).toBe(true);
  });

  it('opens a container child a level down, with a breadcrumb back', async () => {
    mount({ widgets: [stepper('root', { aggregationPolicy: 'mean', unattemptedChildPolicy: 'count-as-zero' })] });
    await addStepHolding('Stepper');
    (await until(() => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Open ')))).click();
    await wait();
    const crumbs = document.querySelector('.wn-asset__crumbs').textContent;
    expect(crumbs).toContain('Stepper');
    button('Stepper', document.querySelector('.wn-asset__crumbs'))?.click();
  });

  it('Require answers writes the chain, and turning it off removes the gates', async () => {
    const { emitted } = mount({ widgets: [stepper('root')] });
    await addStepHolding('Card');
    await addStepHolding('Card');
    const toggle = await until(() => document.querySelector('.wn-children input[type="checkbox"]'));
    toggle.click();
    await wait();
    const on = emitted.at(-1).widgets[0];
    expect(on.gates).toEqual([{ slotId: on.slots[1].slotId, observedSlotId: on.slots[0].slotId, aspect: 'complete', equals: true }]);
    toggle.click();
    await wait();
    expect('gates' in emitted.at(-1).widgets[0]).toBe(false);
  });

  it('shows custom gates in plain words and offers to replace them', async () => {
    const content = {
      widgets: [
        stepper('root', {
          config: { steps: [{ slot: 'a' }, { slot: 'b' }] },
          slots: [
            { slotId: 'a', childWidgetId: 'c1', label: 'One' },
            { slotId: 'b', childWidgetId: 'c2', label: 'Two' },
          ],
          gates: [{ slotId: 'b', observedSlotId: 'a', aspect: 'attempted', equals: true }],
        }),
        { widgetId: 'c1', module: { url: CARD, integrity: 'x' }, configVersion: 2, config: { title: 'x', audience: 'learner' } },
        { widgetId: 'c2', module: { url: CARD, integrity: 'x' }, configVersion: 2, config: { title: 'y', audience: 'learner' } },
      ],
    };
    const { emitted } = mount(content);
    const custom = await until(() => document.querySelector('.wn-children__custom'));
    expect(custom.textContent).toContain('Two waits until One is attempted');
    button('Replace with Require answers', custom).click();
    await wait();
    expect(emitted.at(-1).widgets[0].gates[0].aspect).toBe('complete');
  });

  it('an edit keeps the children of a container migrated from v1, whose config places none of them', async () => {
    const card = (widgetId) => ({ widgetId, module: { url: CARD, integrity: 'x' }, configVersion: 2, config: { title: 'x', audience: 'learner' } });
    const content = {
      widgets: [
        stepper('root', {
          config: { steps: [] },
          slots: [
            { slotId: 'a', childWidgetId: 'c1', label: 'One' },
            { slotId: 'b', childWidgetId: 'c2', label: 'Two' },
          ],
        }),
        card('c1'),
        card('c2'),
      ],
    };
    const { emitted } = mount(content);
    await addStepHolding('Card');
    const doc = emitted.at(-1);
    expect(doc.widgets.map((w) => w.widgetId)).toEqual(expect.arrayContaining(['root', 'c1', 'c2']));
    expect(doc.widgets[0].slots.map((s) => s.slotId)).toEqual(expect.arrayContaining(['a', 'b']));

    // A step the config did place still goes, with its child, when its item is removed.
    const placed = doc.widgets[0].slots.find((s) => !['a', 'b'].includes(s.slotId));
    (await until(() => document.querySelector('.wn-repeat__remove'))).click();
    await wait();
    const confirm = document.querySelector('.wn-repeat__confirm button');
    if (confirm) {
      confirm.click();
      await wait();
    }
    const after = emitted.at(-1);
    expect(after.widgets.some((w) => w.widgetId === placed.childWidgetId)).toBe(false);
    expect(after.widgets[0].slots.map((s) => s.slotId)).toEqual(['a', 'b']);
  });

  it('a migrated container lists its unplaced children, and Place and Remove settle them so the document checks', async () => {
    const card = (widgetId) => ({ widgetId, module: { url: CARD, integrity: 'x' }, configVersion: 2, config: { title: 'x', audience: 'learner' } });
    const content = {
      widgets: [
        stepper('root', {
          config: { steps: [] },
          slots: [
            { slotId: 'a', childWidgetId: 'c1', label: 'One' },
            { slotId: 'b', childWidgetId: 'c2', label: 'Two' },
          ],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'count-as-zero',
        }),
        card('c1'),
        card('c2'),
      ],
    };
    const { emitted, editor } = mount(content);
    const list = await until(() => document.querySelector('.wn-children__unplaced'));
    expect([...list.querySelectorAll('li')].map((li) => li.querySelector('.wn-children__unplaced-name').textContent)).toEqual(['One', 'Two']);

    button('Place', list.querySelectorAll('li')[0]).click();
    await wait(60);
    expect(emitted.at(-1).widgets[0].config.steps).toEqual([{ slot: 'a' }]);
    // The form shows the placed child as a step holding it.
    expect((await until(() => document.querySelector('.wn-slot--filled .wn-slot__holds'))).textContent.trim()).toBe('Holds: Card');

    const left = document.querySelector('.wn-children__unplaced li');
    button('Remove', left).click();
    await wait();
    expect(document.activeElement.textContent.trim()).toBe('Remove it');
    button('Cancel', document.querySelector('.wn-children__unplaced li')).click();
    await wait();
    expect(document.activeElement).toBe(button('Remove', document.querySelector('.wn-children__unplaced li')));
    button('Remove', document.querySelector('.wn-children__unplaced li')).click();
    await wait();
    button('Remove it', document.querySelector('.wn-children__unplaced li')).click();
    await wait(60);
    expect(document.querySelector('.wn-children__unplaced')).toBeNull();
    const doc = emitted.at(-1);
    expect(doc.widgets.map((w) => w.widgetId)).toEqual(['root', 'c1']);

    const verdict = await editor.value.check();
    expect(verdict.ok, JSON.stringify(verdict)).toBe(true);
    expect(validateSlotAgreement(envelope(verdict.content), fieldsFor).valid).toBe(true);
  });

  it('a type that fails to load shows on its slot and check() refuses naming that widget', async () => {
    const content = {
      widgets: [
        stepper('root', {
          config: { steps: [{ slot: 'a' }] },
          slots: [{ slotId: 'a', childWidgetId: 'c1', label: 'One' }],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'count-as-zero',
        }),
        { widgetId: 'c1', module: { url: CARD, integrity: 'x' }, configVersion: 2, config: {} },
      ],
    };
    const { editor } = mount(content, { failing: [CARD] });
    await until(() => document.querySelector('.wn-slot--filled'));
    await wait(60);
    expect(document.querySelector('.wn-slot--filled').textContent).toContain('could not be loaded');
    const verdict = await editor.value.check();
    expect(verdict).toMatchObject({ ok: false, reason: 'type-failed', widgetId: 'c1' });
    await wait();
    expect(document.querySelector('.wn-editor-refusal').textContent).toContain('The widget “One” could not be loaded');
  });

  it('a widget that failed to load is fetched again when the author tries again', async () => {
    const failing = [CARD];
    const { emitted } = mount({ widgets: [stepper('root')] }, { failing });
    await addStepHolding('Card');
    await until(() => document.querySelector('.wn-slot__failed'));
    failing.length = 0;
    const select = document.querySelector('.wn-slot__select');
    select.value = CARD;
    select.dispatchEvent(new Event('change'));
    await wait();
    button('Add', select.closest('.wn-slot__choose')).click();
    // The second fetch and the form's mount take as long as the machine takes: wait for the slot.
    const holds = await until(() => document.querySelector('.wn-slot--filled .wn-slot__holds'));
    expect(holds.textContent.trim()).toBe('Holds: Card');
    expect(emitted.at(-1).widgets).toHaveLength(2);
  });

  it('adding a widget whose type fails to load says so on that slot', async () => {
    const { emitted } = mount({ widgets: [stepper('root')] }, { failing: [CARD] });
    await addStepHolding('Card');
    const note = await until(() => document.querySelector('.wn-slot__failed'));
    expect(note.textContent).toContain('Card could not be loaded');
    expect((emitted.at(-1) ?? { widgets: [1] }).widgets).toHaveLength(1);
  });

  it("a host's refusal names each field by its label, and the widget too when there are several", async () => {
    const card = (widgetId) => ({ widgetId, module: { url: CARD, integrity: 'sha256-x' }, configVersion: 2, config: { title: 'T', audience: 'learner' } });
    const problems = { message: 'Refused.', problems: [{ pointer: '/widgets/0/config/title', message: 'needs a value' }] };

    mount({ widgets: [card('only')] }, { problems });
    await until(() => document.querySelector('[data-wn-widget="only"]'));
    const entry = await until(() => document.querySelector('.wn-editor-refusal__problem'));
    expect(entry.textContent.trim()).toBe('Title: needs a value');
    unmounts.splice(0).forEach((u) => u());

    mount({ widgets: [card('first'), card('second')] }, { problems: { ...problems, problems: [{ pointer: '/widgets/1/config/title', message: 'needs a value' }] } });
    await until(() => document.querySelector('.wn-asset__top'));
    const named = await until(() => document.querySelector('.wn-editor-refusal__problem')?.textContent.includes('Title') && document.querySelector('.wn-editor-refusal__problem'));
    expect(named.textContent.trim()).toBe('Card › Title: needs a value');
  });

  it('an entry pinned to an older version is named by its installed module, not its URL', async () => {
    const content = {
      widgets: [
        stepper('root', { config: { steps: [{ slot: 'a' }] }, slots: [{ slotId: 'a', childWidgetId: 'c1', label: 'One' }] }),
        { widgetId: 'c1', module: { url: OLD_CARD, integrity: 'x' }, configVersion: 2, config: { title: 'x', audience: 'learner' } },
      ],
    };
    mount(content);
    const filled = await until(() => document.querySelector('.wn-slot--filled .wn-slot__holds'));
    await wait(60);
    expect(filled.textContent.trim()).toBe('Holds: Card');
  });

  it('a missing required field is listed by its own label and focused', async () => {
    const { editor } = mount({ widgets: [{ widgetId: 'only', module: { url: CARD, integrity: 'x' }, configVersion: 2, config: { title: 'T' } }] });
    await until(() => document.querySelector('[data-wn-pointer="/audience"] .wn-control'));
    const verdict = await editor.value.check();
    expect(verdict).toMatchObject({ ok: false, reason: 'invalid-here', pointer: '/widgets/0/config/audience' });
    await wait(60);
    const listed = [...document.querySelectorAll('.wn-editor-refusal__problem')].map((b) => b.textContent.trim());
    expect(listed).toHaveLength(1);
    expect(listed[0]).toBe('Audience: This is required.');
    expect(document.activeElement).toBe(document.querySelector('[data-wn-pointer="/audience"] .wn-control'));
  });

  describe('a rule across a list', () => {
    const SENTENCE = 'Mark one option as correct.';
    const quiz = () => ({
      widgets: [
        { widgetId: 'quiz', module: { url: QUIZ, integrity: 'x' }, configVersion: 2, config: { options: [{ label: 'A' }, { label: 'B' }] } },
      ],
    });
    const list = () => document.querySelector('[data-wn-pointer="/options"]');
    const underHeading = () => list().querySelector('.wn-repeat__error')?.textContent.trim();
    const listed = () => [...document.querySelectorAll('.wn-editor-refusal__problem')].map((b) => b.textContent.trim());

    it('is listed once by the list’s name, shown under its heading, and gone once mended', async () => {
      const { editor } = mount(quiz());
      await until(list);
      expect(await editor.value.check()).toMatchObject({ ok: false, reason: 'invalid-here', pointer: '/widgets/0/config/options' });
      await wait(60);
      expect(listed()).toEqual([`Answer options: ${SENTENCE}`]);
      expect(underHeading()).toBe(SENTENCE);
      expect(document.activeElement).toBe(list());

      document.querySelector('.wn-editor-refusal__problem').focus();
      document.querySelector('.wn-editor-refusal__problem').click();
      await wait(60);
      expect(document.activeElement).toBe(list());

      list().querySelector('input[type="checkbox"]').click();
      await wait();
      expect(underHeading()).toBeUndefined();
      expect(await editor.value.check()).toMatchObject({ ok: true });
      expect(underHeading()).toBeUndefined();
    });

    it('shows again on a second Save with nothing mended', async () => {
      const { editor } = mount(quiz());
      await until(list);
      await editor.value.check();
      await wait(60);
      await typeInto(list().querySelector('[data-wn-pointer="/options/0/label"] .wn-control'), 'C');
      expect(underHeading()).toBeUndefined();
      await editor.value.check();
      await wait(60);
      expect(underHeading()).toBe(SENTENCE);
    });

    it('is shown the same way when the host’s server found it, and the latest refusal is the one shown', async () => {
      const problems = ref(null);
      const { editor } = mount(quiz(), { problems });
      await until(list);
      await editor.value.check();
      await wait(60);
      problems.value = { message: 'Not saved.', problems: [{ pointer: '/widgets/0/config/options', message: 'From the server.' }] };
      await wait(60);
      expect(listed()).toEqual(['Answer options: From the server.']);
      expect(underHeading()).toBe('From the server.');

      problems.value = null;
      await wait(60);
      expect(underHeading()).toBeUndefined();
    });

    it('stays when the host clears its own old refusal after the editor has refused', async () => {
      const problems = ref({ message: 'Not saved.', problems: [{ pointer: '/widgets/0/config/options', message: 'From the server.' }] });
      const { editor } = mount(quiz(), { problems });
      await until(list);
      await editor.value.check();
      problems.value = null;
      await wait(60);
      expect(listed()).toEqual([`Answer options: ${SENTENCE}`]);
      expect(underHeading()).toBe(SENTENCE);
    });
  });

  it('a document with two top-level widgets opens on a list of them', async () => {
    mount({ widgets: [stepper('one'), stepper('two')] });
    const top = await until(() => document.querySelector('.wn-asset__top'));
    expect(top.querySelectorAll('li')).toHaveLength(2);
    expect(document.querySelector('.wn-children')).toBeNull();
  });

  it('empty content offers the widgets, and choosing one opens its settings', async () => {
    const { emitted, editor } = mount({ widgets: [] });
    const start = await until(() => document.querySelector('.wn-asset__start'));
    expect(start.querySelector('h2').textContent).toBe('Choose a widget to start with');
    expect([...start.querySelectorAll('button')].map((b) => b.textContent.trim())).toEqual(['Stepper', 'Card']);

    button('Card', start).click();
    const first = await until(() => document.querySelector('[data-wn-pointer="/title"] .wn-control'));
    await until(() => document.activeElement === first);
    expect(document.querySelector('.wn-asset__start')).toBeNull();
    const doc = emitted.at(-1);
    expect(doc.widgets).toHaveLength(1);
    expect(doc.widgets[0]).toMatchObject({ module: { url: CARD, integrity: 'sha256-x' }, configVersion: 2, config: {} });

    // It is an ordinary document from here: the check asks for what is missing.
    expect(await editor.value.check()).toMatchObject({ ok: false, reason: 'invalid-here' });
  });

  it('pressing Save before choosing a widget is refused in words', async () => {
    const { editor } = mount({ widgets: [] });
    await until(() => document.querySelector('.wn-asset__start'));
    expect(await editor.value.check()).toMatchObject({ ok: false, reason: 'empty' });
    const refusal = await until(() => document.querySelector('.wn-editor-refusal'));
    expect(refusal.textContent).toContain('Choose a widget first. Nothing was saved.');
    expect(document.activeElement).toBe(refusal.querySelector('h2'));
  });

  it('a first widget that fails to load says so, and the choices stay', async () => {
    const failing = [CARD];
    const { emitted } = mount({ widgets: [] }, { failing });
    const start = await until(() => document.querySelector('.wn-asset__start'));
    button('Card', start).click();
    const note = await until(() => document.querySelector('.wn-asset__start [role="alert"]'));
    expect(note.textContent).toContain('Card could not be loaded');
    expect(button('Card')).toBeTruthy();
    expect(emitted.at(-1).widgets).toEqual([]);

    failing.length = 0;
    button('Card').click();
    await until(() => document.querySelector('[data-wn-pointer="/title"] .wn-control'));
  });

  it('two quick presses add one widget', async () => {
    const { emitted } = mount({ widgets: [] });
    const start = await until(() => document.querySelector('.wn-asset__start'));
    button('Card', start).click();
    button('Stepper', start).click();
    await until(() => document.querySelector('[data-wn-widget]'));
    await wait(60);
    expect(emitted.at(-1).widgets).toHaveLength(1);
  });

  it('with no widgets installed, empty content says so', async () => {
    mount({ widgets: [] }, { types: [] });
    const start = await until(() => document.querySelector('.wn-asset__start'));
    expect(start.textContent).toContain('No widgets are installed yet.');
  });

  it('the first press of Save counts, although leaving an empty field adds an error above it', async () => {
    let pressed = 0;
    mount({ widgets: [] }, { actions: () => h('button', { type: 'button', onClick: () => (pressed += 1) }, 'Save') });
    button('Card', await until(() => document.querySelector('.wn-asset__start'))).click();
    const first = await until(() => document.querySelector('[data-wn-pointer="/title"] .wn-control'));
    await until(() => document.activeElement === first);
    const before = button('Save').getBoundingClientRect().top;

    await userEvent.click(button('Save'));

    expect(pressed).toBe(1);
    // The error still shows, once the press is over.
    await until(() => document.querySelector('[data-wn-pointer="/title"]').closest('.wn-field--invalid, [data-wn-invalid]') ?? document.querySelector('.wn-field--invalid'));
    expect(button('Save').getBoundingClientRect().top).toBeGreaterThan(before);
  });

  it('a wrong first choice can be changed while nothing has been filled in', async () => {
    const { emitted } = mount({ widgets: [] });
    button('Card', await until(() => document.querySelector('.wn-asset__start'))).click();
    (await until(() => button('Choose a different widget'))).click();

    const start = await until(() => document.querySelector('.wn-asset__start'));
    expect(emitted.at(-1).widgets).toEqual([]);
    expect(document.activeElement).toBe(start.querySelector('h2'));

    button('Card', start).click();
    await typeInto(await until(() => document.querySelector('[data-wn-pointer="/title"] .wn-control')), 'Photosynthesis');
    expect(button('Choose a different widget')).toBeUndefined();
  });

  describe('a required field that has a default (FORM-068)', () => {
    const provider = () => document.querySelector('[data-wn-pointer="/provider"] .wn-control');
    const pick = async (index) => {
      provider().value = index;
      provider().dispatchEvent(new Event('change', { bubbles: true }));
      await wait();
    };
    const clip = (extra = {}) => ({ widgetId: 'c', module: { url: CLIP, integrity: 'x' }, configVersion: 2, config: {}, ...extra });

    it('is filled in on a new widget, which checks at once and can still be swapped until it is changed', async () => {
      const { emitted, editor } = mount({ widgets: [] }, { types: [CLIP_TYPE] });
      button('Clip', await until(() => document.querySelector('.wn-asset__start'))).click();
      await until(provider);
      expect(provider().value).toBe('0');
      expect(emitted.at(-1).widgets[0].config).toEqual({ provider: 'youtube' });
      expect((await editor.value.check()).ok).toBe(true);

      expect(button('Choose a different widget')).toBeDefined();
      await pick('1');
      expect(button('Choose a different widget')).toBeUndefined();
    });

    it('is filled in on a new child', async () => {
      const { emitted } = mount({ widgets: [stepper('root')] }, { types: [...TYPES, CLIP_TYPE] });
      await addStepHolding('Clip');
      expect(emitted.at(-1).widgets[1].config).toEqual({ provider: 'youtube' });
    });

    it('is filled in on stored content that lacks it, and a stored value is kept', async () => {
      const { emitted } = mount({ widgets: [clip({ config: { note: 'n' } }), clip({ widgetId: 'd', config: { provider: 'file' } })] }, { types: [CLIP_TYPE] });
      await until(() => emitted.length > 0);
      expect(emitted[0].widgets.map((w) => w.config)).toEqual([{ note: 'n', provider: 'youtube' }, { provider: 'file' }]);
    });

    it('is filled in on the step that Place makes for an unplaced child', async () => {
      const root = stepper('root', { module: { url: PACED, integrity: 'x' }, slots: [{ slotId: 'a', childWidgetId: 'c', label: 'One' }] });
      const { emitted } = mount({ widgets: [root, clip()] }, { types: [CLIP_TYPE] });
      button('Place', await until(() => document.querySelector('.wn-children__unplaced li'))).click();
      await wait(60);
      expect(emitted.at(-1).widgets[0].config).toEqual({ steps: [{ slot: 'a', pace: 'slow' }] });
    });

    it('is left alone on an entry that could not be upgraded', async () => {
      const { emitted } = mount({ widgets: [clip({ configVersion: 1 })] }, { types: [CLIP_TYPE] });
      await until(() => emitted.length > 0);
      expect(emitted[0].widgets[0]).toEqual(clip({ configVersion: 1 }));
    });

    it('stays unset once the author clears it, and the check says so', async () => {
      const { emitted, editor } = mount({ widgets: [clip()] }, { types: [CLIP_TYPE] });
      await until(provider);
      await pick('');
      expect(emitted.at(-1).widgets[0].config).toEqual({});
      expect((await editor.value.check()).ok).toBe(false);
    });
  });

  it('stored content never offers to swap its widget', async () => {
    mount({ widgets: [{ widgetId: 'only', module: { url: CARD, integrity: 'x' }, configVersion: 2, config: {} }] });
    await until(() => document.querySelector('[data-wn-widget]'));
    expect(button('Choose a different widget')).toBeUndefined();
  });

  it("a widget's own check runs on content stored with a base64 hash, which the viewer reads as hex", async () => {
    const hex = `sha256-${'ab'.repeat(32)}`;
    const base64 = `sha256-${btoa('\xab'.repeat(32))}`;
    const loadViewer = async () => ({
      createViewer: () => ({ boot: async () => {}, destroy() {} }),
      loadWidgetClasses: async ({ content }) =>
        new Map(content.widgets.map((w) => [w.widgetId, w.module.integrity === hex ? { ok: true, WidgetClass: class {} } : { ok: false }])),
      checkConfigWith: () => [{ pointer: '/title', message: 'Say more.' }],
    });
    const { editor } = mount(
      { widgets: [{ widgetId: 'only', module: { url: CARD, integrity: base64 }, configVersion: 2, config: { title: 'T', audience: 'learner' } }] },
      { loadViewer },
    );
    await until(() => document.querySelector('[data-wn-widget]'));
    await wait(60);
    const verdict = await editor.value.check();
    expect(verdict).toMatchObject({ ok: false, reason: 'widget', problems: [{ pointer: '/widgets/0/config/title', message: 'Say more.' }] });
  });

  it('a list field shows even when the locale is not a language tag', async () => {
    mount({ widgets: [stepper('root')] }, { locale: 'pt_BR' });
    await until(() => document.querySelector('.wn-repeat__add'));
  });
});
