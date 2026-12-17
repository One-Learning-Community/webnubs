// acme-word-pick's saved record: `{stateVersion: 1, payload: {picked, checked}}`. `picked` is
// the word indexes the learner picked, ascending, no repeats; `checked` is whether they checked.
// A payload is accepted whole or not at all.
import { hasExactKeys, readOwn } from '@webnubs/widget-base/state';

export const state = Object.freeze({
  version: 1,
  /** Before anything is saved: nothing picked, not checked. */
  initial: { picked: [], checked: false },
  encode: (model) => ({ picked: [...model.picked], checked: model.checked }),
  decode(payload) {
    if (!hasExactKeys(payload, ['picked', 'checked'])) return undefined;
    const picked = readOwn(payload, 'picked');
    const checked = readOwn(payload, 'checked');
    if (typeof checked !== 'boolean' || !Array.isArray(picked)) return undefined;
    const ok = picked.every(
      (x, i) => Number.isInteger(x) && x >= 0 && (i === 0 || x > picked[i - 1]),
    );
    return ok ? { picked: [...picked], checked } : undefined;
  },
});
