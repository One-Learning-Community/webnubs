// Which cases an identifier may read, and in what capacity.
//
// ── READINESS AND DETECTION ARE DIFFERENT SETS ──
//
// READINESS asks "did the cases this identifier depends on produce anything to look at?" It is
// scoped to `casesFor(id)`, the identifier's own `evidenceFor` list, and feeds `unionRead` and
// the fault and foreign branches of the tail in `migrate.js`. An identifier has not OBSERVED a
// host just because some unrelated case answered.
//
// DETECTION asks "does any entry the runner reported violate this requirement?" It is scoped to
// every case that answered IN THIS COMMAND'S VOCABULARY, corpus-wide. MIGRATE-019, -020, -021,
// -022, -024, -026, -027 and -032 are stated as universals over what the runner reports — "every
// entry…", "no entry…", "the applied chain MUST NOT be written…" — so a violation in any
// answered case violates them whether or not that case is in their evidence list.
//
// Collapsing the two forges a verdict in whichever direction the collapse runs: readiness read
// corpus-wide passes an identifier on cases it never graded, and detection scoped to the
// evidence list passes a host that breaks a universal everywhere except the one case the corpus
// plants that identifier's defect in. Both have happened here, which is why the distinction is
// stated once rather than re-derived at fifteen sites.
//
// The vocabulary filter keeps detection wide without making it dishonest: a case that answered
// another command's word is not evidence of anything, so it leaves the detection set rather
// than being graded. `answers` arrives as an argument, because an implicit closure over the
// command runner's mutable map is how the scope errors above stayed invisible.

import { cantTell } from '../assertions/support.js';
import { MIGRATE_RUNNER_CASES } from './cases.js';
import { sameValue as same } from './compare.js';
import { quote } from './migrate-verdicts.js';

/** The closed set MIGRATE-019 fixes. Adding a member is MIGRATE-023's business, not a host's. */
export const WARNING_KINDS = Object.freeze([
  'applied',
  'failed',
  'gap',
  'duplicate-version',
  'ahead-of-schema',
]);

const CORPUS_NAMES = new Set(MIGRATE_RUNNER_CASES.map((entry) => entry.name));

/**
 * Refuse a corpus case name `cases.js` does not define, loudly and by name.
 *
 * THE GRADERS REACH THE CORPUS THROUGH STRING LITERALS — a dozen of them, and not all through
 * the same call shape: some are arguments to `findingVerdict`, some sit in a local helper. A
 * rename in `cases.js` therefore has two failure modes, both measured. `caseNamed('gap').expect`
 * becomes a TypeError that rejects the WHOLE RUN rather than producing a verdict, which is the
 * failure mode the missing-grader guard in `migrate.js` exists to prevent. And `failedIn` or
 * `entriesOf` on a renamed case returns `[]` silently, which is worse: a conformant host is
 * FAILED under a verdict naming a case that no longer exists.
 *
 * A test that greps for a call shape catches whichever literals that shape covers — seven of
 * thirteen, when it was measured — and stays green for the rest. Refusing at the reader is the
 * property rather than a sample of it: every route to the corpus runs through here, so a rename
 * is one named error and no verdict is invented from an empty read.
 */
const requireCase = (name) => {
  if (!CORPUS_NAMES.has(name)) {
    throw new Error(
      `the migrate graders name corpus case "${name}", which cases.js does not define. This ` +
        'is a defect in src/host-tier/ — a rename in the corpus that a grader did not follow — ' +
        'and not an observation about the host under test.',
    );
  }
  return name;
};

/** The corpus case of this name. Refuses a name the corpus does not define. */
export const caseNamed = (name) =>
  MIGRATE_RUNNER_CASES.find((entry) => entry.name === requireCase(name));

/** READINESS SCOPE. The cases `id` is evidence-dependent on, and only those. */
export const casesFor = (id) =>
  MIGRATE_RUNNER_CASES.filter((entry) => [].concat(entry.evidenceFor).includes(id));

/** Is this `warnings` member readable as a migration record — a plain object? */
export const isEntry = (member) =>
  member !== null && typeof member === 'object' && !Array.isArray(member);

/** A version pair rendered for a person to read. Display only — compare `versionPair`. */
export const pairOf = (entry) => `${quote(entry.fromVersion)}→${quote(entry.toVersion)}`;

/**
 * The same pair as a value, for comparing — `pairOf` is built from `quote`, so comparing two of
 * its strings compares two truncated renderings. Structural comparison keeps the property the
 * grader wants: a host that resolved the right revision and then stringified it has NOT
 * returned it as received, and `same` says so for the right reason.
 */
export const versionPair = (entry) => [entry.fromVersion, entry.toVersion];

