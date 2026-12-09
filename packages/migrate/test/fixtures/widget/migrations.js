// The migration records — the entry point MIGRATE-009 requires to be distinct
// from the one a host imports to render.
//
// THIS FILE IS A WIDGET VENDOR'S ARTIFACT, NOT THE REFERENCE IMPLEMENTATION'S,
// and it is deliberately written the way a third party would write one: plain
// data transformation, no framework, no knowledge of the studio, and no import of
// any kind. That last one is not an accident of size. MIGRATE-007 forbids a
// transform from performing input or output, calling a host service, or reading
// state that is not reachable from its argument, and the shortest honest way to
// say a file does none of those is for it to name nothing outside itself.
//
// A record's `version` names the revision applying it PRODUCES, not the one it
// consumes (MIGRATE-002). Both conventions are common and choosing the wrong one
// shifts every chain by exactly one step, silently, so it is worth saying twice.
//
// THE ARRAY IS EXPORTED OUT OF ASCENDING ORDER ON PURPOSE. MIGRATE-016 puts the
// sorting obligation on the host rather than on the widget author, precisely
// because the order records arrive in is an accident of how a bundler emitted a
// module or how somebody typed an array literal. A fixture supplied in the order
// the runner wants proves nothing about whether the runner sorts — it would pass
// against an implementation that simply iterated the array as given.

/**
 * Revision 2 — the ordinary case: one property renamed, nothing lost.
 *
 * The changelog names BOTH keys. An author reading "renamed a field" has learned
 * nothing they can act on; an author reading which name became which can find
 * their own content in a diff.
 */
const RENAME_HEADING = Object.freeze({
  version: 2,
  changelog:
    'Renamed `heading` to `title`. The value is carried across unchanged — only the key ' +
    'differs, so nothing an author wrote is affected.',
  lossy: false,
  migrate(config) {
    if (config === null || typeof config !== 'object') return config;

    const { heading, ...rest } = config;
    // An absent `heading` is not repaired into an empty `title`. A document that
    // never had one should not acquire one here: an empty required string is a
    // value that looks filled in and is not, which is worse to hand an author
    // than an absence they can see.
    return heading === undefined ? { ...rest } : { title: heading, ...rest };
  },
});

/**
 * Revision 3 — a new requirement, and no change to the config at all.
 *
 * The transform is the identity, and that is the interesting part rather than an
 * omission. `audience` is required by revision 3's schema and carries no
 * `default`, so there is no value this record could put there that would not be
 * an invention. MIGRATE-040's rationale is explicit that a plausible default is a
 * wrong answer nobody reviews, and §15 exists so that the hole is reported to the
 * author instead of filled in behind them.
 *
 * NOT LOSSY, and the distinction is the reason this record has a changelog worth
 * reading. Nothing was dropped. Something is now required that was not before,
 * which is a different fact with a different remedy, and `lossy: true` here would
 * send an author looking for data that was never lost.
 */
const REQUIRE_AUDIENCE = Object.freeze({
  version: 3,
  changelog:
    'Added `audience`, which is now required and has no default. Existing content arrives ' +
    'without it, because there is no audience to infer from what was already written — ' +
    'nothing was lost, and the field needs an answer before this content can be published.',
  lossy: false,
  migrate(config) {
    return config;
  },
});

/**
 * Revision 4 — two properties collapse into one repeatable group. Lossy.
 *
 * `summary` and `footnote` occupied two distinct presentation slots. Their
 * contents become peers in one `hints` list, so which item was the description
 * and which was the aside is no longer recorded anywhere and cannot be
 * reconstructed from the result. That is the loss, it is general rather than
 * hypothetical, and the changelog says it in the words an author would use.
 *
 * `lossy` is a declaration about this transform, not an observation about any one
 * run of it (MIGRATE-005). A document carrying only a `summary` passes through
 * here losing nothing — there was no distinction to lose — and the flag is still
 * true, because the flag describes what the step CAN do to content in general.
 *
 * Each produced item is left without its `weight`. Revision 4 requires one on
 * every item and gives it no default, for the same reason revision 3 requires an
 * audience: a weight this record invented would be a number nobody chose,
 * attached to a hint nobody reviewed.
 */
const COLLAPSE_INTO_HINTS = Object.freeze({
  version: 4,
  changelog:
    'Replaced `summary` and `footnote` with `hints`, a list. Both texts are carried over as ' +
    'hints in that order, but they are now peers: which one was the description and which ' +
    'was the aside is not recorded, and cannot be recovered. Each hint also needs a weight, ' +
    'which existing content does not set.',
  lossy: true,
  migrate(config) {
    if (config === null || typeof config !== 'object') return config;

    const { summary, footnote, ...rest } = config;

    // Only strings become hints. A key holding something else is content this
    // record does not understand, and turning it into a hint would put a value an
    // author never wrote as prose into a field rendered as prose.
    const hints = [];
    if (typeof summary === 'string') hints.push({ text: summary });
    if (typeof footnote === 'string') hints.push({ text: footnote });

    // A document with neither gets no `hints` key rather than an empty array.
    // MIGRATE-043 notes that a repeatable group with no items has no fields to
    // report, so an empty array would be a group an author is shown, and asked
    // nothing about, forever.
    return hints.length === 0 ? { ...rest } : { ...rest, hints };
  },
});

/**
 * The three records, deliberately not in ascending order.
 *
 * @type {ReadonlyArray<{version: number, changelog: string, lossy: boolean,
 *   migrate: (config: unknown) => unknown}>}
 */
export const migrations = Object.freeze([COLLAPSE_INTO_HINTS, RENAME_HEADING, REQUIRE_AUDIENCE]);

export default migrations;
