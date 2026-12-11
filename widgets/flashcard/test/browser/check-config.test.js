// What the widget answers a host that asks about a config (LIFECYCLE-027..030).
import { describe, expect, test } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { deckConfig } from './fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(WidgetClass.checkConfig(deckConfig())).toEqual([]);
  });

  test('a schema error is reported with a pointer', () => {
    const problems = WidgetClass.checkConfig({ nope: 1 });
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(problem.pointer).toMatch(/^(|\/.*)$/);
      expect(problem.message).toMatch(/\S/);
    }
  });

  test('no cards is reported at cards', () => {
    expect(WidgetClass.checkConfig(deckConfig({ cards: [] }))).toEqual([
      { pointer: '/cards', message: expect.stringMatching(/\S/) },
    ]);
  });
});
