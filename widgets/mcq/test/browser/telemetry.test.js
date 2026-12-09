// The MCQ's checked-attempt telemetry, pinned end to end: one `item.responded` per option with a
// judgement about THAT option (an unchosen distractor is a correct decision), then one
// `result.scored` carrying the retained score, then one announcement. It is sent through
// `recordScoredAttempt` from `@webnubs/widget-base/attempts`, and this is what holds it there.

import { afterEach, expect, test } from 'vitest';
import { all, mount, one, recordingHost, settle, singleAnswerConfig } from './fixture.js';

let host;
let element;
afterEach(() => {
  element?.remove();
  host?.detach();
});

test('a submitted attempt records each option, then the retained score, then says so once', async () => {
  host = recordingHost();
  element = await mount(singleAnswerConfig());
  all(element, '.option')[1].click();
  await settle(element);
  one(element, '.submit').click();
  await settle(element);

  expect(host.events).toEqual([
    { verb: 'attempt.started', payload: {} },
    {
      verb: 'item.responded',
      payload: { itemId: 'a', itemKind: 'choice', response: false, judgement: 'incorrect' },
    },
    {
      verb: 'item.responded',
      payload: { itemId: 'b', itemKind: 'choice', response: true, judgement: 'incorrect' },
    },
    {
      verb: 'item.responded',
      payload: { itemId: 'c', itemKind: 'choice', response: false, judgement: 'correct' },
    },
    { verb: 'result.scored', payload: { score: 0, complete: true } },
  ]);
  expect(host.announcements).toHaveLength(1);
});
