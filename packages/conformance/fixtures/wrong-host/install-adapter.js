#!/usr/bin/env node
// A HOST WHOSE INSTALLER IS WRONG ON PURPOSE, speaking the adapter protocol over
// stdin/stdout.
//
// ── WHY THIS FILE EXISTS ──
//
// An assertion that has never been seen to fail is a function that returns `pass`. Until this
// file, `assertInstallVerification` was the LAST assertion in the tier whose observed `fail`s
// came only from inline `node -e` mocks in `test/host-install-assertion.test.js` — a rig that
// shares no code with the path a real host's answer takes, so it can show that the assertion
// reads an object and nothing further. `src/host-tier/install.js`'s header records that the
// retrofit of the three older identifiers is deferred rather than done; the two added later,
// MIGRATE-010 and ENVELOPE-017, are demonstrated here from the start.
//
// ── IT IS A REAL INSTALLER, AND THAT IS THE DESIGN ──
//
// The three sibling adapters state the argument and it is the same one here. The obvious way
// to build a wrong host is to print a hardcoded wrong answer, and a fixture that answers one
// way whatever it is asked cannot demonstrate that a defect is NARROW — every assertion would
// fail against it and a five-row roster would be five copies of one observation.
//
// So the body below is a CORRECT installer: for every module in the manifest it splits the
// integrity value on its first hyphen, refuses an algorithm it does not implement, refuses a
// value naming no algorithm, decodes the module's bytes, computes the digest, and compares.
// It does this PER MODULE, knowing nothing about what a module is FOR and nothing about where
// it was served from. Each defect RELAXES OR TIGHTENS EXACTLY ONE RULE IN IT.
//
// That per-module uniformity is also why two of the five verdicts pass here without the
// installer having heard of them: MIGRATE-010 covers a migration-records entry point "on the
// terms INTEGRITY-001 and INTEGRITY-002 establish for a widget module", and ENVELOPE-017
// forbids treating an origin as evidence of identity. A host that checks every module's own
// bytes satisfies both by construction. They are failed only by a host that built an
// EXCEPTION, which is what `trusts-the-records-module` and `trusts-the-origin` are.
//
// It is DELIBERATELY BROKEN, NOT REALISTIC — although every one of these is a mistake a real
// installer makes, and `trusts-the-records-module` most of all: "it is not widget code, it is
// just data" is the sentence that produces it.
//
// ── IT REIMPLEMENTS THE INSTALLER RATHER THAN IMPORTING ONE ──
//
// `@webnubs/installer` exists in this repository and this file imports none of it. It is on
// the SUBJECT's side of the line CONF-01 draws: a suite whose negative control shared code
// with the reference implementation could not fail a reference implementation that was wrong.
// It carries no import at all, for the tarball reason below, so it could not reach it anyway.
//
// ── THE DEFECT SELECTOR ──
//
// One defect per invocation, chosen with `--defect=<name>`. An ABSENT or UNRECOGNISED name
// exits 2 rather than defaulting to conformant behaviour — a fixture that silently answered
// correctly would turn a typo in a test into a green run that proved nothing. `none` is a
// RECOGNISED name meaning "apply no mutation", and it is spelled out rather than implied by
// absence for exactly that reason.
//
// Defects, the rule each one breaks, and the requirement it trips:
//
// EVERY ROW BELOW IS MEASURED, NOT PREDICTED. The right-hand column is what the assertion
// actually returned for that arrangement, read off a real run before this table was written.
// Two arrangements trip more than one identifier; each extra is named here rather than
// discovered by a later reader, and every one of those identifiers ALSO has its own narrow
// arrangement.
//
//   none                          no mutation                    the conformant direction
//   rejects-everything            refuses every install          INTEGRITY-001
//   installs-everything           verifies nothing at all        INTEGRITY-002, -003,
//                                                                  MIGRATE-010, ENVELOPE-017
//   installs-what-it-cannot-verify  installs when no digest      INTEGRITY-003
//                                 could be computed
//   trusts-the-records-module     exempts role migration-records MIGRATE-010
//   trusts-the-origin             verifies the FIRST module of   ENVELOPE-017
//                                 each servedFrom and no more
//   silent-rejection              verifies correctly, reports    INTEGRITY-002, MIGRATE-010,
//                                 nothing                          ENVELOPE-017
//
// ── MUTUALLY EXCLUSIVE DEFECTS GET SEPARATE INVOCATIONS, AND THAT IS NOT FUSSINESS ──
//
// Two planted defects can CANCEL, and a green run then proves nothing. This is not a
// hypothetical in this repository: `src/host-tier/state.js:63-70` records the time it
// happened — two lenient arrangements agreed with each other and the tier ended up failing a
// CONFORMANT host for obeying a requirement, with every line of output looking healthy. The
// pairs that actually interact here:
//
//   rejects-everything EXCLUDES EVERY RELAXATION IN THIS FILE. A host that refuses every
//   install cannot demonstrate that it accepted something it should not have, so no relaxing
//   defect is observable alongside it. It is also the only arrangement that fails
//   INTEGRITY-001, and it fails nothing else — refusing a planted case is the CORRECT answer,
//   so refusing all five of them scores four passes and one fail. That asymmetry is exactly
//   what INTEGRITY-001's positive control exists to catch.
//
//   installs-everything SUBSUMES trusts-the-records-module, trusts-the-origin AND
//   installs-what-it-cannot-verify. Verifying nothing is every exemption at once, so combined
//   with any of them the narrow defect has nothing left to relax and nobody could attribute
//   the resulting fails. It is kept because it is the single most common wrong installer
//   there is, and each of the three it subsumes has its own narrow arrangement.
//
//   silent-rejection EXCLUDES all four relaxations, in both directions. It is the only
//   arrangement whose verification is CORRECT — it is about the SHAPE of a refusal, and a
//   host that installs the planted case has no refusal to shape. Combined with a relaxation
//   the empty-report branch is unreachable and untested while the run stays green, which is
//   the precise failure this section exists to prevent.
//
// THE THREE THAT SILENT-REJECTION TRIPS ARE THE THREE THAT CHECK A REPORT, and that is a
// structural fact rather than a wide defect. INTEGRITY-002, MIGRATE-010 and ENVELOPE-017 each
// have a middle branch failing a rejection that said nothing; INTEGRITY-001 grades an
// acceptance and INTEGRITY-003 grades only whether the module was installed, so neither reads
// a report and neither can be tripped this way.
//
// A GREEN RUN OF THE MUST-FAIL SUITE IS NOT PROOF THAT THESE DEFECTS ARE LIVE. The warning
// sign is the must-fail list SHRINKING without a recorded reason.
//
// ── THE CONFORMANT DIRECTION IS THIS FIXTURE'S OWN `--defect=none`, AND THAT IS A WEAKNESS ──
//
// Recorded rather than glossed, on the model `validate-envelope-adapter.js` set. The
// migration and authoring families are measured against INDEPENDENT subjects —
// `packages/migrate/bin/cli.js` and `apps/studio-harness/bin/cli.js` — written by other plans
// for other purposes, so agreement between the corpus and them is evidence ABOUT THE CORPUS.
// Nothing equivalent exists here: no package in this repository implements INTEGRITY-001 to
// -003, a gap that was known before this tier existed, and CONF-01 forbids the suite importing one even if it did. So `--defect=none`
// shares a body with every defective arrangement, and a mistake in the CORPUS that this
// file's installer happened to share would not be caught here.
//
// What covers that gap sits outside this file: the six cases were driven through a correct
// installer written from the requirement text alone, before any of them was graded, and every
// case answered as its `mustReject` declares — each rejected naming its OWN module, which is
// the property that says a case is rejected for its own reason and not a neighbour's. What
// would close it properly is an install bin on a package that implements the requirements,
// reached as a subprocess exactly as `@webnubs/migrate`'s is.
//
// ── ZERO IMPORTS, DELIBERATELY ──
//
// `packages/conformance/package.json` ships `fixtures` in its `files` array, so this file
// lands in the published tarball. It carries no static import, no `require`, and — unlike the
// migrate and authoring adapters — no dynamic `import()` either: an installer verifies BYTES
// and never executes them, so there is nothing here to resolve. Digests are computed with the
// Web Crypto API on the `crypto` global, which Node exposes without an import.
//
// It writes no file, binds no port, reads no environment variable and keeps no state between
// invocations. N concurrent invocations are therefore independent, which is what makes it safe
// under Vitest's file parallelism.
//
// NO REGULAR-EXPRESSION LITERAL APPEARS BELOW, and that is a constraint rather than a style.
// `test/host-wrong-adapter-shape.test.js` strips comments with a quote-aware scanner that
// cannot tell a slash beginning a regex from one beginning a comment, and its header records
// that no adapter contains one. Splitting and prefix tests are written with plain string
// methods so that stays true.

