// The whole-asset editor in a browser: children made in place, containers opened a level down,
// the Children settings, a type that fails to load, and the document check() hands back. The
// viewer is a stand-in that renders nothing; the forms, the asset model and the check are real.

import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, ref } from 'vue';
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
const SCHEMAS = { [STEPPER]: 'stepper-schema.json', [CARD]: 'form-schema.json' };
const fakeViewer = async () => ({
  createViewer: () => ({ boot: async () => {}, destroy() {} }),
  loadWidgetClasses: async () => new Map(),
  checkConfigWith: () => [],
});
const loadWidget = (failing = []) => async (key) => {
  if (failing.includes(key)) throw new Error('HTTP 500');
  return {
    module: { path: key, configVersion: key === STEPPER ? 2 : 2, customFieldTags: [], reference: { url: key, integrity: 'sha256-x' } },
    files: { formSchema: fixture(SCHEMAS[key]), catalog: key === CARD ? fixture('catalog.json') : null, migrations: null },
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
        widgetTypes: TYPES,
        loadWidget: loadWidget(options.failing),
        locale: 'en',
        preview: { origins: {}, manifest: {} },
        problems: options.problems ?? null,
        loadViewer: fakeViewer,
        onContent: (doc) => emitted.push(doc),
      }),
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
  (await until(() => [...document.querySelectorAll('.wn-repeat__add')].at(-1))).click();
  await wait();
  const select = await until(() => [...document.querySelectorAll('.wn-slot__select')].at(-1));
  select.value = TYPES.find((t) => t.name === typeName).module;
  select.dispatchEvent(new Event('change'));
  await wait();
  button('Add', select.closest('.wn-slot__choose')).click();
  await wait(60);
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

  it('a document with two top-level widgets opens on a list of them', async () => {
    mount({ widgets: [stepper('one'), stepper('two')] });
    const top = await until(() => document.querySelector('.wn-asset__top'));
    expect(top.querySelectorAll('li')).toHaveLength(2);
    expect(document.querySelector('.wn-children')).toBeNull();
  });
});
