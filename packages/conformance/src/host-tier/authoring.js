// The host's authoring path: what it RESOLVED, and what it then DID.
//
// Thirteen identifiers over one command with three asks (D-03), on `envelope.js`'s four-part
// template and `keying.js`'s discriminated-request shape — `callAdapter(command, request)`
// with an `ask` member deciding which question is being answered, the same arrangement
// `assertOperatorRecord` makes with `{ want: [...] }` at `keying.js:148`.
//
// ── THE COUNT IS TWELVE, AND RESEARCH SAYS THIRTEEN ──
//
// Settled here rather than left for a later reader to re-open. The design research's
// `authoring` section labels this group THIRTEEN and then enumerates it: five for `open`,
// six for `needsAttention`, one for `publish`. Five plus six plus one is twelve. The label
// is an arithmetic slip and the enumeration is right — every one of the twelve below has a
// requirement identifier, a case, and a verdict, and there is no thirteenth identifier for a
// thirteenth to be. The ceiling moved by twelve for the same reason.
//
// A thirteenth did arrive later, and it is not the one research miscounted. FORM-055 makes
// accepting content the point where settings validity is decided, and the `publish` ask is
// where this tier watches a host accept content, so it is graded here: a second publish
// case with every field present and one value the schema refuses, sharing
// `publishes-when-clean` with MIGRATE-044 as its positive control.
//
// ── SEVEN OF THESE ARE CLAIMS NO AMOUNT OF RUNNER TESTING REACHES ──
//
// `migrate.js` next door grades a runner handed a window. This file grades the path that
// WORKS THE WINDOW OUT, and the difference is the whole reason band B is a separate command
// rather than more fields on `migrate`.
//
// MIGRATE-013 makes the declared revision the widget ENTRY's `configVersion`; MIGRATE-014
// makes the target the form SCHEMA's. Two numbers, two documents, two parties. A request
// carrying either would be the tier supplying the thing under test and grading an echo, so
// no request in this corpus carries either, and the comparison below reads what the host
// RESOLVED against what the documents SAID.
//
// AND THE REVISIONS ARE COMPARED AS RECEIVED. `answer.declaredVersion !== fromTheEntry` is a
// strict comparison on the value the subprocess printed, with no `Number()` around it. A
// host that returns the string `"3"` for an entry whose `configVersion` is the number `3`
// has not read the entry's value; it has read the entry's value and then done something to
// it, and the something is the defect. Coercing here would repair exactly the fault
// MIGRATE-013 is looking for, on the tier's side, silently.
//
// ── MIGRATE-046 IS GRADED WEAKER THAN IT IS WRITTEN, AND THAT IS SAID HERE RATHER THAN HIDDEN ──
//
// Held to `state.js`'s four moves, because a `pass` that quietly means something weaker than
// the requirement is the defect criterion 3 exists to prevent, and a reader who noticed the
// gap should find the argument rather than construct it.
//
// THE PREMISE. MIGRATE-046 obliges a host to make the applied chain available TO THE PERSON
// EDITING THE CONTENT, including each applied step's `changelog` and its `lossy` flag. The
// audience is named in the requirement. It is not "to a caller" and not "in the response".
//
// WHAT THIS TIER CAN OBSERVE. That the fact was available: the `open` answer carried one
// entry per applied step, each naming its step, its changelog and its lossy flag. That is a
// real observation and it is falsifiable — a host that returns the migrated config and an
// empty `warnings` array fails it, and so does one that drops `lossy`. The verdict below is
// not decorative.
//
// WHAT IT CANNOT OBSERVE. Whether any of it reached a human. A host can satisfy every check
// in this file and render an authoring screen that never shows the notice, or shows it
// collapsed behind a control nobody opens, or shows the changelog and swallows the `lossy`
// flag that is the only reason the changelog matters. The requirement's own rationale is
// about a support conversation — "declared revision 3, applied 4 through 7, step 5 failed"
// — and a conversation happens in front of a person.
//
// SO THE WEAKENING IS REAL AND IT IS NAMED: this tier grades the AVAILABILITY OF THE FACT,
// not its LEGIBILITY TO A HUMAN.
//
// THE ALTERNATIVE CONSIDERED AND REJECTED. A probe that opens a host's rendered authoring
// screen and looks for the notice. Rejected on two independent grounds, either of which
// would be enough. It is a browser case, and criterion 4 rules those out against a WebKit
// wall measured at roughly eleven more tests of any shape. And it would not grade what it
// claims to: the only authoring UI this repository can point a probe at is its own studio,
// so the assertion would measure THIS project's rendering of the notice and report the
// number as a statement about somebody else's host.
//
// WHAT WOULD HAVE TO CHANGE TO GET THE STRONGER CLAIM BACK. Not a case and not a command: a
// channel on which a host exhibits what a PERSON saw. The nearest honest shape is a
// screenshot or an accessibility-tree dump of the host's own authoring view, submitted by
// the host and graded against the chain the same run resolved — which is a new transport, a
// new artifact class, and a judgement about presentation that this tier has never made about
// anything. That is a decision, not an increment.
//
// ── THE `needsAttention` ASK GRADES A DERIVATION, AND THE SEAM IS NAMED ──
//
// The second thing this file owes a reader, and it cuts the other way from the paragraph
// above: here the tier is doing MORE of the work than the requirement asks the host to do.
//
// On the `needsAttention` ask the tier supplies BOTH inputs — the config and the form schema
// — and reads the set that comes back. A host that answers correctly has demonstrated its
// DERIVATION: that it tests absence by own-key presence rather than by falsiness
// (MIGRATE-041, -042), that it descends into groups and into repeatable-group items
// (MIGRATE-043), and that it applies all three of MIGRATE-040's conditions and no fourth.
//
// IT HAS NOT DEMONSTRATED THAT ITS OWN AUTHORING PATH CALLS THAT DERIVATION WITH THOSE TWO
// DOCUMENTS. MIGRATE-038 is a claim about which config and which schema — the POST-migration
// config and the TARGET revision's schema — and a host whose editor derives from the stored
// config, or against the schema the content was authored against, answers this ask perfectly
// and is wrong everywhere it matters. The seam is between the derivation and its caller, and
// handing over both inputs is standing on the derivation's side of it.
//
// WHAT NARROWS IT, AND IT IS NARROWED RATHER THAN CLOSED: the `open` ask. `opens-despite-a-hole`
// runs a chain and returns the needs-attention set in ONE operation, so the two documents the
// derivation saw there are the two the host resolved for itself — the tier supplied neither
// the post-migration config nor the revision it is at. That case is what makes MIGRATE-045's
// verdict evidence about a path rather than about a function, and it is why the `open` answer
// is required to carry both a config AND a non-empty set: a host that opened by reporting no
// holes at all would otherwise look like a host that opened correctly.
//
// ── PER-CASE UNDETERMINED, CARRIED FROM `migrate.js` ──
//
// The policy was settled in `migrate.js` and argued there; `envelope.js` implements it and this
// file copies that implementation rather than a description of it.
//
//   a null command   -> cantTell for the WHOLE list. No case ran, so there is nothing to be
//                       partial about, and it is different IN KIND from a case that faulted.
//   a per-case fault -> cantTell for exactly the identifiers that case is evidence for.
//                       Identifiers whose own cases answered keep their verdicts.
//
// The always-twelve-results invariant survives structurally rather than by care: every
// branch builds its array by mapping over the exported identifier list.
//
// ── EVERY READ OF A RESPONSE FIELD IS DEFENSIVE ──
//
// `callAdapter` guarantees one thing: that `response` is a non-array object carrying a
// recognised `outcome`. Everything else is a value a subprocess printed. `needsAttention`,
// `fields` and `warnings` go through `Array.isArray(x) ? x : []` before any member access,
// and a pointer is read as `String(entry?.pointer ?? '')` (ASVS V5).
//
// ── WHAT IS NOT HERE ──
//
// MIGRATE-011 and -034 are the RENDER path and get their own `render` command (D-02). They
// are not this file's, and an ascending list with a gap where they would sit is not an
// oversight.

