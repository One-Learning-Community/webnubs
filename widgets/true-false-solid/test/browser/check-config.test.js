// The Solid build answers a host's checkConfig exactly as the Lit build does (LIFECYCLE-027..030).
import { describe, expect, test } from 'vitest';
import { WidgetClass as LitWidget } from '@webnubs/widget-true-false';
import { WidgetClass as SolidWidget } from 'widget-under-test';
import { VALID } from '../../../true-false/test/browser/fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(SolidWidget.checkConfig(VALID)).toEqual([]);
  });

  test("a bad config gets the Lit build's answer", () => {
    const bad = { nope: 1 };
    expect(SolidWidget.checkConfig(bad)).toEqual(LitWidget.checkConfig(bad));
    expect(SolidWidget.checkConfig(bad).length).toBeGreaterThan(0);
  });
});
