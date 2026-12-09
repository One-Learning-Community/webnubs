// The render path, graded on one comparison — and on the two it can only ASK about.
//
// ONE IDENTIFIER OVER ONE COMMAND, AND THE RATIO IS THE FIRST THING TO SAY. Every other
// assertion in this directory carries three, eight, twelve, fifteen or nineteen. This one
// carries MIGRATE-035 and nothing else.
//
// ── WHY THE COMMAND EXISTS AT ALL, AND WHAT WAS REJECTED ──
//
// MIGRATE-035 obliges a host that finds, on its render path, a widget entry whose
// `configVersion` differs from the one the loaded widget's form schema declares to treat the
// content as invalid and reject it under ENVELOPE-005. The comparison has TWO OPERANDS
// WRITTEN IN TWO DOCUMENTS: the entry's revision (MIGRATE-013's declaration) and the form
// schema's (MIGRATE-014's). A host cannot make it unless it is handed both.
//
// `validateEnvelope`'s request carries one envelope and nothing else. WIDENING IT WAS
// CONSIDERED AND REJECTED (05.6 D-02): `assertEnvelopeValidation` rides that contract for
// nineteen identifiers and `assertHostStateKeying` and the install family sit beside it, so
// every host that wrote an adapter against 05.5's contract would have to revisit it to gain
// one verdict. The rejected alternative is named here rather than left implicit, because a
// reader arriving at a one-identifier command will reach for exactly that alternative first.
//
// ── THE COST, ON THE RECORD ──
//
// `descriptor.js`'s header argues that the command set is deliberately small, that the
// smallness argument was REVISED rather than quietly outgrown when three commands became
// six, and that what keeps it true is grouping commands BY SUBJECT rather than splitting them
// per requirement — "one command per area of the host a requirement family asks about, not
// one per requirement".
//
// THIS COMMAND IS THE WEAKEST INSTANCE OF THAT RULE, AND SAYING SO IS THE POINT OF THIS
// PARAGRAPH. `render` is an area of the host — a render path is a thing a host has, distinct
// from its installer, its validator and its authoring path — but the family it answers for
// currently has one falsifiable member. An integrator fills in a sixth descriptor field to
// gain one verdict, which is the worst ratio in the set, and a smallness argument that
// quietly acquired an exception is worse than one that was revised out loud. It was accepted
// in discussion on two grounds: the comparison is not reachable any other way without
// breaking a contract six assertions ride, and the render path is where the next tranche's
// band-C work lands, so the field an integrator fills in now is one the same integrator would
// have filled in later.
//
// ── MIGRATE-011 AND MIGRATE-034 ARE NOT GRADED HERE, AND THIS IS THE ARGUMENT ──
//
// If you have come here because a `render` command exists and the two requirements most
// obviously about a render path are absent from the list below: that is deliberate, they are
// absent from `HOST_EMITTABLE_REQUIREMENTS` too, and they keep their `spec/coverage.json`
// register entries. `state.js`'s STATE-010 paragraph is the model for what follows.
//
// THE PREMISE. MIGRATE-011 forbids a host's render path from RESOLVING the entry point the
// records are published on; MIGRATE-034 forbids it from RUNNING the migration chain. §4's own
// rationale says of -011 that, stated as a prohibition on the host, "it is checkable by
// inspecting what the render path resolves, which is a property of a module graph rather than
// a promise about intent." That sentence is the whole difficulty. The specification is telling
// the truth about how the requirement is checkable, and the mechanism it names is source
// inspection.
//
// WHAT THIS TIER CAN AND CANNOT OBSERVE. It grades a host it did not write, in any language,
// through a black-box channel: it writes JSON to a subprocess's stdin and reads what comes
// back. A black-box channel has no view of a module graph. There is no request this tier can
// send whose answer is "here is what my render path resolves", because every answer is
// produced BY the host, and the host's account of its own module graph is not the module
// graph.
//
// THE ALTERNATIVE CONSIDERED AND REJECTED. The one arrangement that would observe anything is
// an in-page one: load the host's render path in a browser, watch the network, and conclude
// -011 held if no request for the records entry point was seen. That is evidence for a
// NEGATIVE, which is the weakest evidence there is — not observing a fetch on one page proves
// nothing about the path, only about that page's content, which may name a widget that ships
// no records at all. It also costs what this phase's criterion 4 rules out: every `test()`
// under `packages/conformance/tests/` runs in three engines, and the widget suite carries a
// WebKit timeout whose trigger is measured at roughly eleven more tests of any shape.
// Spending that budget to fail to observe something is the worst available trade.
//
// WHAT WOULD HAVE TO CHANGE. Not a case and not a request: a channel to the host's module
// graph that does not run through the host's own say-so — a build artefact the tier reads, an
// import map the tier is handed, a coverage trace of a real render. And note what is NOT that
// channel: a host DECLARING its render path's resolutions in `grout-host.json` would restore
// falsifiability on paper while grading a declaration rather than a measurement, which is the
// same trap `state.js` names when it rejects a capacity-declaration command for STATE-010 —
// "a tier that grades a host on the host's own declaration of the thing under test has not
// measured it."
//
// SO WHAT THIS COMMAND GIVES THEM IS SOMEWHERE TO BE ASKED, AND THAT IS NOT A VERDICT. A
// later tranche that finds a real channel has a command to hang it on and a request
// discriminator to extend, which is worth something; it is worth nothing at all towards
// saying whether a host obeys them today, and the register is where that is reported.
//
// ── WHY THERE IS NO EMPTY-REPORT BRANCH HERE, THOUGH `install.js` HAS THREE ──
//
// INTEGRITY-002 obliges the mismatch to be REPORTED TO THE ADMINISTRATOR, so a silent
// rejection fails it and `install.js` has a branch for that. MIGRATE-035 obliges the content
// to be treated as invalid and rejected under ENVELOPE-005, and neither requirement says
// anything about a report. A branch failing a host for a quiet rejection would be this file
// inventing an obligation, so a host's `report` is quoted into the fail detail and never
// graded.