/**
 * Compare a returned config against its expectation, ignoring extra keys whose value is null.
 *
 * A SERIALISER IS NOT A MIGRATION DEFECT. The corpus's records end with
 * `{...config, question: config.prompt, prompt: undefined}`. `JSON.stringify` drops that key;
 * an encoder in another language may write `"prompt": null`. Both express the same migrated
 * document, and the project's neutrality constraint is that a conformant implementation in
 * another toolchain passes — so the null spelling cannot be a fail, here or in MIGRATE-024,
 * which compares the same configs one grader up.
 *
 * EVERY CONFIG COMPARISON IN THIS TIER GOES THROUGH HERE. That is the point of it being a
 * function rather than a rule applied where someone remembered. Applied at two of the six
 * sites, the exemption did not remove the null-valued stamp from the tier — it moved it:
 * `appliedChain: null` on every case was measured passing MIGRATE-024 and -032, which have the
 * exemption, and FAILING MIGRATE-028, -029, -030 and -031, which did not, under sentences
 * accusing the host of a duplicate revision and an ahead-of-schema rewrite it had not
 * committed. A split comparison does not buy back the coverage; it charges it to whichever
 * identifiers happened to be written with `same`.
 *
 * WHAT IT GIVES UP, NOW UNIFORMLY: a runner stamping its own bookkeeping with a NULL value is
 * not caught anywhere. A real hole, accepted knowingly, because the false positive it replaces
 * fires against a conformant host in another toolchain and a bookkeeping key carrying no
 * bookkeeping is a shape nothing in the corpus or the wild suggests.
 */
export const sameConfig = (got, want) => {
  if (got === null || typeof got !== 'object' || Array.isArray(got)) return same(got, want);
  const expected = Object.keys(want ?? {});
  const comparable = Object.fromEntries(
    Object.entries(got).filter(([key, value]) => expected.includes(key) || value !== null),
  );
  return same(comparable, want);
};

/**
 * The readers and the two scopes, bound to one command run's answers.
 *
 * @param {Map<string, {ok: true, response: object}|{ok: false, fault: string, detail: string}>} answers
 * @param {readonly string[]} outcomes The vocabulary a `migrate` request may be answered with.
 */
