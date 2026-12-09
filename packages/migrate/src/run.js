// The migration runner: this package's only public entry point.
//
// "Pure" is routinely read as "has no side effects", and §2 of
// `spec/protocol/13-migrations.md` does require that of a record's transform. The
// requirement this file exists to satisfy is the other one, §7: the runner is
// TOTAL. It returns a result for every input, including inputs for which a
// vendor's own code raises. The two properties are independent, the specification
// says so in as many words, and an implementation can satisfy either and fail the
// other.
//
// THIS MODULE HAS NO EXEMPTION FROM ITS OWN RULE, AND THE ABSENCE IS THE POINT.
// `buildGrant` in `@webnubs/widget-base` marks one deliberate throw and explains
// it: an undeclared capability is a programming mistake in a widget, discoverable
// before that widget ever ships, and a mistake that resolved quietly would be a
// mistake nobody found. Nothing here is that. A vendor transform that raises is a
// runtime condition the studio is expected to render — it arrives with an
// author's document already open, on the one path that has to keep working — so
// every call into third-party code below is guarded and converted into a verdict.
// There is no route through this file that raises.
//
// This module imports only `./record.js`.

import { resolveChain } from './record.js';

/**
 * The reason string carried when the thrown value itself cannot be described.
 *
 * A transform may raise anything, including a value whose own `name` or `message`
 * accessor raises in turn. Deriving the reason is therefore guarded like every
 * other call into vendor code, and this is what the entry carries when even that
 * fails. It names no internals because there are none to name: MIGRATE-026 makes
 * a `warnings` entry a structured record of protocol facts and never a captured
 * exception.
 */
const UNREADABLE_REASON =
  'The value the step raised carried no readable name or message, so the failure ' +
  'cannot be described further. The two revisions and the changelog above name the ' +
  'record that produced it.';

/**
 * @typedef {object} MigrationResult
 * @property {unknown} config The config to proceed with. The input config when no
 *   step ran or the chain could not be walked; the last config a step produced
 *   successfully when one of them raised.
 * @property {readonly object[]} warnings Everything the caller has to tell a
 *   human, in application order. Frozen — the chain is a record of what happened
 *   rather than a buffer to append to.
 */

/**
 * Apply a widget's migration records to one widget entry's config.
 *
 * THIS FUNCTION NEVER THROWS, FOR ANY ARGUMENTS. MIGRATE-017 requires a
 * `{config, warnings}` object for every input rather than a raise, and
 * MIGRATE-018 names the mechanism: an exception raised by a record's `migrate`
 * is never propagated to the caller. Both matter because this runs on the
 * studio's open path — if it raises, the author has no editor to fall back to and
 * the document they came to fix is the one document they cannot see.
 *
 * The config is carried through exactly as each step produced it. Nothing here
 * clones it, normalises it, or rounds it through JSON: a value a transform
 * returned is what the next transform must receive, and a runner that repaired
 * one on the way would make its own output depend on what it thought the value
 * ought to be. A caller whose validator cannot accept every JavaScript value —
 * `@cfworker/json-schema` raises on `undefined` — normalises at its own boundary,
 * where the normalisation is that caller's decision and is visible in that
 * caller's source.
 *
 * @param {unknown} records The widget's migration records, in any order.
 * @param {unknown} config The config as authored, at `declaredVersion`.
 * @param {unknown} declaredVersion The entry's `configVersion` (MIGRATE-013).
 * @param {unknown} targetVersion The form schema's `configVersion`
 *   (MIGRATE-014).
 * @returns {MigrationResult}
 */
