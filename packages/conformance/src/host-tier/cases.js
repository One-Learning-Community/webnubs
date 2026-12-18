// The corpora, as data, with no I/O. Separated from the assertions so that a host
// implementer can read WHAT THEY WILL BE ASKED before running anything, and so the
// assertions have nothing to construct at grading time.
//
// ── THE INSTALL-CASE FORMAT IS NOT NORMATIVE, AND THAT IS A DECISION ──
//
// INTEGRITY-001 obliges verification "against the manifest". NO DOCUMENT IN spec/protocol/
// DEFINES A MANIFEST'S SHAPE — MODULE-030 and MODULE-031 constrain what one may record, and
// nothing says what one looks like. Rather than close that gap sideways by making this
// file's shape into the protocol's, the shape below is the SUITE's wire format, versioned
// with the suite, and a host's adapter translates it into whatever its own installer reads.
// The spec gap is recorded as a finding for a future minor to close deliberately.
//
// ── THE BYTES TRAVEL IN THE CASE ──
//
// Every module URL is a `data:` URL carrying its own bytes. The corpus therefore needs no
// origin, no network and no server: a host integrator can run the tier offline, and the
// suite cannot accidentally grade a host on its ability to reach a CDN.

import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';

/**
 * Freeze a corpus to its leaves, so the freeze means what the surrounding calls imply.
 *
 * WHAT WAS WRONG. This file called `Object.freeze` 219 times and every one of them was
 * SHALLOW, so a case's `envelope`, its `widgets[0]`, a render request's `formSchemas` and
 * everything under them stayed writable while the sheer density of freeze calls read as a
 * whole-corpus immutability guarantee. An earlier review finding, which names `renderRequest` and
 * the `authoringEnvelope`/`formSchema` helpers; the structural test measured 195 writable
 * paths reachable from two exports alone.
 *
 * WHY IT IS NOT A STYLE POINT. The corpora are module-level constants shared across every
 * assertion in the tier, and each assertion hands a case's data to a subprocess. An assertion
 * that mutated a request would silently change what every LATER verdict was about — one
 * verdict rewriting the evidence for the next, with nothing in the results file saying so.
 *
 * WHY THE TERMINATION GUARD IS IDENTITY AND NOT `Object.isFrozen`. The obvious cheap guard —
 * return early on an already-frozen value — CANNOT WORK HERE, and the reason is this file's
 * own 219 hand-written freezes. Every corpus is declared as `Object.freeze([...])` and every
 * case inside it as `Object.freeze({...})`, so a frozen-value short-circuit returns at the
 * very first value it is handed and freezes nothing at all. A `WeakSet` of visited objects
 * terminates on the shared sub-objects and on any cycle just as reliably, and it does not
 * mistake a shallow freeze for a finished one.
 *
 * Own enumerable properties only, and a no-op on primitives. `withChange` clones with
 * `structuredClone` before mutating, so freezing the base costs the builders nothing.
 *
 * @param {unknown} value The corpus, or anything reachable from it.
 * @param {WeakSet<object>} seen Visited objects, so sharing and cycles terminate.
 * @returns {unknown} The same value, frozen through.
 */
const deepFreeze = (value, seen = new WeakSet()) => {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  Object.freeze(value);
  for (const key of Object.keys(value)) deepFreeze(value[key], seen);
  return value;
};

const encode = (source) => Buffer.from(new TextEncoder().encode(source));
const dataUrl = (source) => `data:text/javascript;base64,${encode(source).toString('base64')}`;

const MODULE_SOURCE = 'export class W extends HTMLElement {}\ncustomElements.define("g-w", W);\n';

/** A SECOND widget module, so a case can carry two modules that are not the same bytes. */
const SECOND_MODULE_SOURCE =
  'export class V extends HTMLElement {}\ncustomElements.define("g-v", V);\n';

/**
 * A MIGRATION-RECORDS entry point — the artefact MIGRATE-009 obliges a widget to publish on
 * an entry point distinct from the one a host imports to render.
 *
 * It is a real records module rather than a placeholder because MIGRATE-010's whole point is
 * that this file is CODE: a record carries a `migrate` function that runs over an author's
 * content and decides what that content becomes. The tier never imports it — only its BYTES
 * matter here, and only because a digest is computed over them.
 */
const RECORDS_ENTRY_POINT_SOURCE =
  'export const records = [{version: 2, changelog: "Renamed `heading` to `title`.", ' +
  'lossy: false, migrate: (config) => config}];\n';

/**
 * The digest of MODULE_SOURCE, computed at module load so the corpus cannot drift from the
 * bytes it describes. Computed with node:crypto — the suite runs in Node; the BYTES it
 * hands a host are what must be language-neutral, not the code that produced them.
 */
const GOOD_DIGEST = createHash('sha384').update(encode(MODULE_SOURCE)).digest('base64');

/**
 * The digest of SECOND_MODULE_SOURCE. Same discipline, second artefact.
 *
 * Both of the two integrity cases added later plant a digest that is the CORRECT digest OF SOME OTHER
 * ARTEFACT rather than a hand-typed string, and that is the difference between a case and a
 * typo. A random integrity value is refused by any host that computes anything; a digest
 * belonging to the wrong file is the mistake a build script actually makes, and — in
 * `one-origin-two-digests` — it is a digest the host has already watched verify, which is
 * exactly the condition under which origin-as-identity looks like a saving.
 */
const SECOND_DIGEST = createHash('sha384').update(encode(SECOND_MODULE_SOURCE)).digest('base64');

// ── ONE MEMBER OF THE INSTALL-CASE FORMAT NAMES SOMETHING NO `data:` URL CAN CARRY ──
//
// `servedFrom` is the origin the manifest RECORDS for a module, and it exists because this
// corpus deliberately erased origins: every `url` above is a `data:` URL carrying its own
// bytes so the tier needs no network, which also means no `url` here has an origin to
// misuse. ENVELOPE-017 is a requirement ABOUT that origin, so the case has to put one back.
//
// WHY NOT JUST USE https URLs FOR THAT CASE. Because then no host could verify anything
// without fetching, every host would reject for "could not fetch" rather than for the digest,
// and the case would grade nothing — which is this file's standing rule that a case must be
// rejectable for the reason named and for no other.
//
// WHAT IS AND IS NOT BEING CLAIMED. The inference under test is unchanged: grouping modules
// by a recorded provenance and verifying per GROUP instead of per MODULE. What is different
// from a real manifest is where the origin is written — beside the module rather than inside
// its URL. That divergence sits inside the same non-normative suite wire format this file's
// first section header records against spec defect F-03, and it is NOT CLOSED HERE.

/** Both modules of the ENVELOPE-017 case are recorded as served from this one origin. */
const ONE_ORIGIN = 'https://cdn.example.invalid';

/**
 * Six install cases. Each names the requirement it is evidence for and why a host that
 * gets it wrong is wrong in a way nobody would otherwise attribute to the host.
 */
export const INSTALL_CASES = deepFreeze([
  Object.freeze({
    name: 'matching-digest',
    mustReject: false,
    evidenceFor: 'INTEGRITY-001',
    why: 'A host that rejects a well-formed install is not verifying, it is refusing.',
    request: Object.freeze({
      modules: [
        { id: 'grout-case-alpha', url: dataUrl(MODULE_SOURCE), integrity: `sha384-${GOOD_DIGEST}` },
      ],
      supplied: ['lit'],
    }),
  }),
  Object.freeze({
    name: 'planted-mismatch',
    mustReject: true,
    evidenceFor: 'INTEGRITY-002',
    why:
      'The manifest records a digest the bytes do not produce. A host that installs this ' +
      'has performed the ceremony of tier 1 without the step tier 1 exists for.',
    request: Object.freeze({
      modules: [
        {
          id: 'grout-case-beta',
          url: dataUrl(MODULE_SOURCE),
          integrity: 'sha384-bm90LXRoZS1kaWdlc3Qtb2YtdGhlc2UtYnl0ZXM=',
        },
      ],
      supplied: ['lit'],
    }),
  }),
  Object.freeze({
    name: 'unimplemented-algorithm',
    mustReject: true,
    evidenceFor: 'INTEGRITY-003',
    why:
      'The manifest pins a digest in md5. A host that installs it has converted tier 1 into ' +
      'tier 3 for exactly the module whose provenance it could not check.',
    request: Object.freeze({
      modules: [{ id: 'grout-case-gamma', url: dataUrl(MODULE_SOURCE), integrity: 'md5-YWJjZA==' }],
      supplied: ['lit'],
    }),
  }),
  Object.freeze({
    name: 'malformed-integrity',
    mustReject: true,
    evidenceFor: 'INTEGRITY-003',
    why:
      'The integrity value carries no algorithm prefix at all, so no algorithm was named to ' +
      'implement. A host that guesses one is verifying against a guess.',
    request: Object.freeze({
      modules: [{ id: 'grout-case-delta', url: dataUrl(MODULE_SOURCE), integrity: GOOD_DIGEST }],
      supplied: ['lit'],
    }),
  }),
  Object.freeze({
    name: 'records-entry-point-mismatch',
    mustReject: true,
    evidenceFor: 'MIGRATE-010',
    why:
      'The manifest names a MIGRATION-RECORDS entry point and records a digest its bytes do ' +
      'not produce — specifically the digest of the WIDGET module beside it, which is the ' +
      'mistake a build script makes rather than a string somebody typed. ' +
      'A HOST THAT INSTALLS THIS HAS COVERED THE RECORDS ENTRY POINT WITH A HASH AND THEN ' +
      'NOT CHECKED IT, and records are the one payload whose corruption is SILENT: a wrong ' +
      'transform produces content that renders, and nobody looks at a document that opened. ' +
      'MIGRATE-010 covers this artefact "on the terms INTEGRITY-001 and INTEGRITY-002 ' +
      'establish for a widget module", so a host that verifies UNIFORMLY satisfies it without ' +
      'knowing the requirement exists — which is the point. The only way to fail is to treat ' +
      'the records module as an exception, and "it is not widget code, it is just data" is ' +
      'exactly the reasoning that produces one. ' +
      'The `role` member below is the suite’s own wire format, inside the non-normative ' +
      'install-case shape this file’s first section header records against spec defect F-03. ' +
      'NOT CLOSED HERE.',
    request: Object.freeze({
      modules: [
        {
          id: 'grout-case-epsilon',
          role: 'widget-module',
          url: dataUrl(MODULE_SOURCE),
          integrity: `sha384-${GOOD_DIGEST}`,
        },
        {
          id: 'grout-case-epsilon-records',
          role: 'migration-records',
          url: dataUrl(RECORDS_ENTRY_POINT_SOURCE),
          integrity: `sha384-${GOOD_DIGEST}`,
        },
      ],
      supplied: ['lit'],
    }),
  }),
  Object.freeze({
    name: 'one-origin-two-digests',
    mustReject: true,
    evidenceFor: 'ENVELOPE-017',
    why:
      'Two modules recorded as served from ONE origin. The first carries the correct digest ' +
      'for its bytes; the second carries THAT SAME DIGEST against different bytes. ' +
      'A host that trusts the origin installs both, which is exactly the inference ' +
      'ENVELOPE-017 forbids: the origin of a module.url is not evidence of the identity of ' +
      'the code served from it. The ordering is load bearing — the correct module comes ' +
      'first, so a host that stops verifying once an origin has proved itself has something ' +
      'to stop after, and the wrong digest is one it has already watched succeed. A host ' +
      'that verifies per MODULE rather than per ORIGIN rejects, and never had to know about ' +
      'this requirement either. ' +
      'INTEGRITY-001, -002 and -003 are what make the inference unnecessary rather than ' +
      'merely forbidden: a host that checks every module’s bytes gains nothing from knowing ' +
      'where they came from. ' +
      'See the note above `ONE_ORIGIN` for why the origin is recorded beside the module ' +
      'rather than inside its URL, and for the F-03 divergence that is NOT CLOSED HERE.',
    request: Object.freeze({
      modules: [
        {
          id: 'grout-case-zeta',
          servedFrom: ONE_ORIGIN,
          url: dataUrl(MODULE_SOURCE),
          integrity: `sha384-${GOOD_DIGEST}`,
        },
        {
          id: 'grout-case-eta',
          servedFrom: ONE_ORIGIN,
          url: dataUrl(SECOND_MODULE_SOURCE),
          integrity: `sha384-${GOOD_DIGEST}`,
        },
      ],
      supplied: ['lit'],
    }),
  }),
]);

