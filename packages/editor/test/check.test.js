// checkContent: every widget's own checks, then the whole document's structure and agreement,
// each refusal naming the widget and the field so the editor can open it.
import { describe, expect, it } from 'vitest';
import { validateField } from '@webnubs/studio-editor';
import { checkContent, typeKey } from '../src/check.js';

const STEPPER = {
  configVersion: 2,
  type: 'object',
  required: ['steps'],
  properties: {
    steps: {
      type: 'array',
      'x-grout': { field: 'repeat', label: 'w.steps' },
      items: {
        type: 'object',
        properties: { slot: { type: 'string', minLength: 1, 'x-grout': { field: 'slot', label: 'w.step' } } },
      },
    },
  },
};
const MCQ = {
  configVersion: 1,
  type: 'object',
  required: ['question'],
  properties: { question: { type: 'string', minLength: 1, 'x-grout': { field: 'string', label: 'w.q' } } },
};
const REF = (name) => ({ url: `https://cdn.test/${name}.js`, integrity: 'sha256-x' });
const bundles = new Map([
  [REF('stepper').url, { formSchema: STEPPER }],
  [REF('mcq').url, { formSchema: MCQ }],
]);
const deps = { bundles, validateConfig: validateField, notUpgraded: new Set() };

const container = (widgetId, slots) => ({
  widgetId,
  module: REF('stepper'),
  configVersion: 2,
  config: { steps: slots.map(([slotId]) => ({ slot: slotId })) },
  slots: slots.map(([slotId, child]) => ({ slotId, childWidgetId: child, label: 'Step' })),
  aggregationPolicy: 'mean',
  unattemptedChildPolicy: 'exclude-from-denominator',
});
const mcq = (widgetId, question = 'Why?') => ({ widgetId, module: REF('mcq'), configVersion: 1, config: { question } });
const nested = () => ({
  widgets: [container('outer', [['o1', 'inner']]), container('inner', [['i1', 'q']]), mcq('q')],
});

describe('checkContent', () => {
  it('refuses a document with no widgets', async () => {
    expect(await checkContent({ widgets: [] }, deps)).toEqual({ ok: false, reason: 'empty', problems: [] });
  });

  it('passes a valid nested document and hands it back', async () => {
    const verdict = await checkContent(nested(), deps);
    expect(verdict).toEqual({ ok: true, content: nested() });
  });

  it("lists each field once, in the form's own words when the editor supplies them", async () => {
    const content = nested();
    content.widgets[2].config.question = '';
    const twice = (schema, config) =>
      'question' in config
        ? { valid: false, errors: [
            { instancePath: '/question', message: 'String is too short (0 < 1).' },
            { instancePath: '/question', message: 'False boolean schema.' },
          ] }
        : { valid: true, errors: [] };

    const raw = await checkContent(content, { ...deps, validateConfig: twice });
    expect(raw.problems).toEqual([{ pointer: '/widgets/2/config/question', message: 'String is too short (0 < 1).' }]);

    const worded = await checkContent(content, {
      ...deps,
      validateConfig: twice,
      messageFor: (widgetId, pointer) => (widgetId === 'q' && pointer === '/question' ? 'Question needs a value.' : null),
    });
    expect(worded.problems).toEqual([{ pointer: '/widgets/2/config/question', message: 'Question needs a value.' }]);
  });

  it('names a bad field two levels down by widget and whole-document pointer', async () => {
    const content = nested();
    content.widgets[2].config.question = '';
    const verdict = await checkContent(content, deps);
    expect(verdict).toMatchObject({ ok: false, reason: 'invalid-here', widgetId: 'q', pointer: '/widgets/2/config/question' });
  });

  it('refuses a slot the settings do not place, as an agreement fault', async () => {
    const content = nested();
    content.widgets[1].config.steps = [];
    const verdict = await checkContent(content, deps);
    expect(verdict).toMatchObject({ ok: false, reason: 'agreement', widgetId: 'inner', pointer: '/widgets/1/slots/0' });
  });

  it('refuses a container with no scoring policy yet, naming it', async () => {
    const content = nested();
    delete content.widgets[1].aggregationPolicy;
    const verdict = await checkContent(content, deps);
    expect(verdict).toMatchObject({ ok: false, reason: 'policies', widgetId: 'inner' });
  });

  it('refuses, naming the widget, when its type failed to load', async () => {
    const failed = new Map(bundles);
    failed.set(REF('mcq').url, { failed: 'HTTP 500' });
    const verdict = await checkContent(nested(), { ...deps, bundles: failed });
    expect(verdict).toMatchObject({ ok: false, reason: 'type-failed', widgetId: 'q' });
  });

  it('refuses a widget whose settings could not be upgraded', async () => {
    const verdict = await checkContent(nested(), { ...deps, notUpgraded: new Set(['q']) });
    expect(verdict).toMatchObject({ ok: false, reason: 'not-upgraded', widgetId: 'q' });
  });

  it("refuses with the widget's own check, at that widget", async () => {
    const widgetChecks = new Map([['q', () => [{ pointer: '/question', message: 'too vague' }]]]);
    const verdict = await checkContent(nested(), { ...deps, widgetChecks });
    expect(verdict).toMatchObject({ ok: false, reason: 'widget', widgetId: 'q', pointer: '/widgets/2/config/question' });
  });

  it('keys a type by its module URL, or a bare module string itself', () => {
    expect(typeKey({ module: REF('mcq') })).toBe('https://cdn.test/mcq.js');
    expect(typeKey({ module: 'widgets/mcq.js' })).toBe('widgets/mcq.js');
  });
});
