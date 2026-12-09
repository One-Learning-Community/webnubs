// The host's migration runner: fifteen claims about what a runner returns, graded over a
// subprocess. This module owns the command run, the per-identifier tail and the always-fifteen
// map. `migrate-scope.js` owns which cases an identifier may read; the four grader modules own
// the verdicts.
//
// ── PER-CASE UNDETERMINED, NOT WHOLE-ASSERTION ──
//
// `envelope.js` blanks EVERY identifier as soon as ANY case faults. That holds at four cases
// sharing one adapter; at fourteen it means one flaky case blanks thirteen verdicts that were
// observed cleanly, and the operator cannot tell which. So this module splits the rule, and the
// rest of the tranche copies it:
//
//   a null command   -> cantTell for the WHOLE list. No case ran; nothing to be partial about.
//   a per-case fault -> cantTell for exactly the identifiers that case is evidence for.
//                       Identifiers whose own cases answered keep their verdicts.
//
// Always-fifteen survives either way, and structurally rather than by care: the result array is
// built by mapping over the exported identifier list, so no branch can return a short array.
//
// ── TWO RESIDUALS, OPEN BECAUSE NOTHING OBSERVABLE CLOSES THEM ──
//
// MIGRATE-028 is graded by asking for a migration whose window selects nothing. Observable: the
// config and warnings the adapter printed. Not observable: whether the host reached them by
// resolving MIGRATE-015's window or by a route that coincides on this input. The corpus narrows
// that as far as observation reaches — the same command over a non-empty window (`window`), the
// same chain in two orders (`ascending-order`, `out-of-order`), three chains that cannot be
// walked at all — so a host answering `{"warnings":[]}` to everything fails MIGRATE-015, -016,
// -029, -030 and -031 on the way past. What is left is a host that computes every OTHER case
// correctly and fabricates the empty one: lying rather than wrong, and no reading of its output
// separates the two.
//
// MIGRATE-022 obliges a `failed` entry to name the record that failed and say why. Observable:
// the presence, shape and contents of the entries printed. Not observable: whether a host that
// printed a correct entry ran the transform and caught its raise, or synthesised the entry from
// the corpus. A host that swallows AND fabricates a correct entry reads as conformant here. The
// two wrong hosts that ARE separable — the one that swallowed, the one that reported badly —
// are the two labelled branches in `migrate-entries.js`.
//
// One rejected alternative covers both: make the host declare how it resolved the window, or
// carry some proof of execution. Either grades a host on its own account of the thing under
// test, and invents an obligation on the runner's OUTPUT that the specification does not make —
// the tier would be failing hosts for not implementing the conformance suite. `state.js`
// rejects a capacity-declaration command on that ground. Closing either needs a channel this
// adapter protocol does not have: a contract change, not an assertion change.
//
// ── FOUR IDENTIFIERS THIS FILE OWES AN ARGUMENT RATHER THAN A GRADE ──
//
// PREMISE ONE — THE TIER GRADES A BLACK BOX. It sends bytes to a subprocess written in any
// language and reads the bytes back. A claim about the host's SOURCE, or about behaviour across
// two MOMENTS separated by an operator action, is not reachable from there.
//
//   MIGRATE-036 obliges an operation that changes a widget entry's pinned module to migrate
//   that entry's config and republish the content AS ONE TRANSACTION with the change of pin.
//   MIGRATE-037 obliges the same operation not to leave `configVersion` disagreeing with the
//   newly pinned widget's form schema. Grading either means asking a host to expose a `repin`
//   command, which measures a host's willingness to expose a `repin` command and nothing else.
//   They are stated anyway: a requirement written against an operation nobody has built is an
//   obligation the feature INHERITS when someone builds it, and deleting it because today's
//   tier cannot see it deletes the obligation. Reaching them needs `repin` in the adapter
//   protocol — a contract change, and a deliberate one.
//
// PREMISE TWO — THE ADAPTER VOCABULARY CANNOT SAY "MY RUNNER PROPAGATED". A decision taken
// upstream of this file, not a limit of black-box grading.
//
//   MIGRATE-017 obliges a runner to RETURN `{config, warnings}` for every input rather than
//   raising; MIGRATE-018 forbids propagating a record's exception to the caller. Both describe
//   a runner that propagated, and only an outcome name meaning that could report it. `raised`
//   was proposed and NOT added: specified as a SHARED residual across every command, it would
//   have changed the answer space of `install` and `validateEnvelope` too, grading adapters
//   against a set their authors never saw. The developer declined the `DESCRIPTOR_VERSION`
//   1 -> 2 bump at design review. See the outcome-set note in `adapter.js`.
//
//   The consequence: a runner that propagated exits non-zero, which lands as an `exit` fault,
//   which is cantTell — and a merely crashed adapter does exactly the same. THE SAME
//   OBSERVATION, and a verdict that cannot tell a violating host from a broken one is not a
//   verdict. So they are not graded, rather than graded into a permanent cantTell that would
//   look like coverage in a results file. Reaching them needs a new shared outcome name,
//   available whenever someone spends a descriptor major on it.
//
// All four keep `target-not-yet-asserted` in `spec/coverage.json`: the register telling the
// truth that nothing asserts them.