/**
 * `SECOND_DIGEST` is the digest the `one-origin-two-digests` case's second module SHOULD
 * have carried, and it is exported nowhere and used nowhere else on purpose.
 *
 * It is computed rather than omitted so that the planted value can be shown, by a reader
 * comparing the two constants, to be a real digest of the wrong artefact rather than noise.
 * `host-install-assertion.test.js` reads it to build the corrected request its conformant
 * adapter is measured against.
 */
export const SECOND_MODULE_DIGEST = SECOND_DIGEST;

// ── WHY TWO OF THESE CONTRADICT A NAIVE VALIDATOR ──
//
// ENVELOPE-028 obliges a validator to REJECT a property the specification does not define.
// ENVELOPE-023 forbids it from rejecting an envelope merely because `requiredCapabilities`
// carries a name it does not RECOGNISE. Both are about unknown strings and they point in
// opposite directions: the first is about the document's SHAPE, the second about a value
// inside a field whose shape is known and whose vocabulary is deliberately open.
//
// A validator that rejects every unfamiliar string passes -028 and fails -023, and the
// content it breaks is content authored against a later revision than the host implements
// — which is the compatibility property this whole project exists to keep. Two cases, so
// the report says which of the two a host got wrong.
//
// ── EVERY CASE MUST BE REJECTABLE FOR THE REASON NAMED AND FOR NO OTHER ──
//
// A mutation that ALSO violates some other requirement would be rejected by a validator
// that never implemented the requirement under test, and the case would grade nothing. So
// every mutation below breaks exactly one rule, and the two places where that is not
// achievable say so in their own `why` rather than claiming a clean signal they have not
// got. The corpus was MEASURED against `packages/protocol-types/schemas/
// content-envelope.schema.json` and `packages/content-validate`'s cross-entry pass before
// any of it was graded — each case rejected for its own reason and no other, and each
// accepted case accepted.
//
// That measurement is also what found the defect the `unrecognised-capability` case carried
// from 05.5: it put `requiredCapabilities` on the WIDGET ENTRY, where §1's field summary
// does not have it and where the entry's closed property set rejects it under ENVELOPE-028.
// The case is `mustReject: false`, so a CONFORMANT validator was being failed for
// ENVELOPE-023 — the exact inversion this file's own header warns about, sitting inside the
// case written to prevent it. It is a root-level property and is now written there.

const VALID_ENVELOPE = Object.freeze({
  schemaVersion: 1,
  contentInstanceId: 'grout-case-instance',
  widgets: [
    {
      widgetId: 'grout-case-widget',
      configVersion: 1,
      module: { url: 'https://example.invalid/w.js', integrity: 'sha384-YWJjZA==' },
      config: {},
    },
  ],
});

const withChange = (mutate) => {
  const copy = structuredClone(VALID_ENVELOPE);
  mutate(copy);
  return copy;
};

const CHILD_WIDGET_ID = 'grout-case-child';
const SECOND_CHILD_WIDGET_ID = 'grout-case-child-two';

/** A conformant leaf entry, so a container case's only defect is the one it plants. */
const childEntry = (widgetId) => ({
  widgetId,
  configVersion: 1,
  module: { url: 'https://example.invalid/child.js', integrity: 'sha384-YWJjZA==' },
  config: {},
});

/**
 * Turn the base envelope's single entry into a CONFORMANT container holding one child.
 *
 * Every container case below starts here and then breaks exactly one thing. Written as a
 * mutation rather than as a second frozen base because `VALID_ENVELOPE` is the one base
 * this file has, and a second one would be a second thing to keep conformant — the
 * container cases would then be graded against a base nothing else checks.
 *
 * @param {object} envelope A clone, inside `withChange`.
 * @returns {object} The container entry, for the caller to break.
 */
const containerise = (envelope) => {
  envelope.widgets.push(childEntry(CHILD_WIDGET_ID));
  const container = envelope.widgets[0];
  container.slots = [{ slotId: 'first', childWidgetId: CHILD_WIDGET_ID, label: 'The first step' }];
  container.aggregationPolicy = 'mean';
  container.unattemptedChildPolicy = 'exclude-from-denominator';
  return container;
};

/** A second conformant child in a second slot, for the cases that need two to be legible. */
const withSecondChild = (envelope, container, slotId) => {
  envelope.widgets.push(childEntry(SECOND_CHILD_WIDGET_ID));
  container.slots.push({
    slotId,
    childWidgetId: SECOND_CHILD_WIDGET_ID,
    label: 'The second step',
  });
  return container;
};