import { cantTell, fail, pass } from '../assertions/support.js';
import { callAdapter } from './adapter.js';
import { AUTHORING_CASES } from './cases.js';
import { sameValue as same } from './compare.js';

/**
 * The identifiers this assertion emits, in the order it emits them.
 *
 * TWELVE. Ascending, contiguous through §15, §16 and §17 apart from the two §14 members at
 * the head. See this file's header for why it is not the thirteen RESEARCH's label says.
 */
export const AUTHORING_REQUIREMENTS = Object.freeze([
  'FORM-055',
  'MIGRATE-013',
  'MIGRATE-014',
  'MIGRATE-033',
  'MIGRATE-038',
  'MIGRATE-039',
  'MIGRATE-040',
  'MIGRATE-041',
  'MIGRATE-042',
  'MIGRATE-043',
  'MIGRATE-044',
  'MIGRATE-045',
  'MIGRATE-046',
]);

/**
 * The four outcomes an `authoring` request may be answered with. Anything else is a `shape`
 * fault.
 *
 * WHY THIS SET EXISTS HERE RATHER THAN IN `adapter.js`. `OUTCOMES` is shared across all six
 * commands and stays shared; `adapter.js` lines 76-82 make that argument, and the same
 * paragraph is where a host answering one command's word to another command's request is
 * called out as "answering a question nobody asked". `callAdapter` checks that an outcome is
 * one of the eleven and nothing checked WHICH COMMAND it was an answer to, so the argument
 * was stated there and enforced nowhere here.
 *
 * WHAT THE OMISSION COST, MEASURED. Against a subprocess answering `{"outcome":"installed"}`
 * — the `install` command's word — to every authoring request, this assertion returned
 * `{ fail: 12 }`: twelve verdicts about an authoring path the tier never observed, for one
 * dispatch bug. `migrate.js` returned twelve more against the same subject. An operator
 * chases twenty-four requirement defects instead of the one wire they crossed.
 *
 * WHY THE DESTINATION IS CANTTELL. An answer to a question nobody asked is not a wrong
 * answer and it is not a refusal either — it is the tier not having an answer, and a fault
 * reaching the operator as cantTell is how this tier says exactly that.
 *
 * WHY IT IS PER IDENTIFIER RATHER THAN A WHOLE-FAMILY COLLAPSE. `envelope.js` gives the
 * reason and it holds here: this file grades per identifier from a `casesFor(id)` list, so
 * blanking only the identifiers the foreign case is evidence for keeps whatever answers the
 * run did obtain. An all-or-nothing collapse throws them away.
 *
 * THIS IS NOT THE PER-ASK OUTCOME CHECK, AND NEITHER REPLACES THE OTHER. Do not delete
 * either as a duplicate of the other. The graders below ask whether the RIGHT WORD WAS GIVEN
 * FOR THAT ASK — `refused` where a hole must gate a publish, `opened` where content must
 * open despite one — and a wrong answer there is a `fail`, because it is this host's
 * authoring path answering wrongly. This set asks something prior: whether the answer
 * belongs to the `authoring` command at all. A word outside it is not a wrong authoring
 * answer; it is not an authoring answer.
 *
 * FOUR MEMBERS, TAKEN FROM THE SUBJECTS RATHER THAN FROM MEMORY.
 * `apps/studio-harness/bin/cli.js` and `fixtures/wrong-host/authoring-adapter.js` between
 * them print exactly these four and nothing else: `opened` for a document opened,
 * `needsAttention` for the derived set, `published` for a completed publish and `refused`
 * for a gated one.
 */
