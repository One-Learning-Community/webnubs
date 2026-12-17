// What the widget answers a host that asks about a config (LIFECYCLE-027..030).
import { describe, expect, test } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { singleAnswerConfig } from './fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(WidgetClass.checkConfig(singleAnswerConfig())).toEqual([]);
  });

  test('answers settings its schema would refuse without throwing, in the LIFECYCLE-028 shape', () => {
    // The schema is the host's to apply when it accepts content (FORM-055); checkConfig reports
    // the widget's own rules. Whatever arrives, it answers with an array, never an exception.
    const problems = WidgetClass.checkConfig({ nope: 1 });
    expect(Array.isArray(problems)).toBe(true);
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