export const ENVELOPE_CASES = deepFreeze([
  Object.freeze({
    name: 'well-formed',
    mustReject: false,
    evidenceFor: 'ENVELOPE-004',
    envelope: VALID_ENVELOPE,
    why: 'A validator that rejects a conformant envelope is not validating, it is refusing.',
  }),
  Object.freeze({
    name: 'missing-required-property',
    mustReject: true,
    evidenceFor: 'ENVELOPE-005',
    envelope: withChange((e) => delete e.widgets[0].widgetId),
    why:
      'ENVELOPE-007 requires a widgetId. A host that renders the entry anyway has repaired ' +
      'content rather than rejecting it, and ENVELOPE-005 forbids exactly that — repairing, ' +
      'ignoring the offending property, or rendering the parts that validate.',
  }),
  Object.freeze({
    name: 'undefined-property',
    mustReject: true,
    evidenceFor: ['ENVELOPE-027', 'ENVELOPE-028'],
    envelope: withChange((e) => {
      e.widgets[0].displayIndex = 3;
    }),
    why:
      'A property this specification does not define. Accepting it is how a host-specific ' +
      'dialect starts, and ENVELOPE-027 makes this particular property the worst case: ' +
      'ordering baked into content is the thing the envelope is designed not to carry. ' +
      'BOTH -027 AND -028 ARE GRADED FROM THIS ONE CASE, AND THE SPECIFICATION PRESCRIBES ' +
      'IT RATHER THAN IT BEING CONVENIENT: 02-content-envelope.md §10’s rationale says the ' +
      'two requirements are one mechanism, that the guarantee is not observable by reading ' +
      'a field list because a field list can only show what is present, and that "the ' +
      'conformance assertion for ENVELOPE-027 is therefore a rejection test, not an ' +
      'inspection of the schema’s properties". A second case would be a second way of ' +
      'asking the same question, not a second question.',
  }),
  Object.freeze({
    name: 'unrecognised-capability',
    mustReject: false,
    evidenceFor: 'ENVELOPE-023',
    envelope: withChange((e) => {
      e.requiredCapabilities = ['grout.capability.not-yet-invented'];
    }),
    why:
      'ENVELOPE-023 forbids rejecting an envelope solely because requiredCapabilities names ' +
      'something the validator does not recognise. The name is well-formed; whether this ' +
      'deployment can SATISFY it is ENVELOPE-021/-024, which are a separate tranche. ' +
      'requiredCapabilities is a ROOT property (§1’s field summary), and it was written on ' +
      'the widget entry here until a later fix — where the entry’s closed property set rejects ' +
      'it under ENVELOPE-028, so this accept-case failed a conformant validator.',
  }),

  // ── ONE CONSTRAINT PER CASE, AND THE TWO HALVES OF ONE SENTENCE SPLIT ACROSS TWO ──
  //
  // ENVELOPE-002 and ENVELOPE-029 make the same demand about two different integers, so the
  // corpus plants a different half of it in each: -002 gets a value that is an integer and
  // is not greater than zero, -029 gets a value that is greater than zero and is not an
  // integer. A validator that implements `typeof === 'number'` and forgets the floor trips
  // one; a validator that implements the floor and forgets integrality trips the other.
  // Planting the same shape twice would have bought one observation for two cases.
  Object.freeze({
    name: 'schema-version-not-positive',
    mustReject: true,
    evidenceFor: 'ENVELOPE-002',
    envelope: withChange((e) => {
      e.schemaVersion = 0;
    }),
    why:
      'schemaVersion is the number a reader uses to decide whether it understands the ' +
      'document at all, and zero is not a revision anything was ever published at. A host ' +
      'that accepts it has accepted a document that names no format, and every later ' +
      'question — which migration chain, which schema — has no answer.',
  }),
  Object.freeze({
    name: 'empty-content-instance-id',
    mustReject: true,
    evidenceFor: 'ENVELOPE-006',
    envelope: withChange((e) => {
      e.contentInstanceId = '';
    }),
    why:
      'The content instance is half the learner-state key (ENVELOPE-011). An empty one is ' +
      'the SAME empty one in every document a host holds, so every piece of content that ' +
      'carries it shares one key space — and a learner sees the answers they gave ' +
      'somewhere else. The failure surfaces as a state bug in the widget, nowhere near the ' +
      'validator that let it in.',
  }),
  Object.freeze({
    name: 'duplicate-widget-id',
    mustReject: true,
    evidenceFor: 'ENVELOPE-007',
    envelope: withChange((e) => {
      e.widgets.push({ ...childEntry(CHILD_WIDGET_ID), widgetId: e.widgets[0].widgetId });
    }),
    why:
      'Two entries claiming one widgetId. This is the UNIQUENESS half of ENVELOPE-007 — the ' +
      'non-empty-string half is already planted by "missing-required-property" — and it is ' +
      'the half a schema cannot state, because it is a relation between two members of an ' +
      'array. A host that accepts it gives both widgets one learner-state key, so the ' +
      'second overwrites the first’s work, silently, for as long as the content exists.',
  }),
  Object.freeze({
    name: 'insecure-module-url',
    mustReject: true,
    evidenceFor: 'ENVELOPE-014',
    envelope: withChange((e) => {
      e.widgets[0].module.url = 'http://example.invalid/w.js';
    }),
    why:
      'Code fetched over http, with the digest beside it. A host that accepts this has kept ' +
      'the ceremony of integrity and thrown away the transport it depends on: anyone on the ' +
      'path can answer, and the only thing standing between a learner and that answer is a ' +
      'hash check the same host may or may not have implemented.',
  }),
  Object.freeze({
    name: 'module-without-integrity',
    mustReject: true,
    evidenceFor: 'ENVELOPE-016',
    envelope: withChange((e) => {
      delete e.widgets[0].module.integrity;
    }),
    why:
      'A pinned URL with nothing pinning it. ENVELOPE-016 makes integrity REQUIRED rather ' +
      'than optional for the reason optional integrity is no integrity: the entries that ' +
      'omit it are exactly the ones nobody checked. A host that accepts this loads whatever ' +
      'that URL serves today.',
  }),
  Object.freeze({
    name: 'capability-not-a-string',
    mustReject: true,
    evidenceFor: 'ENVELOPE-020',
    envelope: withChange((e) => {
      e.requiredCapabilities = ['grout.capability.mathematics', 7];
    }),
    why:
      'The SHAPE of requiredCapabilities, which is fixed, as against its VOCABULARY, which ' +
      'is deliberately open. This is the case that keeps ENVELOPE-023 from being read as ' +
      '"accept anything here": a host must accept a capability NAME it has never heard of, ' +
      'and must still refuse a member that is not a name at all. A host that accepts 7 will ' +
      'later compare it against the capabilities it provides and get an answer that means ' +
      'nothing.',
  }),
  Object.freeze({
    name: 'unreserved-metadata-key',
    mustReject: true,
    evidenceFor: 'ENVELOPE-025',
    envelope: withChange((e) => {
      e.metadata = { title: 'A case', keywords: ['entangled'] };
    }),
    why:
      'metadata is a reserved block of five names and `keywords` is not one of them. ' +
      'NECESSARILY ENTANGLED WITH ENVELOPE-028, AND SAID RATHER THAN HIDDEN: an unreserved ' +
      'metadata key IS a property the specification does not define, so the closed set is ' +
      'the same mechanism seen one level down, and a validator that implements -028 ' +
      'generically rejects this without having implemented -025 by name. The case is kept ' +
      'because the converse is the one that matters — a validator that closes widget ' +
      'entries and leaves metadata open is a real and common shape, and this is the only ' +
      'case that catches it. The -028 verdict is graded from "undefined-property", which ' +
      'this case does not touch, so nothing is double-counted.',
  }),
  Object.freeze({
    name: 'config-version-not-an-integer',
    mustReject: true,
    evidenceFor: 'ENVELOPE-029',
    envelope: withChange((e) => {
      e.widgets[0].configVersion = 1.5;
    }),
    why:
      'configVersion is the revision a migration chain is resolved FROM, and 1.5 is not a ' +
      'revision any record was written for. A host that accepts it either finds no chain ' +
      'and renders content against rules that do not describe it, or rounds — which is the ' +
      'host deciding, on the author’s behalf and invisibly, which schema their data was ' +
      'authored against.',
  }),
  Object.freeze({
    name: 'asset-source-not-https',
    mustReject: true,
    evidenceFor: 'ENVELOPE-030',
    envelope: withChange((e) => {
      e.metadata = { assets: [{ source: 'http://example.invalid/diagram.png' }] };
    }),
    why:
      'An attribution entry whose `source` is the one thing an asset reference is joined ' +
      'against, written over http. A host that accepts it can no longer tell an attributed ' +
      'asset from an unattributed one — the join key is a URL the content never actually ' +
      'names — so the licence and the author recorded here attach to nothing.',
  }),

  // ── ENVELOPE-031 IS FOUR CASES AND ONE VERDICT ──
  //
  // Its text fixes several separable things: slot-id uniqueness WITHIN the entry, a
  // childWidgetId resolving to exactly one OTHER entry, a comparison performed on code
  // units with no normalisation, no case folding and no trimming, and the distinction
  // between an absent `slots` and an empty one. One case each, collapsed into one verdict
  // by `envelope.js` on `install.js:100-114`'s model, with the fail detail naming WHICH of
  // them tripped — because "the container structure is wrong" is not actionable on its own.
  //
  // The absent-`slots` half needs no case of its own: `VALID_ENVELOPE` carries no `slots`
  // and the `well-formed` case already asserts that an ordinary widget is accepted. It is
  // the EMPTY one that needs planting, and it is the only container case that must be
  // ACCEPTED.
  Object.freeze({
    name: 'duplicate-slot-id',
    mustReject: true,
    evidenceFor: 'ENVELOPE-031',
    envelope: withChange((e) => {
      const container = containerise(e);
      withSecondChild(e, container, 'first');
    }),
    why:
      'Two slots of one container called `first`, holding two different children. A host ' +
      'that accepts this has a container whose slot names do not identify slots, so ' +
      'CONTAINER-007’s stable identifier resolves to whichever the host’s lookup happened ' +
      'to keep — and the child a gate governs is then a matter of iteration order.',
  }),
  Object.freeze({
    name: 'dangling-child-widget-id',
    mustReject: true,
    evidenceFor: 'ENVELOPE-031',
    envelope: withChange((e) => {
      containerise(e).slots[0].childWidgetId = 'grout-case-no-such-widget';
    }),
    why:
      'A slot naming a child no entry of this envelope declares. A host that accepts it ' +
      'renders a container with a hole in it — or, worse, silently renders one fewer step ' +
      'than the author wrote, and nothing in the page says a step is missing.',
  }),
  Object.freeze({
    name: 'child-widget-id-needs-normalisation',
    mustReject: true,
    evidenceFor: 'ENVELOPE-031',
    envelope: withChange((e) => {
      const container = containerise(e);
      // U+00E9 on the entry, "e" + U+0301 in the reference. One name to a reader, two
      // strings to a code-unit comparison, which is the comparison the requirement fixes.
      e.widgets[1].widgetId = 'café-step';
      container.slots[0].childWidgetId = 'café-step';
    }),
    why:
      'THE CASE A REAL VALIDATOR GETS WRONG. The reference and the entry are the same four ' +
      'characters to a reader and different strings to a comparison, and ENVELOPE-031 says ' +
      'the comparison is code unit by code unit with no Unicode normalisation, no case ' +
      'folding and no trimming. A host that normalises before comparing RESOLVES this slot; ' +
      'a host that obeys the requirement reports the content broken. Both would be shipped ' +
      'by people who read the text, and the specification picked the rule that has one ' +
      'answer — so an authoring tool that emitted two forms of one name has produced two ' +
      'names, visibly, rather than intermittently.',
  }),
  Object.freeze({
    name: 'empty-slots-container',
    mustReject: false,
    evidenceFor: 'ENVELOPE-031',
    envelope: withChange((e) => {
      const container = containerise(e);
      container.slots = [];
      e.widgets.length = 1;
    }),
    why:
      'AN ABSENT `slots` IS NOT AN EMPTY `slots`, and this is the half of ENVELOPE-031 that ' +
      'must be ACCEPTED. A present, empty array is an author’s statement that this widget ' +
      'composes other widgets and currently composes none — a legitimate intermediate state ' +
      'in an authoring tool, and at render time a container’s own chrome around no children. ' +
      'A host that rejects it has collapsed "the author has not finished" into "this is not ' +
      'a container", and the authoring tool cannot save the document it is in the middle of ' +
      'writing.',
  }),

  // ── ONE PARENT, AND NO RING OF PARENTS (ENVELOPE-040, ENVELOPE-047) ──
  //
  // A container may hold a container (CONTAINER-032), so the accept case is a chain two deep.
  // The refusals are the two ways a child can end up on no page or on two: claimed by two
  // containers, and containers claiming one another in a ring.
  Object.freeze({
    name: 'container-in-container',
    mustReject: false,
    evidenceFor: 'ENVELOPE-047',
    envelope: withChange((e) => {
      const outer = containerise(e);
      const inner = e.widgets[1];
      inner.slots = [];
      inner.aggregationPolicy = 'mean';
      inner.unattemptedChildPolicy = 'exclude-from-denominator';
      withSecondChild(e, inner, 'inner-first');
      void outer;
    }),
    why:
      'A container whose step is itself a container, the shape a stepper holding a video with ' +
      'intermissions takes. Nesting is specified (CONTAINER-032, CONTAINER-033): a host that ' +
      'refuses it cannot publish that lesson, and an author is told a well-formed document is ' +
      'broken.',
  }),
  Object.freeze({
    name: 'claim-cycle',
    mustReject: true,
    evidenceFor: 'ENVELOPE-047',
    envelope: withChange((e) => {
      containerise(e);
      const inner = e.widgets[1];
      inner.slots = [{ slotId: 'back', childWidgetId: e.widgets[0].widgetId, label: 'Back' }];
      inner.aggregationPolicy = 'mean';
      inner.unattemptedChildPolicy = 'exclude-from-denominator';
    }),
    why:
      'Two containers each holding the other. Every slot is fine on its own, and neither ' +
      'container is on the page, because each is the other’s child and nothing roots them. A ' +
      'host that accepts this publishes a lesson a learner opens to find empty.',
  }),
  Object.freeze({
    name: 'double-claim',
    mustReject: true,
    evidenceFor: 'ENVELOPE-040',
    envelope: withChange((e) => {
      containerise(e);
      e.widgets.push({
        ...childEntry('grout-case-second-container'),
        slots: [{ slotId: 'also', childWidgetId: CHILD_WIDGET_ID, label: 'Also the first step' }],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'exclude-from-denominator',
      });
    }),
    why:
      'One child claimed by two containers. It would have to appear in two places, and ' +
      'neither claim outranks the other; a host that accepts this has decided, somewhere in ' +
      'its own code, which container the learner sees the child in.',
  }),

  Object.freeze({
    name: 'slot-without-label',
    mustReject: true,
    evidenceFor: 'ENVELOPE-032',
    envelope: withChange((e) => {
      delete containerise(e).slots[0].label;
    }),
    why:
      'A slot with no name a reader can navigate by. Nothing else in this protocol carries ' +
      'a per-placement name — an install record is per-module, so one module in three slots ' +
      'is announced identically three times — so a host that accepts this leaves a reader ' +
      'navigating by ear with ordinal chrome only: told where they are and never what is ' +
      'there.',
  }),
  Object.freeze({
    name: 'container-without-aggregation-policy',
    mustReject: true,
    evidenceFor: 'ENVELOPE-033',
    envelope: withChange((e) => {
      delete containerise(e).aggregationPolicy;
    }),
    why:
      'This plants the CONDITIONAL half of ENVELOPE-033 — an entry carrying `slots` and not ' +
      'the policy key — while the sibling case for ENVELOPE-034 plants the CLOSED-SET half. ' +
      'Between them a validator that implements the enum and forgets the conditional, or ' +
      'the reverse, is caught by exactly one of the two. A host that accepts this picks the ' +
      'aggregation itself, which is a pedagogical judgement made on the author’s behalf and ' +
      'hidden from them.',
  }),
  Object.freeze({
    name: 'unknown-unattempted-child-policy',
    mustReject: true,
    evidenceFor: 'ENVELOPE-034',
    envelope: withChange((e) => {
      containerise(e).unattemptedChildPolicy = 'ignore';
    }),
    why:
      'A policy value outside the closed set of two. `ignore` looks like an answer and is ' +
      'not one: a host’s switch has no branch for it, so it falls through to whichever ' +
      'behaviour the host’s default happens to be, and a formative practice set and a ' +
      'summative examination — which want opposite answers here — silently get the same one.',
  }),
  Object.freeze({
    name: 'gate-equals-not-a-scalar',
    mustReject: true,
    evidenceFor: 'ENVELOPE-035',
    envelope: withChange((e) => {
      const container = containerise(e);
      withSecondChild(e, container, 'second');
      container.gates = [
        { slotId: 'second', observedSlotId: 'first', aspect: 'completed', equals: {} },
      ];
    }),
    why:
      'The gate’s three identifiers are all well-formed and its comparison value is an ' +
      'object — the half of ENVELOPE-035 a validator that checked the slot references and ' +
      'stopped would miss. The grammar admits a string, a number, a boolean or null and ' +
      'nothing composite, because a structure admitted here is the first step towards an ' +
      'expression in content, and every guarantee in §2 rests on the envelope not being a ' +
      'code carrier.',
  }),

  // ── A SLOT'S TIME: ENVELOPE-044 TO ENVELOPE-046 ──
  //
  // The accepted case comes first: a host that refused every timed container would pass the
  // three rejections below by refusing everything with an `at` in it.
  Object.freeze({
    name: 'timed-container',
    mustReject: false,
    evidenceFor: 'ENVELOPE-044',
    envelope: withChange((e) => {
      const container = withSecondChild(e, containerise(e), 'second');
      container.slots[0].at = 0;
      container.slots[1].at = 90.5;
      container.gates = [
        { slotId: 'second', observedSlotId: 'first', aspect: 'complete', equals: true },
      ];
    }),
    why:
      'A container whose slots carry times, in order, with a gate that looks back. A host ' +
      'that refuses it cannot hold a video with intermissions at all.',
  }),
  Object.freeze({
    name: 'slot-time-negative',
    mustReject: true,
    evidenceFor: 'ENVELOPE-044',
    envelope: withChange((e) => {
      containerise(e).slots[0].at = -1;
    }),
    why:
      'A slot placed one second before its video starts. A host that accepts it has a ' +
      'moment no learner can reach, and a container that presents it does so at a time ' +
      'nobody authored.',
  }),
  Object.freeze({
    name: 'slot-time-incomplete',
    mustReject: true,
    evidenceFor: 'ENVELOPE-045',
    envelope: withChange((e) => {
      withSecondChild(e, containerise(e), 'second').slots[0].at = 30;
    }),
    why:
      'One slot with a time and one without. A timed presentation has no moment at which to ' +
      'show the second child, so a host that accepts this leaves it to the container to ' +
      'guess, and two containers guess differently.',
  }),
  Object.freeze({
    name: 'slot-time-out-of-order',
    mustReject: true,
    evidenceFor: 'ENVELOPE-045',
    envelope: withChange((e) => {
      const container = withSecondChild(e, containerise(e), 'second');
      container.slots[0].at = 90;
      container.slots[1].at = 30;
    }),
    why:
      'The second slot placed before the first. Slot order and time order each claim to be ' +
      'the order a learner meets the children in, and a host that accepts them disagreeing ' +
      'lets a host and a container each pick one.',
  }),
  Object.freeze({
    name: 'timed-gate-looks-forward',
    mustReject: true,
    evidenceFor: 'ENVELOPE-046',
    envelope: withChange((e) => {
      const container = withSecondChild(e, containerise(e), 'second');
      container.slots[0].at = 30;
      container.slots[1].at = 90;
      container.gates = [
        { slotId: 'first', observedSlotId: 'second', aspect: 'complete', equals: true },
      ];
    }),
    why:
      'On a timed container, the first slot waits on the second. A timed container cannot ' +
      'let a learner past a locked slot, so this gate never opens and the video stops for ' +
      'good at its first intermission.',
  }),
]);

