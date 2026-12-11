// What the widget answers a host that asks about a config (LIFECYCLE-027..030).
import { describe, expect, test } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { scaleConfig } from './fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(WidgetClass.checkConfig(scaleConfig())).toEqual([]);
  });

  test('a schema error is reported with a pointer', () => {
    const problems = WidgetClass.checkConfig({ nope: 1 });
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(problem.pointer).toMatch(/^(|\/.*)$/);
      expect(problem.message).toMatch(/\S/);
    }
  });

  test('too few points is reported at points', () => {
    expect(
      WidgetClass.checkConfig(scaleConfig({ points: [{ id: 'only', label: 'The only point' }] })),
    ).toEqual([{ pointer: '/points', message: expect.stringMatching(/\S/) }]);
  });
});
