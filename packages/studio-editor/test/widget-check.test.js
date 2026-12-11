// A widget's checkConfig problems (LIFECYCLE-028), placed against the form's fields so the publish
// refusal can name each one and move focus to it.
import { describe, expect, it } from 'vitest';
import { describeWidgetProblems } from '../src/widget-check.js';

const SCHEMA = {
  type: 'object',
  properties: {
    passage: { type: 'string', 'x-grout': { field: 'markdown', label: 'fb.passage.label' } },
    options: {
      type: 'array',
      'x-grout': { field: 'repeat', label: 'mcq.options.label' },
      items: { $ref: '#/$defs/option' },
    },
  },
  $defs: {
    option: {
      type: 'object',
      properties: {
        label: { type: 'string', 'x-grout': { field: 'string', label: 'mcq.option.label' } },
      },
    },
  },
};

const one = (pointer) => describeWidgetProblems([{ pointer, message: 'm' }], SCHEMA)[0];

describe('describeWidgetProblems', () => {
  it('places a problem at its own field', () => {
    expect(one('/passage')).toEqual({
      pointer: '/passage',
      fieldPointer: '/passage',
      labelKey: 'fb.passage.label',
      itemPointer: null,
      itemIndex: null,
      message: 'm',
    });
  });

  it('places a problem inside a repeat item at that item field, naming the item', () => {
    expect(one('/options/2/label')).toMatchObject({
      fieldPointer: '/options/2/label',
      labelKey: 'mcq.option.label',
      itemPointer: '/options/2',
      itemIndex: 2,
    });
  });

  it('places a problem deeper than any field at the nearest field above it', () => {
    expect(one('/options/1/label/extra')).toMatchObject({
      fieldPointer: '/options/1/label',
      labelKey: 'mcq.option.label',
    });
  });

  it('places a problem on a repeat item that is not itself a field at the group', () => {
    expect(one('/options/0')).toMatchObject({
      fieldPointer: '/options',
      labelKey: 'mcq.options.label',
      itemIndex: null,
    });
  });

  it('places a problem at no field when its pointer names none', () => {
    for (const pointer of ['', '/nowhere', '/nowhere/0']) {
      expect(one(pointer)).toMatchObject({ fieldPointer: '', labelKey: null, itemIndex: null });
    }
  });

  it('unescapes pointer tokens', () => {
    const schema = { type: 'object', properties: { 'a/b': { 'x-grout': { label: 'k' } } } };
    expect(describeWidgetProblems([{ pointer: '/a~1b', message: 'm' }], schema)[0].labelKey).toBe(
      'k',
    );
  });
});