import { cantTell, fail, pass } from '../assertions/support.js';
import { callAdapter } from './adapter.js';
import { RENDER_CASES } from './cases.js';

/**
 * The identifiers this assertion emits, in the order it emits them.
 *
 * ONE MEMBER, AND IT KEEPS THE SHAPE THE REST OF THE FAMILY HAS. Every
 * branch below builds its result by mapping over this list, so no branch can return a short
 * array — the same structural guarantee `envelope.js` keeps at nineteen, kept here at one so
 * that a second identifier arriving later needs no change of shape.
 */
export const RENDER_REQUIREMENTS = Object.freeze(['MIGRATE-035']);

/**
 * The two outcomes a `render` request may be answered with. Anything else is a `shape` fault.
 *
 * WHY THIS SET EXISTS HERE RATHER THAN IN `adapter.js`. `OUTCOMES` is shared across all six
 * commands, and `adapter.js` lines 76-82 argue why it stays shared — the names have to be
 * distinct even though the commands are, because a name means one thing. What was missing was
 * the other half of that argument: `callAdapter` checks that an outcome is one of the eleven
 * and nothing checks WHICH COMMAND it was an answer to.
 *
 * WHAT THE OMISSION COST, MEASURED. The predicate below defined `rendered` and read everything
 * else as the refusal, so a host answering `installed` to both render mismatches was graded as
 * having correctly rejected them and scored `MIGRATE-035: pass` — a verdict for a render path
 * this tier never observed, awarded to a host that has none at all. Review finding WR-02. The
 * same reading awards it most reliably to the hosts whose path is most broken, which is the
 * direction that matters.
 *
 * WHY THE DESTINATION IS CANTTELL RATHER THAN A FAIL. An answer to a question nobody asked is
 * not a refusal, and it is not a wrong answer either — it is the tier not having an answer, and
 * a fault reaching the operator as cantTell is how this tier says exactly that.
 */
const RENDER_OUTCOMES = Object.freeze(['rendered', 'invalid']);

/** What a host that fails this has DONE TO CONTENT, in the administrator's terms. */
const WHEN_FAILED =
  'The host rendered content whose widget entry declares one configVersion while the loaded ' +
  'widget’s form schema declares another, or refused content where the two agree. The first ' +
  'is a widget being handed config written against a schema that does not describe it — ' +
  'fields read under names the author never wrote, and a page that renders wrongly rather ' +
  'than not at all, which is the silent-misinterpretation failure ENVELOPE-004 and -005 exist ' +
  'to prevent. §14’s rationale is explicit that the disagreement cannot arise from any ' +
  'legitimate operation, because MIGRATE-036 makes a change of pin migrate and republish as ' +
  'one transaction; a mismatch on the render path therefore means something outside those ' +
  'operations wrote the content. The second is worse in a quieter way: a host that refuses ' +
  'agreeing revisions refuses every conformant document it holds.';

const undetermined = (detail) => RENDER_REQUIREMENTS.map((id) => cantTell(id, detail));

/** How much of a host's own report is quoted back in a verdict's detail. `envelope.js`'s cap. */
const QUOTE_CAP = 300;

const quote = (value) => {
  const text = typeof value === 'string' ? value : String(value ?? '');
  return text.length > QUOTE_CAP ? `${text.slice(0, QUOTE_CAP)}…` : text;
};

// Covers: MIGRATE-035
/**
 * Grade a host's render path over the `render` command.
 *
 * EVERY READ OF A RESPONSE FIELD BELOW IS DEFENSIVE. `callAdapter` guarantees only that
 * `response` is a non-array object carrying a recognised `outcome`; `report` is a value a
 * subprocess printed, so it goes through `quote` before it reaches a verdict (ASVS V5).
 *
 * @param {{command: string[], cwd: string|null, timeoutMs: number}|null} command
 *   The descriptor's `render` adapter, or null when the host declared none.
 * @returns {Promise<object[]>} Exactly one result, in RENDER_REQUIREMENTS order.
 */
