// The host tier's programmatic surface, and the one function the binary and a third-party
// embedder share -- the same arrangement `src/index.js` makes for the widget tier, for the
// same reason: a command line that can check something the library cannot is a command line
// that will drift from it.
//
// -- THE RUN ALWAYS PRODUCES 72 RESULTS --
//
// Every assertion returns its full identifier list from every branch, including the branches
// where nothing could be observed. A consumer can therefore tell "not evaluated" from "not
// present" without knowing which paths a run happened to take, which is the property the
// widget tier's `completeResults` exists to guarantee and which this tier gets structurally
// instead, by having no assertion that can return a short list.

import { assertAuthoringPath, AUTHORING_REQUIREMENTS } from './authoring.js';
import { assertEnvelopeValidation, ENVELOPE_VALIDATION_REQUIREMENTS } from './envelope.js';
import { assertHostChannelContract, CHANNEL_HOST_REQUIREMENTS } from './channel.js';
import { assertHostStateBudget, STATE_HOST_REQUIREMENTS } from './state.js';
import {
  assertHostStateKeying,
  assertOperatorRecord,
  KEYING_REQUIREMENTS,
  OPERATOR_REQUIREMENTS,
} from './keying.js';
import { assertInstallVerification, INSTALL_REQUIREMENTS } from './install.js';
import { assertMigrationRunner, MIGRATE_RUNNER_REQUIREMENTS } from './migrate.js';
import { assertRenderPath, RENDER_REQUIREMENTS } from './render.js';
import { openHostCase } from './page.js';

export { COMMANDS, DESCRIPTOR_VERSION, loadDescriptor } from './descriptor.js';
export { callAdapter, OUTCOMES } from './adapter.js';
export {
  AUTHORING_CASES,
  ENVELOPE_CASES,
  INSTALL_CASES,
  MIGRATE_RUNNER_CASES,
  RENDER_CASES,
} from './cases.js';
export {
  assertAuthoringPath,
  assertEnvelopeValidation,
  assertHostChannelContract,
  assertHostStateBudget,
  assertHostStateKeying,
  assertInstallVerification,
  assertMigrationRunner,
  assertOperatorRecord,
  assertRenderPath,
  openHostCase,
  AUTHORING_REQUIREMENTS,
  CHANNEL_HOST_REQUIREMENTS,
  ENVELOPE_VALIDATION_REQUIREMENTS,
  INSTALL_REQUIREMENTS,
  KEYING_REQUIREMENTS,
  MIGRATE_RUNNER_REQUIREMENTS,
  OPERATOR_REQUIREMENTS,
  RENDER_REQUIREMENTS,
  STATE_HOST_REQUIREMENTS,
};

/**
 * Which identifiers each assertion can emit, in the order it emits them.
 *
 * The same contract the widget tier's EMITTABLE_REQUIREMENTS carries, and joined the same
 * way: the runtime check reads the `// Covers:` comment above each exported assertion and
 * requires the two to agree. An identifier here that no branch can return would put a
 * permanent cantTell in every results file.
 *
 * THIRTEEN IDENTIFIERS ARE DELIBERATELY OUT OF THIS MAP, and each is argued at the site
 * rather than here, because a reader who notices an absence looks first at the file that
 * would have graded it:
 *
 *   ENVELOPE-003, -008, -009, -010, -018 -- `envelope.js`'s header. Claims about how a
 *   value was produced, or about a tool across two moments, plus one (-018) whose permitted
 *   set is exactly the set of JSON values, so the transport satisfies it before the host
 *   sees it and no case can plant a violation.
 *   ENVELOPE-013 -- `keying.js`'s header. The probe reports nothing about WHERE the
 *   content-instance component of the state key came from.
 *   MIGRATE-011, -034 -- `render.js`'s header. The `render` command exists and they are
 *   still not graded: both are claims about what a host's render path RESOLVES and RUNS,
 *   which is a property of its module graph, and this tier reads a black-box channel that
 *   has no view of one. The command gives them somewhere to be ASKED, which is not a
 *   verdict, and the file says what would have to change.
 *   MIGRATE-017, -018 -- `migrate.js`'s header, PREMISE TWO. They need an adapter outcome
 *   meaning "my runner propagated"; `raised` was proposed and declined at design review.
 *   MIGRATE-036, -037 -- `migrate.js`'s header, PREMISE ONE. An operation this tier cannot
 *   invoke.
 *   STATE-007 -- `keying.js`, above `OPERATOR_REQUIREMENTS`. A host's record of a reported
 *   state discard, where no run produces a discard for the log to be asked to hold; it was
 *   IN this map until the 05.6 review read the call site, which is why it is named last.
 *
 * All thirteen keep their `spec/coverage.json` register entries. That is the register telling
 * the truth; putting them here would put a permanent cantTell in every results file and
 * call it coverage.
 */
