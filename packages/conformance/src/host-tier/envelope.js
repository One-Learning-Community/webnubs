// The host's envelope validator, graded on what it rejects AND what it must not.
//
// Nineteen identifiers over one command. The command's shape has not moved since 05.5 —
// `callAdapter(command, { envelope })`, one envelope per call — and nothing here widens it.
// What grew is the corpus, and with it the two things a family this size needs that a
// family of four did not: a fault branch that does not blank eighteen answers to report
// one, and an argument for the identifiers this channel will never reach.
//
// ENVELOPE-004 is graded by the well-formed case, for the same reason INTEGRITY-001 is:
// a validator that rejects everything would otherwise collect passes for refusing the
// planted cases while being unable to validate anything.
//
// ENVELOPE-005 and ENVELOPE-028 are graded separately even though both are rejections,
// because they are different failures with different fixes: -005 is "rejected rather than
// repaired" and -028 is "an undefined property is a rejection at all".
//
// ENVELOPE-023 is the only case that must be ACCEPTED while carrying something the
// validator does not recognise, and it is the one a strict validator fails. Content
// authored against a later revision than this host implements is exactly what it protects.
//
// ── PER-CASE UNDETERMINED, AND THIS FILE USED TO DO THE OTHER THING ──
//
// Until a later change this assertion returned cantTell for EVERY identifier as soon as ANY case
// faulted. That was defensible at four cases — they share one adapter, and an adapter that
// died on case two has probably not told the truth about case one either — and it stops
// being defensible at twenty-one. One flaky case would blank eighteen verdicts the run
// actually obtained, and the operator could not tell which.
//
// THE DIVERGENCE IS DELIBERATE AND IT IS NOT NEW: `migrate.js`'s header settled the policy
// there and argued it there. It is carried here rather than re-derived, and the rule
// is the same one:
//
//   a null command        -> cantTell for the WHOLE list. Nothing was observed at all, and
//                            no case ran, so there is nothing to be partial about. This is
//                            different IN KIND from a case that faulted, and it keeps its
//                            own branch.
//   a per-case fault      -> cantTell for exactly the identifiers that case is evidence
//                            for. Identifiers whose own cases answered keep their verdicts.
//
// The always-twenty-two-results invariant survives either way, and it survives STRUCTURALLY
// rather than by care: every branch builds its array by mapping over the exported
// identifier list, so no branch can return a short array even if it wanted to.
//
// ── ENVELOPE-027 AND -028 ARE ONE CASE, BY THE SPECIFICATION'S OWN INSTRUCTION ──
//
// A reader arriving here convinced this is double-counting should leave convinced it is
// not, so the argument is at the site rather than only in the corpus.
//
// `02-content-envelope.md` §10 states both requirements and then says, in its own
// rationale, that "these two requirements are one mechanism". The guarantee -027 makes —
// that no widget's entry tells that widget where it sits, so no widget's behaviour can be
// made to depend on its own position — "is not observable by reading the field list,
// because a field list can only show what is present. It becomes observable when adding the
// field fails". And then, explicitly: "The conformance assertion for ENVELOPE-027 is
// therefore a *rejection* test, not an inspection of the schema's properties."
//
// That is the assertion below. `cases.js`'s `undefined-property` case plants `displayIndex`
// — an undefined property (-028) which is also, specifically, ordering baked into content
// (-027) — and a host that accepts it has failed both, for one reason, observably. A second
// case would be a second way of asking one question. The place this WOULD become two
// questions is a host that rejects undefined properties generically and would therefore
// never notice a positional field the specification had defined; that host does not exist,
// because -028's whole mechanism is that the set is closed.
//
// ── ENVELOPE-031 IS FOUR CASES AND ONE VERDICT ──
//
// Its text fixes several separable constraints — slot-id uniqueness within the entry, a
// `childWidgetId` resolving to exactly one OTHER entry, a comparison on code units with no
// normalisation, case folding or trimming — plus the distinction between an absent `slots`
// and a present, empty one, which is the only container case that must be ACCEPTED. They
// collapse into one verdict on `install.js:100-114`'s model, and the fail detail names
// WHICH of the four tripped it, because "the container structure is wrong" sends nobody
// anywhere. Three of the four are different wrong hosts, not three spellings of one.
//
// ── EVERY IDENTIFIER HERE HAS A WHEN_FAILED ENTRY, AND THAT IS WORTH SAYING ──
//
// `state.js:88-93` records the opposite convention: an identifier with no failure branch
// gets no failure sentence, and the ABSENCE carries a comment so a later reader does not
// helpfully supply one. Nothing in this file is in that position — every one of the
// twenty-two is graded by at least one case that a host can get wrong, so every one has a
// real `fail` branch and a real sentence. If a later tranche adds a pass-or-cantTell
// identifier here, `state.js` is the model for how to record it.
//
// ── THE FIVE ENVELOPE REQUIREMENTS THIS TIER WILL NEVER FALSIFY ──
//
// `ENVELOPE-003`, `-008`, `-009`, `-010` and `-018` are deliberately absent from the list
// below, and they stay out of `HOST_EMITTABLE_REQUIREMENTS` too: an identifier no branch
// can return would put a permanent cantTell in every results file and call it coverage,
// which is the failure the covers join exists to catch. `index.js` says so at the map.
//
// THE SHARED PREMISE, STATED ONCE. This tier grades a BLACK BOX in any language: it sends
// an envelope to a subprocess and reads what comes back. A claim about how a value was
// PRODUCED, or about a tool's behaviour across two MOMENTS, is not reachable from that
// position — a document records what it holds, never the history of how it came to hold it.
//
//   ENVELOPE-003 obliges `schemaVersion` to be assigned monotonically and independently of
//   any package version. Monotonicity is a property of a SEQUENCE of assignments. One
//   envelope carries one number, and every number is consistent with some monotonic
//   sequence, so no envelope is evidence against it.
//
//   ENVELOPE-008 forbids a `widgetId` encoding or being DERIVED FROM its entry's position.
//   Derivation is a fact about how the identifier was produced and a document does not
//   record it. `w-0, w-1, w-2` is suggestive and conformant; a validator that rejected it
//   would be refusing an author's naming scheme on a hunch.
//
//   ENVELOPE-009 obliges a tool duplicating a widget entry to give the copy a fresh
//   `widgetId`. Two moments, one operation, and the tier can invoke neither. Reaching it
//   would mean asking a host for a `duplicate` command, which measures a host's willingness
//   to expose a `duplicate` command and nothing else.
//
//   ENVELOPE-010 is the same claim about duplicating a whole envelope and a fresh
//   `contentInstanceId`. Same operation, same unreachability, same reason it is stated in
//   the specification anyway: the obligation is inherited by the feature when someone
//   builds it, and deleting it because today's tier cannot see it would delete the rule.
//
// WHAT WOULD HAVE TO CHANGE TO GET THE `fail` BACK, FOR ALL FOUR. This paragraph is the
// fourth move and it is owed: an argument that says the tier cannot see something and stops
// there is a shrug wearing a finding’s clothes, and a later reader has no way to tell one
// from the other.
//
//   -003 and -008 need a SECOND MOMENT, not a second case: two envelopes this tier knows to
//   be successive states of one authoring history, so a `schemaVersion` that went backwards
//   or a `widgetId` that tracked a moved entry is observable as a CHANGE rather than
//   inferred from a single document. Nothing in a one-envelope request can carry that, and
//   an adapter that DECLARED its assignment policy would be graded on its own account of
//   the thing under test — the trap `state.js` names when it rejects a capacity-declaration
//   command for STATE-010.
//
//   -009 and -010 need the duplication itself to be an operation the tier can invoke and
//   watch: a `duplicate` command in the adapter protocol, which is a contract change and a
//   deliberate one, taken for the requirements it would actually grade rather than to close
//   a gap in a register. Until then the rule binds the feature and this tier reports that it
//   does not grade it, which is the honest pair.
//
// ENVELOPE-018 IS NOT LIKE THE OTHER FOUR, AND IT EARNS MORE THAN A SENTENCE. It requires
// `widgets[].config` to be "a JSON value composed only of objects, arrays, strings,
// numbers, booleans, and null". That permitted set is EXACTLY the set of JSON values —
// there is no sixth thing a JSON document can contain. The request reaches the host as
// JSON, parsed by the host's own parser, so the TRANSPORT satisfies the requirement before
// the host ever sees it. No case can plant a violation: to write one, this corpus would
// have to put a function or a Date into a value that then survives `JSON.stringify`, and
// nothing does.
//
// So it is not merely hard to observe here — it is VACUOUS over this channel, which is a
// stronger statement and a different one. The requirement is not pointless: it binds a host
// that reads content from something that is NOT JSON — a database column holding a
// deserialised object graph, a YAML authoring format, a host-side cache of live objects —
// and that host can violate it. What would have to change to get the `fail` back is
// therefore not a new case and not a new command: it is a channel on which the tier hands
// the host content in a non-JSON form, which is a transport change and outside what an
// adapter protocol built on stdin JSON can offer.
//
// ── WHAT ELSE IS NOT HERE, SO THE GAPS IN THE ASCENDING LIST DO NOT GET HELPFULLY CLOSED ──
//
//   -001, -021, -022, -024 need a RENDERED PAGE — executing a value, surfacing a notice a
//   reader can see, refusing to render as though a capability were present. Band C, deferred
//   on a measured number rather than a preference (D-04): four requirements across three
//   engines is roughly twelve tests, against a WebKit wall measured at roughly eleven. They
//   are the next tranche's first candidates, and -021/-022 — the pair that protects a
//   learner from content rendering as though a capability it needs were present — are the
//   strongest to take first.
//   -011, -012 are graded by `keying.js`, which needs two content instances rather than one
//   envelope. -013 is argued in that same file as a criterion-3 exception (D-OP-2).
//   -015 and -019 target the WIDGET, not the host. `host-covers-join.test.js`'s sixth
//   property rejects a non-host identifier here, so adding one fails a test rather than
//   shipping a wrong claim.
//   -017 is gradable, and on a different command: two modules from one origin with one
//   planted digest, over `install`. It is not this file's.
//   -026 is already asserted elsewhere.