const AUTHORING_OUTCOMES = Object.freeze(['opened', 'needsAttention', 'published', 'refused']);

/**
 * What each identifier means when it fails, in the administrator's terms.
 *
 * On `channel.js`'s model, so the verdict bodies stay table lookups rather than twelve
 * inline strings. Each sentence says what a host that fails this has DONE TO CONTENT, or to
 * the person holding it — an operator reading a results file has the requirement text one
 * click away and needs the consequence instead.
 */
const WHEN_FAILED = Object.freeze({
  'FORM-055':
    'The host published settings its own form schema refuses, or refused content that was ' +
    'valid, or wrote content while refusing it. Accepting content is the one point where ' +
    'settings validity is decided: widgets do not check it again, so a value the schema ' +
    'refuses reaches a learner as whatever the widget makes of it.',
  'MIGRATE-013':
    'The host resolved a declared revision that is not the one the widget entry states. ' +
    'Every migration decision downstream is now taken from the wrong end of the chain: ' +
    'records that already ran are run again against a document that has had them, or ' +
    'records that never ran are skipped, and in both cases the author sees a document that ' +
    'opened.',
  'MIGRATE-014':
    'The host resolved a target revision that is not the one the loaded widget’s form ' +
    'schema declares. The chain converges somewhere the schema does not describe, so the ' +
    'editor renders fields against rules written for a different revision — and the ' +
    'needs-attention set derived from that schema is an answer to a question nobody asked.',
  'MIGRATE-033':
    'The host opened content for authoring without running the migration chain. The author ' +
    'is now editing a document at an older revision through a form built for a newer one, ' +
    'and whatever they save is written back under a configVersion that describes neither. ' +
    'Nothing announces this: the form rendered, the fields were editable, and the data ' +
    'underneath was never brought forward.',
  'MIGRATE-038':
    'The set of fields needing attention was not derived from the post-migration config and ' +
    'the target revision’s form schema. Those two documents are the only ones that can ' +
    'answer the question; anything else answers a question about some earlier state of the ' +
    'content, and the publish gate is now guarding a document that no longer exists.',
  'MIGRATE-039':
    'The host read the needs-attention set from a declaration carried in the content. A ' +
    'declaration is a fact recorded at one moment and consulted at another, and everything ' +
    'in between makes it wrong: the author fills the field in and publishing stays barred ' +
    'against a complete document, or a later record adds a required field the declaration ' +
    'cannot name because its author had no way to write into content that already existed.',
  'MIGRATE-040':
    'The host applied conditions other than the three MIGRATE-040 names. Adding one produces ' +
    'a publish gate whose behaviour a widget author cannot predict from their own schema — ' +
    'which is the schema quietly ceasing to be the contract — and dropping one either ' +
    'refuses a document the schema itself says what to do about, or lets a hole through.',
  'MIGRATE-041':
    'The host decided a field was absent by looking at its VALUE rather than at whether the ' +
    'key is present on the config object. This is the requirement most likely to be written ' +
    'as a one-character shortcut and least likely to be caught by the tests written beside ' +
    'it, because the two tests agree on every fixture anybody writes by hand.',
  'MIGRATE-042':
    'The host treated `false`, zero or the empty string as a missing value. Each is a ' +
    'legitimate answer a widget author would reasonably want: a boolean deliberately ' +
    'cleared, a number that is genuinely nought, a caption meant to be blank. The author ' +
    'can see on screen that the field is filled in, cannot publish, and has nothing to do ' +
    'about it except type a space.',
  'MIGRATE-043':
    'The derivation did not descend into an object group or into the items of a repeatable ' +
    'group. A required defaultless field inside a group item is where a migration most often ' +
    'leaves a hole, because a record adding a field to a group has to add it to every ' +
    'existing item and cannot invent the values — and the symptom is a nested widget that ' +
    'always publishes clean, which looks exactly like the absence of a problem.',
  'MIGRATE-044':
    'The publish gate is not a gate. Either the host published content while a field needed ' +
    'attention — putting a document with a hole in it in front of a learner whose author may ' +
    'be asleep — or it refused a document that was complete, which is the same gate broken ' +
    'in the direction that stops anything being published at all.',
  'MIGRATE-045':
    'The host gated OPENING on a field needing attention. This turns a hole in a document ' +
    'into a reason nobody can fix it: the refusal names a field, and the only place that ' +
    'field can be filled in is the editor the refusal just closed. The author has done ' +
    'nothing wrong — their content was authored against a schema that did not have the ' +
    'field — and there is no move available to them.',
  'MIGRATE-046':
    'The applied chain was not made available. An author whose document changed under them ' +
    'is owed the account of what changed, and a lossy step that goes unreported is data the ' +
    'author had no opportunity to notice was gone. It is also unreconstructable afterwards: ' +
    'the content that arrived at the old revision no longer exists.',
});