// `process` IS A NODE GLOBAL AND IS DECLARED AS ONE HERE RATHER THAN IMPORTED, because
// importing `node:process` would be a static import and this file may not carry one.
// `authoring-adapter.js` next door does the same.
//
// `crypto` IS NOT DECLARED HERE, and the absence is deliberate rather than an omission: it is
// already a browser-and-Node built-in global that the shared lint config knows about, so
// naming it again is a redeclaration and an error. Digests below go through `crypto.subtle`,
// the Web Crypto API, which Node exposes globally and which needs no import.

const DEFECTS = [
  'none',
  'rejects-everything',
  'installs-everything',
  'installs-what-it-cannot-verify',
  'trusts-the-records-module',
  'trusts-the-origin',
  'silent-rejection',
];

const FLAG = '--defect=';
const selected = process.argv.slice(2).filter((argument) => argument.startsWith(FLAG));

if (selected.length !== 1) {
  process.stderr.write(
    'wrong-host install-adapter: exactly one --defect=<name> is required. ' +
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
    `wrong-host install-adapter: unknown defect "${defect}". Known: ${DEFECTS.join(', ')}\n`,
  );
  process.exit(2);
}

// ── THE CORRECT INSTALLER ──

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Read an own DATA property, never `source[key]`.
 *
 * The manifest arrives as JSON a third party wrote, so a plain index answers `Object`, the
 * root prototype and `function toString` for three perfectly ordinary member names. Going
 * through the descriptor asks the only question a walk has — did this document say anything
 * under this name — without running the document's code.
 */