export const createScope = (answers, outcomes) => {
  // Every name-keyed reader below routes through `answerFor`, so `requireCase` sees every
  // literal the graders use without any of them having to remember to ask.
  const answerFor = (name) => answers.get(requireCase(name));

  const responseOf = (name) => answerFor(name)?.response;

  /** The raw `warnings` value, whatever it turned out to be. */
  const rawWarnings = (name) => responseOf(name)?.warnings;

  /** The warnings as a list of objects — a non-array, or non-object members, contribute nothing. */
  const entriesOf = (name) => {
    const raw = rawWarnings(name);
    return Array.isArray(raw) ? raw.filter(isEntry) : [];
  };

  const configOf = (name) => responseOf(name)?.config;

  const appliedIn = (name) => entriesOf(name).filter((entry) => entry.kind === 'applied');
  const failedIn = (name) => entriesOf(name).filter((entry) => entry.kind === 'failed');

  /** Cases whose answer is usable as evidence of anything: it arrived, and it answers THIS command. */
  const answeredCases = () =>
    MIGRATE_RUNNER_CASES.filter((entry) => {
      const answer = answers.get(entry.name);
      return answer.ok && outcomes.includes(answer.response.outcome);
    });

  /** DETECTION SET. Every entry the runner reported, tagged with its case. */
  const gradableEntries = () =>
    answeredCases().flatMap((entry) =>
      entriesOf(entry.name).map((warning) => ({ from: entry.name, warning })),
    );

  /**
   * DETECTION SET, widened to everything `entriesOf` cannot read. A member a reader drops is not
   * a member the host did not print, and the argument holds one container up: a `warnings` VALUE
   * that is not an array is still the widest thing there is to search. A host answering
   * `warnings: {note: "failed migrating /var/lib/grout/private/records.js"}` has the disclosure
   * sitting in the answer the tier is holding.
   */
  const gradableMembers = () =>
    answeredCases().flatMap((entry) => {
      const raw = rawWarnings(entry.name);
      if (Array.isArray(raw)) {
        return raw.map((warning) => ({ from: entry.name, warning, boxed: true }));
      }
      return raw === undefined ? [] : [{ from: entry.name, warning: raw, boxed: false }];
    });

  /**
   * Members the runner printed that cannot be read as entries, corpus-wide. Dropping a member
   * is not the same as there being nothing there: a host answering every case with
   * `{"warnings":["applied 1->2 /var/lib/grout/records.js"]}` has printed fourteen members,
   * committed an observable MIGRATE-019 violation and disclosed a path in plain sight, and
   * `entriesOf` drops all fourteen before a grader sees them.
   *
   * UNREADABLE MEANS THE MEMBER OR ITS CONTAINER. `boxed` is false when the `warnings` VALUE
   * was not an array, and such a value is unreadable whatever its own shape — a lone object is
   * not a list of entries, so `entriesOf` returns nothing for it and no entry-shaped detection
   * ever sees it. Filtering on `!isEntry` alone let a plain object through the gap between the
   * two: a host answering `warnings: {kind:"invented", fromVersion:"x", toVersion:null}` had a
   * kind outside the closed set and a non-integer version pair sitting in the answer the tier
   * was holding, and MIGRATE-019 and -020 reported that there had been nothing to examine.
   */
  const unreadableMembers = () =>
    gradableMembers().filter(({ warning, boxed }) => !boxed || !isEntry(warning));

  /**
   * The cases whose entries a verdict actually read — derived at verdict time, because a pass
   * detail must not describe a corpus the verdict did not read. It names the DETECTION set.
   */
  const contributingCases = () => {
    const names = [...new Set(gradableEntries().map(({ from }) => from))];
    return names.length > 0 ? names.join(', ') : 'none';
  };

  /** READINESS SET. Entries from the cases `id` is evidence-dependent on. Never a detection set. */
  const entriesFor = (id) =>
    casesFor(id)
      .filter((entry) => answers.get(entry.name).ok)
      .flatMap((entry) => entriesOf(entry.name).map((warning) => ({ from: entry.name, warning })));

  /**
   * Unreadable members among `id`'s OWN evidence — used only to explain why `id` has nothing.
   *
   * Same reading as `unreadableMembers`, narrowed to the readiness scope: a `warnings` value
   * that is not an array counts, because the explanation a reader needs is "it printed
   * something this tier cannot read", not "it printed nothing".
   */
  const unreadableFor = (id) =>
    casesFor(id)
      .filter((entry) => answers.get(entry.name).ok)
      .flatMap((entry) => {
        const raw = rawWarnings(entry.name);
        if (Array.isArray(raw)) {
          return raw.map((warning) => ({ from: entry.name, warning, boxed: true }));
        }
        return raw === undefined ? [] : [{ from: entry.name, warning: raw, boxed: false }];
      })
      .filter(({ warning, boxed }) => !boxed || !isEntry(warning));

  /**
   * A UNION VERDICT MAY NOT BE REPORTED ON AN EMPTY UNION. MIGRATE-019, -020 and -026 are
   * universal quantifications over `entriesFor(id)`, and an empty one is vacuously true — with
   * no entry to range over, every `wrong.length > 0` filter is false and the grader reaches its
   * `pass` branch having examined nothing. That pass goes most reliably to the host that reports
   * the least, and MIGRATE-026 is the disclosure requirement, so it inverts the property it
   * exists to check.
   *
   * THE DESTINATION IS cantTell RATHER THAN fail: a silent host has not satisfied these three
   * and has not broken them either, and this tier's rule is that a condition it cannot observe
   * is never a `pass`. `envelope.js`'s empty-observation guard is the sibling.
   *
   * THE UNION IS `entriesFor(id)`, NOT THE CORPUS — the emptiness that matters is emptiness of
   * what `id` reads, so a subject silent on the one case MIGRATE-026 grades must not clear this
   * on twelve unrelated cases' entries. It fires on an empty union and nothing else.
   *
   * @param {string} id
   * @returns {object|null} The cantTell to return, or null to carry on grading.
   */
  const unionRead = (id) => {
    if (entriesFor(id).length > 0) return null;
    const answered = casesFor(id).filter((entry) => answers.get(entry.name).ok).length;
    // "NOTHING WAS REPORTED" AND "NOTHING REPORTED COULD BE READ" ARE DIFFERENT RUNS. Saying a
    // host produced no entry when it printed fourteen of them is false on its face to the one
    // person holding the answer it printed. Reachable from MIGRATE-026 only — -019 and -020
    // return a `fail` on `unreadableMembers()` before they ever call this — but stated
    // generally, because the next universal added here inherits it and a guard correct only by
    // a caller's behaviour is one refactor from being wrong.
    const unreadable = unreadableFor(id);
    if (unreadable.length > 0) {
      return cantTell(
        id,
        `The runner printed ${unreadable.length} warnings member(s) across the cases ${id} ` +
          `reads and not one of them could be read as a migration record: a member that is ` +
          `not a plain object carries no kind, and a "warnings" value that is not an array is ` +
          `not a list of entries at all. First: case "${unreadable[0].from}" reported ` +
          `${quote(unreadable[0].warning)}. This is NOT "the host reported nothing" — it ` +
          `reported something this tier cannot read as an entry. Cases ${id} reads that ` +
          `answered: ${answered}.`,
      );
    }
    return cantTell(
      id,
      `No case ${id} is evidence-dependent on produced a single warnings entry, so the ` +
        `union ${id} grades is EMPTY and there was nothing to examine. A host that reports ` +
        `no warnings where this requirement is observed has not satisfied it — it has not ` +
        `been observed against it, and that is NOT a pass. Cases ${id} reads that ` +
        `answered: ${answered}.`,
    );
  };

  return {
    answerFor,
    responseOf,
    rawWarnings,
    entriesOf,
    configOf,
    appliedIn,
    failedIn,
    answeredCases,
    gradableEntries,
    gradableMembers,
    unreadableMembers,
    contributingCases,
    entriesFor,
    unionRead,
  };
};
