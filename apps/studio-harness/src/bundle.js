// Resolving the widget bundle, and the state it is in until that finishes.
//
// WHY THIS IS A MODULE AND NOT LOGIC IN `Harness.vue`. Two reasons, and the second is
// the one that matters. A single-file component's script block is invisible to a
// source-text walk, and an earlier change measured what that costs: a dynamic import of a
// widget-supplied address moved into a component left twelve of thirteen walk cases
// green. `test/open-and-publish.test.js` walks this application for the runner's
// specifier, and a walk is only worth having if the code it cannot read holds nothing.
//
// WHAT "INTEGRITY" MEANS HERE, SAID PLAINLY RATHER THAN GLOSSED. This checks the SHAPE
// of what it resolved — that the schema declares an integer `configVersion`, that the
// records entry exports an array. It does not verify a hash, because a hash is verified
// server-side at install time against the manifest, where failing closed produces the
// audit artifact an administrator acts on, and this application has no server and no
// install step. What it demonstrates is therefore the FAILURE STATE rather than the
// check: the could-not-be-built copy, naming the artifact, attributing the fault to the
// packaging rather than to the author (C-1).
//
// THE THREE OUTCOMES ARE MUTUALLY EXCLUSIVE BY CONSTRUCTION. `FormRoot.vue` and
// `custom-field/slot.js` both reached the same arrangement from the same constraint: a
// state machine that can express "loading and also failed" is one that eventually does.
//
// This module imports nothing at module scope. The bundle arrives through a loader
// function the caller supplies, which is what keeps the address of the fixture in
// `main.js` where a reader looking for it will find it.

/**
 * What the harness is currently showing.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const BUNDLE_STATE = Object.freeze({
  loading: 'loading',
  ready: 'ready',
  error: 'error',
});

/**
 * Resolve a widget bundle and check that it is the shape a host can use.
 *
 * TOTAL. Every outcome is a returned record and none throws: a loader that rejects is
 * an ordinary condition here — a network that is not there, a mirror that is down — and
 * an application whose open path raised would show a blank page rather than the state
 * that names the artifact.
 *
 * @param {() => Promise<object>} load Resolves the bundle's parts.
 * @param {string} artifact What to name if it does not work. A protocol fact: an
 *   identifier or a URL, never a host path and never a stack.
 * @returns {Promise<Readonly<{state: string, bundle: object | null,
 *   problem: {artifact: string, reason: string} | null}>>}
 */
export async function resolveBundle(load, artifact) {
  let resolved;
  try {
    resolved = await load();
  } catch (thrown) {
    return failure(artifact, describe(thrown));
  }

  const formSchema = resolved?.formSchema;
  const migrations = resolved?.migrations;

  // FORM-004: the schema carries the target revision, and an endpoint that is not an
  // integer leaves no window for a chain to be resolved in. The runner has a defined
  // answer for that — it reports it and applies nothing — but a bundle that cannot
  // supply one is a packaging fault, and reporting it here names the artifact while a
  // migration notice would only describe the symptom.
  if (!Number.isInteger(formSchema?.configVersion)) {
    return failure(artifact, PROBLEM_REASONS.schemaRevision);
  }

  if (!Array.isArray(migrations)) {
    return failure(artifact, PROBLEM_REASONS.records);
  }

  return Object.freeze({
    state: BUNDLE_STATE.ready,
    bundle: Object.freeze({ ...resolved, formSchema, migrations }),
    problem: null,
  });
}

/**
 * The reasons this harness can report, as a closed set.
 *
 * ENGLISH IN A DEMONSTRATION APPLICATION IS A DELIBERATE LIMIT AND NOT AN OVERSIGHT.
 * Every string the STUDIO renders resolves through a catalog (UI-SPEC I-3), and
 * `packages/studio-editor/test/no-display-literals.test.js` enforces it there. These
 * two are the `{reason}` a host supplies to the studio's own could-not-be-built
 * template, which is where a real platform would put its own localized text; this
 * application has no catalog of its own and inventing one would be inventing a product
 * surface D-20 puts out of scope.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const PROBLEM_REASONS = Object.freeze({
  schemaRevision: 'its form schema declares no config revision',
  records: 'its migrations entry point published no records',
});

/**
 * @param {string} artifact
 * @param {string} reason
 * @returns {Readonly<{state: string, bundle: null, problem: {artifact: string, reason: string}}>}
 */
function failure(artifact, reason) {
  return Object.freeze({
    state: BUNDLE_STATE.error,
    bundle: null,
    problem: Object.freeze({ artifact, reason }),
  });
}

/**
 * Describe a thrown value without carrying it.
 *
 * The same discipline `@webnubs/migrate`'s runner applies for the same reason: the
 * reason string is rendered to a person who has no relationship with the machine this
 * ran on, and MIGRATE-026's neighbourhood forbids a stack, an exception object or a
 * host path in a report an author reads. A name and a message are what is left.
 *
 * @param {unknown} thrown
 * @returns {string}
 */
function describe(thrown) {
  try {
    if (thrown === null || (typeof thrown !== 'object' && typeof thrown !== 'function')) {
      return String(thrown);
    }
    const name = typeof thrown.name === 'string' ? thrown.name : 'Error';
    const message = typeof thrown.message === 'string' ? thrown.message : '';
    return message === '' ? name : `${name}: ${message}`;
  } catch {
    return PROBLEM_REASONS.records;
  }
}
