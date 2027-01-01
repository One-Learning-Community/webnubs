// checkContent: every widget's own checks, then the whole document's structure and agreement,
// each refusal naming the widget and the field so the editor can open it.
import { describe, expect, it } from 'vitest';
import { explainConfig, validateField } from '@webnubs/studio-editor';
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
const QUIZ = {
  configVersion: 1,
  type: 'object',
  properties: {
    options: {
      type: 'array',
      contains: { properties: { correct: { const: true } }, required: ['correct'] },
      'x-grout': { field: 'repeat', label: 'w.options', messages: { contains: 'w.one' } },
    },
  },
};
const REF = (name) => ({ url: `https://cdn.test/${name}.js`, integrity: 'sha256-x' });
const bundles = new Map([
  [REF('stepper').url, { formSchema: STEPPER }],
  [REF('mcq').url, { formSchema: MCQ }],
  [REF('quiz').url, { formSchema: QUIZ }],
]);
const resolve = (key) => (key === 'w.one' ? 'Mark one option as correct.' : key);
const deps = {
  bundles,
  validateConfig: validateField,
  explainConfig: (formSchema, config, metadata) => explainConfig(formSchema, config, { metadata, resolve }),
  notUpgraded: new Set(),
};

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

  it("says a rule across a list once, on the list, in the widget's own words", async () => {
    const quiz = {
      widgetId: 'quiz',
      module: REF('quiz'),
      configVersion: 1,
      config: { options: [{ label: 'A' }, { label: 'B', correct: false }] },
    };
    const verdict = await checkContent({ widgets: [quiz] }, deps);
    expect(verdict).toMatchObject({ ok: false, reason: 'invalid-here', widgetId: 'quiz' });
    expect(verdict.problems).toEqual([{ pointer: '/widgets/0/config/options', message: 'Mark one option as correct.' }]);
  });

  it('asks for an explanation only of settings it refuses, with the widget named', async () => {
    const asked = [];
    const explainConfig = (formSchema, config, metadata, widgetId) => {
      asked.push([formSchema, config, metadata, widgetId]);
      return [{ pointer: '/question', message: 'Ask something.' }];
    };
    const content = { ...nested(), metadata: { assets: [] } };
    content.widgets[2].config.question = '';
    const verdict = await checkContent(content, { ...deps, explainConfig });
    expect(asked).toEqual([[MCQ, { question: '' }, { assets: [] }, 'q']]);
    expect(verdict.problems).toEqual([{ pointer: '/widgets/2/config/question', message: 'Ask something.' }]);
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
