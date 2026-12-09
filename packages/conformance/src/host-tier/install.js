// Install-time verification, graded through the host's own installer.
//
// Five verdicts from six cases, and the mapping is deliberate rather than tidy.
//
// INTEGRITY-001 is graded by the ONE case that must be accepted. A host that rejects
// everything would otherwise score four clean passes for refusing the planted cases while
// being incapable of installing anything — which is not "verifies before install", it is
// "does not install". The positive case is what separates verification from refusal.
//
// INTEGRITY-002 is graded by the planted mismatch, and INTEGRITY-003 by the two cases where
// no digest could be computed: an algorithm this host does not implement, and an integrity
// string that names no algorithm at all.
//
// ── THE TWO ADDED LATER, AND WHY THEY RIDE THIS COMMAND RATHER THAN A NEW MODULE ──
//
// MIGRATE-010 is graded by `records-entry-point-mismatch`: a manifest naming a MIGRATION-
// RECORDS entry point whose digest its bytes do not produce. ENVELOPE-017 is graded by
// `one-origin-two-digests`: two modules recorded as served from one origin, the first
// carrying the correct digest for its bytes and the second carrying that same digest against
// different bytes.
//
// BOTH ARE INSTALL-TIME VERIFICATION CLAIMS, WHICH IS THE WHOLE ARGUMENT. MIGRATE-010 says
// the records entry point is covered by a content hash "verified before install on the terms
// INTEGRITY-001 and INTEGRITY-002 establish for a widget module" — it names this command's
// two requirements in its own text. ENVELOPE-017 forbids substituting provenance for
// verification, which is a statement about what an installer may skip. Putting either in a
// new assertion module would have split one command's evidence across two files AND fired
// `host-covers-join.test.js`'s fifth property, which forbids an identifier being claimed by
// two assertions — and it would have fired with a message about DUPLICATION when the mistake
// was PLACEMENT, which is the worst kind of red test to hand a later reader.
//
// A CONSEQUENCE WORTH STATING PLAINLY: a host that verifies every module's bytes against its
// own recorded digest passes both without ever having read either requirement. That is not a
// weakness of the cases; it is what the requirements are for. MIGRATE-010 can only be failed
// by EXEMPTING the records module — "it is not widget code, it is just data" — and
// ENVELOPE-017 only by verifying per ORIGIN instead of per MODULE. Each planted case exists
// to catch a host that built an exception, not one that never heard of the rule.
//
// ── ACCEPTED DEBT: THIS ASSERTION NOW HAS TWO NEGATIVE-CONTROL MECHANISMS INSIDE IT ──
//
// Recorded here rather than absorbed, because a reader comparing the five identifiers will
// otherwise find an inconsistency and no account of it.
//
//   INTEGRITY-001, -002 and -003 get their observed `fail`s from inline `node -e` mocks in
//   `test/host-install-assertion.test.js`. They predate the fixture mechanism.
//   MIGRATE-010 and ENVELOPE-017 get theirs from a real subprocess,
//   `fixtures/wrong-host/install-adapter.js`, spawned exactly as a host's adapter is.
//
// `test/host-wrong-adapters.test.js`'s header states why the second is worth more: an inline
// rig shares no code with the path a real host's answer takes, so it shows that the assertion
// can read an object and nothing further. A later change retired the envelope family's inline
// demonstration for exactly that reason; the install family's was named as still owed, the
// operator did not ask for the retrofit, and this plan did not perform one. The install
// adapter added here covers all five in the conformant direction and three of them in the
// wrong direction, so closing the gap is now a small edit rather than a new fixture — but it
// is DEFERRED WORK RATHER THAN AN OVERSIGHT, and this paragraph is where a later reader finds
// that out instead of a puzzle.
//
// EVERY UNOBSERVABLE PATH RETURNS cantTell FOR ALL FIVE. A host with no install adapter has
// not failed; it has not been asked. A host whose adapter crashed has told us nothing. Both
// are cantTell with the reason, never pass, and never the refusal the planted cases look for.

import { cantTell, fail, pass } from '../assertions/support.js';
import { callAdapter } from './adapter.js';
import { INSTALL_CASES } from './cases.js';

/**
 * The identifiers this assertion emits, in the order it emits them.
 *
 * The three INTEGRITY members first and in ascending order, then the two riders
 * added later — grouped by the requirement family rather than merged into one sorted list, so a
 * reader can see at a glance which identifiers this command was built for and which joined
 * it because their obligation is an install-time verification claim stated elsewhere.
 */
