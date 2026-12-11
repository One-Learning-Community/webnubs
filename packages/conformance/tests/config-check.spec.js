// The config-check assertion (LIFECYCLE-010, LIFECYCLE-028..030) against its controls: one
// conformant widget, then one control per requirement, each breaking exactly that one.
import { expect, test } from '@playwright/test';
import { CONFIG_CHECK_REQUIREMENTS, assertConfigCheck } from '../src/assertions/config-check.js';

const control = (name) => `/fixtures/config-check-controls/${name}/index.js`;

/** The four results as `{id: outcome}`, after checking there are exactly four, in order. */
async function outcomes(context, name, options) {
  const results = await assertConfigCheck(context, control(name), options);
  expect(results.map((result) => result.requirementId)).toEqual([...CONFIG_CHECK_REQUIREMENTS]);
  return Object.fromEntries(results.map((result) => [result.requirementId, result.outcome]));
}

test.describe('checkConfig and the configuration gate', () => {
  test('a conformant widget passes all four', async ({ context }) => {
    expect(await outcomes(context, 'agrees')).toEqual({
      'LIFECYCLE-010': 'pass',
      'LIFECYCLE-028': 'pass',
      'LIFECYCLE-029': 'pass',
      'LIFECYCLE-030': 'pass',
    });
  });

  test('the operator configuration is asked about too', async ({ context }) => {
    const results = await assertConfigCheck(context, control('agrees'), {
      config: { label: '' },
    });
    expect(results.find((r) => r.requirementId === 'LIFECYCLE-030').detail).toContain(
      'the operator configuration',
    );
  });

  test('a control before any configuration fails LIFECYCLE-010', async ({ context }) => {
    expect((await outcomes(context, 'interactive-unconfigured'))['LIFECYCLE-010']).toBe('fail');
  });

  test('a malformed answer fails LIFECYCLE-028', async ({ context }) => {
    expect((await outcomes(context, 'malformed'))['LIFECYCLE-028']).toBe('fail');
  });

  test('a method that changes the document fails LIFECYCLE-029', async ({ context }) => {
    expect((await outcomes(context, 'touches-document'))['LIFECYCLE-029']).toBe('fail');
  });

  test('rendering a refused configuration fails LIFECYCLE-030', async ({ context }) => {
    const graded = await outcomes(context, 'disagrees');
    expect(graded['LIFECYCLE-030']).toBe('fail');
    expect(graded['LIFECYCLE-028']).toBe('pass');
  });

  test('a widget with no checkConfig is not graded on it', async ({ context }) => {
    const graded = await outcomes(context, '../trivial-widget/1.0.0');
    expect(graded['LIFECYCLE-010']).toBe('cantTell');
    expect(graded['LIFECYCLE-028']).toBe('cantTell');
    expect(graded['LIFECYCLE-029']).toBe('cantTell');
    expect(graded['LIFECYCLE-030']).toBe('cantTell');
  });
});
