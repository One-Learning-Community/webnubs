// What an author reads when the value of a custom field is not acceptable.
//
// A custom field's value can be an object or a list, drawn by the widget's own control. The
// validator's sentence for a fault inside one names the JSON it found ('Property "width" does
// not match schema.'), which is a name the author never saw: the control showed them a box on
// an image. So the host says the one thing it can stand behind: this field is not valid.
import { describe, expect, it } from 'vitest';

import { fieldMessage } from '../src/index.js';

const placement = {
  type: 'object',
  additionalProperties: false,
  required: ['x', 'width'],
  properties: {
    x: { type: 'number', minimum: 0, maximum: 100 },
    width: { type: 'number', exclusiveMinimum: 0, maximum: 100 },
  },
  'x-grout': { label: 'region.placement.label', field: 'custom', element: 'acme-placement' },
};

const options = {
  required: true,
  resolveLabel: (key) => (key === 'region.placement.label' ? 'Where it is' : key),
};

describe('the message for a custom field', () => {
  it('is one plain sentence for a fault inside an object value', () => {
    for (const value of [
      { x: 10, width: 0 },
      { x: 10 },
      { x: 10, width: 5, extra: true },
      { x: '10', width: 5 },
    ]) {
      expect(fieldMessage(placement, value, options), JSON.stringify(value)).toBe(
        'This is not valid.',
      );
    }
  });

  it('carries none of the validator’s words about properties or schemas', () => {
    const message = fieldMessage(placement, { x: 10, width: 0 }, options);
    expect(message).not.toMatch(/property|schema|"width"/i);
  });

  it('is one plain sentence for a fault inside a list value', () => {
    const list = { type: 'array', items: { type: 'number' }, 'x-grout': placement['x-grout'] };
    expect(fieldMessage(list, [1, 'two'], options)).toBe('This is not valid.');
  });

  it('is nothing for an acceptable value', () => {
    expect(fieldMessage(placement, { x: 10, width: 5 }, options)).toBeNull();
  });

  it('is still the required sentence for a value nobody has given', () => {
    expect(fieldMessage(placement, undefined, options)).toBe('This is required.');
    expect(fieldMessage(placement, undefined, { ...options, required: false })).toBeNull();
  });

  it('is an ordinary sentence for a custom field holding one plain value', () => {
    const scalar = { type: 'number', minimum: 5, 'x-grout': placement['x-grout'] };
    expect(fieldMessage(scalar, 2, options)).toBe('Enter 5 or more.');
  });

  it('is the widget’s own sentence for a rule that has one', () => {
    const labelled = {
      type: 'number',
      minimum: 5,
      'x-grout': { ...placement['x-grout'], messages: { minimum: 'region.five' } },
    };
    const resolveLabel = (key) => (key === 'region.five' ? 'Five at the least.' : key);
    expect(fieldMessage(labelled, 2, { resolveLabel })).toBe('Five at the least.');
  });

  it('says an emptied box is required, as it says of one never filled in', () => {
    const text = { type: 'string', minLength: 1, 'x-grout': { label: 'w.t', field: 'string' } };
    expect(fieldMessage(text, '', { required: true })).toBe('This is required.');
  });
});