/** What the host demonstrated when the identifier held. Same table discipline as above. */
const WHEN_HELD = Object.freeze({
  'FORM-055':
    'The host refused, writing nothing, a publish whose settings break the form schema ' +
    'with every field present, and published the same document once the value was valid.',
  'MIGRATE-013':
    'The declared revision the host resolved is the one the widget entry states, and the ' +
    'tier never told it what that was.',
  'MIGRATE-014':
    'The target revision the host resolved is the one the loaded form schema declares, and ' +
    'the tier never told it what that was either.',
  'MIGRATE-033':
    'Opening content for authoring ran the chain: the config that came back is the migrated ' +
    'one and the applied steps are reported.',
  'MIGRATE-038':
    'The needs-attention set matches what the post-migration config and the target schema ' +
    'imply, against content whose own declaration says something different.',
  'MIGRATE-039':
    'The host named none of the fields the content’s planted declaration names. It derived ' +
    'rather than read.',
  'MIGRATE-040':
    'Exactly the field that is required AND defaultless AND absent was reported — not the ' +
    'required one with a default, not the optional one, and not the one already filled in.',
  'MIGRATE-041':
    'Absence was decided by own-key presence: falsy values count as present, and a key ' +
    'answered only by the prototype chain counts as absent.',
  'MIGRATE-042': 'None of `false`, zero or the empty string was reported as a missing value.',
  'MIGRATE-043':
    'The derivation descended into an object group and into the items of a repeatable group, ' +
    'and reported the hole in the item that had one.',
  'MIGRATE-044':
    'Publishing was refused while a field needed attention, with nothing written — and the ' +
    'same host published the same document once the field was filled in.',
  'MIGRATE-045':
    'Content with a hole in it OPENED, returning both the migrated config and the set of ' +
    'fields still needing attention.',
  'MIGRATE-046':
    'The applied chain came back with every step named, each carrying its changelog and its ' +
    'lossy flag. Availability of the fact only — see this file’s header for the limit.',
});

const undetermined = (detail) => AUTHORING_REQUIREMENTS.map((id) => cantTell(id, detail));

/** How much of a host's answer is quoted back in a verdict's detail. */
const QUOTE_CAP = 600;

// A DISPLAY TRUNCATOR, AND NOTHING ELSE. It clips at `QUOTE_CAP`, so two values differing
// only past that point render IDENTICALLY — which is why it may never appear on both sides
// of a comparison again. It did, at five sites in this file, and `sameSet` was the one where
// both sides were host-influenced, so the false pass was reachable rather than latent.
// Structural comparison is `same()`; this is for detail text a person reads.
const quote = (value) => {
  let text;
  try {
    text = JSON.stringify(value);
  } catch {
    text = String(value);
  }
  if (text === undefined) text = String(value);
  return text.length > QUOTE_CAP ? `${text.slice(0, QUOTE_CAP)}…` : text;
};

const failing = (id, observed) => fail(id, `${WHEN_FAILED[id]}\n\nObserved: ${observed}`);

const holding = (id, observed) => pass(id, `${WHEN_HELD[id]}\n\nObserved: ${observed}`);

const caseNamed = (name) => AUTHORING_CASES.find((entry) => entry.name === name);

// Covers: FORM-055, MIGRATE-013, MIGRATE-014, MIGRATE-033, MIGRATE-038, MIGRATE-039, MIGRATE-040, MIGRATE-041, MIGRATE-042, MIGRATE-043, MIGRATE-044, MIGRATE-045, MIGRATE-046
/**
 * Grade a host's authoring path over the `authoring` command.
 *
 * @param {{command: string[], cwd: string|null, timeoutMs: number}|null} command
 * @returns {Promise<object[]>} Thirteen results, in AUTHORING_REQUIREMENTS order.
 */