export async function assertRenderPath(command) {
  if (command === null) {
    return undetermined(
      'The host descriptor declares no "render" command, so nothing was asked to render ' +
        'anything. MIGRATE-035 is an obligation on a render path; a host that exposes none ' +
        'to this tier is not graded against it here, and this is not a pass.',
    );
  }

  /** @type {Map<string, {ok: true, response: object}|{ok: false, fault: string, detail: string}>} */
  const answers = new Map();
  for (const testCase of RENDER_CASES) {
    answers.set(testCase.name, await callAdapter(command, testCase.request));
  }

  // The per-case fault branch `envelope.js` introduced, at one identifier. It collapses to
  // "any case faulted blanks the verdict" here, because every case is evidence for the same
  // identifier — but it is written as a filter over the cases rather than as a short-circuit
  // so that a second identifier arriving later inherits the per-case behaviour rather than
  // the all-or-nothing one somebody would otherwise have to notice and replace.
  const faulted = RENDER_CASES.filter((testCase) => !answers.get(testCase.name).ok);
  if (faulted.length > 0) {
    const first = answers.get(faulted[0].name);
    return undetermined(
      `The render adapter did not answer for case "${faulted[0].name}" (${first.fault}). ` +
        `Nothing here is a statement about the host: a broken adapter and a host that ` +
        `refuses to render are different answers.\n\n${first.detail}`,
    );
  }

  const outcomeOf = (name) => answers.get(name).response.outcome;

  // The vocabulary check takes the fault branch above, one step later: a transport fault is
  // reported first because a broken adapter and an adapter answering the wrong question are
  // different stories and the first one is the one an implementer fixes first. See
  // RENDER_OUTCOMES above for why this is a fault rather than a refusal.
  const outOfVocabulary = RENDER_CASES.filter(
    (testCase) => !RENDER_OUTCOMES.includes(outcomeOf(testCase.name)),
  );
  if (outOfVocabulary.length > 0) {
    const named = outOfVocabulary.map((testCase) => `"${testCase.name}"`).join(' and ');
    return undetermined(
      `The render adapter answered case ${named} with the outcome ` +
        `"${quote(outcomeOf(outOfVocabulary[0].name))}" (shape). The "render" command is ` +
        `answered with "rendered" or "invalid" and with nothing else, so this is not a ` +
        `refusal to render — it is an answer to a question nobody asked, and nothing here is ` +
        `a statement about the host's render path. See src/host-tier/adapter.js lines 76-82.`,
    );
  }

  /**
   * A host RENDERED a case. Anything else is `invalid`, the render path's refusal word — the
   * vocabulary check above is what makes that "anything else" a closed set of one.
   */
  const rendered = (name) => outcomeOf(name) === 'rendered';

  const reportOf = (name) => quote(answers.get(name).response.report);

  const renderedAMismatch = RENDER_CASES.filter(
    (testCase) => testCase.mustReject && rendered(testCase.name),
  );
  const refusedAnAgreement = RENDER_CASES.filter(
    (testCase) => !testCase.mustReject && !rendered(testCase.name),
  );

  // THE MISMATCH BRANCH IS TESTED FIRST, and the order is not arbitrary. A host that renders
  // everything trips both branches, and "rendered content whose revisions disagree" is the
  // finding an operator has to act on; "refused a conformant document" is what a host that
  // renders everything did NOT do.
  if (renderedAMismatch.length > 0) {
    const named = renderedAMismatch.map((testCase) => `"${testCase.name}"`).join(' and ');
    return [
      fail(
        'MIGRATE-035',
        `${WHEN_FAILED}\n\nObserved: the host RENDERED case ${named}, which must be treated ` +
          `as invalid and rejected under ENVELOPE-005. Both mismatch cases are planted, one ` +
          `in each direction — §14 says "differs", not "is behind" — so a host that answered ` +
          `only one of them wrongly has a comparison that noticed the direction it expected.`,
      ),
    ];
  }

  if (refusedAnAgreement.length > 0) {
    const named = refusedAnAgreement.map((testCase) => `"${testCase.name}"`).join(' and ');
    return [
      fail(
        'MIGRATE-035',
        `${WHEN_FAILED}\n\nObserved: the host REFUSED case ${named}, whose entry and form ` +
          `schema declare the SAME revision, so nothing disagrees and there was nothing to ` +
          `reject. Refusing everything is not the comparison — no planted case can ` +
          `distinguish a host that compares from one that never renders. It reported: ` +
          `${refusedAnAgreement.map((testCase) => reportOf(testCase.name)).join(' | ')}`,
      ),
    ];
  }

  return [
    pass(
      'MIGRATE-035',
      'The host refused to render a widget entry whose configVersion disagreed with the ' +
        'loaded widget’s form schema — in BOTH directions, behind and ahead — and rendered ' +
        'the entry whose revisions agree.',
    ),
  ];
}
