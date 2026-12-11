// What the widget answers a host that asks about a config (LIFECYCLE-027..030).
import { describe, expect, test } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { singleAnswerConfig } from './fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(WidgetClass.checkConfig(singleAnswerConfig())).toEqual([]);
  });

  test('a schema error is reported with a pointer', () => {
    const problems = WidgetClass.checkConfig({ nope: 1 });
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(problem.pointer).toMatch(/^(|\/.*)$/);
      expect(problem.message).toMatch(/\S/);
    }
  });

  test('no options is reported at options', () => {
    expect(WidgetClass.checkConfig(singleAnswerConfig({ options: [] }))).toEqual([
      { pointer: '/options', message: expect.stringMatching(/\S/) },
    ]);
  });
});