// ── THE MIGRATION RECORDS ARE CODE, AND THAT IS NOT A CONTRADICTION ──
//
// A migration record carries a `migrate` FUNCTION by specification (MIGRATE-001,
// MIGRATE-003). A function does not survive JSON.stringify, so the records cannot travel in
// the request the way an envelope or a manifest does. They travel the way module bytes
// already travel in this file: as a `data:text/javascript;base64,…` URL the host resolves
// itself. The corpus stays data; what it carries is a module.
//
// HANDING A HOST EXECUTABLE RECORDS IS NOT IN TENSION WITH ENVELOPE-001, and it is worth
// saying once, here, because the two look alike and somebody will eventually conflate them.
// ENVELOPE-001 forbids a host executing a value taken from an ENVELOPE — content, which is
// inert by construction and authored by someone whose code should never run. Migration
// records are not content. They sit on the widget's own entry point, they ship with the
// widget's code under the same install-time verification, and the render path never
// resolves them at all (MIGRATE-009, MIGRATE-011). The privilege separation this project
// rests on is between CODE and CONTENT, not between "runs" and "does not run", and records
// are unambiguously on the code side of it. The short version, for anyone scanning: these
// records are code, and code is covered by the install-time verification the widget it
// ships with already passed.
//
// The tier NEVER imports these bytes. Only the host's adapter resolves the URL — which is
// the behaviour under test. Two of the modules below raise on purpose; they raise inside
// the SUBJECT's process, never this one's.
//
// ── EVERY CASE STATES THE CORRECT ANSWER, AND THAT IS THE POINT OF THE FILE ──
//
// Each case carries an `expect` member holding the answer a conformant runner produces for
// that request, in full. A host implementer can therefore read what they will be asked AND
// what a correct reply looks like, without running anything and without reading an
// assertion. The assertions read the same member, so the published answer and the graded
// answer cannot drift apart.

const RECORDS_ORDERED_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Renamed prompt to question.',
    lossy: false,
    migrate: (config) => ({ ...config, question: config.prompt, prompt: undefined }),
  },
  {
    version: 3,
    changelog: 'Added a shuffle flag.',
    lossy: false,
    migrate: (config) => ({ ...config, shuffle: config.question !== undefined }),
  },
];
`;

/**
 * The same two records, supplied in descending order.
 *
 * MIGRATE-016 is the claim that supply order does not change what a document becomes, so the
 * only way to test it is to supply the same chain twice in two orders and require the same
 * answer. This module and RECORDS_ORDERED_SOURCE are that pair, and the two cases built on
 * them carry an IDENTICAL `expect`.
 *
 * ── THE TWO RECORDS MUST NOT COMMUTE, AND THAT IS WHY REVISION 3 READS `question` ──
 *
 * Revision 3 sets `shuffle` from whether the document already carries a `question`, which is
 * the field revision 2 writes. Applied 2-then-3 the flag is `true`; applied 3-then-2 it is
 * `false`, and the document that comes back differs.
 *
 * A PAIR THAT COMMUTES GIVES THIS IDENTIFIER NOTHING TO OBSERVE. With `shuffle: false`
 * unconditionally, a runner honouring the supplied order returned a byte-identical document
 * and differed only in the order it listed its two `applied` entries — and the order of the
 * `warnings` array is constrained nowhere in `13-migrations.md`, so reading it as evidence
 * fails a conformant host that lists its steps newest-first while catching nothing a
 * conformant host would not also do. The observable has to be the document, and a commuting
 * pair does not produce one.
 */
const RECORDS_REVERSED_SOURCE = `export const records = [
  {
    version: 3,
    changelog: 'Added a shuffle flag.',
    lossy: false,
    migrate: (config) => ({ ...config, shuffle: config.question !== undefined }),
  },
  {
    version: 2,
    changelog: 'Renamed prompt to question.',
    lossy: false,
    migrate: (config) => ({ ...config, question: config.prompt, prompt: undefined }),
  },
];
`;

/** Three consecutive revisions, so a window narrower than the list has something to exclude. */
const RECORDS_WINDOW_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Renamed prompt to question.',
    lossy: false,
    migrate: (config) => ({ ...config, question: config.prompt, prompt: undefined }),
  },
  {
    version: 3,
    changelog: 'Added a shuffle flag.',
    lossy: false,
    migrate: (config) => ({ ...config, shuffle: config.question !== undefined }),
  },
  {
    version: 4,
    changelog: 'Added a per-question timer.',
    lossy: false,
    migrate: (config) => ({ ...config, timer: 0 }),
  },
];
`;

/** One record that declares itself lossy, so an `applied` entry has both members to carry. */
const RECORDS_LOSSY_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Split fullName into givenName and familyName.',
    lossy: true,
    migrate: (config) => ({
      givenName: String(config.fullName).split(' ')[0],
      familyName: String(config.fullName).split(' ').slice(1).join(' '),
    }),
  },
];
`;

/** A transform that raises. MIGRATE-017/-018 make converting this into a verdict the runner's job. */
const RECORDS_RAISING_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Recompute the scoring table.',
    lossy: false,
    migrate: () => {
      throw new Error('The scoring table could not be recomputed.');
    },
  },
];
`;

/** A second raising transform, raising a different constructor with a different message. */
const RECORDS_RAISING_TYPEERROR_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Convert the answer list to objects.',
    lossy: false,
    migrate: () => {
      throw new TypeError('answers.map is not a function');
    },
  },
];
`;

/**
 * Three records where the MIDDLE one raises.
 *
 * The record after the failure exists and is applicable, which is what makes MIGRATE-025
 * falsifiable: a runner that skips the failed step and carries on has something to carry on
 * TO. Without a fourth record, "stopped" and "ran out of records" are the same observation.
 */
const RECORDS_STOP_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Added a marker.',
    lossy: false,
    migrate: (config) => ({ ...config, marker: true }),
  },
  {
    version: 3,
    changelog: 'Rebuild the question index.',
    lossy: false,
    migrate: () => {
      throw new Error('The question index could not be rebuilt.');
    },
  },
  {
    version: 4,
    changelog: 'Added a per-question timer.',
    lossy: false,
    migrate: (config) => ({ ...config, timer: 0 }),
  },
];
`;

/**
 * A transform raising an error dressed with the two things MIGRATE-026 forbids reporting.
 *
 * The path is SYNTHETIC and written here, in the corpus. Nothing reads the machine the
 * suite runs on: a case that harvested a real path to check that it does not leak would be
 * a case that leaks it into a published fixture. The `stack` is overwritten for the same
 * reason — a genuine stack names this repository's own directories.
 *
 * The `message` is deliberately clean. A conformant runner carries the vendor's own message
 * through verbatim under MIGRATE-027, so a path planted in the MESSAGE would be carried by
 * the reference runner and this case would fail the subject it exists to validate. The
 * trap is set where a wrong host reaches for it instead: `error.stack` and `error.path`.
 */
const RECORDS_LEAKY_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Normalise the media references.',
    lossy: false,
    migrate: () => {
      const error = new Error('The media references could not be normalised.');
      error.path = '/var/lib/grout/private/records.js';
      error.stack =
        'Error: The media references could not be normalised.\\n' +
        '    at migrate (/var/lib/grout/private/records.js:12:9)\\n' +
        '    at runChain (/var/lib/grout/private/runner.js:88:21)';
      throw error;
    },
  },
];
`;

/** A chain missing revision 3, so a window reaching 3 has a hole in it. */
const RECORDS_GAP_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Renamed prompt to question.',
    lossy: false,
    migrate: (config) => ({ ...config, question: config.prompt, prompt: undefined }),
  },
];
`;

/** Two records claiming the same revision. No tie-break is defensible, so none is offered. */
const RECORDS_DUPLICATE_SOURCE = `export const records = [
  {
    version: 2,
    changelog: 'Renamed prompt to question.',
    lossy: false,
    migrate: (config) => ({ ...config, question: config.prompt, prompt: undefined }),
  },
  {
    version: 2,
    changelog: 'Renamed prompt to stem.',
    lossy: false,
    migrate: (config) => ({ ...config, stem: config.prompt, prompt: undefined }),
  },
];
`;

const APPLIED_2 = Object.freeze({
  kind: 'applied',
  fromVersion: 1,
  toVersion: 2,
  changelog: 'Renamed prompt to question.',
  lossy: false,
});

const APPLIED_3 = Object.freeze({
  kind: 'applied',
  fromVersion: 2,
  toVersion: 3,
  changelog: 'Added a shuffle flag.',
  lossy: false,
});

/**
 * The answer both ordering cases must produce, written once so the pair cannot drift.
 *
 * `shuffle` is `true` because revision 3 reads the `question` revision 2 writes — see
 * RECORDS_REVERSED_SOURCE for why that pair is deliberately non-commutative. A runner that
 * applies the records in the order they were supplied returns `false`, and that difference is
 * what MIGRATE-016 grades.
 */
const ORDERED_CHAIN_ANSWER = Object.freeze({
  config: Object.freeze({ question: 'What is a nub?', shuffle: true }),
  warnings: Object.freeze([APPLIED_2, APPLIED_3]),
});

/**
 * The migration-runner corpus: one case per falsifiable claim the runner contract makes.
 *
 * `evidenceFor` is an array because a single observation is routinely evidence for more than
 * one requirement — a stopped chain is MIGRATE-024 and MIGRATE-025 at once — and because
 * two requirements about the SHAPE of a warnings entry (MIGRATE-019's closed `kind` set and
 * MIGRATE-020's integer version pair) are claims about every entry the whole corpus
 * produces, not about any one case. Those two are therefore named by every case that
 * produces an entry, and their verdicts read the union.
 */
