// acme-word-pick's saved record: `{stateVersion: 1, payload: {picked, checked}}`. `picked` is
// the word indexes the learner picked, ascending, no repeats; `checked` is whether they checked.
// A payload is accepted whole or not at all.
//
// READ AGAINST THE CONFIG. The indexes mean words of the passage as it is now, so a record with
// a pick past its last word (the author shortened the passage) is discarded whole: shown, it would
// be a checked result the learner never earned. The `{read, write}` shape is what lets the read
// see the config; the Rozie bridge also runs the current state back through it when the config
// changes while the widget is shown.
import {
  decodeStateRecord,
  encodeStateRecord,
  hasExactKeys,
  readOwn,
} from '@webnubs/widget-base/state';
import { parsePassage } from './passage.js';

const VERSION = 1;

/** @param {unknown} payload */
function decodePayload(payload) {
  if (!hasExactKeys(payload, ['picked', 'checked'])) return undefined;
  const picked = readOwn(payload, 'picked');
  const checked = readOwn(payload, 'checked');
  if (typeof checked !== 'boolean' || !Array.isArray(picked)) return undefined;
  const ok = picked.every(
    (x, i) => Number.isInteger(x) && x >= 0 && (i === 0 || x > picked[i - 1]),
  );
  return ok ? { picked: [...picked], checked } : undefined;
}

export const state = Object.freeze({
  /** Before anything is saved: nothing picked, not checked. */
  initial: { picked: [], checked: false },
  write: (model) =>
    encodeStateRecord(VERSION, { picked: [...model.picked], checked: model.checked }),
  read(value, config) {
    const result = decodeStateRecord(value, VERSION, decodePayload);
    if (result.discarded) return result;
    const words = parsePassage(readOwn(config, 'passage') ?? '').words.length;
    return result.model.picked.every((i) => i < words)
      ? result
      : { discarded: true, reason: 'uninterpretable' };
  },
});