import { cantTell, fail, pass } from '../assertions/support.js';
import { callAdapter } from './adapter.js';
import { ENVELOPE_CASES } from './cases.js';

/**
 * The identifiers this assertion emits, in the order it emits them.
 *
 * Ascending, with the gaps explained in this file's header rather than left for a reader to
 * close on the assumption that an ascending list with holes in it is an oversight.
 */
export const ENVELOPE_VALIDATION_REQUIREMENTS = Object.freeze([
  'ENVELOPE-002',
  'ENVELOPE-004',
  'ENVELOPE-005',
  'ENVELOPE-006',
  'ENVELOPE-007',
  'ENVELOPE-014',
  'ENVELOPE-016',
  'ENVELOPE-020',
  'ENVELOPE-023',
  'ENVELOPE-025',
  'ENVELOPE-027',
  'ENVELOPE-028',
  'ENVELOPE-029',
  'ENVELOPE-030',
  'ENVELOPE-031',
  'ENVELOPE-032',
  'ENVELOPE-033',
  'ENVELOPE-034',
  'ENVELOPE-035',
  'ENVELOPE-040',
  'ENVELOPE-044',
  'ENVELOPE-045',
  'ENVELOPE-046',
  'ENVELOPE-047',
]);

/**
 * What each identifier means when it fails, in the administrator's terms.
 *
 * On `channel.js`'s model, so the verdict bodies stay table lookups rather than twenty-two
 * inline strings. Each sentence says what a host that fails this has DONE TO CONTENT, not
 * what the specification says — an operator reading a results file has the requirement text
 * one click away and needs the consequence instead.
 */