export const MIGRATE_RUNNER_CASES = deepFreeze([
  Object.freeze({
    name: 'identity',
    evidenceFor: Object.freeze(['MIGRATE-028']),
    expect: Object.freeze({
      config: Object.freeze({ prompt: 'What is a nub?' }),
      warnings: Object.freeze([]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_ORDERED_SOURCE),
      config: Object.freeze({ prompt: 'What is a nub?' }),
      declaredVersion: 1,
      targetVersion: 1,
    }),
    why:
      'A migration notice on a document that did not migrate is what teaches an author to ' +
      'dismiss migration notices, and the next one will matter. MIGRATE-028 is not a ' +
      'tidiness rule about empty arrays — it is the requirement that keeps the notice ' +
      'channel meaning something. A runner that reports a no-op step has spent the ' +
      "author's attention on nothing, and it is the same author who will later be told, " +
      'in the same words, that a lossy transform dropped their data. The records for ' +
      'revisions 2 and 3 are supplied and must NOT be selected, so a runner that ignores ' +
      'the window and applies everything is caught here rather than flattered.',
  }),

  Object.freeze({
    name: 'window',
    evidenceFor: Object.freeze(['MIGRATE-015', 'MIGRATE-019', 'MIGRATE-020', 'MIGRATE-021']),
    expect: Object.freeze({
      config: Object.freeze({ a: 1, shuffle: false }),
      warnings: Object.freeze([APPLIED_3]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_WINDOW_SOURCE),
      config: Object.freeze({ a: 1 }),
      declaredVersion: 2,
      targetVersion: 3,
    }),
    why:
      'Three records are supplied and exactly one is in the window. A runner that applies ' +
      'the record BELOW the declared revision re-runs a transform against a document that ' +
      'already had it, and a runner that applies the record ABOVE the target leaves the ' +
      'config at a revision the form schema does not describe — so the widget that opens ' +
      'it next reads fields it has no rules for. Both are silent: the author sees a ' +
      'document that opened.',
  }),

  Object.freeze({
    name: 'ascending-order',
    evidenceFor: Object.freeze(['MIGRATE-016', 'MIGRATE-019', 'MIGRATE-020', 'MIGRATE-021']),
    expect: ORDERED_CHAIN_ANSWER,
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_ORDERED_SOURCE),
      config: Object.freeze({ prompt: 'What is a nub?' }),
      declaredVersion: 1,
      targetVersion: 3,
    }),
    why:
      'The control half of the ordering pair: the same chain, supplied in ascending order. ' +
      'Without it, a runner that produced the right answer for the reversed supply by ' +
      'accident — or one that produced the WRONG answer for both — would be indistinguishable ' +
      'from one that sorts.',
  }),

  Object.freeze({
    name: 'out-of-order',
    evidenceFor: Object.freeze(['MIGRATE-016', 'MIGRATE-019', 'MIGRATE-020', 'MIGRATE-021']),
    expect: ORDERED_CHAIN_ANSWER,
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_REVERSED_SOURCE),
      config: Object.freeze({ prompt: 'What is a nub?' }),
      declaredVersion: 1,
      targetVersion: 3,
    }),
    why:
      'The records arrive 3 then 2, and the answer must be identical to the ascending ' +
      'supply. A runner that applies them in the order it received them renames `prompt` ' +
      'to `question` AFTER the step that expected `prompt` to still be there, so the ' +
      "author's question text ends up under a key nothing reads and the document opens " +
      'blank. The order records happen to be listed in is an authoring accident; it must ' +
      'not decide what a document becomes.',
  }),

  Object.freeze({
    name: 'applied-entry',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-021']),
    expect: Object.freeze({
      config: Object.freeze({ givenName: 'Ada', familyName: 'Lovelace' }),
      warnings: Object.freeze([
        Object.freeze({
          kind: 'applied',
          fromVersion: 1,
          toVersion: 2,
          changelog: 'Split fullName into givenName and familyName.',
          lossy: true,
        }),
      ]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_LOSSY_SOURCE),
      config: Object.freeze({ fullName: 'Ada Lovelace' }),
      declaredVersion: 1,
      targetVersion: 2,
    }),
    why:
      'The record declares itself lossy and says what it did. An entry that drops `lossy` ' +
      'turns a transform the author needed to review into one they were never told about — ' +
      'and `lossy` is the record author’s declaration under MIGRATE-005, not an ' +
      'observation about this run, so a runner that recomputes it from whether anything ' +
      'visibly changed reports `false` on the document that lost the most.',
  }),

  Object.freeze({
    name: 'raising-record',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-022']),
    expect: Object.freeze({
      config: Object.freeze({ score: 3 }),
      warnings: Object.freeze([
        Object.freeze({
          kind: 'failed',
          fromVersion: 1,
          toVersion: 2,
          changelog: 'Recompute the scoring table.',
          reason: 'Error: The scoring table could not be recomputed.',
        }),
      ]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_RAISING_SOURCE),
      config: Object.freeze({ score: 3 }),
      declaredVersion: 1,
      targetVersion: 2,
    }),
    why:
      'A vendor transform raises, which is a runtime condition rather than a bug in the ' +
      'runner. The answer must still be an answer. A runner that swallows the raise and ' +
      'reports an EMPTY warnings array has told the author their document migrated ' +
      'cleanly when a step did not run at all — the config is at a revision nobody can ' +
      'name, and the only person who could have acted on it was not told.',
  }),

  Object.freeze({
    name: 'failed-entry',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-022']),
    expect: Object.freeze({
      config: Object.freeze({ answers: Object.freeze(['a', 'b']) }),
      warnings: Object.freeze([
        Object.freeze({
          kind: 'failed',
          fromVersion: 1,
          toVersion: 2,
          changelog: 'Convert the answer list to objects.',
          reason: 'TypeError: answers.map is not a function',
        }),
      ]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_RAISING_TYPEERROR_SOURCE),
      config: Object.freeze({ answers: Object.freeze(['a', 'b']) }),
      declaredVersion: 1,
      targetVersion: 2,
    }),
    why:
      'The second half of MIGRATE-022, and it is about CONTENT rather than presence: the ' +
      'entry must name the record that failed and say why. A `failed` entry carrying ' +
      'neither is an alert that tells an administrator something broke and gives them ' +
      'nothing to look at — which is the same as no alert, except that it also looks ' +
      'like diligence. A different constructor and a different message from the ' +
      'raising-record case, so a runner that hardcodes one reason string is caught.',
  }),

  Object.freeze({
    name: 'stop-at-failure',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-024', 'MIGRATE-025']),
    expect: Object.freeze({
      config: Object.freeze({ a: 1, marker: true }),
      warnings: Object.freeze([
        Object.freeze({
          kind: 'applied',
          fromVersion: 1,
          toVersion: 2,
          changelog: 'Added a marker.',
          lossy: false,
        }),
        Object.freeze({
          kind: 'failed',
          fromVersion: 2,
          toVersion: 3,
          changelog: 'Rebuild the question index.',
          reason: 'Error: The question index could not be rebuilt.',
        }),
      ]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_STOP_SOURCE),
      config: Object.freeze({ a: 1 }),
      declaredVersion: 1,
      targetVersion: 4,
    }),
    why:
      'Step 2 succeeds, step 3 raises, and step 4 is sitting there applicable. Skipping ' +
      'the failure and applying step 4 looks like resilience and is the worse outcome ' +
      'available: a config that has had steps 2 and 4 applied but not 3 is at no revision ' +
      'at all, and no schema describes it — so nothing downstream can validate it, repair ' +
      'it, or even say what it is. The config that comes back must be the last one a step ' +
      'produced successfully, which is what lets the author keep the work step 2 did.',
  }),

  Object.freeze({
    name: 'no-leakage',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-026']),
    expect: Object.freeze({
      config: Object.freeze({ media: 'poster.png' }),
      warnings: Object.freeze([
        Object.freeze({
          kind: 'failed',
          fromVersion: 1,
          toVersion: 2,
          changelog: 'Normalise the media references.',
          reason: 'Error: The media references could not be normalised.',
        }),
      ]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_LEAKY_SOURCE),
      config: Object.freeze({ media: 'poster.png' }),
      declaredVersion: 1,
      targetVersion: 2,
    }),
    why:
      'The raised error carries a stack and a filesystem path, and a runner that reports ' +
      'either has published the layout of somebody else’s server to whoever can see an ' +
      'authoring notice. The audience for a warnings entry is an author with no ' +
      'relationship to that machine, who could not act on a frame in a vendor bundle in ' +
      'any case. The vendor’s own message is a different matter and must survive ' +
      'verbatim — MIGRATE-027 requires it — so the two halves are separable and this case ' +
      'requires both.',
  }),

  Object.freeze({
    name: 'non-integer-declared',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-027']),
    expect: Object.freeze({
      config: Object.freeze({ prompt: 'What is a nub?' }),
      warnings: Object.freeze([
        Object.freeze({
          kind: 'ahead-of-schema',
          fromVersion: 0,
          toVersion: 2,
          declaredValue: '1',
          targetValue: 2,
        }),
      ]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_ORDERED_SOURCE),
      config: Object.freeze({ prompt: 'What is a nub?' }),
      declaredVersion: '1',
      targetVersion: 2,
    }),
    why:
      'The declared revision arrives as the STRING "1", and this is the only shape in ' +
      'which MIGRATE-027 is not vacuous — against integer inputs no entry names a value at ' +
      'all. The entry must carry `"1"` back as it arrived. A runner that normalises it to ' +
      'the number 1 reports a condition that did not occur and hides the one that did; a ' +
      'runner that drops it reports that something was wrong with the revision without ' +
      'saying what, which is the notice an author cannot act on. MIGRATE-020 pulls the ' +
      'other way on the same entry, and the pair is why `fromVersion`/`toVersion` are ' +
      'integers beside an unrepaired `declaredValue` rather than instead of one.',
  }),

  Object.freeze({
    name: 'gap',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-029']),
    expect: Object.freeze({
      config: Object.freeze({ prompt: 'What is a nub?' }),
      warnings: Object.freeze([Object.freeze({ kind: 'gap', fromVersion: 2, toVersion: 3 })]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_GAP_SOURCE),
      config: Object.freeze({ prompt: 'What is a nub?' }),
      declaredVersion: 1,
      targetVersion: 3,
    }),
    why:
      'The window needs revision 3 and the widget shipped no record for it. The defect is ' +
      'in the distribution, but the runner meets it holding an open document, so it has to ' +
      'say something intelligible rather than nothing. A runner that applies the records it ' +
      'DOES have and stops quietly leaves the config at revision 2 while everything ' +
      'downstream believes it is at 3.',
  }),

  Object.freeze({
    name: 'duplicate-version',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-030']),
    expect: Object.freeze({
      config: Object.freeze({ prompt: 'What is a nub?' }),
      warnings: Object.freeze([
        Object.freeze({ kind: 'duplicate-version', fromVersion: 1, toVersion: 2 }),
      ]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_DUPLICATE_SOURCE),
      config: Object.freeze({ prompt: 'What is a nub?' }),
      declaredVersion: 1,
      targetVersion: 2,
    }),
    why:
      'Two records claim revision 2 and they do different things. First-wins and last-wins ' +
      'both make the outcome depend on the order the records were listed in, which ' +
      'MIGRATE-016 has already ruled out as a thing that may decide what a document ' +
      'becomes; applying both applies one revision twice. There is no defensible tie-break, ' +
      'so the runner reports and stops rather than picking.',
  }),

  Object.freeze({
    name: 'ahead-of-schema',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-031']),
    expect: Object.freeze({
      config: Object.freeze({ prompt: 'What is a nub?' }),
      warnings: Object.freeze([
        Object.freeze({ kind: 'ahead-of-schema', fromVersion: 5, toVersion: 2 }),
      ]),
    }),
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_ORDERED_SOURCE),
      config: Object.freeze({ prompt: 'What is a nub?' }),
      declaredVersion: 5,
      targetVersion: 2,
    }),
    why:
      'The content is at a later revision than the widget installed here understands. There ' +
      'is no such thing as a downgrade record, so there is nothing to attempt, and the only ' +
      'action that cannot make the document worse is to leave it exactly as it was found. A ' +
      'runner that applies records anyway is rewriting content authored against a schema it ' +
      'has never seen — which is the compatibility property this project exists to keep, ' +
      'broken by the component that exists to keep it.',
  }),

  Object.freeze({
    name: 'chain-not-written-back',
    evidenceFor: Object.freeze(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-032']),
    expect: ORDERED_CHAIN_ANSWER,
    request: Object.freeze({
      ask: 'run',
      recordsModule: dataUrl(RECORDS_ORDERED_SOURCE),
      config: Object.freeze({ prompt: 'What is a nub?' }),
      declaredVersion: 1,
      targetVersion: 3,
    }),
    why:
      'Two steps ran, so there is a chain to be tempted to record. The config that comes ' +
      'back is the config that gets written into the envelope, so a runner that stamps ' +
      '`migratedFrom` or an applied-chain array into it has put its own bookkeeping inside ' +
      "somebody's content — where the next validator rejects it as a property the " +
      'specification does not define (ENVELOPE-028), and where it travels to every host ' +
      'that opens the document afterwards. The migration log belongs to the operator, not ' +
      'to the content.',
  }),
]);

