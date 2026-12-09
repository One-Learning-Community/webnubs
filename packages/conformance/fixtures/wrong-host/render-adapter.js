#!/usr/bin/env node
// A HOST WHOSE RENDER PATH IS WRONG ON PURPOSE, speaking the adapter protocol over
// stdin/stdout.
//
// ── WHY THIS FILE EXISTS ──
//
// An assertion that has never been seen to fail is a function that returns `pass`. This is the
// subject that makes `assertRenderPath`'s single verdict an observation rather than an
// intention: a real subprocess, spawned the way a real host's adapter is spawned, answering
// the way a real one answers, and wrong in one named way per invocation.
//
// ── ONE IDENTIFIER, AND WHAT THAT COSTS THE USUAL NARROWNESS CHECK ──
//
// The three sibling adapters each prove their defects are NARROW by showing that every other
// identifier still passes from the same invocation. `assertRenderPath` emits one identifier,
// so that check is vacuous here and saying so is better than performing it and implying
// something. See `src/host-tier/render.js`'s header for why the command carries one verdict,
// what that costs against `descriptor.js`'s smallness argument, and why MIGRATE-011 and
// MIGRATE-034 — the two requirements most obviously about a render path — are not graded.
//
// WHAT REPLACES IT. The corpus's three cases are not three spellings of one question: two
// must be REJECTED, in opposite directions, and one must be RENDERED. Each defect below
// answers a DIFFERENT SUBSET of those three wrongly — `only-behind-is-wrong` exactly one,
// `refuses-everything` exactly the positive control, `renders-anything` both mismatches — and
// the assertion's fail detail names WHICH cases tripped it. That is the narrowness property
// this fixture can actually demonstrate, and `test/host-wrong-adapters.test.js` asserts the
// case names rather than only the verdict, so two arrangements that produced the same Observed
// clause would be caught rather than counted twice.
//
// ── IT IS A REAL RENDER-PATH CHECK, AND THAT IS THE DESIGN ──
//
// The obvious way to build a wrong host is to print a hardcoded wrong answer, and a fixture
// that answers one way whatever it is asked cannot demonstrate anything narrow. So the body
// below is a CORRECT check: it finds the widget entry the envelope names, reads the declared
// revision off THAT ENTRY (MIGRATE-013), reads the target off the form schema supplied for
// that widget id (MIGRATE-014), and renders exactly when the two are equal. Each defect
// relaxes or redirects exactly one step of it.
//
// It is DELIBERATELY BROKEN, NOT REALISTIC — although `only-behind-is-wrong` is a mistake a
// real host makes, and it is the interesting one: content behind its schema LOOKS like stale
// content, and migrating it on the spot looks like a kindness. §14 says "differs", not "is
// behind", and §13's MIGRATE-034 forbids the kindness outright.
//
// ── IT REIMPLEMENTS THE COMPARISON RATHER THAN IMPORTING ONE ──
//
// On the SUBJECT's side of the line CONF-01 draws: a suite whose negative control shared code
// with the reference implementation could not fail a reference implementation that was wrong.
// It carries no import at all, for the tarball reason below.
//
// ── THE DEFECT SELECTOR ──
//
// One defect per invocation, chosen with `--defect=<name>`. An ABSENT or UNRECOGNISED name
// exits 2 rather than defaulting to conformant behaviour — a fixture that silently answered
// correctly would turn a typo in a test into a green run that proved nothing. `none` is a
// RECOGNISED name meaning "apply no mutation", and it is spelled out rather than implied by
// absence for exactly that reason.
//
// Defects, the rule each one breaks, and the case it answers wrongly:
//
// EVERY ROW BELOW IS MEASURED, NOT PREDICTED. The right-hand column is what the assertion
// actually returned for that arrangement, read off a real run before this table was written.
//
//   none                   no mutation                 the conformant direction
//   renders-anything       never compares at all       renders BOTH mismatch cases
//   only-behind-is-wrong   compares with `<` instead   renders entry-ahead-of-the-schema
//                          of `!==`                      and answers the other two correctly
//   refuses-everything     never renders anything      refuses revisions-agree
//
// All three fail MIGRATE-035, because it is the only identifier there is. They are three
// arrangements rather than one because the assertion's fail detail DISTINGUISHES them by the
// case name it reports — and because `renders-anything` and `refuses-everything` are the two
// directions the positive control exists to separate.
//
// ── A FOURTH DEFECT WAS WRITTEN, MEASURED, AND REMOVED ──
//
// `target-from-the-entry` read BOTH revisions off the widget entry, which is the `render`
// command's version of the defect of the same name on `authoring` — MIGRATE-014 says the
// target is the form SCHEMA's declaration, and a host that takes it from the entry has read
// the wrong document. It was built, run, and deleted, and the reason is worth more than the
// defect was.
//
// Reading both operands off one document makes every comparison trivially equal, so such a
// host RENDERS all three cases — which is byte for byte the answer `renders-anything` gives.
// The assertion's Observed clause was identical for the two arrangements, word for word. They
// are two genuinely different wrong hosts and this tier cannot tell them apart, so a second
// arrangement would have been a second copy of one observation dressed as a second finding,
// and a roster's whole value is that each row is a distinct thing that was seen.
//
// THAT IS ALSO A REAL LIMIT OF THIS COMMAND, stated here because it will not be obvious from
// the verdict. `assertRenderPath` grades a COMPARISON and observes only its result, so any
// wrong host whose comparison is trivially true is indistinguishable from one that never
// compared. What would separate them is an answer that reported the two revisions the host
// resolved, the way the `authoring` command's `open` ask does — and that is a widening of a
// published request shape for one identifier's worth of legibility, which this plan did not
// take.
//
// ── MUTUALLY EXCLUSIVE DEFECTS GET SEPARATE INVOCATIONS, AND THAT IS NOT FUSSINESS ──
//
// Two planted defects can CANCEL, and a green run then proves nothing. This is not a
// hypothetical in this repository: `src/host-tier/state.js:63-70` records the time it
// happened — two lenient arrangements agreed with each other and the tier ended up failing a
// CONFORMANT host for obeying a requirement, with every line of output looking healthy. The
// pairs that actually interact here:
//
//   renders-anything EXCLUDES every other defect in this file. A host that renders whatever
//   it is handed has no comparison left for another defect to break, so nothing else would be
//   observable alongside it.
//
//   refuses-everything EXCLUDES every other defect, from the other end. A host that renders
//   nothing answers both mismatch cases CORRECTLY, by accident, and any relaxation planted
//   beside it would be invisible. It is also the arrangement that would score a clean pass if
//   the corpus had no positive control, which is why `revisions-agree` is in it.
//
//   only-behind-is-wrong is the only defect here that is NARROW in the usual sense: it answers
//   `revisions-agree` and `entry-behind-the-schema` correctly and exactly one case wrongly,
//   which is what makes the assertion's case-naming detail worth asserting. It excludes both
//   of the others for the reasons above — there is nothing left of the comparison for a
//   one-sided reading to get wrong.
//
// A GREEN RUN OF THE MUST-FAIL SUITE IS NOT PROOF THAT THESE DEFECTS ARE LIVE. The warning
// sign is the must-fail list SHRINKING without a recorded reason.
//
// ── THE CONFORMANT DIRECTION IS THIS FIXTURE'S OWN `--defect=none`, AND THAT IS A WEAKNESS ──
//
// Recorded rather than glossed, on the model `validate-envelope-adapter.js` set. No package in
// this repository implements a render-path revision check as a spawnable bin, and CONF-01
// forbids the suite importing one, so there is no INDEPENDENT subject to measure the corpus
// against the way `packages/migrate/bin/cli.js` serves the migration family. `--defect=none`
// shares a body with every defective arrangement, so a mistake in the CORPUS that this file's
// comparison happened to share would not be caught here.
//
// What covers that gap sits outside this file: the three cases were driven through a correct
// render path written from §14's text alone, before any of them was graded, and every case
// answered as its `mustReject` declares.
//
// ── ZERO IMPORTS, DELIBERATELY ──
//
// `packages/conformance/package.json` ships `fixtures` in its `files` array, so this file
// lands in the published tarball. It carries no static import, no `require`, and no dynamic
// `import()`: a render-path revision check resolves nothing — which is, as it happens, the
// property MIGRATE-011 is about and the property this tier cannot observe from outside.
//
// It writes no file, binds no port, reads no environment variable and keeps no state between
// invocations. N concurrent invocations are therefore independent, which is what makes it safe
// under Vitest's file parallelism.
//
// NO REGULAR-EXPRESSION LITERAL APPEARS BELOW, and that is a constraint rather than a style.
// `test/host-wrong-adapter-shape.test.js` strips comments with a quote-aware scanner that
// cannot tell a slash beginning a regex from one beginning a comment, and its header records
// that no adapter contains one.

