// FormRoot's exposed check() and announce(): the publish gates, run by an embedder that
// carries no Publish bar and owns its own save.
//
// The gates are the ones a Publish attempt runs (publish-gate.test.js), in the same order and
// with the same refusal on screen. What differs is only that nothing is published and no
// Publish control exists: the embedder asks, reads the verdict, and saves on its own terms.

import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, ref } from 'vue';
import { FormRoot } from '../src/components.js';
import { CHROME_EN, fieldMessage, validateField } from '../src/index.js';

const SCHEMA = Object.freeze({
  type: 'object',
  required: ['title', 'audience'],
  properties: {
    title: { type: 'string', 'x-grout': { field: 'string', label: 'card.title.label', order: 10 } },
    audience: {
      type: 'string',
      enum: ['learner', 'instructor'],
      'x-grout': { field: 'enum', label: 'card.audience.label', order: 20 },
    },
    homepage: { type: 'string', 'x-grout': { field: 'url', label: 'card.homepage.label', order: 30 } },
  },
});

const CATALOG = Object.freeze({
  'card.title.label': 'Title',
  'card.audience.label': 'Audience',
  'card.homepage.label': 'Homepage',
});

/** The real validator, through the shipped absent-value policy. */
function seam(pointer, value) {
  const key = pointer.slice(1);
  const subschema = pointer === '' ? SCHEMA : SCHEMA.properties[key];
  if (subschema === undefined) return null;
  return fieldMessage(subschema, value, {
    required: SCHEMA.required.includes(key),
    resolveLabel: (k) => CATALOG[k] ?? k,
    fallbackLabel: pointer,
  });
}

/**
 * Mount FormRoot with no publish transaction and hand back its exposed API.
 *
 * @param {object} config
 * @param {object} [props]
 */
async function mount(config, props = {}) {
  const form = ref(null);
  const Harness = defineComponent({
    setup: () => () =>
      h(FormRoot, {
        ref: form,
        formSchema: SCHEMA,
        config,
        ready: true,
        validateField: seam,
        catalogs: { field: { bundle: CATALOG } },
        publish: null,
        ...props,
      }),
  });
  render(Harness);
  await nextTick();
  return form.value;
}

const CLEAN = Object.freeze({ title: 'Photosynthesis', audience: 'learner', homepage: 'https://example.org/' });

describe('FormRoot exposes check() and announce()', () => {
  it('check refuses an empty required field, shows the summary, and moves focus to it', async () => {
    const form = await mount({ title: 'Photosynthesis' });
    const verdict = await form.check();
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toBe('needs-attention');
    expect(verdict.entries.map((entry) => entry.pointer)).toEqual(['/audience']);
    await nextTick();
    await nextTick();
    const heading = document.querySelector('.wn-refusal__heading');
    expect(heading).not.toBeNull();
    expect(heading.textContent).toContain(CHROME_EN['studio.publish.refusal.heading.one'].replace('{n}', '1'));
    expect(document.activeElement).toBe(heading);
  });

  it('check refuses an invalid value with reason invalid and renders no summary', async () => {
    const form = await mount({ ...CLEAN, homepage: 'ftp://example.org/notes' });
    expect(validateField(SCHEMA.properties.homepage, 'ftp://example.org/notes', undefined).valid).toBe(false);
    const verdict = await form.check();
    expect(verdict).toEqual({ ok: false, reason: 'invalid' });
    await nextTick();
    expect(document.querySelector('.wn-refusal')).toBeNull();
  });

  it("check refuses on the widget's own problems and lists them", async () => {
    const form = await mount(CLEAN, {
      checkConfig: () => [{ pointer: '/title', message: 'A title must not be a single word.' }],
    });
    const verdict = await form.check();
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toBe('widget');
    expect(verdict.widget).toEqual([{ pointer: '/title', message: 'A title must not be a single word.' }]);
    await nextTick();
    expect(document.querySelector('.wn-refusal')?.textContent).toContain('A title must not be a single word.');
  });

  it('check passes clean content and returns the materialised config', async () => {
    const form = await mount(CLEAN, { checkConfig: () => [] });
    const verdict = await form.check();
    expect(verdict).toEqual({ ok: true, config: { ...CLEAN } });
  });

  it('check renders no Publish bar and sends nothing', async () => {
    const form = await mount(CLEAN);
    await form.check();
    expect(document.querySelector('.wn-button--publish')).toBeNull();
    expect([...document.querySelectorAll('button')].some((b) => b.textContent.includes('Publish content'))).toBe(false);
  });

  it("announce speaks through the form's live region", async () => {
    const form = await mount(CLEAN);
    form.announce('Content published.');
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(document.querySelector('.wn-live-region')?.textContent).toContain('Content published.');
  });
});