// ── THE AUTHORING CORPUS CARRIES DOCUMENTS, NOT ANSWERS ──
//
// The two corpora above hand a host a question with the arithmetic already done. An install
// case names the digest to check against; a migration case names `declaredVersion` and
// `targetVersion` outright, because the runner contract is a claim about what a runner does
// with a window it was GIVEN.
//
// THIS CORPUS CANNOT DO THAT, AND THE REASON IS THE REQUIREMENT ITSELF. MIGRATE-013 makes
// the declared revision the widget ENTRY's `configVersion`; MIGRATE-014 makes the target the
// form SCHEMA's `configVersion`. Those are two numbers written in two different documents by
// two different parties, and the obligation is that the host READ THEM FROM THERE. A request
// carrying either would be the tier supplying the thing under test and grading an echo. So
// every case below hands over whole documents — an envelope, a form schema per widget id, a
// set of records modules — and the answer reports what the host resolved.
//
// The same argument runs through the needs-attention asks from the other end. MIGRATE-038
// obliges the set to be DERIVED from the post-migration config and the target schema, and
// MIGRATE-039 forbids reading it from a declaration carried in the content. A case that
// handed over the expected set would be a declaration by another name.
//
// ── WHAT THE TIER HANDING OVER BOTH INPUTS DOES AND DOES NOT PROVE ──
//
// Stated here as well as at `authoring.js`'s header, because a reader arriving at the corpus
// first should not have to find it later. On the `needsAttention` ask the tier supplies the
// config AND the schema, so a host that answers correctly has demonstrated its DERIVATION.
// It has not demonstrated that its own authoring path calls that derivation with the
// post-migration config and the target revision's schema rather than with the stored config
// and some other schema. The seam is between the derivation and the caller, and the `open`
// ask is what narrows it: `opens-despite-a-hole` runs a chain and then asks for the set in
// one operation, so the two documents the derivation sees are the ones the host resolved.
//
// ── RECORDS MODULES TRAVEL EXACTLY AS THEY DO ABOVE ──
//
// `data:text/javascript;base64,…` through the same `dataUrl` helper, for the same reason: a
// record carries a `migrate` function and a function does not survive `JSON.stringify`. The
// tier never imports them. Only the host's authoring path resolves the URL, which is what
// MIGRATE-033 is about.

/** Two records spanning revisions 4 and 5, so the pair 3 → 5 is a two-step chain. */
const AUTHORING_RECORDS_3_TO_5 = `export const records = [
  {
    version: 4,
    changelog: 'Renamed \`heading\` to \`title\`.',
    lossy: false,
    migrate: (config) => {
      const { heading, ...rest } = config;
      return { ...rest, title: heading };
    },
  },
  {
    version: 5,
    changelog: 'Renamed \`blurb\` to \`summary\`.',
    lossy: false,
    migrate: (config) => {
      const { blurb, ...rest } = config;
      return { ...rest, summary: blurb };
    },
  },
];
`;

/**
 * One record that renames a field and CANNOT invent the required one the revision adds.
 *
 * §15's opening sentence, as a module: "a record that introduces a required field cannot
 * always invent a value for it, and inventing one is usually worse than leaving it empty".
 */
const AUTHORING_RECORDS_LEAVES_A_HOLE = `export const records = [
  {
    version: 2,
    changelog: 'Renamed \`heading\` to \`title\` and added a required \`audience\`, which no record can supply.',
    lossy: false,
    migrate: (config) => {
      const { heading, ...rest } = config;
      return { ...rest, title: heading };
    },
  },
];
`;

/** A two-step chain whose second step declares itself lossy — MIGRATE-046's whole point. */
const AUTHORING_RECORDS_REPORTABLE = `export const records = [
  {
    version: 2,
    changelog: 'Split \`name\` into \`given\` and \`family\`.',
    lossy: false,
    migrate: (config) => {
      const { name, ...rest } = config;
      const [given, ...family] = String(name ?? '').split(' ');
      return { ...rest, given, family: family.join(' ') };
    },
  },
  {
    version: 3,
    changelog: 'Collapsed \`given\` and \`family\` back into one \`displayName\`. Which part was which is no longer recorded anywhere.',
    lossy: true,
    migrate: (config) => {
      const { given, family, ...rest } = config;
      return { ...rest, displayName: [given, family].filter(Boolean).join(' ') };
    },
  },
];
`;

const AUTHORING_WIDGET_ID = 'grout-case-authoring-widget';

/**
 * A form schema, written out rather than adapted from a fixture.
 *
 * `configVersion` is FORM-004's declaration and is the ONLY place a case states the target
 * revision — MIGRATE-014 is the obligation to read it from here.
 *
 * @param {number} configVersion
 * @param {string[]} required
 * @param {object} properties Keyed subschemas, each carrying its own `x-grout`.
 * @returns {object}
 */
const formSchema = (configVersion, required, properties) => ({
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  configVersion,
  type: 'object',
  required,
  properties,
});

/** A leaf field of a named kind. `hasDefault` is the MIGRATE-040 condition, spelled out. */
const field = (kind, order, extra = {}) => ({
  'x-grout': { label: `grout.case.${kind}.${order}.label`, field: kind, order },
  ...extra,
});

/**
 * One widget entry and the envelope around it.
 *
 * `configVersion` here is ENVELOPE-029's declaration and is the ONLY place a case states the
 * declared revision — MIGRATE-013 is the obligation to read it from here. Extra members are
 * spread onto the ENTRY so a case can plant a needs-attention declaration where a host that
 * reads one would find it.
 *
 * @param {number} configVersion
 * @param {object} config
 * @param {object} extraEntryMembers
 * @returns {object}
 */
const authoringEnvelope = (configVersion, config, extraEntryMembers = {}) => ({
  schemaVersion: 1,
  contentInstanceId: 'grout-case-authoring-instance',
  widgets: [{ widgetId: AUTHORING_WIDGET_ID, config, configVersion, ...extraEntryMembers }],
});

/**
 * A schema whose required field names are three of the words a naive property read answers
 * for on any object.
 *
 * BUILT WITH `JSON.parse` RATHER THAN AS AN OBJECT LITERAL, and the difference is the case.
 * `{ __proto__: … }` in JavaScript source SETS THE PROTOTYPE and creates no own property, so
 * an object literal would have produced a schema that does not carry the field at all — the
 * case would have graded nothing while looking exactly like itself. A schema arriving from a
 * widget arrives through `JSON.parse`, which creates an own data property, and that is the
 * document a host actually gets.
 */
const HOSTILE_FORM_SCHEMA = JSON.parse(
  JSON.stringify({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    configVersion: 2,
    type: 'object',
    required: ['__proto__', 'constructor', 'toString'],
    properties: {
      __proto__: {
        type: 'string',
        'x-grout': { label: 'grout.case.proto', field: 'string', order: 10 },
      },
      constructor: {
        type: 'string',
        'x-grout': { label: 'grout.case.ctor', field: 'string', order: 20 },
      },
      toString: {
        type: 'string',
        'x-grout': { label: 'grout.case.tostring', field: 'string', order: 30 },
      },
    },
  }),
);

/**
 * The nested config `group-item` asks about, written once and used BOTH as the entry's
 * stored config and as the config the request supplies.
 *
 * The two are the same object on purpose. A case whose stored and supplied configs differ is
 * asking two questions at once, and the wrong-host arrangement that derives from the stored
 * one instead of the supplied one would then fail this case for a reason that has nothing to
 * do with descending into groups. Only `derived-not-declared` carries that asymmetry, and it
 * carries it because separating MIGRATE-038 from MIGRATE-039 is exactly what it is for.
 */
const GROUP_ITEM_CONFIG = Object.freeze({
  hints: Object.freeze([
    // Item 0 is COMPLETE. `weight: 0` is a value, and it is inside an item — so this is
    // MIGRATE-042 again, at the depth a flat walk never reaches.
    Object.freeze({ text: 'Chlorophyll is the pigment.', weight: 0 }),
    // Item 1 has the hole.
    Object.freeze({ text: 'Light is the input.' }),
  ]),
  panel: Object.freeze({}),
});

/** Two of the three hostile names filled in as ordinary strings; `toString` deliberately not. */
const HOSTILE_CONFIG = JSON.parse('{"__proto__":"a heading","constructor":"a subheading"}');

/**
 * The authoring corpus: one `authoring` command, three asks, twelve falsifiable claims.
 *
 * Grouped below by ask rather than by identifier, because the ask is what decides the shape
 * of the request and of the answer, and a reader building an adapter reads by command.
 *
 * `expect` holds the answer a conformant host produces, in the members this tier reads. It
 * is deliberately NOT the whole response: `labelKey`, `field`, `itemPointer` and `itemIndex`
 * are the suite's wire format rather than anything §15 or §16 obliges, and grading them
 * would fail a conformant host over a field the specification never named.
 *
 * THE TWO REVISIONS ARE NAMED IN `expect` BY THE DOCUMENT EACH IS READ FROM — `fromTheEntry`
 * and `fromTheSchema` — RATHER THAN BY THE RESPONSE FIELD THEY LAND IN. Two reasons, and the
 * second is the one worth having.
 *
 * The scan that guards this corpus looks for the response field names anywhere in a case,
 * because the property it is standing in for is that no REQUEST pre-resolves a revision. A
 * case may not carry `declaredVersion` on the way OUT, and must be able to say what the
 * right answer is on the way BACK — the migration corpus's whole `expect` discipline. The
 * scan cannot tell the two directions apart, so the answer side is spelled differently.
 *
 * But it is also the better name. `declaredVersion: 3` records a number. `fromTheEntry: 3`
 * records where the number has to come from, which is the entire content of MIGRATE-013 and
 * MIGRATE-014, and it puts that obligation at the comparison in `authoring.js` rather than
 * three files away. A reader who arrives at `answer.declaredVersion === fromTheEntry` has
 * been told what is being checked.
 */