import { cantTell } from '../assertions/support.js';
import { callAdapter } from './adapter.js';
import { MIGRATE_RUNNER_CASES } from './cases.js';
import { chainGraders } from './migrate-chain.js';
import { configGraders } from './migrate-config.js';
import { disclosureGraders } from './migrate-disclosure.js';
import { entryGraders } from './migrate-entries.js';
import { casesFor, createScope } from './migrate-scope.js';

/**
 * The identifiers this assertion emits, in the order it emits them.
 *
 * MIGRATE-017 and -018 are absent between -016 and -019, and -023 between -022 and -024.
 * NEITHER GAP IS AN OMISSION, and both are the kind of thing a later reader helpfully closes:
 *
 *   -017 and -018 need an adapter outcome that does not exist — see this file's header,
 *   PREMISE TWO. Adding them here would put two permanent cantTell verdicts in every results
 *   file and call it coverage.
 *
 *   -023 obliges ADDING a member to MIGRATE-019's closed `kind` set to be a minor revision of
 *   the specification. Its target is `specification`, not `host`: a rule binding on the
 *   editors, which no host can conform to or violate. `host-covers-join.test.js`'s sixth
 *   property rejects it on that ground, so adding it here fails a test rather than shipping a
 *   wrong claim.
 */
export const MIGRATE_RUNNER_REQUIREMENTS = Object.freeze([
  'MIGRATE-015',
  'MIGRATE-016',
  'MIGRATE-019',
  'MIGRATE-020',
  'MIGRATE-021',
  'MIGRATE-022',
  'MIGRATE-024',
  'MIGRATE-025',
  'MIGRATE-026',
  'MIGRATE-027',
  'MIGRATE-028',
  'MIGRATE-029',
  'MIGRATE-030',
  'MIGRATE-031',
  'MIGRATE-032',
]);

/**
 * The one outcome a `migrate` request may be answered with. Anything else is a `shape` fault.
 *
 * WHY THE SET IS HERE RATHER THAN IN `adapter.js`: `OUTCOMES` is shared across all six commands
 * and stays shared (`adapter.js` lines 76-82), and `callAdapter` checks that an outcome is one
 * of the eleven while checking nothing about WHICH COMMAND it answered. Without a per-command
 * set, a subprocess replying `{"outcome":"installed"}` to every migrate request is charged with
 * requirement defects against a runner the tier never observed.
 *
 * WHY THE DESTINATION IS CANTTELL: an answer to a question nobody asked is not a wrong answer
 * and not a refusal — it is the tier not having an answer. It is applied PER IDENTIFIER for
 * `envelope.js`'s reason: both files grade from a `casesFor(id)` list, so blanking only the
 * identifiers the foreign case is evidence for keeps whatever answers the run did obtain.
 *
 * ONE MEMBER, TAKEN FROM THE SUBJECTS RATHER THAN FROM MEMORY. `packages/migrate/bin/cli.js`
 * and `fixtures/wrong-host/migrate-adapter.js` both print `{"outcome":"migrated"}` and nothing
 * else. `records` is the neighbouring name in the shared union and belongs to `operatorLog`, so
 * it is named here rather than left to be inferred from its absence.
 */
const MIGRATE_OUTCOMES = Object.freeze(['migrated']);

const undetermined = (detail) => MIGRATE_RUNNER_REQUIREMENTS.map((id) => cantTell(id, detail));

