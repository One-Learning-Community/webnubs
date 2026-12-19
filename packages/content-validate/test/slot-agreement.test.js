// ENVELOPE-048: a container's config and its entry's `slots` name the same slots in the same
// order. One test per fault code, each beside the valid document it differs from by one fact.

import { describe, expect, it } from 'vitest';
import { SLOT_AGREEMENT_CODES, validateSlotAgreement } from '../src/slot-agreement.js';

const STEPPER = 'https://cdn.example.test/stepper.js';
const LEAF = 'https://cdn.example.test/leaf.js';
const FIELDS = {
  [STEPPER]: [{ pattern: '/steps/*/slot', containers: true }],
  [LEAF]: [],
};
const slotFieldsFor = (entry) => FIELDS[entry?.module?.url];

const leaf = (widgetId) => ({ widgetId, configVersion: 1, config: {}, module: { url: LEAF, integrity: 'sha256-x' } });
const stepper = (widgetId, configIds, slots) => ({
  widgetId,
  configVersion: 2,
  config: { steps: configIds.map((slot) => ({ slot })) },
  module: { url: STEPPER, integrity: 'sha256-x' },
  slots: slots.map(([slotId, childWidgetId]) => ({ slotId, childWidgetId, label: 'Step' })),
  aggregationPolicy: 'mean',
  unattemptedChildPolicy: 'exclude-from-denominator',
});
const doc = (widgets) => ({ schemaVersion: 1, contentInstanceId: 'i', widgets });
const two = [
  ['s1', 'q1'],
  ['s2', 'q2'],
];
const faultsOf = (widgets) =>
  validateSlotAgreement(doc(widgets), slotFieldsFor).faults.map(({ code, pointer }) => ({ code, pointer }));

describe('validateSlotAgreement', () => {
  it('passes a stepper whose steps and slots agree', () => {
    const verdict = validateSlotAgreement(doc([stepper('st', ['s1', 's2'], two), leaf('q1'), leaf('q2')]), slotFieldsFor);
    expect(verdict).toEqual({ valid: true, faults: [] });
    expect(Object.isFrozen(verdict)).toBe(true);
  });

  it('config-slot-missing at the entry slot config lacks', () => {
    expect(faultsOf([stepper('st', ['s1'], two), leaf('q1'), leaf('q2')])).toEqual([
      { code: 'config-slot-missing', pointer: '/widgets/0/slots/1' },
    ]);
  });

  it('config-slot-unknown at the config value naming no slot', () => {
    expect(faultsOf([stepper('st', ['s1', 's2', 's9'], two), leaf('q1'), leaf('q2')])).toEqual([
      { code: 'config-slot-unknown', pointer: '/widgets/0/config/steps/2/slot' },
    ]);
  });

  it('config-slot-repeated at the second occurrence', () => {
    expect(faultsOf([stepper('st', ['s1', 's2', 's1'], two), leaf('q1'), leaf('q2')])).toEqual([
      { code: 'config-slot-repeated', pointer: '/widgets/0/config/steps/2/slot' },
    ]);
  });

  it('slot-order when the same slots come in another order', () => {
    expect(faultsOf([stepper('st', ['s2', 's1'], two), leaf('q1'), leaf('q2')])).toEqual([
      { code: 'slot-order', pointer: '/widgets/0/slots' },
    ]);
  });

  it('slot-order is not reported beside another agreement fault on that entry', () => {
    expect(faultsOf([stepper('st', ['s2'], two), leaf('q1'), leaf('q2')])).toEqual([
      { code: 'config-slot-missing', pointer: '/widgets/0/slots/0' },
    ]);
  });

  it('slots-without-slot-field on a module with none', () => {
    const odd = { ...leaf('x'), slots: [{ slotId: 's1', childWidgetId: 'q1', label: 'S' }] };
    expect(faultsOf([odd, leaf('q1')])).toEqual([{ code: 'slots-without-slot-field', pointer: '/widgets/0/slots' }]);
  });

  it('a module the caller does not know is not judged', () => {
    const unknown = { ...stepper('st', ['zz'], two), module: { url: 'https://elsewhere/x.js', integrity: 'sha256-x' } };
    expect(faultsOf([unknown, leaf('q1'), leaf('q2')])).toEqual([]);
  });

  it('a container with config slots but no slots array reports each config value', () => {
    const bare = stepper('st', ['s1'], []);
    delete bare.slots;
    expect(faultsOf([bare])).toEqual([{ code: 'config-slot-unknown', pointer: '/widgets/0/config/steps/0/slot' }]);
  });

  it('reports in entry order, every code reachable', () => {
    const faults = faultsOf([
      stepper('a', ['a1'], [['a1', 'q1'], ['a2', 'q2']]),
      leaf('q1'),
      leaf('q2'),
      stepper('b', ['b1', 'zz'], [['b1', 'q3']]),
      leaf('q3'),
    ]);
    expect(faults).toEqual([
      { code: 'config-slot-missing', pointer: '/widgets/0/slots/1' },
      { code: 'config-slot-unknown', pointer: '/widgets/3/config/steps/1/slot' },
    ]);
    expect([...SLOT_AGREEMENT_CODES].sort()).toEqual([
      'config-slot-missing',
      'config-slot-repeated',
      'config-slot-unknown',
      'slot-order',
      'slots-without-slot-field',
    ]);
  });

  it('never throws on a document of the wrong shape', () => {
    expect(validateSlotAgreement(null, slotFieldsFor).valid).toBe(true);
    expect(validateSlotAgreement({ widgets: [null, 7, { slots: 'x' }] }, slotFieldsFor).valid).toBe(true);
  });
});