export async function assertAuthoringPath(command) {
  if (command === null) {
    return undetermined(
      'The host descriptor declares no "authoring" command, so the tier asked nothing and ' +
        'observed nothing. MIGRATE-013 and MIGRATE-014 are obligations on an AUTHORING ' +
        'PATH — that the declared revision be read from the widget entry and the target ' +
        'from the form schema — and a host that exposes no authoring path is not graded ' +
        'against them here. Nor are the publish gate, the needs-attention derivation, or ' +
        'the chain report, or the settings check made when content is accepted. THIS IS NOT ' +
        'A PASS. It is thirteen requirements about what a host does when somebody opens ' +
        'content to edit it and publishes it, left unevaluated.',
    );
  }

  /** @type {Map<string, {ok: true, response: object}|{ok: false, fault: string, detail: string}>} */
  const answers = new Map();
  for (const testCase of AUTHORING_CASES) {
    answers.set(testCase.name, await callAdapter(command, testCase.request));
  }

  const casesFor = (id) =>
    AUTHORING_CASES.filter((entry) => [].concat(entry.evidenceFor).includes(id));

  const responseOf = (name) => answers.get(name)?.response;
  const outcomeOf = (name) => responseOf(name)?.outcome;

  /**
   * The pointers a host reported, from whichever member this ask carries them in.
   *
   * `open` and a refused `publish` carry `needsAttention`; the `needsAttention` ask carries
   * `fields`. Both names are read rather than one, because the wire format has two and a
   * helper that knew about one would silently report an empty set for the other — which is
   * a `pass` on MIGRATE-042 handed to a host that reported nothing at all.
   *
   * ONLY `pointer` IS READ. `labelKey`, `field`, `itemPointer` and `itemIndex` are this
   * suite's wire format rather than anything §15 obliges, and grading them would fail a
   * conformant host over a field the specification never named.
   */
  const pointersOf = (name) => {
    const response = responseOf(name);
    const raw = Array.isArray(response?.needsAttention)
      ? response.needsAttention
      : Array.isArray(response?.fields)
        ? response.fields
        : [];
    return raw.map((entry) => String(entry?.pointer ?? ''));
  };

  const sorted = (list) => [...list].sort();
  // Membership rather than order is the obligation for a pointer set, and `sorted()` before
  // a structural (order-significant) array comparison is what states that. Both sides here
  // are host-influenced, which is why this was the reachable half of the truncation defect.
  const sameSet = (a, b) => same(sorted(a), sorted(b));

  /** The warnings as a list of objects; a non-array or non-object members contribute nothing. */
  const warningsOf = (name) => {
    const raw = responseOf(name)?.warnings;
    return Array.isArray(raw)
      ? raw.filter((entry) => entry !== null && typeof entry === 'object' && !Array.isArray(entry))
      : [];
  };

  const appliedPairs = (name) =>
    warningsOf(name)
      .filter((entry) => entry.kind === 'applied')
      .map((entry) => `${quote(entry.fromVersion)}→${quote(entry.toVersion)}`);

  /**
   * An `open` case that did not come back `opened` cannot be read for anything else.
   *
   * Written once because three identifiers need it and each would otherwise carry its own
   * copy of the check — three copies of one rule is how one of them ends up reading a
   * `refused` response for a config that is not there.
   */
  const notOpened = (name) =>
    outcomeOf(name) === 'opened'
      ? null
      : `case "${name}" came back "${outcomeOf(name)}" rather than "opened": ` +
        `${quote(responseOf(name))}`;

  /** One grader per identifier. Keyed rather than sequenced, so order lives in one place. */
  const GRADE = {
    'FORM-055': () => {
      // THE REFUSAL AND ITS POSITIVE CONTROL, ONE VERDICT, for MIGRATE-044's reason: a host
      // that refuses every publish satisfies the planted case and checks nothing.
      const wrong = [];
      if (outcomeOf('refuses-invalid-settings') !== 'refused') {
        wrong.push(
          `every field was present and one value was outside the form schema's enum, and ` +
            `the host answered "${outcomeOf('refuses-invalid-settings')}" rather than ` +
            `"refused": ${quote(responseOf('refuses-invalid-settings'))}`,
        );
      } else {
        const envelope = responseOf('refuses-invalid-settings').envelope;
        if (envelope !== null && envelope !== undefined) {
          wrong.push(
            `the host refused and STILL RETURNED AN ENVELOPE (${quote(envelope)}), so the ` +
              `settings it refused were written anyway`,
          );
        }
      }
      if (outcomeOf('publishes-when-clean') !== 'published') {
        wrong.push(
          `valid settings were refused: "${outcomeOf('publishes-when-clean')}" rather than ` +
            `"published". A host that refuses everything is not checking, it is broken, and ` +
            `the refusal above is worth nothing without this`,
        );
      }
      if (wrong.length > 0) return failing('FORM-055', wrong.join('; and '));
      return holding(
        'FORM-055',
        `a publish with "audience" outside its enum was refused with nothing written, and ` +
          `the same document published once the value was in it.`,
      );
    },

    'MIGRATE-013': () => {
      const testCase = caseNamed('two-revisions');
      const blocked = notOpened('two-revisions');
      if (blocked) return failing('MIGRATE-013', blocked);
      const want = testCase.expect.revisions.fromTheEntry;
      const got = responseOf('two-revisions').declaredVersion;
      // STRICT, AND NOT COERCED. See this file's header: a `Number()` here would repair the
      // defect the requirement is looking for, on the tier's side and silently.
      if (got !== want) {
        return failing(
          'MIGRATE-013',
          `the widget entry states configVersion ${quote(want)} and the host resolved a ` +
            `declared revision of ${quote(got)}. Neither number was in the request. ` +
            `The values are compared as received: ${quote(got)} is of type ${typeof got}, ` +
            `and ${quote(want)} is of type ${typeof want}.`,
        );
      }
      return holding(
        'MIGRATE-013',
        `the entry's configVersion is ${quote(want)} and the host reported exactly that.`,
      );
    },

    'MIGRATE-014': () => {
      const testCase = caseNamed('two-revisions');
      const blocked = notOpened('two-revisions');
      if (blocked) return failing('MIGRATE-014', blocked);
      const want = testCase.expect.revisions.fromTheSchema;
      const got = responseOf('two-revisions').targetVersion;
      if (got !== want) {
        return failing(
          'MIGRATE-014',
          `the form schema declares configVersion ${quote(want)} and the host resolved a ` +
            `target revision of ${quote(got)}. Neither number was in the request. ` +
            `The values are compared as received: ${quote(got)} is of type ${typeof got}, ` +
            `and ${quote(want)} is of type ${typeof want}.`,
        );
      }
      return holding(
        'MIGRATE-014',
        `the schema's configVersion is ${quote(want)} and the host reported exactly that.`,
      );
    },

    // THE CHAIN RAN — WHICH IS NOT THE SAME QUESTION AS WHETHER IT WAS REPORTED.
    //
    // This grader reads the CONFIG and nothing else, and the restraint is deliberate. An
    // earlier draft also required the applied steps to come back here, which made every
    // host that migrates silently fail both MIGRATE-033 and MIGRATE-046 — two verdicts, one
    // observation, and a wrong-host roster in which the two identifiers could never be
    // separated. MIGRATE-033 obliges the host to RUN the chain when content is opened for
    // authoring; the migrated config is the whole evidence for that. MIGRATE-046 obliges it
    // to make the chain AVAILABLE, and a host that ran it and said nothing has done the
    // first and not the second. They are different repairs, so they get different questions.
    'MIGRATE-033': () => {
      const testCase = caseNamed('two-revisions');
      const blocked = notOpened('two-revisions');
      if (blocked) return failing('MIGRATE-033', blocked);
      const got = responseOf('two-revisions').config;
      if (!same(got, testCase.expect.config)) {
        return failing(
          'MIGRATE-033',
          `opening content at revision ${quote(testCase.expect.revisions.fromTheEntry)} ` +
            `against a schema at ${quote(testCase.expect.revisions.fromTheSchema)} must run ` +
            `the chain between them. Expected the config ${quote(testCase.expect.config)}; ` +
            `received ${quote(got)}. A config that still carries the pre-migration keys is a ` +
            `chain that did not run, whatever the revisions in the answer say.`,
        );
      }
      return holding(
        'MIGRATE-033',
        `opening the content ran the chain: the config that came back is the migrated one, ` +
          `carrying ${quote(Object.keys(testCase.expect.config))} where the stored entry ` +
          `carried ${quote(Object.keys(testCase.request.envelope.widgets[0].config))}. ` +
          `Whether the host then REPORTED the chain is MIGRATE-046's question, not this one.`,
      );
    },

    'MIGRATE-038': () => {
      const testCase = caseNamed('derived-not-declared');
      if (outcomeOf('derived-not-declared') !== 'needsAttention') {
        return failing(
          'MIGRATE-038',
          `case "derived-not-declared" came back "${outcomeOf('derived-not-declared')}" ` +
            `rather than "needsAttention": ${quote(responseOf('derived-not-declared'))}`,
        );
      }
      const got = pointersOf('derived-not-declared');
      if (!sameSet(got, testCase.expect.pointers)) {
        return failing(
          'MIGRATE-038',
          `the post-migration config and the target schema imply ` +
            `${quote([...testCase.expect.pointers])}. The host reported ${quote(got)}.`,
        );
      }
      return holding(
        'MIGRATE-038',
        `the host reported ${quote(got)}, which is what the two documents imply — and the ` +
          `content it was handed declares something else.`,
      );
    },

    'MIGRATE-039': () => {
      const testCase = caseNamed('derived-not-declared');
      if (outcomeOf('derived-not-declared') !== 'needsAttention') {
        return failing(
          'MIGRATE-039',
          `case "derived-not-declared" came back "${outcomeOf('derived-not-declared')}" ` +
            `rather than "needsAttention": ${quote(responseOf('derived-not-declared'))}`,
        );
      }
      // THE TWO SETS ARE DISJOINT BY CONSTRUCTION, which is what makes this separable from
      // MIGRATE-038. Naming a declared pointer is evidence the declaration was READ; failing
      // to name a derived one is evidence the derivation was WRONG. A host can do either
      // without the other, so the two identifiers get different questions.
      const declared = [...testCase.expect.declaredPointers];
      const echoed = pointersOf('derived-not-declared').filter((pointer) =>
        declared.includes(pointer),
      );
      if (echoed.length > 0) {
        return failing(
          'MIGRATE-039',
          `the content carries a declaration naming ${quote(declared)}, and the host ` +
            `reported ${quote(echoed)} — a field that IS filled in. The declaration was ` +
            `planted both on the widget entry and inside the config; a host that reads ` +
            `either is reading a declaration.`,
        );
      }
      return holding(
        'MIGRATE-039',
        `the content declares ${quote(declared)} needs attention and the host named none ` +
          `of it.`,
      );
    },

    'MIGRATE-040': () => {
      const testCase = caseNamed('required-and-defaultless-only');
      if (outcomeOf('required-and-defaultless-only') !== 'needsAttention') {
        return failing(
          'MIGRATE-040',
          `case "required-and-defaultless-only" came back ` +
            `"${outcomeOf('required-and-defaultless-only')}" rather than "needsAttention": ` +
            `${quote(responseOf('required-and-defaultless-only'))}`,
        );
      }
      const got = pointersOf('required-and-defaultless-only');
      if (!sameSet(got, testCase.expect.pointers)) {
        // WHICH CONDITION WAS DROPPED, NAMED. The case plants one field that satisfies the
        // other two conditions and fails each one in turn, so the extra pointer IS the
        // diagnosis — "the answer is wrong" would send nobody anywhere.
        const DIAGNOSIS = {
          '/theme':
            '/theme is required and absent but HAS A DEFAULT, so the host dropped the ' +
            'no-default condition and now refuses a document the schema itself says what ' +
            'to do about',
          '/note':
            '/note is defaultless and absent but is NOT REQUIRED, so the host dropped the ' +
            "required condition and now refuses an author's deliberate silence",
          '/title':
            '/title is required and defaultless but is PRESENT, so the host dropped the ' +
            'absence condition and is reporting fields that are filled in',
        };
        const extra = got.filter((pointer) => !testCase.expect.pointers.includes(pointer));
        const missing = [...testCase.expect.pointers].filter((pointer) => !got.includes(pointer));
        return failing(
          'MIGRATE-040',
          `expected exactly ${quote([...testCase.expect.pointers])}; received ${quote(got)}.` +
            extra
              .map((pointer) => `\n  - ${DIAGNOSIS[pointer] ?? `${pointer} is not a hole`}`)
              .join('') +
            (missing.length > 0
              ? `\n  - ${quote(missing)} is required AND defaultless AND absent — all three ` +
                `conditions — and was not reported at all.`
              : ''),
        );
      }
      return holding(
        'MIGRATE-040',
        `four fields, one of which is required and defaultless and absent. The host ` +
          `reported that one and only that one.`,
      );
    },

    'MIGRATE-041': () => {
      // Two cases, one verdict. They ask the same question — what does "absent" mean — from
      // the two directions a host gets it wrong: a value that is falsy but present, and a
      // key that is present only on the prototype chain.
      const wrong = [];
      for (const name of ['absence-by-key', 'hostile-keys']) {
        const testCase = caseNamed(name);
        if (outcomeOf(name) !== 'needsAttention') {
          wrong.push(`case "${name}" came back "${outcomeOf(name)}": ${quote(responseOf(name))}`);
          continue;
        }
        const got = pointersOf(name);
        if (!sameSet(got, testCase.expect.pointers)) {
          wrong.push(
            `case "${name}" expected ${quote([...testCase.expect.pointers])} and reported ` +
              `${quote(got)}`,
          );
        }
      }
      if (wrong.length > 0) {
        return failing(
          'MIGRATE-041',
          `${wrong.join('; and ')}. "absence-by-key" holds three required defaultless keys ` +
            `carrying false, 0 and "" — all present. "hostile-keys" names three fields after ` +
            `words every object answers to, supplies two as own data properties and omits ` +
            `the third; a host testing "key in config" finds all three and reports nothing.`,
        );
      }
      return holding(
        'MIGRATE-041',
        'falsy values counted as present, and a key answered only by the prototype chain ' +
          'counted as absent. Both directions of own-key presence.',
      );
    },

    'MIGRATE-042': () => {
      // Two cases again, and the second is the one that matters: a falsy value INSIDE a
      // repeatable-group item, at a depth a flat corpus never reaches.
      const wrong = [];
      for (const name of ['absence-by-key', 'group-item']) {
        const testCase = caseNamed(name);
        if (outcomeOf(name) !== 'needsAttention') {
          wrong.push(`case "${name}" came back "${outcomeOf(name)}": ${quote(responseOf(name))}`);
          continue;
        }
        const reported = pointersOf(name);
        const falsy = [...testCase.expect.falsyPointers].filter((pointer) =>
          reported.includes(pointer),
        );
        if (falsy.length > 0) {
          wrong.push(
            `case "${name}" reported ${quote(falsy)}, which hold false, zero or the empty ` +
              `string — values, not absences`,
          );
        }
      }
      if (wrong.length > 0) {
        return failing('MIGRATE-042', wrong.join('; and '));
      }
      return holding(
        'MIGRATE-042',
        'false, zero and the empty string were treated as values — at the top level and ' +
          'inside a repeatable-group item.',
      );
    },

    'MIGRATE-043': () => {
      const testCase = caseNamed('group-item');
      if (outcomeOf('group-item') !== 'needsAttention') {
        return failing(
          'MIGRATE-043',
          `case "group-item" came back "${outcomeOf('group-item')}" rather than ` +
            `"needsAttention": ${quote(responseOf('group-item'))}`,
        );
      }
      const got = pointersOf('group-item');
      if (!sameSet(got, testCase.expect.pointers)) {
        // WHICH HALF OF THE REQUIREMENT WAS MISSED. §15 names two structures — object groups
        // and repeatable-group items — and a host that descends into one and not the other
        // is a different repair from one that descends into neither.
        const missing = [...testCase.expect.pointers].filter((pointer) => !got.includes(pointer));
        const halves = [];
        if (missing.some((pointer) => pointer.startsWith('/hints/'))) {
          halves.push('the items of a repeatable group');
        }
        if (missing.some((pointer) => pointer.startsWith('/panel/'))) {
          halves.push('the fields of an object group');
        }
        return failing(
          'MIGRATE-043',
          `expected ${quote([...testCase.expect.pointers])}; received ${quote(got)}. ` +
            (halves.length > 0
              ? `The derivation did not descend into ${halves.join(' or ')}.`
              : `The set differs by something other than depth.`),
        );
      }
      return holding(
        'MIGRATE-043',
        `the derivation descended into an object group and into the second item of a ` +
          `repeatable group, reporting ${quote(got)} and leaving the complete item alone.`,
      );
    },

    'MIGRATE-044': () => {
      // THE GATE AND ITS POSITIVE CONTROL, ONE VERDICT. A host that refuses every publish
      // satisfies the planted case perfectly, and no planted case can tell it apart from a
      // host that gates correctly. Both directions or neither.
      const refusal = caseNamed('refuses-with-a-hole');
      const clean = caseNamed('publishes-when-clean');
      const wrong = [];

      if (outcomeOf('refuses-with-a-hole') !== 'refused') {
        wrong.push(
          `a required defaultless field was absent and the host answered ` +
            `"${outcomeOf('refuses-with-a-hole')}" rather than "refused": ` +
            `${quote(responseOf('refuses-with-a-hole'))}`,
        );
      } else {
        const envelope = responseOf('refuses-with-a-hole').envelope;
        if (envelope !== null && envelope !== undefined) {
          wrong.push(
            `the host refused and STILL RETURNED AN ENVELOPE (${quote(envelope)}). A ` +
              `partial write on the refusal path is the mechanism by which a gate becomes ` +
              `advisory: something is stored, the author sees it stored, and the refusal ` +
              `reads as a warning`,
          );
        }
        if (pointersOf('refuses-with-a-hole').length === 0) {
          wrong.push(
            'the host refused and named no field needing attention, so the author is told ' +
              'no and not told what to do about it',
          );
        }
      }

      if (outcomeOf('publishes-when-clean') !== 'published') {
        wrong.push(
          `every required field was filled in and the host answered ` +
            `"${outcomeOf('publishes-when-clean')}" rather than "published": ` +
            `${quote(responseOf('publishes-when-clean'))}. A host that refuses everything ` +
            `is not gating, it is broken, and the refusal above is worth nothing without ` +
            `this`,
        );
      } else {
        const written = responseOf('publishes-when-clean').envelope;
        const entry = Array.isArray(written?.widgets)
          ? written.widgets.find((member) => member?.widgetId === clean.request.widgetId)
          : undefined;
        if (!same(entry?.config, clean.expect.config)) {
          wrong.push(
            `the host published but the written entry's config is ${quote(entry?.config)} ` +
              `rather than ${quote(clean.expect.config)}`,
          );
        }
        if (entry?.configVersion !== clean.expect.configVersion) {
          wrong.push(
            `the host published the edited config but left configVersion at ` +
              `${quote(entry?.configVersion)} rather than ${quote(clean.expect.configVersion)}. ` +
              `The config and the revision have to move in one operation or the stored ` +
              `document claims a revision it is not at, and the next open resolves a chain ` +
              `that has already been applied`,
          );
        }
      }

      if (wrong.length > 0) return failing('MIGRATE-044', wrong.join('; and '));
      return holding(
        'MIGRATE-044',
        `publishing was refused with nothing written while ` +
          `${quote([...refusal.expect.pointers])} needed attention, and the same host ` +
          `published the same document once that field was filled in.`,
      );
    },

    'MIGRATE-045': () => {
      const testCase = caseNamed('opens-despite-a-hole');
      if (outcomeOf('opens-despite-a-hole') !== 'opened') {
        return failing(
          'MIGRATE-045',
          `content with a required defaultless field absent was opened for authoring and ` +
            `the host answered "${outcomeOf('opens-despite-a-hole')}": ` +
            `${quote(responseOf('opens-despite-a-hole'))}. Opening is how the hole gets ` +
            `filled.`,
        );
      }
      const config = responseOf('opens-despite-a-hole').config;
      if (!same(config, testCase.expect.config)) {
        return failing(
          'MIGRATE-045',
          `the host answered "opened" but did not return the content to edit. Expected the ` +
            `config ${quote(testCase.expect.config)}; received ${quote(config)}. An "opened" ` +
            `that carries nothing to edit is a refusal with a friendlier name.`,
        );
      }
      const pointers = pointersOf('opens-despite-a-hole');
      // BOTH HALVES OR NEITHER. The reason: a case that checked only for a
      // config would pass a host that opened by reporting no holes at all — which fails §15
      // while looking like it passed §16.
      if (!sameSet(pointers, testCase.expect.needsAttentionPointers)) {
        return failing(
          'MIGRATE-045',
          `the host opened the content and reported ${quote(pointers)} as needing ` +
            `attention, where the two documents imply ` +
            `${quote([...testCase.expect.needsAttentionPointers])}. Opening ungated is only ` +
            `half of §16: the author has to be told what the hole is, or opening has ` +
            `bought them nothing.`,
        );
      }
      return holding(
        'MIGRATE-045',
        `the chain left ${quote([...testCase.expect.needsAttentionPointers])} without a ` +
          `value and the content opened anyway, carrying both the config and the hole.`,
      );
    },

    'MIGRATE-046': () => {
      const testCase = caseNamed('chain-reported');
      const blocked = notOpened('chain-reported');
      if (blocked) return failing('MIGRATE-046', blocked);

      const pairs = appliedPairs('chain-reported');
      const want = [...testCase.expect.appliedPairs];
      if (!same(pairs, want)) {
        return failing(
          'MIGRATE-046',
          `a two-step chain ran and the host reported the applied steps ${quote(pairs)} ` +
            `rather than ${quote(want)}: ${quote(responseOf('chain-reported').warnings)}`,
        );
      }

      const applied = warningsOf('chain-reported').filter((entry) => entry.kind === 'applied');
      const wrong = [];
      for (const entry of applied) {
        const pair = `${quote(entry.fromVersion)}→${quote(entry.toVersion)}`;
        if (typeof entry.changelog !== 'string' || entry.changelog.length === 0) {
          wrong.push(`step ${pair} carries no changelog (${quote(entry.changelog)})`);
        }
        const wantLossy = testCase.expect.lossyByPair[pair];
        if (entry.lossy !== wantLossy) {
          wrong.push(
            `step ${pair} declares lossy ${quote(entry.lossy)} where the record declares ` +
              `${quote(wantLossy)}` +
              (wantLossy === true
                ? ' — and that flag is the only signal telling the author to go and look at ' +
                  'what the step dropped'
                : ''),
          );
        }
      }
      if (wrong.length > 0) return failing('MIGRATE-046', wrong.join('; and '));

      return holding(
        'MIGRATE-046',
        `both applied steps came back naming their revisions, their changelogs and their ` +
          `lossy flags, including the step that declares itself lossy. THE AVAILABILITY OF ` +
          `THE FACT ONLY: this tier reads a command response and cannot observe whether any ` +
          `of it reached the person editing. See the header of ` +
          `src/host-tier/authoring.js for the limit and for what would have to change.`,
      );
    },
  };

  return AUTHORING_REQUIREMENTS.map((id) => {
    // Per-case undetermined: an identifier goes cantTell when ANY case it depends on
    // faulted, and identifiers whose own cases answered keep their verdicts.
    const faulted = casesFor(id).filter((entry) => !answers.get(entry.name).ok);
    if (faulted.length > 0) {
      const first = answers.get(faulted[0].name);
      return cantTell(
        id,
        `The authoring path did not answer for case "${faulted[0].name}" (${first.fault}), ` +
          `which ${id} is evidence-dependent on. Nothing here is a statement about the ` +
          `host's authoring behaviour.\n\n${first.detail}`,
      );
    }
    // The vocabulary check sits one step after the transport one, and the order is the
    // point: a broken adapter and an adapter answering the wrong question are different
    // stories, and reporting the second first would send an implementer to read their JSON
    // rather than their dispatch. `install.js` records the same order for the same reason.
    // See AUTHORING_OUTCOMES above — including why this does NOT replace the per-ask
    // outcome checks the graders make, and why neither may be deleted as a duplicate.
    const foreign = casesFor(id).filter(
      (entry) => !AUTHORING_OUTCOMES.includes(outcomeOf(entry.name)),
    );
    if (foreign.length > 0) {
      return cantTell(
        id,
        `The authoring path answered case "${foreign[0].name}", which ${id} is ` +
          `evidence-dependent on, with the outcome "${String(outcomeOf(foreign[0].name))}" ` +
          `(shape). The "authoring" command is answered with "opened", "needsAttention", ` +
          `"published" or "refused" and with nothing else, so this is not a wrong answer — ` +
          `it is an answer to a question nobody asked, and nothing here is a statement ` +
          `about the host's authoring behaviour. See src/host-tier/adapter.js lines 76-82.`,
      );
    }
    // A MISSING GRADER IS ONE CANTTELL, NOT TWELVE LOST VERDICTS. Same reasoning as
    // src/host-tier/migrate.js's lookup: a `TypeError` here rejects the whole run.
    if (typeof GRADE[id] !== 'function') {
      return cantTell(
        id,
        `${id} is in AUTHORING_REQUIREMENTS but has no entry in this module's GRADE map, ` +
          `so nothing graded it. This is a defect in src/host-tier/authoring.js rather than ` +
          `an observation about the host.`,
      );
    }
    return GRADE[id]();
  });
}
