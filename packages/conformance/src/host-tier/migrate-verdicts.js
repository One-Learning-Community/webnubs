// How a migrate verdict says what it observed.
//
// TWO RENDERERS, AND THEY ARE NOT INTERCHANGEABLE. `quote` is for detail text a person reads
// and clips at `QUOTE_CAP`, so two values differing only past that point render identically —
// which is why it may appear on neither side of a comparison and on neither side of a
// detection. `serialise` is for searching: it returns the whole value at any length. It caps
// nothing deliberately, because its input is already bounded upstream — `OUTPUT_CAP` caps the
// whole adapter answer at 8 MiB before `JSON.parse` runs, and an overflowed answer settles as
// a `shape` fault with no `response` at all. A second cap here would put the truncation back.

import { fail } from '../assertions/support.js';

/** How much of a host's answer is quoted back in a verdict's detail. */
export const QUOTE_CAP = 600;

/** A value rendered for a person to read, clipped at `QUOTE_CAP`. Display only. */
export const quote = (value) => {
  let text;
  try {
    text = JSON.stringify(value);
  } catch {
    text = String(value);
  }
  if (text === undefined) text = String(value);
  return text.length > QUOTE_CAP ? `${text.slice(0, QUOTE_CAP)}…` : text;
};

/** A value rendered whole, for a detection to search. Never clipped. */
export const serialise = (value) => {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

/**
 * What each identifier means when it fails, in the administrator's terms.
 *
 * On `channel.js`'s model, so the verdict bodies stay table lookups rather than fifteen
 * inline strings. Each sentence says what a host that fails this has DONE TO CONTENT, not
 * what the specification says — an operator reading a results file has the requirement text
 * one click away and needs the consequence instead.
 */
const WHEN_FAILED = Object.freeze({
  'MIGRATE-015':
    'The runner applied a set of records other than the ones the window selects. A record ' +
    'below the declared revision re-runs a transform against a document that already had ' +
    'it; a record above the target leaves the config at a revision the form schema does ' +
    'not describe, so the next widget to open it reads fields it has no rules for.',
  'MIGRATE-016':
    'The order the records happened to be listed in changed what the document became. A ' +
    'widget author reordering their own record array must not be able to alter every ' +
    'document their widget has ever produced, and here it did.',
  'MIGRATE-019':
    'A warnings entry carried a kind outside the closed set. A caller cannot render a ' +
    'notice it has no case for, so the entry either crashes the renderer or is dropped — ' +
    'and a dropped entry is a migration failure nobody is told about.',
  'MIGRATE-020':
    'A warnings entry did not carry an integer fromVersion and toVersion. Those two are ' +
    'how a caller says WHICH step it is reporting; without them the notice names no step ' +
    'and an author cannot tell which of their revisions went wrong.',
  'MIGRATE-021':
    'An applied entry did not carry the record’s changelog and lossy flag. `lossy` is the ' +
    'record author’s declaration that the step can drop data — it is the one signal that ' +
    'tells an author to go and look, and a runner that omits or recomputes it withholds ' +
    'exactly that.',
  'MIGRATE-022':
    'A record’s transform raised and the runner did not report a usable failed entry — ' +
    'either none at all, or one naming neither the record nor the reason. A step did not ' +
    'run, the config is at a revision nobody can name, and the only person who could have ' +
    'acted on it was not told.',
  'MIGRATE-024':
    'After a step failed, the runner did not return the last config a step produced ' +
    'successfully. The author loses the work the earlier steps did, or is handed a config ' +
    'from the middle of a transform that never completed.',
  'MIGRATE-025':
    'The runner skipped a failed step and applied the records after it. Skipping looks ' +
    'like resilience and is the worse outcome available: a config with steps 2 and 4 ' +
    'applied but not 3 is at no revision at all, and no schema describes it.',
  'MIGRATE-026':
    'A warnings entry carried a stack trace, an exception object, or a path in the host’s ' +
    'file system. The audience for these entries is an author with no relationship to that ' +
    'machine, so the disclosure buys nothing and publishes the layout of somebody else’s ' +
    'server to anyone who can see an authoring notice.',
  'MIGRATE-027':
    'A warnings entry named the value that caused the condition it reports, but not as it ' +
    'was received. A runner that normalises the value reports a condition that did not ' +
    'occur and hides the one that did; a runner that drops it says something was wrong ' +
    'without saying what.',
  'MIGRATE-028':
    'The runner reported a migration for a document that did not migrate. A notice on a ' +
    'document nothing happened to is what teaches an author to dismiss migration notices, ' +
    'and the next one will matter.',
  'MIGRATE-029':
    'The widget’s record history has a hole in it and the runner did not say so. It ' +
    'applied what it had and stopped quietly, so the config sits at one revision while ' +
    'everything downstream believes it is at another.',
  'MIGRATE-030':
    'Two records claimed the same revision and the runner picked one. Both tie-breaks make ' +
    'the outcome depend on supply order, which MIGRATE-016 has already ruled out as a ' +
    'thing that may decide what a document becomes.',
  'MIGRATE-031':
    'The content is at a later revision than this deployment’s widget understands, and the ' +
    'runner did not leave it alone. It is rewriting content authored against a schema it ' +
    'has never seen — the compatibility property this project exists to keep, broken by ' +
    'the component that exists to keep it.',
  'MIGRATE-032':
    'The runner wrote its own migration bookkeeping into the config it returned, and that ' +
    'config is what gets written into the envelope. The next validator rejects it as a ' +
    'property the specification does not define, and it travels to every host that opens ' +
    'the document afterwards.',
});

/** A `fail` carrying the identifier's consequence sentence and what the runner was seen to do. */
export const failing = (id, observed) => fail(id, `${WHEN_FAILED[id]}\n\nObserved: ${observed}`);

/**
 * A `fail` that opens with a consequence sentence of its own rather than `WHEN_FAILED[id]`.
 *
 * `failing` is for an identifier's CORE defect, the one its `WHEN_FAILED` sentence describes.
 * A branch that catches something else under the same identifier — a widening — uses this, and
 * its sentence must be true of every host that reaches that branch. Round 7 found three
 * widenings that inherited a sentence which described a different defect (R7-02, R7-03, R7-05).
 * `host-wrong-adapters.test.js`'s attribution table is where each opening is read against the
 * hosts it actually fails.
 */
export const failingBecause = (id, consequence, observed) =>
  fail(id, `${consequence}\n\nObserved: ${observed}`);
