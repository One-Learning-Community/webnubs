// The asset model: pure operations on a whole `{widgets, metadata}` document. Every operation
// returns a new document and leaves the old one untouched.
import { describe, expect, it } from 'vitest';
import { validateEnvelopeStructure } from '@webnubs/content-validate/envelope-structure';
import { validateSlotAgreement } from '@webnubs/content-validate/slot-agreement';
import {
  addChild,
  clearSlot,
  parentOf,
  pathTo,
  removeTree,
  setAsset,
  setConfig,
  setLabel,
  setPolicies,
  setRequireAnswers,
  syncSlots,
} from '../src/asset.js';
import { requireAnswersGates } from '../src/gates.js';

const REF = (name) => ({ url: `https://cdn.test/${name}.js`, integrity: 'sha256-x' });
const STEPS = [{ pattern: '/steps/*/slot', containers: true }];
const FIELDS = { stepper: STEPS, mcq: [] };
const fieldsFor = (entry) => FIELDS[entry.module.url.match(/\/(\w+)\.js$/)[1]];
const envelope = (content) => ({ schemaVersion: 1, contentInstanceId: 'i', ...content });

const stepper = (widgetId, steps = []) => ({
  widgetId,
  module: REF('stepper'),
  configVersion: 2,
  config: { steps: steps.map((slot) => ({ slot })) },
  slots: [],
  aggregationPolicy: 'mean',
  unattemptedChildPolicy: 'exclude-from-denominator',
});

/** Add a step to `parentId` holding a new widget, as the editor does: a repeat item, then the child. */
function addStep(content, parentId, type) {
  const parent = content.widgets.find((w) => w.widgetId === parentId);
  const index = parent.config.steps.length;
  const withItem = setConfig(content, parentId, { steps: [...parent.config.steps, { slot: '' }] }, 2);
  const made = addChild(withItem, {
    parentId,
    pointer: `/steps/${index}/slot`,
    module: REF(type),
    packageName: `@webnubs/widget-${type}`,
    name: type === 'mcq' ? 'Multiple choice' : 'Stepper',
    defaults: { config: type === 'mcq' ? {} : { steps: [] }, configVersion: type === 'mcq' ? 1 : 2 },
    isContainer: type === 'stepper',
  });
  return { ...made, content: syncSlots(made.content, parentId, STEPS) };
}