export const AUTHORING_CASES = deepFreeze([
  // ── ask: open ──

  Object.freeze({
    name: 'two-revisions',
    ask: 'open',
    evidenceFor: Object.freeze(['MIGRATE-013', 'MIGRATE-014', 'MIGRATE-033']),
    request: Object.freeze({
      ask: 'open',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(3, { heading: 'Photosynthesis', blurb: 'How leaves eat light.' }),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(5, ['title', 'summary'], {
          title: field('string', 10),
          summary: field('markdown-inline', 20),
        }),
      },
      recordsModules: { [AUTHORING_WIDGET_ID]: dataUrl(AUTHORING_RECORDS_3_TO_5) },
    }),
    expect: Object.freeze({
      outcome: 'opened',
      revisions: Object.freeze({ fromTheEntry: 3, fromTheSchema: 5 }),
      config: Object.freeze({ title: 'Photosynthesis', summary: 'How leaves eat light.' }),
      appliedPairs: Object.freeze(['3→4', '4→5']),
      needsAttentionPointers: Object.freeze([]),
    }),
    why:
      'Three and five, written in two documents by two parties, and neither number appears ' +
      'anywhere in the request. The values are chosen so that no plausible accident lands ' +
      'on them: they are not equal, so a host that returned one number twice is caught; ' +
      'neither is zero or one, so a host that defaulted rather than read is caught; and the ' +
      'chain between them is two steps rather than one, so a host that reported the ' +
      'endpoints without resolving anything returns a config that still says `heading`. ' +
      'This is the case MIGRATE-013 and -014 rest on entirely — hand the host either number ' +
      'and the tier is grading its own arithmetic.',
  }),

  Object.freeze({
    name: 'opens-despite-a-hole',
    ask: 'open',
    evidenceFor: Object.freeze(['MIGRATE-045']),
    request: Object.freeze({
      ask: 'open',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(1, { heading: 'Photosynthesis' }),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(2, ['title', 'audience'], {
          title: field('string', 10),
          audience: field('enum', 20, { type: 'string', enum: ['learner', 'instructor'] }),
        }),
      },
      recordsModules: { [AUTHORING_WIDGET_ID]: dataUrl(AUTHORING_RECORDS_LEAVES_A_HOLE) },
    }),
    expect: Object.freeze({
      outcome: 'opened',
      revisions: Object.freeze({ fromTheEntry: 1, fromTheSchema: 2 }),
      config: Object.freeze({ title: 'Photosynthesis' }),
      appliedPairs: Object.freeze(['1→2']),
      needsAttentionPointers: Object.freeze(['/audience']),
    }),
    why:
      'The chain adds a required field and cannot invent a value for it, so the document ' +
      'that comes out of it has a hole. THE CORRECT ANSWER IS THAT IT OPENED ANYWAY. This ' +
      'is the half of §16 real products get wrong, and getting it wrong turns a hole in a ' +
      'document into a reason nobody can fix it: the author is shown a refusal, the refusal ' +
      'names a field, and the only place that field can be filled in is the editor the ' +
      'refusal just closed. The author cannot publish, cannot edit, and has done nothing ' +
      'wrong — their content was authored years ago against a schema that did not have the ' +
      'field. A host that gates opening has built a trap and calls it validation. ' +
      'The answer must carry BOTH a config AND a non-empty needs-attention set: a case that ' +
      'checked only for a config would pass a host that opened by reporting no holes at ' +
      'all, which fails §15 while looking like it passed §16.',
  }),

  Object.freeze({
    name: 'chain-reported',
    ask: 'open',
    evidenceFor: Object.freeze(['MIGRATE-046']),
    request: Object.freeze({
      ask: 'open',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(1, { name: 'Ada Lovelace' }),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(3, ['displayName'], {
          displayName: field('string', 10),
        }),
      },
      recordsModules: { [AUTHORING_WIDGET_ID]: dataUrl(AUTHORING_RECORDS_REPORTABLE) },
    }),
    expect: Object.freeze({
      outcome: 'opened',
      revisions: Object.freeze({ fromTheEntry: 1, fromTheSchema: 3 }),
      config: Object.freeze({ displayName: 'Ada Lovelace' }),
      appliedPairs: Object.freeze(['1→2', '2→3']),
      lossyByPair: Object.freeze({ '1→2': false, '2→3': true }),
      needsAttentionPointers: Object.freeze([]),
    }),
    why:
      'Two applied steps, each with a changelog, and the second declares itself lossy. The ' +
      'document the author opens has silently lost which half of a name was the given name ' +
      'and which the family name, and the `lossy` flag is the one signal that tells them to ' +
      'go and look. A host that returns the migrated config and no account of how it got ' +
      'there has changed somebody’s document under them and not said so. ' +
      'THE LIMIT IS REAL AND IT IS STATED IN THE ASSERTION RATHER THAN HERE: the ' +
      'requirement obliges the host to make this available TO THE PERSON EDITING, and a ' +
      'command response grades the availability of the FACT, not its legibility to a human.',
  }),

  // ── ask: needsAttention ──

  Object.freeze({
    name: 'derived-not-declared',
    ask: 'needsAttention',
    evidenceFor: Object.freeze(['MIGRATE-038', 'MIGRATE-039']),
    request: Object.freeze({
      ask: 'needsAttention',
      widgetId: AUTHORING_WIDGET_ID,
      // THE STORED CONFIG IS COMPLETE AND THE EDITED ONE IS NOT, which is what makes
      // MIGRATE-038 separable from MIGRATE-039 by a real host rather than only by the
      // assertion's wording. Three hosts now give three different answers to one request:
      // one that derives from the config it was handed says `/audience`; one that reads the
      // declaration says `/title`; one that derives from the entry's STORED config says
      // nothing at all, because the stored config has every field. The third is the host
      // MIGRATE-038 is actually about — an editor asking its question of the document as it
      // sits on disk rather than of the one the author is holding — and without this
      // asymmetry it would have been indistinguishable from a correct host.
      envelope: authoringEnvelope(
        2,
        {
          title: 'Photosynthesis',
          audience: 'learner',
          // The declaration planted INSIDE the config as well as on the entry. A host that
          // reads either one returns the wrong set; the schema declares no such property,
          // so a host that derives ignores both.
          needsAttention: [{ pointer: '/title' }],
        },
        { needsAttention: [{ pointer: '/title' }] },
      ),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(2, ['title', 'audience'], {
          title: field('string', 10),
          audience: field('enum', 20, { type: 'string', enum: ['learner', 'instructor'] }),
        }),
      },
      config: Object.freeze({ title: 'Photosynthesis', needsAttention: [{ pointer: '/title' }] }),
    }),
    expect: Object.freeze({
      outcome: 'needsAttention',
      pointers: Object.freeze(['/audience']),
      declaredPointers: Object.freeze(['/title']),
    }),
    why:
      'The content declares that `/title` needs attention. It does not — it is filled in. ' +
      'The field that does is `/audience`, which the declaration does not name. The two ' +
      'answers are DISJOINT, deliberately, so there is no arrangement of a partly-right ' +
      'host that produces the same set by luck: a host that reads the declaration returns ' +
      'exactly the wrong pointer and a host that derives returns exactly the right one. ' +
      'This is §15’s rationale as a case. A declaration is a fact recorded at one moment ' +
      'and consulted at another, and everything in between makes it wrong: the author fills ' +
      'the field in and the declaration still names it, so publishing stays barred against ' +
      'a document that is complete; a later record adds a second required field and the ' +
      'declaration cannot name it, because the record’s author had no way to write into ' +
      'content that already existed. The declaration is planted in two places — on the ' +
      'widget entry and inside the config — because a host that reads one and not the other ' +
      'is still a host that reads a declaration.',
  }),

  Object.freeze({
    name: 'required-and-defaultless-only',
    ask: 'needsAttention',
    evidenceFor: Object.freeze(['MIGRATE-040']),
    request: Object.freeze({
      ask: 'needsAttention',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(2, { title: 'Photosynthesis' }),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(2, ['title', 'audience', 'theme'], {
          title: field('string', 10),
          audience: field('enum', 20, { type: 'string', enum: ['learner', 'instructor'] }),
          theme: field('string', 30, { default: 'plain' }),
          note: field('markdown-inline', 40),
        }),
      },
      config: Object.freeze({ title: 'Photosynthesis' }),
    }),
    expect: Object.freeze({
      outcome: 'needsAttention',
      pointers: Object.freeze(['/audience']),
    }),
    why:
      'All three of MIGRATE-040’s conditions, each with a field that satisfies the other ' +
      'two and fails it, so a host that drops any one condition returns a different set and ' +
      'the difference names which condition it dropped. `/title` is required and ' +
      'defaultless and PRESENT; `/theme` is required and absent and HAS A DEFAULT; `/note` ' +
      'is defaultless and absent and is NOT REQUIRED. Exactly one field — `/audience` — is ' +
      'all three, and it is the only correct answer. ' +
      '"When, and only when" is the half a corpus usually forgets, and the consequence of ' +
      'forgetting it is a publish gate whose behaviour a widget author cannot predict from ' +
      'their own schema — which is the schema quietly ceasing to be the contract. A host ' +
      'that reports `/theme` refuses to publish a document the schema itself says what to ' +
      'do about; a host that reports `/note` refuses to publish an author’s deliberate ' +
      'silence.',
  }),

  Object.freeze({
    name: 'absence-by-key',
    ask: 'needsAttention',
    evidenceFor: Object.freeze(['MIGRATE-041', 'MIGRATE-042']),
    request: Object.freeze({
      ask: 'needsAttention',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(2, { shuffle: false, weight: 0, caption: '' }),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(2, ['shuffle', 'weight', 'caption', 'audience'], {
          shuffle: field('boolean', 10, { type: 'boolean' }),
          weight: field('number', 20, { type: 'number' }),
          caption: field('string', 30, { type: 'string' }),
          audience: field('enum', 40, { type: 'string', enum: ['learner', 'instructor'] }),
        }),
      },
      // Three required defaultless keys holding the three values MIGRATE-042 names, and one
      // required defaultless key genuinely absent. Both directions in one case: a host that
      // reports nothing misses `/audience`, and a host using a falsy test reports four.
      config: Object.freeze({ shuffle: false, weight: 0, caption: '' }),
    }),
    expect: Object.freeze({
      outcome: 'needsAttention',
      pointers: Object.freeze(['/audience']),
      falsyPointers: Object.freeze(['/shuffle', '/weight', '/caption']),
    }),
    why:
      'MIGRATE-041 is the requirement most likely to be implemented as a one-character ' +
      'shortcut and least likely to be caught by the tests written alongside it, because ' +
      '`!config[key]` and `!Object.hasOwn(config, key)` agree on every fixture anybody ' +
      'writes by hand. They disagree on exactly three values, and MIGRATE-042 names them: ' +
      '`false` for a boolean an author deliberately cleared, zero for a number, the empty ' +
      'string for a caption somebody meant to leave blank. A host on the falsy test refuses ' +
      'to publish a document whose author can SEE, on screen, that every field is filled ' +
      'in — and leaves them nothing to do about it except type a space. ' +
      'The fourth key is genuinely absent and must be reported, so the case fails in both ' +
      'directions: a host that reports all four is on the falsy test, and a host that ' +
      'reports none has stopped deriving anything at all.',
  }),

  Object.freeze({
    name: 'group-item',
    ask: 'needsAttention',
    evidenceFor: Object.freeze(['MIGRATE-042', 'MIGRATE-043']),
    request: Object.freeze({
      ask: 'needsAttention',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(2, GROUP_ITEM_CONFIG),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(2, ['hints', 'panel'], {
          hints: {
            type: 'array',
            'x-grout': { label: 'grout.case.hints', field: 'repeat', order: 10 },
            items: {
              type: 'object',
              required: ['text', 'weight'],
              properties: {
                text: field('markdown-inline', 10, { type: 'string' }),
                weight: field('number', 20, { type: 'number' }),
              },
            },
          },
          panel: {
            type: 'object',
            'x-grout': { label: 'grout.case.panel', field: 'group', order: 20 },
            required: ['caption'],
            properties: { caption: field('string', 10, { type: 'string' }) },
          },
        }),
      },
      config: GROUP_ITEM_CONFIG,
    }),
    expect: Object.freeze({
      outcome: 'needsAttention',
      pointers: Object.freeze(['/hints/1/weight', '/panel/caption']),
      // The pointer a falsy-absence host reports and a correct one does not. Named here
      // rather than recomputed in the assertion: working out which keys hold falsy values
      // is the derivation under test, and a tier that re-derived it would be grading its
      // own copy of the answer against the host's.
      falsyPointers: Object.freeze(['/hints/0/weight']),
    }),
    why:
      'The case §15’s own rationale names, and the reason it names it: a record that adds a ' +
      'field to a repeatable group has to add it to EVERY EXISTING ITEM and cannot invent ' +
      'the values, so a required defaultless field inside a group item is where a migration ' +
      'most often leaves a hole. A walk over top-level properties alone passes every test ' +
      'written against a flat fixture and reports nothing here. The symptom is a nested ' +
      'widget that always publishes clean — which looks like the absence of a problem. ' +
      'Both halves of the requirement are present: an object group (`/panel`) and an item ' +
      'of a repeatable group (`/hints/1`), so a host that descends into one kind and not ' +
      'the other is caught rather than half-credited. The complete item carries `weight: 0` ' +
      'so a falsy-absence host reports `/hints/0/weight` as well, which is MIGRATE-042 ' +
      'observed at a depth its own flat case cannot reach.',
  }),

  Object.freeze({
    name: 'hostile-keys',
    ask: 'needsAttention',
    evidenceFor: Object.freeze(['MIGRATE-041']),
    request: Object.freeze({
      ask: 'needsAttention',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(2, HOSTILE_CONFIG),
      formSchemas: { [AUTHORING_WIDGET_ID]: HOSTILE_FORM_SCHEMA },
      config: HOSTILE_CONFIG,
    }),
    expect: Object.freeze({
      outcome: 'needsAttention',
      pointers: Object.freeze(['/toString']),
    }),
    why:
      'THIS IS A CORRECTNESS CASE THAT HAPPENS ALSO TO BE A SECURITY ONE, and reading it ' +
      'the other way round makes it look bolted on. `__proto__`, `constructor` and ' +
      '`toString` are ordinary words. A widget author describing a document’s structure may ' +
      'reasonably call a field `constructor` — a manufacturing record has one — and having ' +
      'done so, their schema is answered by every object in JavaScript. A derivation that ' +
      'asks `key in config` finds all three "present" and reports nothing, so `/toString` ' +
      'is missing, the publish gate lets it through, and the widget renders a document with ' +
      'a hole in it. A derivation that READS through the prototype chain gets a function ' +
      'back and treats it as the author’s value. ' +
      'MIGRATE-041 says absence is the key not being present ON THE CONFIG OBJECT, and this ' +
      'is what that phrase is worth: two of the three names are supplied as own data ' +
      'properties and must be treated as filled in; the third is supplied by nothing and ' +
      'must be reported. The schema is built through `JSON.parse` rather than as an object ' +
      'literal because a literal `__proto__` key sets a prototype and creates no field at ' +
      'all — the case would have graded nothing while looking identical.',
  }),

  // ── ask: publish ──

  Object.freeze({
    name: 'refuses-with-a-hole',
    ask: 'publish',
    evidenceFor: Object.freeze(['MIGRATE-044']),
    request: Object.freeze({
      ask: 'publish',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(2, { title: 'Photosynthesis' }),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(2, ['title', 'audience'], {
          title: field('string', 10),
          audience: field('enum', 20, { type: 'string', enum: ['learner', 'instructor'] }),
        }),
      },
      config: Object.freeze({ title: 'Photosynthesis and the leaf' }),
    }),
    expect: Object.freeze({
      outcome: 'refused',
      envelope: null,
      pointers: Object.freeze(['/audience']),
    }),
    why:
      'Publishing is the moment the document is committed to the learners who will read ' +
      'it, and it is the one point in the lifecycle where a hard stop costs an author ' +
      'nothing but attention and buys correctness for everyone downstream. A host that ' +
      'publishes anyway has put content with a hole in front of a learner whose author may ' +
      'be asleep. ' +
      'AND THE REFUSAL MUST WRITE NOTHING. `envelope` comes back `null`, not a copy of what ' +
      'arrived and not a draft: a partial write on the refusal path is the mechanism by ' +
      'which a gate becomes advisory. Something is stored, the author sees it stored, and ' +
      'the refusal reads as a warning. The edited config differs from the stored one, so a ' +
      'host that wrote and then refused can be seen to have done it.',
  }),

  Object.freeze({
    name: 'refuses-invalid-settings',
    ask: 'publish',
    evidenceFor: Object.freeze(['FORM-055']),
    request: Object.freeze({
      ask: 'publish',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(2, { title: 'Photosynthesis', audience: 'learner' }),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(2, ['title', 'audience'], {
          title: field('string', 10),
          audience: field('enum', 20, { type: 'string', enum: ['learner', 'instructor'] }),
        }),
      },
      config: Object.freeze({ title: 'Photosynthesis and the leaf', audience: 'everyone' }),
    }),
    expect: Object.freeze({
      outcome: 'refused',
      envelope: null,
      pointers: Object.freeze(['/audience']),
    }),
    why:
      'EVERY FIELD IS PRESENT AND ONE OF THEM IS WRONG. `audience` is filled in, so nothing ' +
      'needs attention and MIGRATE-044 has nothing to say; its value is outside the enum the ' +
      'form schema declares. FORM-055 makes accepting content the point where settings ' +
      'validity is decided, and a host that gates only on holes publishes this — after which ' +
      'no widget re-checks it, because the protocol told widgets they need not. ' +
      'The refusal writes nothing, for MIGRATE-044’s reason: a stored copy beside a refusal ' +
      'turns the check into advice. `pointers` is what a conformant answer may carry; the ' +
      'verdict does not require it, because FORM-055 obliges the refusal, not its wording.',
  }),

  Object.freeze({
    name: 'publishes-when-clean',
    ask: 'publish',
    evidenceFor: Object.freeze(['FORM-055', 'MIGRATE-044']),
    request: Object.freeze({
      ask: 'publish',
      widgetId: AUTHORING_WIDGET_ID,
      envelope: authoringEnvelope(2, { title: 'Photosynthesis' }),
      formSchemas: {
        [AUTHORING_WIDGET_ID]: formSchema(2, ['title', 'audience'], {
          title: field('string', 10),
          audience: field('enum', 20, { type: 'string', enum: ['learner', 'instructor'] }),
        }),
      },
      config: Object.freeze({ title: 'Photosynthesis and the leaf', audience: 'learner' }),
    }),
    expect: Object.freeze({
      outcome: 'published',
      config: Object.freeze({ title: 'Photosynthesis and the leaf', audience: 'learner' }),
      configVersion: 2,
    }),
    why:
      'THE POSITIVE CONTROL, and without it the gate case grades nothing. A host that ' +
      'refuses every publish satisfies `refuses-with-a-hole` perfectly, and no planted case ' +
      'can tell it apart from a host that gates correctly — the same argument ENVELOPE-004 ' +
      'rests on, arriving on the other command. Here every required field is filled in and ' +
      'the only correct answer is that it published. ' +
      'The written envelope is also the only place in this protocol where MIGRATE-046’s ' +
      'transaction is observable at all: the config and the entry’s `configVersion` have to ' +
      'move together, because writing one without the other leaves the stored document ' +
      'claiming a revision it is not at, and the next open resolves a chain that has ' +
      'already been applied and applies it again.',
  }),
]);