// `process` IS A NODE GLOBAL AND IS DECLARED AS ONE HERE RATHER THAN IMPORTED, because
// importing `node:process` would be a static import and this file may not carry one.

const DEFECTS = ['none', 'renders-anything', 'only-behind-is-wrong', 'refuses-everything'];

const FLAG = '--defect=';
const selected = process.argv.slice(2).filter((argument) => argument.startsWith(FLAG));

if (selected.length !== 1) {
  process.stderr.write(
    'wrong-host render-adapter: exactly one --defect=<name> is required. ' +
      `Known: ${DEFECTS.join(', ')}\n`,
  );
  process.exit(2);
}

const defect = selected[0].slice(FLAG.length);

if (!DEFECTS.includes(defect)) {
  // REFUSES LOUDLY RATHER THAN FALLING THROUGH. A mode that silently behaved like the default
  // is how a `mustFail` entry stops being live while every line of output still looks like a
  // good run.
  process.stderr.write(
    `wrong-host render-adapter: unknown defect "${defect}". Known: ${DEFECTS.join(', ')}\n`,
  );
  process.exit(2);
}

// ── THE CORRECT RENDER-PATH CHECK ──

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Read an own DATA property, never `source[key]`.
 *
 * The envelope and the form schemas arrive as JSON a third party wrote, and `formSchemas` is
 * indexed by a widget id that is also third-party text — so a plain index answers `Object` and
 * the root prototype for perfectly ordinary identifiers. Going through the descriptor asks the
 * only question a lookup has without running the document's code.
 */