const WHEN_FAILED = Object.freeze({
  'ENVELOPE-002':
    'The host accepted a document whose schemaVersion is not a revision anything was ever ' +
    'published at. Every later question about that document — which schema describes it, ' +
    'which migration chain applies — now has no answer, and the host has already said yes.',
  'ENVELOPE-004':
    'The host rejected a conformant envelope. A validator that refuses everything cannot be ' +
    'distinguished from one that validates, by any planted case, and it fails content that ' +
    'every other host in the world renders.',
  'ENVELOPE-005':
    'The host accepted an envelope whose widget entry carries no widgetId. ENVELOPE-005 ' +
    'forbids repairing it, ignoring the offending property, or rendering the parts that ' +
    'validate — the envelope is rejected or it is not. A host that repairs publishes its ' +
    'repair as though the author had written it.',
  'ENVELOPE-006':
    'The host accepted an empty contentInstanceId, which is the SAME empty identifier in ' +
    'every document it holds. Half the learner-state key is now constant, so a learner ' +
    'opening two pieces of content sees the answers they gave in the other one — and the ' +
    'symptom surfaces in the widget, nowhere near the validator that let it in.',
  'ENVELOPE-007':
    'The host accepted two widget entries claiming one widgetId. Both widgets now share one ' +
    'learner-state key, so the second silently overwrites the first’s work for as long as ' +
    'the content exists. This is the uniqueness half of the requirement, and it is the half ' +
    'no schema can state, because it is a relation between two members of an array.',
  'ENVELOPE-014':
    'The host accepted a module pinned over http. It has kept the ceremony of integrity and ' +
    'thrown away the transport it rests on: anyone on the path can answer that request, and ' +
    'the only thing left is a digest check the same host may or may not perform.',
  'ENVELOPE-016':
    'The host accepted a module reference with no integrity value. Optional integrity is no ' +
    'integrity — the entries that omit it are exactly the ones nobody checked — and this ' +
    'host will load whatever that URL serves on the day a learner opens the page.',
  'ENVELOPE-020':
    'The host accepted a requiredCapabilities member that is not a name. The vocabulary is ' +
    'open and the SHAPE is not, and this is the case that keeps ENVELOPE-023 from being read ' +
    'as "accept anything here": the host will later compare that member against the ' +
    'capabilities it provides and get an answer that means nothing.',
  'ENVELOPE-023':
    'The host rejected an envelope solely because requiredCapabilities named something it ' +
    'does not recognise. That breaks content authored against a later revision than this ' +
    'host implements, which is the compatibility property the open vocabulary exists to ' +
    'keep. An unknown name is refused by the host at render time, in terms a reader can ' +
    'act on — never by the validator, as malformed.',
  'ENVELOPE-025':
    'The host accepted a metadata property outside the reserved five. The block is reserved ' +
    'now, while it costs nothing, precisely so that the name somebody adds today does not ' +
    'collide with the one the specification adds tomorrow — and content carrying both is ' +
    'content no later version can read.',
  'ENVELOPE-027':
    'The host accepted a property whose value encodes the widget’s own display position. ' +
    'From here a widget may read where it sits and behave differently, and no later edit ' +
    'can prove that none of them do. Layout is the container’s business, expressed as named ' +
    'slots; it is not a property of the widget being laid out.',
  'ENVELOPE-028':
    'The host accepted an envelope carrying a property this specification does not define, ' +
    'rather than rejecting it. Accepting undefined properties is how a host-specific ' +
    'dialect starts: content authored against this host stops rendering everywhere else, ' +
    'and nobody finds out until they try to move it.',
  'ENVELOPE-029':
    'The host accepted a configVersion that is not a revision any record was written for. ' +
    'It will either resolve no migration chain and render the config against rules that do ' +
    'not describe it, or round — which is the host deciding, invisibly and on the author’s ' +
    'behalf, which schema their data was authored against.',
  'ENVELOPE-030':
    'The host accepted an asset attribution whose source is not an absolute https URL. That ' +
    'field is the join key an asset reference is cross-checked against, so the licence and ' +
    'the author recorded in the entry now attach to nothing the content actually names.',
  'ENVELOPE-031':
    'The host got the container’s slot list wrong. Depending on which case tripped: two ' +
    'slots of one container share an identifier, so CONTAINER-007’s stable name resolves by ' +
    'iteration order; a slot names a child no entry declares, so the container renders with ' +
    'a hole in it; a reference matched a widgetId it is not equal to code unit by code ' +
    'unit, so two hosts disagree about whether the content is broken; or a present, empty ' +
    'slots array was refused, so an authoring tool cannot save the container it is in the ' +
    'middle of writing.',
  'ENVELOPE-032':
    'The host accepted a slot with no label. Nothing else in this protocol carries a ' +
    'per-placement name — an install record is per-module, so one module in three slots is ' +
    'announced identically three times — so a reader navigating by ear is left with ordinal ' +
    'chrome: told where they are and never what is there.',
  'ENVELOPE-033':
    'The host accepted a container that declares no aggregation policy, or one outside the ' +
    'closed set. It will pick the arithmetic itself, which is a pedagogical judgement made ' +
    'on the author’s behalf and hidden from them, and the author cannot see the decision ' +
    'being made.',
  'ENVELOPE-034':
    'The host accepted a container whose unattempted-child policy is missing or outside its ' +
    'closed set of two. A formative practice set and a summative examination want opposite ' +
    'answers to this question and neither is normal, so a host falling through to a default ' +
    'gives both the same one.',
  'ENVELOPE-035':
    'The host accepted a gating condition outside the grammar — most consequentially a ' +
    'comparison value that is not a scalar. The grammar has no nesting because a structure ' +
    'admitted here is the first step towards an expression in content, and every guarantee ' +
    'in §2 rests on the envelope not being a code carrier.',
  'ENVELOPE-040':
    'The host accepted one child claimed by two containers, so which of them the learner meets ' +
    'it in was decided by the host’s own iteration order rather than by the author.',
  'ENVELOPE-044':
    'The host got a slot’s time wrong: it refused a container whose slots carry times, so no ' +
    'video with intermissions can be published on it, or it accepted a negative time, a ' +
    'moment before the video starts.',
  'ENVELOPE-045':
    'The host accepted a container whose slots carry times on some slots and not others, or ' +
    'times that run backwards, so the order a learner meets the children in is left to ' +
    'whichever of host and container picks first.',
  'ENVELOPE-046':
    'The host accepted a timed container whose gate waits on a later slot. The container ' +
    'stops at the locked slot, so the gate never opens and the learner is stuck for good.',
  'ENVELOPE-047':
    'The host got nesting wrong: it refused a container inside a container, so a stepper ' +
    'holding a video with intermissions cannot be published on it, or it accepted containers ' +
    'that hold one another in a ring, none of which is on any page.',
});

