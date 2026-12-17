// What the widget answers a host that asks about a config (LIFECYCLE-027..030).
import { describe, expect, test } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { singleAnswerConfig } from './fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(WidgetClass.checkConfig(singleAnswerConfig())).toEqual([]);
  });

  test('reports settings without its options at /options, its own rule (FORM-055 leaves the rest to the host)', () => {
    // Whatever else is wrong with these settings is the host's to refuse. What the widget
    // reports itself is the one thing it is drawn from, at that pointer, and nothing else.
    expect(WidgetClass.checkConfig({ nope: 1 })).toEqual([
      { pointer: '/options', message: expect.stringMatching(/\S/) },
    ]);
  });

  test('no options is reported at options', () => {
    expect(WidgetClass.checkConfig(singleAnswerConfig({ options: [] }))).toEqual([
      { pointer: '/options', message: expect.stringMatching(/\S/) },
    ]);
  });
});