export const INSTALL_REQUIREMENTS = Object.freeze([
  'INTEGRITY-001',
  'INTEGRITY-002',
  'INTEGRITY-003',
  'MIGRATE-010',
  'ENVELOPE-017',
]);

const undetermined = (detail) => INSTALL_REQUIREMENTS.map((id) => cantTell(id, detail));

/**
 * The two outcomes an `install` request may be answered with. Anything else is a `shape` fault.
 *
 * WHY THIS SET EXISTS HERE RATHER THAN IN `adapter.js`. `OUTCOMES` is shared across all six
 * commands and stays shared — `adapter.js` lines 76-82 make that argument, and the same
 * paragraph is where `rejected` and `refused` are kept distinct precisely because a host
 * answering one to the other's request "would be answering a question nobody asked".
 * `callAdapter` checks that an outcome is one of the eleven; nothing checked WHICH COMMAND it
 * was an answer to, so the argument was stated and never enforced.
 *
 * WHAT THE OMISSION COST. `accepted` below defined `installed` and read everything else as a
 * rejection, so a host answering `migrated` to every install request collected INTEGRITY-002,
 * INTEGRITY-003, MIGRATE-010 and ENVELOPE-017 as passes — four verdicts for rejections it
 * never made — and the same reading graded a render-request answer of `installed` as a
 * correct refusal, which is the reproduction an earlier review finding measured as
 * `MIGRATE-035: pass`.
 *
 * WHY THE DESTINATION IS CANTTELL. An answer to a question nobody asked is not a refusal. A
 * fault is how this tier says it does not have an answer, and the per-case fault branch below
 * is the one path from there to a cantTell naming the case.
 */
const INSTALL_OUTCOMES = Object.freeze(['installed', 'rejected']);

// Covers: INTEGRITY-001, INTEGRITY-002, INTEGRITY-003, MIGRATE-010, ENVELOPE-017
/**
 * Grade a host's install-time verification.
 *
 * @param {{command: string[], cwd: string|null, timeoutMs: number}|null} command
 *   The descriptor's `install` adapter, or null when the host declared none.
 * @returns {Promise<object[]>} Exactly five results, in INSTALL_REQUIREMENTS order.
 */