describe('the asset model', () => {
  it('adds a child in place: entry, slot and the slot id at the field', () => {
    const start = { widgets: [stepper('root')] };
    const { content, widgetId, slotId } = addStep(start, 'root', 'mcq');
    expect(start.widgets).toHaveLength(1);
    expect(widgetId).toMatch(/^mcq-[0-9a-z]{8}$/);
    expect(slotId).toMatch(/^s-[0-9a-z]{8}$/);
    const root = content.widgets[0];
    expect(root.config.steps).toEqual([{ slot: slotId }]);
    expect(root.slots).toEqual([{ slotId, childWidgetId: widgetId, label: 'Multiple choice' }]);
    expect(validateEnvelopeStructure(envelope(content)).valid).toBe(true);
    expect(validateSlotAgreement(envelope(content), fieldsFor).valid).toBe(true);
  });

  it('a new container child carries an empty slot list and no policies yet', () => {
    const { content, widgetId } = addStep({ widgets: [stepper('root')] }, 'root', 'stepper');
    const child = content.widgets.find((w) => w.widgetId === widgetId);
    expect(child.slots).toEqual([]);
    expect('aggregationPolicy' in child).toBe(false);
  });

  it('clearing a slot removes the child and everything under it, leaving no orphan', () => {
    let { content, slotId: outerSlot, widgetId: inner } = addStep({ widgets: [stepper('root')] }, 'root', 'stepper');
    content = setPolicies(content, inner, { aggregationPolicy: 'mean', unattemptedChildPolicy: 'count-as-zero' });
    ({ content } = addStep(content, inner, 'mcq'));
    ({ content } = addStep(content, inner, 'stepper'));
    expect(content.widgets).toHaveLength(4);
    const cleared = clearSlot(content, 'root', outerSlot);
    expect(cleared.widgets.map((w) => w.widgetId)).toEqual(['root']);
    expect(cleared.widgets[0].slots).toEqual([]);
    expect(validateEnvelopeStructure(envelope(cleared)).valid).toBe(true);
  });

  it('clearing a slot rewrites the Require answers chain for the slots left, and keeps custom gates', () => {
    let { content } = addStep({ widgets: [stepper('root')] }, 'root', 'mcq');
    ({ content } = addStep(content, 'root', 'mcq'));
    ({ content } = addStep(content, 'root', 'mcq'));
    const [a, b, c] = content.widgets[0].slots.map((slot) => slot.slotId);
    const chained = setRequireAnswers(content, 'root', true, [a, b, c]);

    const cleared = clearSlot(chained, 'root', b);
    expect(cleared.widgets[0].gates).toEqual(requireAnswersGates([a, c]));
    expect(validateEnvelopeStructure(envelope(cleared)).valid).toBe(true);

    const custom = [{ slotId: c, observedSlotId: a, aspect: 'responded', equals: false }];
    const withCustom = { ...content, widgets: content.widgets.map((w, i) => (i === 0 ? { ...w, gates: custom } : w)) };
    expect(clearSlot(withCustom, 'root', b).widgets[0].gates).toEqual(custom);
  });

  it('removing a repeat item drops its slot and its child tree on sync', () => {
    let { content } = addStep({ widgets: [stepper('root')] }, 'root', 'mcq');
    ({ content } = addStep(content, 'root', 'mcq'));
    const [first, second] = content.widgets[0].slots;
    const without = setConfig(content, 'root', { steps: [{ slot: second.slotId }] }, 2);
    const synced = syncSlots(without, 'root', STEPS);
    expect(synced.widgets[0].slots.map((s) => s.slotId)).toEqual([second.slotId]);
    expect(synced.widgets.some((w) => w.widgetId === first.childWidgetId)).toBe(false);
  });

  it('reordering items reorders the slots and rewrites require-answers gates', () => {
    let { content } = addStep({ widgets: [stepper('root')] }, 'root', 'mcq');
    ({ content } = addStep(content, 'root', 'mcq'));
    ({ content } = addStep(content, 'root', 'mcq'));
    const ids = content.widgets[0].slots.map((s) => s.slotId);
    content = setRequireAnswers(content, 'root', true);
    expect(content.widgets[0].gates).toEqual(requireAnswersGates(ids));
    const reversed = [...ids].reverse();
    const moved = syncSlots(setConfig(content, 'root', { steps: reversed.map((slot) => ({ slot })) }, 2), 'root', STEPS);
    expect(moved.widgets[0].slots.map((s) => s.slotId)).toEqual(reversed);
    expect(moved.widgets[0].gates).toEqual(requireAnswersGates(reversed));
    expect(validateSlotAgreement(envelope(moved), fieldsFor).valid).toBe(true);
  });

  it('custom gates survive a sync byte for byte', () => {
    let { content } = addStep({ widgets: [stepper('root')] }, 'root', 'mcq');
    ({ content } = addStep(content, 'root', 'mcq'));
    const [a, b] = content.widgets[0].slots.map((s) => s.slotId);
    const custom = [{ slotId: b, observedSlotId: a, aspect: 'attempted', equals: true }];
    content = { widgets: content.widgets.map((w) => (w.widgetId === 'root' ? { ...w, gates: custom } : w)) };
    const synced = syncSlots(content, 'root', STEPS);
    expect(JSON.stringify(synced.widgets[0].gates)).toBe(JSON.stringify(custom));
  });

  it('turning require-answers off removes the gates key', () => {
    let { content } = addStep({ widgets: [stepper('root')] }, 'root', 'mcq');
    content = setRequireAnswers(setRequireAnswers(content, 'root', true), 'root', false);
    expect('gates' in content.widgets[0]).toBe(false);
  });

  it('labels a slot, finds parents and paths', () => {
    let { content, slotId, widgetId: inner } = addStep({ widgets: [stepper('root')] }, 'root', 'stepper');
    content = setLabel(content, 'root', slotId, 'Mini quiz');
    expect(content.widgets[0].slots[0].label).toBe('Mini quiz');
    let leaf;
    ({ content, widgetId: leaf } = addStep(content, inner, 'mcq'));
    expect(parentOf(content, leaf)).toEqual({ parentId: inner, slotId: content.widgets.find((w) => w.widgetId === inner).slots[0].slotId });
    expect(pathTo(content, leaf)).toEqual(['root', inner, leaf]);
    expect(pathTo(content, 'root')).toEqual(['root']);
  });

  it('removeTree on a ring stops rather than looping', () => {
    const ring = {
      widgets: [
        { ...stepper('a'), slots: [{ slotId: 's', childWidgetId: 'b', label: 'B' }] },
        { ...stepper('b'), slots: [{ slotId: 't', childWidgetId: 'a', label: 'A' }] },
      ],
    };
    expect(removeTree(ring, 'a').widgets).toEqual([]);
  });

  it('records a picked asset in metadata, replacing one with the same source', () => {
    const start = { widgets: [], metadata: { assets: [{ source: 'x', license: 'old' }, { source: 'y' }] } };
    const next = setAsset(start, { source: 'x', license: 'CC-BY-4.0' });
    expect(next.metadata.assets).toEqual([{ source: 'x', license: 'CC-BY-4.0' }, { source: 'y' }]);
    expect(setAsset({ widgets: [] }, { source: 'z' }).metadata).toEqual({ assets: [{ source: 'z' }] });
  });
});