export function run(records, config, declaredVersion, targetVersion) {
  const { steps, finding } = resolveChain(records, declaredVersion, targetVersion);

  if (finding !== null) {
    // MIGRATE-029, MIGRATE-030, MIGRATE-031: the chain cannot be walked, so
    // nothing is applied and the config leaves exactly as it arrived.
    return { config, warnings: Object.freeze([Object.freeze(finding)]) };
  }

  if (steps.length === 0) {
    // MIGRATE-028. The declared revision equals the target, so the window
    // selects nothing. Reported as nothing at all rather than as a step that did
    // no work: a migration notice on a document that did not migrate is what
    // teaches an author to dismiss migration notices, and the next one will
    // matter.
    return { config, warnings: Object.freeze([]) };
  }

  /** @type {object[]} */
  const warnings = [];
  let current = config;

  for (const record of steps) {
    // A record's `version` names the revision applying it PRODUCES (MIGRATE-002),
    // and the window guarantees every revision between the two endpoints is
    // represented exactly once — so the step this record performs is from the
    // revision below it to its own. Deriving the pair here rather than asking the
    // record for it keeps a widget author from being able to mislabel their own
    // step.
    const fromVersion = record.version - 1;
    const toVersion = record.version;

    // Read before the transform is called, so that a step which raises still
    // reports the changelog MIGRATE-022 requires of it. Both members are carried
    // verbatim: `lossy` is the record author's declaration about the transform
    // under MIGRATE-005 and never an observation about this run, so a step
    // declaring itself lossy reports lossy even on a document where it happened
    // to lose nothing.
    const { changelog, lossy } = readDeclaration(record);

    let produced;
    try {
      produced = record.migrate(current);
    } catch (thrown) {
      warnings.push(
        Object.freeze({
          kind: 'failed',
          fromVersion,
          toVersion,
          changelog,
          reason: describe(thrown),
        }),
      );

      // MIGRATE-024 and MIGRATE-025 are one line and two requirements. The chain
      // STOPS, and the records after the failure are not applied — skipping looks
      // like resilience and is the worse outcome available, because a config that
      // has had steps 4 and 6 applied but not 5 is at no revision at all and no
      // schema describes it. `current` is the last config a step produced
      // successfully, which is the declared config itself when the first step is
      // the one that failed.
      break;
    }

    warnings.push(Object.freeze({ kind: 'applied', fromVersion, toVersion, changelog, lossy }));
    current = produced;
  }

  return { config: current, warnings: Object.freeze(warnings) };
}

/**
 * Read the two members a `warnings` entry carries from the record itself.
 *
 * Guarded for the same reason every other read of vendor data here is: a record
 * carrying an accessor that raises must not become an exception on the studio's
 * open path. A member that could not be read is reported absent rather than
 * substituted, because MIGRATE-027's discipline is to carry what arrived and a
 * plausible default would be a report about a value nobody wrote.
 *
 * The two property names are literals in this file and never come from the
 * record, so no vendor-supplied string reaches an index operation.
 *
 * @param {object} record
 * @returns {{changelog: unknown, lossy: unknown}}
 */
function readDeclaration(record) {
  try {
    return { changelog: record.changelog, lossy: record.lossy };
  } catch {
    return { changelog: undefined, lossy: undefined };
  }
}

/**
 * Derive the reason string a `failed` entry carries (MIGRATE-022).
 *
 * WHAT THIS DELIBERATELY DOES NOT COPY: the thrown value itself, its `stack`, or
 * anything else describing the machine the studio runs on. MIGRATE-026 forbids
 * all three, and the reasoning is that every entry is rendered to an author who
 * has no relationship with that machine and could not act on a frame in a
 * vendor's bundle anyway. What is left — a name and a message, both written by
 * the vendor whose transform raised — is data that arrived with the widget, which
 * is the half MIGRATE-027 requires to be carried through unrepaired.
 *
 * No host path can enter by this route, and that is a property of the package
 * rather than a filter applied here. This runner performs no input or output and
 * resolves no module at runtime, so there is no host path in scope for a message
 * to have picked up. A denylist that scrubbed for one would be the
 * patch-it-forever model this project refuses everywhere else, and it would be
 * scrubbing for something that cannot be present.
 *
 * @param {unknown} thrown
 * @returns {string}
 */
function describe(thrown) {
  try {
    if (thrown === null || (typeof thrown !== 'object' && typeof thrown !== 'function')) {
      // `String` rather than a template literal: a template literal raises on a
      // symbol, and a transform raising a symbol must not turn the description of
      // its failure into a second failure.
      return String(thrown);
    }

    const name = typeof thrown.name === 'string' ? thrown.name : 'Error';
    const message = typeof thrown.message === 'string' ? thrown.message : '';

    return message === '' ? name : `${name}: ${message}`;
  } catch {
    return UNREADABLE_REASON;
  }
}