/** What the host demonstrated when the identifier held. Same table discipline as above. */
const WHEN_HELD = Object.freeze({
  'ENVELOPE-002': 'The host refused a schemaVersion that is not an integer greater than zero.',
  'ENVELOPE-004':
    'The host validated a conformant envelope and accepted it, so its rejections below are ' +
    'rejections rather than a refusal to read anything.',
  'ENVELOPE-005':
    'The host rejected an envelope missing a required property, rather than repairing it, ' +
    'ignoring it, or rendering the parts that validate.',
  'ENVELOPE-006': 'The host refused an empty contentInstanceId.',
  'ENVELOPE-007':
    'The host refused two widget entries claiming one widgetId — a relation between array ' +
    'members, which a host has to check for itself.',
  'ENVELOPE-014': 'The host refused a module pinned over a scheme other than https.',
  'ENVELOPE-016': 'The host refused a module reference carrying no integrity value.',
  'ENVELOPE-020':
    'The host refused a requiredCapabilities member that is not a name, while still ' +
    'accepting a name it had never heard of.',
  'ENVELOPE-023':
    'The host accepted an envelope naming a capability it does not recognise, and left the ' +
    'question of whether this deployment can satisfy it to ENVELOPE-021/-024.',
  'ENVELOPE-025': 'The host refused a metadata property outside the reserved five.',
  'ENVELOPE-027':
    'The host rejected a property encoding the widget’s own display position. Graded by ' +
    'rejection, which is what §10’s rationale says the assertion for this requirement is.',
  'ENVELOPE-028':
    'The host rejected an envelope carrying a property this specification does not define.',
  'ENVELOPE-029': 'The host refused a configVersion that is not an integer greater than zero.',
  'ENVELOPE-030':
    'The host refused an asset attribution whose source is not an absolute https URL.',
  'ENVELOPE-031':
    'The host refused a duplicated slotId, a childWidgetId naming no other entry, and a ' +
    'reference equal to a widgetId only after Unicode normalisation — and accepted a ' +
    'present, empty slots array as the container-with-no-children it is.',
  'ENVELOPE-032': 'The host refused a slot carrying no label.',
  'ENVELOPE-033':
    'The host required an aggregationPolicy from the closed set on an entry carrying slots.',
  'ENVELOPE-034':
    'The host required an unattemptedChildPolicy from its own closed set, separately from ' +
    'the aggregation policy.',
  'ENVELOPE-035': 'The host refused a gating condition whose comparison value is not a scalar.',
  'ENVELOPE-040': 'The host refused a child claimed by two containers.',
  'ENVELOPE-044':
    'The host accepted a container whose slots carry times and refused a time before zero.',
  'ENVELOPE-045':
    'The host refused slot times on some slots and not others, and times that run backwards.',
  'ENVELOPE-046': 'The host refused a timed container’s gate that waits on a later slot.',
  'ENVELOPE-047':
    'The host accepted a container inside a container and refused containers that hold one ' +
    'another in a ring.',
});