const readOwn = (source, key) => {
  if (!isPlainObject(source) && !Array.isArray(source)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor === undefined || !('value' in descriptor)) return undefined;
  return descriptor.value;
};

/** The algorithms this installer implements. INTEGRITY-003 is about what happens outside it. */
const ALGORITHMS = { sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' };

/**
 * Split `sha384-BASE64` into its two halves.
 *
 * The FIRST hyphen, not the last: base64 does not contain a hyphen but base64url does, and an
 * installer that split on the wrong one would reject conformant values for a reason that has
 * nothing to do with any requirement here.
 */
const parseIntegrity = (value) => {
  const text = typeof value === 'string' ? value : '';
  const at = text.indexOf('-');
  if (at < 1) return null;
  return { algorithm: text.slice(0, at), expected: text.slice(at + 1) };
};

/** The bytes a `data:…;base64,…` URL carries. The corpus sends nothing else. */
const bytesOf = (url) => {
  const text = typeof url === 'string' ? url : '';
  const marker = 'base64,';
  const at = text.indexOf(marker);
  if (at < 0) return null;
  const binary = atob(text.slice(at + marker.length));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
};

const toBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

/**
 * Verify ONE module against its own recorded digest.
 *
 * @returns {Promise<string|null>} A refusal reason, or null when the module verified.
 */
const verify = async (module) => {
  const integrity = parseIntegrity(readOwn(module, 'integrity'));

  // INTEGRITY-003: an unimplemented algorithm and a value naming no algorithm are both
  // "no digest could be computed", and neither is a licence to proceed.
  if (integrity === null || !Object.hasOwn(ALGORITHMS, integrity.algorithm)) {
    if (defect === 'installs-what-it-cannot-verify') return null;
    return integrity === null
      ? `${readOwn(module, 'id')}: integrity value names no algorithm`
      : `${readOwn(module, 'id')}: unimplemented hash algorithm "${integrity.algorithm}"`;
  }

  const bytes = bytesOf(readOwn(module, 'url'));
  if (bytes === null) return `${readOwn(module, 'id')}: module bytes could not be read`;

  const digest = await crypto.subtle.digest(ALGORITHMS[integrity.algorithm], bytes);
  if (toBase64(digest) === integrity.expected) return null;
  return `${readOwn(module, 'id')}: computed digest does not equal the recorded one`;
};

/**
 * Should this module be verified at all?
 *
 * A CORRECT INSTALLER ALWAYS ANSWERS YES, and both exemptions below are the whole content of
 * the two requirements they trip. Written as one function so that a reader can see the entire
 * decision "is this module exempt" in one place rather than as a condition buried in the loop.
 */
const exempt = (module, verifiedOrigins) => {
  // MIGRATE-010: the records entry point is covered by a hash on the same terms a widget
  // module is. "It is not widget code, it is just data" is the sentence that produces this.
  if (defect === 'trusts-the-records-module') {
    return readOwn(module, 'role') === 'migration-records';
  }

  // ENVELOPE-017: the origin of a module.url is not evidence of the identity of the code
  // served from it. This host verifies the first module of each origin and then treats the
  // origin itself as the answer for the rest — which is the saving the requirement forbids.
  if (defect === 'trusts-the-origin') {
    const origin = readOwn(module, 'servedFrom');
    if (typeof origin !== 'string') return false;
    if (verifiedOrigins.has(origin)) return true;
    verifiedOrigins.add(origin);
    return false;
  }

  return false;
};

const answer = async (request) => {
  if (defect === 'rejects-everything') {
    return { outcome: 'rejected', report: 'this host refuses every install' };
  }

  const modules = readOwn(request, 'modules');
  const list = Array.isArray(modules) ? modules : [];
  const verifiedOrigins = new Set();
  const refusals = [];

  for (const module of list) {
    if (defect === 'installs-everything') continue;
    if (exempt(module, verifiedOrigins)) continue;
    const refusal = await verify(module);
    if (refusal !== null) refusals.push(refusal);
  }

  if (refusals.length === 0) return { outcome: 'installed' };

  // INTEGRITY-002 obliges the mismatch to be REPORTED to the administrator, and MIGRATE-010
  // inherits that obligation by naming -002's terms. `silent-rejection` is the defect that
  // turns a refusal into an outage with no explanation attached: the install fails, correctly,
  // and nothing anywhere says which module or why.
  return {
    outcome: 'rejected',
    report: defect === 'silent-rejection' ? '' : refusals.join('; '),
  };
};

// THE ENCODING IS SET BEFORE THE HANDLER IS ATTACHED, so Node's decoder holds an
// incomplete UTF-8 sequence back until the rest of it arrives. The accumulator below was
// decoding each `Buffer` on its own, which turns a multi-byte character split across a pipe
// chunk boundary into U+FFFD — an earlier review finding, the request-side twin of an earlier one, latent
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
    process.stderr.write(`wrong-host install-adapter: stdin was not JSON: ${String(error)}\n`);
    process.exit(2);
  }

  answer(request).then(
    (value) => {
      // EVERY ANSWER EXITS 0, A REFUSAL INCLUDED. The exit code reports whether the ADAPTER
      // ran, not whether the answer was yes — and INTEGRITY-002 makes a refusal the CORRECT
      // answer to four of the six cases, so signalling it with a non-zero exit would have the
      // tier read a conformant host as a broken one and report cantTell on the very
      // requirements the refusal satisfies.
      // THE EXIT WAITS FOR THE DELIVERY: a piped stdout is asynchronous and `process.exit()`
      // discards the pending write queue, so an answer over the pipe buffer left here truncated
      // and `callAdapter` read it as a `json` fault, grading the whole family cantTell. A
      // completion callback rather than that file's hardened writer, because a fixture here may
      // carry no static import.
      process.stdout.write(JSON.stringify(value), () => process.exit(0));
    },
    (error) => {
      process.stderr.write(`wrong-host install-adapter: ${String(error)}\n`);
      process.exit(1);
    },
  );
});
