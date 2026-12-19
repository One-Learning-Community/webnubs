// Ids an editor mints for widgets and slots: a type stem and eight random base-36 characters,
// never one already in the document, so a removed widget's stored learner state is never adopted.
import { describe, expect, it } from 'vitest';
import { newSlotId, newWidgetId, takenIds, typeStem } from '../src/ids.js';

describe('ids', () => {
  it('stems a package name', () => {
    expect(typeStem('@webnubs/widget-mcq')).toBe('mcq');
    expect(typeStem('@acme/word-pick')).toBe('word-pick');
    expect(typeStem('Odd Name!')).toBe('odd-name');
    expect(typeStem('')).toBe('widget');
  });

  it('mints ids in the stated shape', () => {
    expect(newWidgetId('@webnubs/widget-mcq', new Set())).toMatch(/^mcq-[0-9a-z]{8}$/);
    expect(newSlotId(new Set())).toMatch(/^s-[0-9a-z]{8}$/);
  });

  it('never returns a taken id', () => {
    const rolls = [0.1, 0.1, 0.9];
    const random = () => rolls.shift() ?? 0.5;
    const first = newWidgetId('@webnubs/widget-mcq', new Set(), () => 0.1);
    expect(newWidgetId('@webnubs/widget-mcq', new Set([first]), random)).not.toBe(first);
  });

  it('collects every widget and slot id in a document', () => {
    const content = {
      widgets: [
        { widgetId: 'a', slots: [{ slotId: 's1', childWidgetId: 'b', label: 'B' }] },
        { widgetId: 'b' },
      ],
    };
    expect([...takenIds(content)].sort()).toEqual(['a', 'b', 's1']);
  });
});