// Covers: MIGRATE-015, MIGRATE-016, MIGRATE-019, MIGRATE-020, MIGRATE-021, MIGRATE-022, MIGRATE-024, MIGRATE-025, MIGRATE-026, MIGRATE-027, MIGRATE-028, MIGRATE-029, MIGRATE-030, MIGRATE-031, MIGRATE-032
/**
 * Grade a host's migration runner over the `migrate` command.
 *
 * EVERY READ OF A RESPONSE FIELD BELOW IS DEFENSIVE. `callAdapter` guarantees only that
 * `response` is a non-array object carrying a recognised `outcome`; everything else is a
 * value a subprocess printed, so it goes through `Array.isArray` or `String(x ?? '')`
 * before it is used (ASVS V5).
 *
 * @param {{command: string[], cwd: string|null, timeoutMs: number}|null} command
 * @returns {Promise<object[]>} One result per MIGRATE_RUNNER_REQUIREMENTS entry, in order.
 */
export async function assertMigrationRunner(command) {
  if (command === null) {
    return undetermined(
      'The host descriptor declares no "migrate" command, so the tier asked nothing and ' +
        'observed nothing. Fifteen requirements about what a migration runner returns are ' +
        'unevaluated here; a host that exposes no runner is not graded against them, and ' +
        'this is NOT a pass.',
    );
  }

  /** @type {Map<string, {ok: true, response: object}|{ok: false, fault: string, detail: string}>} */
  const answers = new Map();
  for (const testCase of MIGRATE_RUNNER_CASES) {
    answers.set(testCase.name, await callAdapter(command, testCase.request));
  }

  const scope = createScope(answers, MIGRATE_OUTCOMES);

  /** One grader per identifier. Keyed rather than sequenced, so order lives in one place. */
  const GRADE = {
    ...chainGraders(scope),
    ...entryGraders(scope),
    ...disclosureGraders(scope),
    ...configGraders(scope),
  };

  return MIGRATE_RUNNER_REQUIREMENTS.map((id) => {
    // Per-case undetermined: an identifier goes cantTell when ANY case it depends on
    // faulted, and identifiers whose own cases answered keep their verdicts.
    const faulted = casesFor(id).filter((entry) => !answers.get(entry.name).ok);
    if (faulted.length > 0) {
      const first = answers.get(faulted[0].name);
      return cantTell(
        id,
        `The runner did not answer for case "${faulted[0].name}" (${first.fault}), which ` +
          `${id} is evidence-dependent on. Nothing here is a statement about the host's ` +
          `migration behaviour.\n\n${first.detail}`,
      );
    }
    // The vocabulary check sits one step after the transport one, and the order is the point: a
    // broken adapter and an adapter answering the wrong question are different stories, and
    // reporting the second first sends an implementer to read their JSON rather than their
    // dispatch. `install.js` records the same order. MIGRATE_OUTCOMES above carries the rest.
    const foreign = casesFor(id).filter(
      (entry) => !MIGRATE_OUTCOMES.includes(answers.get(entry.name).response.outcome),
    );
    if (foreign.length > 0) {
      const first = answers.get(foreign[0].name);
      return cantTell(
        id,
        `The runner answered case "${foreign[0].name}", which ${id} is evidence-dependent ` +
          `on, with the outcome "${String(first.response.outcome)}" (shape). The "migrate" ` +
          `command is answered with "migrated" and with nothing else, so this is not a ` +
          `wrong answer — it is an answer to a question nobody asked, and nothing here is a ` +
          `statement about the host's migration behaviour. See src/host-tier/adapter.js ` +
          `lines 76-82.`,
      );
    }
    // A MISSING GRADER IS ONE CANTTELL, NOT FIFTEEN LOST VERDICTS. An unguarded
    // `GRADE[id]()` throws a `TypeError` that rejects the whole run, so a single missing map
    // entry produces no verdict for ANY identifier — loud, but total. A cantTell naming the
    // gap is the same signal without the collateral.
    if (typeof GRADE[id] !== 'function') {
      return cantTell(
        id,
        `${id} is in MIGRATE_RUNNER_REQUIREMENTS but has no entry in this module's GRADE ` +
          `map, so nothing graded it. This is a defect in src/host-tier/migrate.js rather ` +
          `than an observation about the host.`,
      );
    }
    return GRADE[id]();
  });
}