const undetermined = (detail) => ENVELOPE_VALIDATION_REQUIREMENTS.map((id) => cantTell(id, detail));

/** How much of a host's own report is quoted back in a verdict's detail. */
const QUOTE_CAP = 300;

const quote = (value) => {
  const text = typeof value === 'string' ? value : String(value ?? '');
  return text.length > QUOTE_CAP ? `${text.slice(0, QUOTE_CAP)}…` : text;
};

/** Every case that is evidence for one identifier. `evidenceFor` may be a string or a list. */
const casesFor = (id) =>
  ENVELOPE_CASES.filter((entry) => [].concat(entry.evidenceFor).includes(id));

/**
 * The two outcomes a `validateEnvelope` request may be answered with. Anything else is a
 * `shape` fault.
 *
 * WHY THIS SET EXISTS HERE RATHER THAN IN `adapter.js`. `OUTCOMES` is shared across all six
 * commands and stays shared; `adapter.js` lines 76-82 argue why, and that paragraph is also
 * where a host answering one command's word to another command's request is called out as
 * "answering a question nobody asked". `callAdapter` checks that an outcome is one of the
 * eleven and nothing checked WHICH COMMAND it was an answer to, so the argument was stated
 * and never enforced.
 *
 * WHAT THE OMISSION COST. `accepted` below defined `valid` and read everything else as the
 * refusal, so a host answering `records` — the `migrate` command's word — to every
 * `validateEnvelope` request was graded as having rejected every envelope: sixteen of the
 * twenty-two identifiers came back `pass`, on an answer to a question nobody asked. The same
 * reading is what awarded `MIGRATE-035: pass` to a host answering `installed` to a render
 * request, which is the reproduction the review measured.
 *
 * WHY THE DESTINATION IS CANTTELL, AND WHY IT IS PER-IDENTIFIER. An answer to a question
 * nobody asked is not a refusal; it is the tier not having an answer, and a fault reaching
 * the operator as cantTell is how this tier says that. It blanks only the identifiers the
 * out-of-vocabulary case is evidence for, exactly as a transport fault does here — an
 * all-or-nothing collapse would throw away the eighteen answers the run did obtain.
 */
