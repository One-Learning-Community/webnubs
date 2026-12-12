// webnubs-fill-blanks' distribution suite: the kit's checks, three-engine conformance and the
// configured A11Y-020 grade, run once for EACH presentation: `examples/default.json` (typed) and
// `examples/word-bank.json`. They are also grout-host's `fill-blanks-demo` and `word-bank-demo`:
// FillBlanksNubTest reads both files.
//
// Run after `vite build`, as the `test` script does. `NUB_ENGINES=chromium` narrows the
// engines while iterating; the full run is all three.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeNubDistribution, gradeConfigured, nubLayout } from '@webnubs/nub-kit/checks';
import { readExample } from '@webnubs/nub-kit/examples';

const dir = new URL('..', import.meta.url);

describeNubDistribution({ dir });

test('configured A11Y-020 grade passes for the word-bank presentation in every engine', async () => {
  const { module } = nubLayout(dir);
  const outcomes = await gradeConfigured({ module, config: readExample(dir, 'word-bank').config });
  for (const { engine, outcome, passedNodes, detail } of outcomes) {
    console.log(`word-bank A11Y-020 ${engine}: ${outcome}, passedNodes ${passedNodes}`);
    if (outcome !== 'pass') console.log(JSON.stringify(detail));
  }
  assert.ok(outcomes.length > 0, 'no engine graded');
  assert.deepEqual(
    outcomes.map(({ engine, outcome }) => `${engine}: ${outcome}`),
    outcomes.map(({ engine }) => `${engine}: pass`),
  );
});