export const HOST_EMITTABLE_REQUIREMENTS = Object.freeze({
  assertInstallVerification: INSTALL_REQUIREMENTS,
  assertEnvelopeValidation: ENVELOPE_VALIDATION_REQUIREMENTS,
  assertHostChannelContract: CHANNEL_HOST_REQUIREMENTS,
  assertHostStateBudget: STATE_HOST_REQUIREMENTS,
  assertHostStateKeying: KEYING_REQUIREMENTS,
  assertOperatorRecord: OPERATOR_REQUIREMENTS,
  assertMigrationRunner: MIGRATE_RUNNER_REQUIREMENTS,
  assertAuthoringPath: AUTHORING_REQUIREMENTS,
  assertRenderPath: RENDER_REQUIREMENTS,
});

/**
 * How many results one host run produces.
 *
 * A LITERAL RATHER THAN A DERIVED LENGTH, ON PURPOSE. Deriving it from the map above would
 * make it true by construction and therefore incapable of catching the mistake it exists to
 * catch: an assertion whose identifier list silently changed size. Stated here and checked
 * against the map in `test/host-cli-contract.test.js`, it fails loudly at the moment a list
 * moves without anybody deciding that it should. The count used to live only in a comment,
 * where it drifted from 28 to 29 to 43 with nothing to notice.
 */
export const HOST_RESULT_COUNT = 72;

/** The empty record every unopened page is graded against, so a fault is never a verdict. */
const UNREACHED = Object.freeze({ done: false, observations: [] });

/**
 * Grade one host, in one browser context.
 *
 * Sequential, like the widget tier and for the same reason: a suite that is hard to reason
 * about when it fails is a suite people stop running.
 *
 * @param {import('playwright').BrowserContext} context
 * @param {object} descriptor A descriptor from `loadDescriptor`.
 * @returns {Promise<object[]>} 72 results.
 */
export async function runHostSuite(context, descriptor) {
  const results = [];

  results.push(...(await assertInstallVerification(descriptor.install ?? null)));
  results.push(...(await assertEnvelopeValidation(descriptor.validateEnvelope ?? null)));
  results.push(...(await assertMigrationRunner(descriptor.migrate ?? null)));
  results.push(...(await assertAuthoringPath(descriptor.authoring ?? null)));
  results.push(...(await assertRenderPath(descriptor.render ?? null)));

  const channel = await openHostCase(context, descriptor, 'channel');
  results.push(...assertHostChannelContract(channel.ok ? channel.record : UNREACHED));

  const budget = await openHostCase(context, descriptor, 'state-budget');
  results.push(...assertHostStateBudget(budget.ok ? budget.record : UNREACHED));

  // Two pages, two content instances, one shared widgetId. A host that serves one page for
  // both fails ENVELOPE-012, and the detail says which value came back so the cause is
  // legible rather than merely reported.
  const keyingA = await openHostCase(context, descriptor, 'state-keying-a');
  const keyingB = await openHostCase(context, descriptor, 'state-keying-b');
  results.push(
    ...assertHostStateKeying(
      keyingA.ok ? keyingA.record : UNREACHED,
      keyingB.ok ? keyingB.record : UNREACHED,
    ),
  );

  // What the run actually produced decides what the operator log is asked to hold. A tier
  // that asked for a record of an event that never happened would fail a correct host.
  //
  // ONE DERIVATION, NOT TWO, AND THE ASYMMETRY IS THE FINDING. This used to pass
  // `discardReported: false` as a literal beside the derived `writeFailed`, which made the
  // discard identifier a permanent cantTell while the coverage gate counted it as asserted.
  // The literal is gone with the identifier: STATE-007's argument in `keying.js`, above
  // `OPERATOR_REQUIREMENTS`, says what a second derivation here would bring back.
  const sawFailedWrite = results.some(
    (entry) => entry.requirementId === 'STATE-014' && entry.outcome !== 'cantTell',
  );
  results.push(
    ...(await assertOperatorRecord(descriptor.operatorLog ?? null, {
      writeFailed: sawFailedWrite,
    })),
  );

  return results;
}