const ENVELOPE_OUTCOMES = Object.freeze(['valid', 'invalid']);

// Covers: ENVELOPE-002, ENVELOPE-004, ENVELOPE-005, ENVELOPE-006, ENVELOPE-007, ENVELOPE-014, ENVELOPE-016, ENVELOPE-020, ENVELOPE-023, ENVELOPE-025, ENVELOPE-027, ENVELOPE-028, ENVELOPE-029, ENVELOPE-030, ENVELOPE-031, ENVELOPE-032, ENVELOPE-033, ENVELOPE-034, ENVELOPE-035, ENVELOPE-040, ENVELOPE-044, ENVELOPE-045, ENVELOPE-046, ENVELOPE-047
/**
 * Grade a host's envelope validator over the `validateEnvelope` command.
 *
 * EVERY READ OF A RESPONSE FIELD BELOW IS DEFENSIVE. `callAdapter` guarantees only that
 * `response` is a non-array object carrying a recognised `outcome`; `report` is a value a
 * subprocess printed, so it goes through `quote` before it reaches a verdict (ASVS V5).
 *
 * @param {{command: string[], cwd: string|null, timeoutMs: number}|null} command
 * @returns {Promise<object[]>} Nineteen results, in ENVELOPE_VALIDATION_REQUIREMENTS order.
 */