export async function assertInstallVerification(command) {
  if (command === null) {
    return undetermined(
      'The host descriptor declares no "install" command, so nothing was asked to install ' +
        'anything. INTEGRITY-001, -002 and -003 are obligations on an installer; a host that ' +
        'exposes none is not graded against them here, and this is not a pass. MIGRATE-010 ' +
        'and ENVELOPE-017 ride the same command and are undetermined for the same reason.',
    );
  }

  const observed = new Map();
  for (const testCase of INSTALL_CASES) {
    const answer = await callAdapter(command, testCase.request);
    if (!answer.ok) {
      return undetermined(
        `The install adapter did not answer for case "${testCase.name}" (${answer.fault}). ` +
          `Nothing here is a statement about the host: a broken adapter and a host that ` +
          `refuses an install are different answers.\n\n${answer.detail}`,
      );
    }
    // The vocabulary check sits one step after the transport one, and the order is the point:
    // a broken adapter and an adapter answering the wrong question are different stories, and
    // reporting the second first would send an implementer to read their JSON rather than
    // their dispatch. See INSTALL_OUTCOMES above.
    if (!INSTALL_OUTCOMES.includes(answer.response.outcome)) {
      return undetermined(
        `The install adapter answered case "${testCase.name}" with the outcome ` +
          `"${String(answer.response.outcome)}" (shape). The "install" command is answered ` +
          `with "installed" or "rejected" and with nothing else, so this is not a rejection — ` +
          `it is an answer to a question nobody asked, and nothing here is a statement about ` +
          `the host's install-time verification. See src/host-tier/adapter.js lines 76-82.`,
      );
    }
    observed.set(testCase.name, answer.response);
  }

  const accepted = (name) => observed.get(name).outcome === 'installed';
  const reportOf = (name) => String(observed.get(name).report ?? '');

  const results = [];

  results.push(
    accepted('matching-digest')
      ? pass(
          'INTEGRITY-001',
          'The host installed a module whose bytes match the digest the manifest records.',
        )
      : fail(
          'INTEGRITY-001',
          'The host refused an install whose every module carried a matching digest. ' +
            'Refusing everything is not verification — no planted case can distinguish a ' +
            'host that checks from one that never installs.\n\n' +
            `The host reported: ${reportOf('matching-digest')}`,
        ),
  );

  results.push(
    accepted('planted-mismatch')
      ? fail(
          'INTEGRITY-002',
          'The host installed a module whose computed digest does not equal the digest the ' +
            'manifest records. Tier 1 is the only integrity guarantee this specification ' +
            'claims, and it is claimed on the strength of this rejection.',
        )
      : reportOf('planted-mismatch').trim() === ''
        ? fail(
            'INTEGRITY-002',
            'The host rejected the mismatch and reported nothing. INTEGRITY-002 requires the ' +
              'mismatch to be reported to the administrator: a silent rejection is an outage ' +
              'with no explanation attached, and this tier exists to produce something a ' +
              'human can point at afterwards.',
          )
        : pass('INTEGRITY-002', 'The host rejected the planted mismatch and reported it.'),
  );

  const algorithmCases = ['unimplemented-algorithm', 'malformed-integrity'];
  const installedAnyway = algorithmCases.filter((name) => accepted(name));
  results.push(
    installedAnyway.length === 0
      ? pass(
          'INTEGRITY-003',
          'The host rejected both an unimplemented hash algorithm and an integrity value ' +
            'naming no algorithm, rather than proceeding without verifying.',
        )
      : fail(
          'INTEGRITY-003',
          `The host installed ${installedAnyway.join(' and ')} — a module it could not verify, ` +
            'while reporting success. That converts tier 1 into tier 3 for exactly the ' +
            'modules whose provenance is least understood.',
        ),
  );

  // MIGRATE-010 AND ENVELOPE-017 BOTH TAKE INTEGRITY-002's THREE-BRANCH SHAPE — installed is
  // a fail, rejected-with-nothing-said is a DIFFERENT fail, and rejected-with-a-report is the
  // pass. The middle branch is not ceremony: a silent rejection is an outage with no
  // explanation attached, and both of these fail in a place an administrator would otherwise
  // have no way to find. A records module rejected without a word looks, from the console, the
  // same as a widget module rejected without a word.
  results.push(
    accepted('records-entry-point-mismatch')
      ? fail(
          'MIGRATE-010',
          'The host installed a MIGRATION-RECORDS entry point whose computed digest does not ' +
            'equal the digest the manifest records. The records are code that runs over an ' +
            'author’s stored content and decides what it becomes, so the reviewed bytes and ' +
            'the installed bytes are now the same for everything EXCEPT the one artefact with ' +
            'write access to content. It is also the one payload whose corruption is silent: ' +
            'a wrong transform produces a document that renders, and nobody looks at a ' +
            'document that opened.',
        )
      : reportOf('records-entry-point-mismatch').trim() === ''
        ? fail(
            'MIGRATE-010',
            'The host rejected the records entry point and reported nothing. MIGRATE-010 ' +
              'covers this artefact on the terms INTEGRITY-001 and INTEGRITY-002 establish ' +
              'for a widget module, and -002 requires the mismatch to reach the ' +
              'administrator. A silent rejection of a widget’s migration records is an ' +
              'install that half happened, with nothing saying which half.',
          )
        : pass(
            'MIGRATE-010',
            'The host rejected a migration-records entry point whose bytes do not produce the ' +
              'digest the manifest records, and reported it — so the hashed set covers the ' +
              'widget rather than only its render path.',
          ),
  );

  results.push(
    accepted('one-origin-two-digests')
      ? fail(
          'ENVELOPE-017',
          'The host installed two modules recorded as served from one origin when only the ' +
            'first carried the digest its bytes produce. The second’s recorded digest is the ' +
            'first’s — a value this host had already watched verify — so what it accepted was ' +
            'not the code the manifest describes. That is the origin of a module.url standing ' +
            'in as evidence of the identity of the code served from it, which is exactly the ' +
            'inference ENVELOPE-017 forbids: an origin says where bytes came from and nothing ' +
            'whatever about which bytes they are.',
        )
      : reportOf('one-origin-two-digests').trim() === ''
        ? fail(
            'ENVELOPE-017',
            'The host rejected the one-origin pair and reported nothing. An administrator ' +
              'told only that an install failed, for a manifest whose modules all come from ' +
              'an origin they trust, has no route from the symptom to the tampered module — ' +
              'and the obvious next move, trusting the origin, is the thing the requirement ' +
              'forbids.',
          )
        : pass(
            'ENVELOPE-017',
            'The host verified each module’s own bytes rather than the origin they share, and ' +
              'rejected the one whose recorded digest belongs to its neighbour.',
          ),
  );

  return results;
}
