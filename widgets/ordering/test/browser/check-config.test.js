// What the widget answers a host that asks about a config (LIFECYCLE-027..030).
import { describe, expect, test } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { orderingConfig } from './fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(WidgetClass.checkConfig(orderingConfig())).toEqual([]);
  });

  test('a schema error is reported with a pointer', () => {
    const problems = WidgetClass.checkConfig({ nope: 1 });
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(problem.pointer).toMatch(/^(|\/.*)$/);
      expect(problem.message).toMatch(/\S/);
    }
  });

  test('too few items is reported at items', () => {
    expect(
      WidgetClass.checkConfig(orderingConfig({ items: [{ id: 'one', label: 'One' }] })),
    ).toEqual([{ pointer: '/items', message: expect.stringMatching(/\S/) }]);
  });

  test('a repeated item id is reported at the repeat', () => {
    expect(
      WidgetClass.checkConfig(
        orderingConfig({
          items: [
            { id: 'a', label: 'One' },
            { id: 'b', label: 'Two' },
            { id: 'a', label: 'Three' },
          ],
        }),
      ),
    ).toEqual([{ pointer: '/items/2/id', message: expect.stringMatching(/\S/) }]);
  });
});
