// webnubs-fill-blanks' distribution suite: the kit's checks, three-engine conformance and the
// configured A11Y-020 grade, run once for EACH presentation. `demoConfig` (typed) and
// `wordBankConfig` are also grout-host's `fill-blanks-demo` and `word-bank-demo`, byte for
// byte: FillBlanksNubTest reads both literals from this file.
//
// Run after `vite build`, as the `test` script does. `NUB_ENGINES=chromium` narrows the
// engines while iterating; the full run is all three.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeNubDistribution, gradeConfigured, nubLayout } from '@webnubs/nub-kit/checks';

const dir = new URL('..', import.meta.url);

describeNubDistribution({
  dir,
  demoConfig: {
    instructions: 'Fill in the missing words.',
    passage:
      'The capital of France is {{Paris|paris}}. It stands on the {{Seine}}, and its best-known tower is the {{Eiffel Tower|Eiffel}}.',
    maxAttempts: 3,
    showAnswers: true,
  },
});

const wordBankConfig = {
  instructions: 'Choose the missing words from the bank.',
  passage:
    'The capital of France is {{Paris|paris}}. It stands on the {{Seine}}, and its best-known tower is the {{Eiffel Tower|Eiffel}}.',
  presentation: 'word-bank',
  distractors: [{ word: 'Loire' }, { word: 'Lyon' }],
  maxAttempts: 3,
  showAnswers: true,
};

test('configured A11Y-020 grade passes for the word-bank presentation in every engine', async () => {
  const { module } = nubLayout(dir);
  const outcomes = await gradeConfigured({ module, config: wordBankConfig });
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
