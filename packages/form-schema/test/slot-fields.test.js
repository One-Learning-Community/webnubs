// FORM-058: where a module keeps its slot ids, read once from its form schema, and the slot
// ids a config holds, found from those patterns alone (ENVELOPE-048 runs on every save).

import { describe, expect, it } from 'vitest';
import { slotFieldsOf, slotIdsIn } from '../src/slot-fields.js';

const slot = (extra = {}) => ({ type: 'string', 'x-grout': { label: 'w.s', field: 'slot', ...extra } });
const repeatOf = (properties, extra = {}) => ({
  type: 'array',
  'x-grout': { label: 'w.r', field: 'repeat', ...extra },
  items: { type: 'object', properties },
});

const stepper = { configVersion: 2, type: 'object', properties: { steps: repeatOf({ slot: slot() }) } };
const video = {
  configVersion: 2,
  type: 'object',
  properties: {
    videoId: { type: 'string', 'x-grout': { label: 'w.v', field: 'string' } },
    intermissions: repeatOf(
      { at: { type: 'integer', 'x-grout': { label: 'w.at', field: 'number' } }, slot: slot() },
      { sortBy: 'at' },
    ),
  },
};
const sections = {
  configVersion: 1,
  type: 'object',
  properties: {
    sections: repeatOf({
      parts: repeatOf({ slot: slot() }),
      intro: { ...slot(), 'x-grout': { ...slot()['x-grout'], order: 1 } },
    }),
    feature: slot({ accept: ['@webnubs/widget-mcq'], containers: false }),
  },
};

describe('slotFieldsOf', () => {
  it('finds the slot field in each repeat item', () => {
    expect(slotFieldsOf(stepper)).toEqual([{ pattern: '/steps/*/slot', containers: true }]);
    expect(slotFieldsOf(video)).toEqual([{ pattern: '/intermissions/*/slot', containers: true }]);
  });

  it('lists fields in form order (x-grout.order, then key order), with accept and containers', () => {
    expect(slotFieldsOf(sections)).toEqual([
      { pattern: '/sections/*/intro', containers: true },
      { pattern: '/sections/*/parts/*/slot', containers: true },
      { pattern: '/feature', accept: ['@webnubs/widget-mcq'], containers: false },
    ]);
  });

  it('a schema with no slot field has none', () => {
    expect(slotFieldsOf({ configVersion: 1, type: 'object', properties: {} })).toEqual([]);
    expect(slotFieldsOf(null)).toEqual([]);
  });

  it('escapes a property name in a pattern', () => {
    const schema = { configVersion: 1, type: 'object', properties: { 'a/b': slot() } };
    expect(slotFieldsOf(schema)).toEqual([{ pattern: '/a~1b', containers: true }]);
  });
});

describe('slotIdsIn', () => {
  it('reads ids in config order with their pointers', () => {
    const config = { steps: [{ slot: 's-a' }, { slot: 's-b' }] };
    expect(slotIdsIn(config, slotFieldsOf(stepper))).toEqual([
      { slotId: 's-a', pointer: '/steps/0/slot' },
      { slotId: 's-b', pointer: '/steps/1/slot' },
    ]);
  });

  it('follows form order across patterns, item by item', () => {
    const config = {
      feature: 's-f',
      sections: [
        { parts: [{ slot: 's-1a' }, { slot: 's-1b' }], intro: 's-1i' },
        { parts: [{ slot: 's-2a' }], intro: 's-2i' },
      ],
    };
    expect(slotIdsIn(config, slotFieldsOf(sections)).map((x) => x.slotId)).toEqual([
      's-1i',
      's-1a',
      's-1b',
      's-2i',
      's-2a',
      's-f',
    ]);
  });

  it('skips empty and absent values, and values that are not strings', () => {
    const config = { steps: [{ slot: '' }, {}, { slot: 7 }, { slot: 's-a' }] };
    expect(slotIdsIn(config, slotFieldsOf(stepper))).toEqual([{ slotId: 's-a', pointer: '/steps/3/slot' }]);
  });

  it('a config of the wrong shape yields nothing rather than throwing', () => {
    expect(slotIdsIn({ steps: 'no' }, slotFieldsOf(stepper))).toEqual([]);
    expect(slotIdsIn(null, slotFieldsOf(stepper))).toEqual([]);
  });
});
