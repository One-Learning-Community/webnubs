// __NUB_NAME__'s saved record: `{stateVersion: 1, payload: {choice}}`. The core wraps and
// unwraps the envelope; this file is the payload, and it is the same for the Lit and Solid
// builds. A payload is accepted whole or not at all: exactly one key, one of the two choices.
// Meaning comes from `stateVersion` alone, so a change to the payload's shape is a new version.
import { hasExactKeys, readOwn } from '@webnubs/widget-base/state';

/** The two options, in the order they render. */
export const CHOICES = Object.freeze(['agree', 'disagree']);

export const state = Object.freeze({
  version: 1,
  /** Before anything is saved: no choice. The Rozie bridge starts from this; Lit and Solid don't read it. */
  initial: { choice: null },
  encode: (model) => ({ choice: model.choice }),
  decode(payload) {
    if (!hasExactKeys(payload, ['choice'])) return undefined;
    const choice = readOwn(payload, 'choice');
    return CHOICES.includes(choice) ? { choice } : undefined;
  },
});