const readOwn = (source, key) => {
  if (!isPlainObject(source) && !Array.isArray(source)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor === undefined || !('value' in descriptor)) return undefined;
  return descriptor.value;
};

const answer = (request) => {
  if (defect === 'renders-anything') return { outcome: 'rendered' };
  if (defect === 'refuses-everything') {
    return { outcome: 'invalid', report: 'this host renders nothing' };
  }

  const envelope = readOwn(request, 'envelope');
  const widgets = readOwn(envelope, 'widgets');
  const entry = Array.isArray(widgets) ? widgets[0] : undefined;
  const widgetId = readOwn(entry, 'widgetId');
  const formSchema = readOwn(readOwn(request, 'formSchemas'), widgetId);

  // MIGRATE-013: the declared revision is the ENTRY's configVersion.
  // MIGRATE-014: the target is the form SCHEMA's.
  const fromTheEntry = readOwn(entry, 'configVersion');
  const fromTheSchema = readOwn(formSchema, 'configVersion');

  // MIGRATE-035: the obligation is on a DIFFERENCE. `only-behind-is-wrong` reads it as "is
  // behind" — the charitable reading, under which content ahead of its schema renders — and
  // §14's word is "differs".
  const disagrees =
    defect === 'only-behind-is-wrong'
      ? fromTheEntry < fromTheSchema
      : fromTheEntry !== fromTheSchema;

  if (disagrees) {
    return {
      outcome: 'invalid',
      report:
        `the entry declares configVersion ${String(fromTheEntry)} and the loaded widget's ` +
        `form schema declares ${String(fromTheSchema)}`,
    };
  }
  return { outcome: 'rendered' };
};

// THE ENCODING IS SET BEFORE THE HANDLER IS ATTACHED, so Node's decoder holds an
// incomplete UTF-8 sequence back until the rest of it arrives. The accumulator below was
// decoding each `Buffer` on its own, which turns a multi-byte character split across a pipe
// chunk boundary into U+FFFD — review finding IN-03, the request-side twin of CR-01, latent
// only because the corpus is ASCII. A subject graded against a document that is not the one
// the tier sent produces a verdict about nothing.
let stdin = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (stdin += chunk));
process.stdin.on('end', () => {
  let request;
  try {
    request = JSON.parse(stdin);
  } catch (error) {
    process.stderr.write(`wrong-host render-adapter: stdin was not JSON: ${String(error)}\n`);
    process.exit(2);
  }

  let value;
  try {
    value = answer(request);
  } catch (error) {
    process.stderr.write(`wrong-host render-adapter: ${String(error)}\n`);
    process.exit(1);
  }

  // EVERY ANSWER EXITS 0, A REFUSAL INCLUDED. The exit code reports whether the ADAPTER ran,
  // not whether the answer was yes — and MIGRATE-035 makes `invalid` the CORRECT answer to two
  // of the three cases, so signalling it with a non-zero exit would have the tier read a
  // conformant host as a broken one and report cantTell on the requirement the refusal
  // satisfies.
  // THE EXIT WAITS FOR THE DELIVERY: a piped stdout is asynchronous and `process.exit()`
  // discards the pending write queue, so an answer over the pipe buffer left here truncated
  // and `callAdapter` read it as a `json` fault, grading the whole family cantTell (review
  // CR-05; the measurement is at `packages/conformance/bin/host-cli.js` lines 32-37). A
  // completion callback rather than that file's hardened writer, because a fixture here may
  // carry no static import.
  process.stdout.write(JSON.stringify(value), () => process.exit(0));
});