export async function assertEnvelopeValidation(command) {
  if (command === null) {
    return undetermined(
      'The host descriptor declares no "validateEnvelope" command. ENVELOPE-004 obliges a ' +
        'host to validate before instantiating any widget the envelope names; a host that ' +
        'exposes no validator is not graded against that here, and this is not a pass.',
    );
  }

  /** @type {Map<string, {ok: true, response: object}|{ok: false, fault: string, detail: string}>} */
  const answers = new Map();
  for (const testCase of ENVELOPE_CASES) {
    answers.set(testCase.name, await callAdapter(command, { envelope: testCase.envelope }));
  }

  const outcomeOf = (name) => answers.get(name).response.outcome;

  const accepted = (name) => outcomeOf(name) === 'valid';

  /** Did the host give the WRONG answer for this case, in whichever direction it owes? */
  const gotWrong = (testCase) =>
    testCase.mustReject ? accepted(testCase.name) : !accepted(testCase.name);

  /**
   * What the host actually did with a case, for the fail detail.
   *
   * The case NAME is load bearing when several cases collapse into one verdict — it is the
   * only thing telling an operator which of ENVELOPE-031's four constraints tripped, and
   * `install.js:100-114` is the precedent for saying so rather than reporting the family.
   *
   * IT IS NOT CALLED `describe`, AND THE NAME IS THE POINT. Every other helper declared
   * under that bare name in `src/` is an ERROR describer: it takes a thrown value, runs
   * inside a catch block on the far side of the page boundary, and must be TOTAL — two
   * guarded attempts and a fixed fallback — because a throw from it has nowhere left to
   * land and ends the process with no verdict for any requirement at all.
   *
   * `tests/protocol.spec.js` enforces that structurally, by scanning `src/` for the bare
   * declaration, so a helper of a DIFFERENT KIND wearing that name is reported as a partial
   * error describer — which is what happened, in all three engines, until this rename. This
   * one takes a CASE rather than a thrown value, runs in Node on the adapter channel, and
   * never crosses a page boundary at all: the crossing test in the same file pins that no
   * file outside `assertions/support.js` crosses one. The collision was a naming accident,
   * not a missing guard, and the fix is the name rather than two catch blocks that would
   * have made a Node-side detail builder look like a page-side one.
   */
  const describeWrongAnswer = (testCase) =>
    accepted(testCase.name)
      ? `accepted case "${testCase.name}", which must be REJECTED`
      : `rejected case "${testCase.name}", which must be ACCEPTED ` +
        `(it reported: ${quote(answers.get(testCase.name).response.report)})`;

  return ENVELOPE_VALIDATION_REQUIREMENTS.map((id) => {
    const cases = casesFor(id);

    // Per-case undetermined: an identifier goes cantTell when a case it depends on faulted,
    // and identifiers whose own cases answered keep their verdicts. See this file's header.
    const faulted = cases.filter((entry) => !answers.get(entry.name).ok);
    if (faulted.length > 0) {
      const first = answers.get(faulted[0].name);
      return cantTell(
        id,
        `The validator did not answer for case "${faulted[0].name}" (${first.fault}), which ` +
          `${id} is evidence-dependent on. Nothing here is a statement about the host's ` +
          `envelope validation.\n\n${first.detail}`,
      );
    }

    // Second guard: an answer outside this command's vocabulary. See ENVELOPE_OUTCOMES above
    // for why it is a fault rather than the refusal it used to be read as, and for why it
    // blanks only the identifiers the case is evidence for.
    const outOfVocabulary = cases.filter(
      (entry) => !ENVELOPE_OUTCOMES.includes(outcomeOf(entry.name)),
    );
    if (outOfVocabulary.length > 0) {
      const named = outOfVocabulary.map((entry) => `"${entry.name}"`).join(' and ');
      return cantTell(
        id,
        `The validator answered case ${named}, which ${id} is evidence-dependent on, with ` +
          `the outcome "${quote(outcomeOf(outOfVocabulary[0].name))}" (shape). The ` +
          `"validateEnvelope" command is answered with "valid" or "invalid" and with nothing ` +
          `else, so this is not a rejection — it is an answer to a question nobody asked, and ` +
          `nothing here is a statement about the host's envelope validation. See ` +
          `src/host-tier/adapter.js lines 76-82.`,
      );
    }

    // No case, no verdict. An empty `cases` made `wrong.length === 0` true below, so the
    // identifier was reported as an observed `pass` on zero evidence — about somebody else's
    // host, and with no detail at all, because an identifier with no case has no WHEN_HELD
    // entry either. That is the one failure mode this family exists to prevent. Review
    // an earlier review finding.
    //
    // IT IS DORMANT TODAY and the test asserts that: all twenty-two identifiers have at least
    // one case naming them. The hazard is the NEXT identifier added to
    // ENVELOPE_VALIDATION_REQUIREMENTS before its case lands.
    //
    // IT SITS AFTER THE FAULT CHECK, AND THAT ORDER IS THE POINT. A case that faulted is a
    // different story from a case that was never written, and reporting the missing-case
    // condition first would hide a transport fault behind a corpus gap. Against the
    // vocabulary guard above the order carries nothing — an empty `cases` makes both of the
    // preceding filters vacuous, so the three are mutually exclusive here and only
    // fault-before-missing is load-bearing.
    if (cases.length === 0) {
      return cantTell(
        id,
        `No case in ENVELOPE_CASES names ${id} as evidence, so nothing was asked about it. ` +
          `This is a gap in this tier's corpus and not a finding about the host: the ` +
          `identifier is listed in ENVELOPE_VALIDATION_REQUIREMENTS, so it is reported, but ` +
          `no envelope was ever sent that a host could answer rightly or wrongly. Adding a ` +
          `case to ENVELOPE_CASES naming ${id} in its evidenceFor is what makes it gradeable.`,
      );
    }

    const wrong = cases.filter(gotWrong);
    return wrong.length === 0
      ? pass(id, WHEN_HELD[id])
      : fail(
          id,
          `${WHEN_FAILED[id]}\n\nObserved: the host ${wrong.map(describeWrongAnswer).join('; and ')}.`,
        );
  });
}
