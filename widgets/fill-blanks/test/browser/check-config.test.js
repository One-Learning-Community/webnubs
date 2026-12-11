// What the widget answers a host that asks about a config (LIFECYCLE-027..030): the blank
// markers a schema cannot check are reported against the passage, with the syntax.
import { describe, expect, test } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { VALID } from './fixture.js';

describe('checkConfig', () => {
  test('sample config passes', () => {
    expect(WidgetClass.checkConfig(VALID)).toEqual([]);
  });

  test('single braces are reported at the passage', () => {
    const problems = WidgetClass.checkConfig({ ...VALID, passage: 'Mend the {fence} today.' });
    expect(problems).toEqual([{ pointer: '/passage', message: expect.stringContaining('{{') }]);
  });

  test('an unclosed marker is reported at the passage', () => {
    const problems = WidgetClass.checkConfig({ ...VALID, passage: 'Mend the {{fence today.' });
    expect(problems.map((p) => p.pointer)).toEqual(['/passage']);
  });

  test('an empty blank is reported at the passage', () => {
    const problems = WidgetClass.checkConfig({ ...VALID, passage: 'Mend the {{}} today.' });
    expect(problems.map((p) => p.pointer)).toEqual(['/passage']);
  });

  test('the three passage problems read differently', () => {
    const messages = ['{fence}', '{{fence', '{{}}'].map(
      (marker) =>
        WidgetClass.checkConfig({ ...VALID, passage: `Mend the ${marker} today.` })[0].message,
    );
    expect(new Set(messages).size).toBe(3);
  });
});