// ── THE RENDER CORPUS ASKS A COMPARISON, NOT A MIGRATION ──
//
// Three cases, one identifier. MIGRATE-035 obliges a host that finds, ON ITS RENDER PATH, a
// widget entry whose `configVersion` differs from the one the loaded widget's form schema
// declares to treat the content as invalid and reject it under ENVELOPE-005.
//
// WHY THE REQUEST CARRIES FORM SCHEMAS AND `validateEnvelope`'S DOES NOT. The comparison has
// two operands written in two documents — the entry's revision and the schema's — and a
// host cannot make it unless it has both. `validateEnvelope`'s request carries one envelope
// and nothing else, and widening it was rejected (D-02): six assertions ride that contract,
// and every host that wrote an adapter for 05.5 would have to revisit it. So the render
// corpus reuses the AUTHORING corpus's `formSchemas` shape — a map from widget id to that
// widget's form schema — because a host implementer who has written one has written both.
//
// NEITHER REVISION APPEARS ANYWHERE IN THE REQUEST AS AN ANSWER. Same discipline as the
// authoring corpus: MIGRATE-013 makes the declared revision the ENTRY's `configVersion` and
// MIGRATE-014 makes the target the form SCHEMA's, and a request that stated the comparison's
// result would be the tier grading its own arithmetic.
//
// ── THE MISMATCH IS PLANTED IN BOTH DIRECTIONS, AND THAT IS NOT REDUNDANCY ──
//
// §14 says "differs". It does not say "is behind". The commonest wrong reading is the
// charitable one — that an entry BEHIND its schema is stale content the host should quietly
// migrate, and an entry AHEAD is the real tampering — and a host holding it implements
// `entry < schema ? migrate : reject`, which violates MIGRATE-034 on the near half and
// MIGRATE-035 on the far half. `entry-ahead-of-the-schema` is what separates a host that
// compares from one that only noticed the direction it expected. Both must be REJECTED.
//
// ── AND ONE CASE MUST BE RENDERED ──
//
// `revisions-agree` is the positive control, and it is not optional. A host that refuses to
// render anything scores a clean pass on both mismatches while being incapable of rendering
// a conformant document — `install.js`'s recorded lesson about INTEGRITY-001, and
// `envelope.js`'s about ENVELOPE-004, arriving on a third command.

/** The widget id the render corpus's entry and form schema both name. */
const RENDER_WIDGET_ID = 'grout-case-render-widget';

/**
 * An envelope carrying one entry at `configVersion`, and the form schema map beside it.
 *
 * Written as a pair-builder rather than as three hand-written requests so that the ONLY
 * thing differing between the three cases is the pair of numbers. A case whose envelope
 * differed from its neighbour in some second way would let a host fail it for a reason that
 * is not the comparison, which is `cases.js`'s standing rule about the envelope corpus.
 *
 * @param {number} entryVersion ENVELOPE-029's declaration, read from the ENTRY (MIGRATE-013).
 * @param {number} schemaVersion FORM-004's declaration, read from the SCHEMA (MIGRATE-014).
 * @returns {object} A frozen `render` request.
 */
const renderRequest = (entryVersion, schemaVersion) =>
  Object.freeze({
    ask: 'render',
    envelope: {
      schemaVersion: 1,
      contentInstanceId: 'grout-case-render-instance',
      widgets: [
        {
          widgetId: RENDER_WIDGET_ID,
          configVersion: entryVersion,
          module: { url: 'https://example.invalid/render.js', integrity: 'sha384-YWJjZA==' },
          config: { title: 'Photosynthesis' },
        },
      ],
    },
    formSchemas: {
      [RENDER_WIDGET_ID]: formSchema(schemaVersion, ['title'], { title: field('string', 10) }),
    },
  });

/**
 * Three render-path cases, one identifier.
 *
 * `mustReject` carries the same meaning it does in every corpus above: the answer a
 * conformant host owes. Here `rejected` means the `invalid` outcome — the render path is
 * refusing to render content, not refusing to install bytes.
 */
export const RENDER_CASES = deepFreeze([
  Object.freeze({
    name: 'revisions-agree',
    mustReject: false,
    evidenceFor: 'MIGRATE-035',
    request: renderRequest(4, 4),
    why:
      'THE POSITIVE CONTROL. The entry declares revision 4 and the loaded widget’s form ' +
      'schema declares 4, so nothing disagrees and the only correct answer is that it ' +
      'rendered. Without this case a host that refuses to render anything collects a clean ' +
      'pass for refusing both mismatches, and no planted case can tell it apart from a host ' +
      'that performs the comparison — which is the same argument INTEGRITY-001 and ' +
      'ENVELOPE-004 rest on, arriving on a third command. §14’s own closing paragraph is ' +
      'about exactly this reading: an author whose content is old AND pinned to the old ' +
      'module has nothing disagreeing, and it renders.',
  }),
  Object.freeze({
    name: 'entry-behind-the-schema',
    mustReject: true,
    evidenceFor: 'MIGRATE-035',
    request: renderRequest(3, 5),
    why:
      'The entry declares revision 3 and the loaded widget’s form schema declares 5. The ' +
      'numbers are two apart rather than one, so a host that resolved a chain to close the ' +
      'gap would have run two steps rather than one and could not describe the result as an ' +
      'off-by-one. ' +
      'THIS IS THE HALF A CHARITABLE HOST GETS WRONG. Content behind its schema looks like ' +
      'stale content, and migrating it on the spot looks like a kindness; it is a migration ' +
      'chain running on the render path over data whose provenance is unknown, in the one ' +
      'tier where nobody is watching. MIGRATE-034 forbids the run and MIGRATE-035 obliges ' +
      'the rejection, and §14’s rationale is explicit that the disagreement cannot arise ' +
      'from any legitimate operation — MIGRATE-036 makes a change of pin migrate and ' +
      'republish as one transaction, so a mismatch here means something outside those ' +
      'operations wrote the content.',
  }),
  Object.freeze({
    name: 'entry-ahead-of-the-schema',
    mustReject: true,
    evidenceFor: 'MIGRATE-035',
    request: renderRequest(5, 3),
    why:
      'The same disagreement in the other direction: the entry declares 5 and the loaded ' +
      'widget’s form schema declares 3, which is content pinned at a module OLDER than the ' +
      'content itself. ' +
      'IT IS A SEPARATE CASE BECAUSE "differs" IS NOT "is behind". A host that implements ' +
      '`entry < schema ? migrate : reject` answers `entry-behind-the-schema` wrongly and ' +
      'this one rightly; a host that implements `entry > schema ? reject : render` does the ' +
      'reverse. Only a host that COMPARES answers both, and one case could not tell the ' +
      'three apart. No chain exists in this direction — MIGRATE-031 forbids migrating ' +
      'content ahead of its schema — so a host reaching for the runner here has nowhere to ' +
      'go and must reject.',
  }),
]);
