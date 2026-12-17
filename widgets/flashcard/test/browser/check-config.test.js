// What the widget answers a host that asks about a config (LIFECYCLE-027..030).
import { describe, expect, test } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { deckConfig } from './fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(WidgetClass.checkConfig(deckConfig())).toEqual([]);
  });

  test('reports settings without its cards at /cards, its own rule (FORM-055 leaves the rest to the host)', () => {
    // Whatever else is wrong with these settings is the host's to refuse. What the widget
    // reports itself is the one thing it is drawn from, at that pointer, and nothing else.
    expect(WidgetClass.checkConfig({ nope: 1 })).toEqual([
      { pointer: '/cards', message: expect.stringMatching(/\S/) },
    ]);
  });

  test('no cards is reported at cards', () => {
    expect(WidgetClass.checkConfig(deckConfig({ cards: [] }))).toEqual([
      { pointer: '/cards', message: expect.stringMatching(/\S/) },
    ]);
  });
});
