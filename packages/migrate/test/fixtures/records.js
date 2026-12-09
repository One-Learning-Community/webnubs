// One well-formed chain, and six record lists that differ from it in exactly one way.
//
// The one-difference discipline is the whole point of this file. A fixture that varies
// in two ways produces a failing test that names a fixture rather than a condition, and
// the condition is what MIGRATE-029, MIGRATE-030 and MIGRATE-024 each specify
// separately. Every list below carries the same three revisions, the same changelogs and
// the same lossy declarations as `wellFormedChain`; what differs is stated in the
// comment above it and nowhere else.
//
// The transforms append their own version to a `trail` array. That is deliberate rather
// than incidental: it makes the config after any prefix of the chain distinguishable
// from the config after any other prefix, which is what lets a test assert that a failed
// step returned the LAST SUCCESSFUL config rather than the input or a partial one. A
// pair of transforms that commuted, or that overwrote the same key, would satisfy the
// same assertions while hiding the ordering bug they exist to catch.
//
// This directory is not a workspace member — the workspace globs are `packages/*`,
// `apps/*` and `widgets/*` — and nothing here expects pnpm to install anything.

/** The document every chain below is run against, at revision 1. */
export const BASE_CONFIG = Object.freeze({
  heading: 'Photosynthesis',
  body: 'Light in, sugar out.',
  trail: Object.freeze([]),
});

/**
 * The three changelog strings, named once.
 *
 * A test asserts a record's `changelog` reaches the chain log verbatim, and a test that
 * compared against a second copy of the sentence would pass while the runner reformatted
 * it. Comparing against the same value the record carries is what makes "verbatim" the
 * property under test.
 */
export const CHANGELOG_TWO = 'Renamed `heading` to `title`.';
export const CHANGELOG_THREE =
  'Split `body` into `prompt` and `answer`; text matching neither is not carried forward.';
export const CHANGELOG_FOUR = 'Added `shuffle`, which existing content does not set.';

/** Append this step's version to the trail. Total for `undefined` and `null` alike. */
const appending = (version) => (config) => ({
  ...config,
  trail: [...(config?.trail ?? []), version],
});

const stepTwo = Object.freeze({
  version: 2,
  changelog: CHANGELOG_TWO,
  lossy: false,
  migrate: appending(2),
});

/**
 * The lossy step, and its transform loses nothing on `BASE_CONFIG`.
 *
 * That combination is the fixture for MIGRATE-005's second paragraph: `lossy` describes
 * the record, not the run. A record author declaring the step lossy is saying it CAN
 * fail to carry authored data forward for some input, and the chain log has to report
 * that on every document — including one where nothing was in fact lost. A runner that
 * derived the flag by comparing before against after would report `false` here, which is
 * the silent data loss this specification refuses everywhere else, arriving on the one
 * document where it happens not to matter.
 */
const stepThree = Object.freeze({
  version: 3,
  changelog: CHANGELOG_THREE,
  lossy: true,
  migrate: appending(3),
});

const stepFour = Object.freeze({
  version: 4,
  changelog: CHANGELOG_FOUR,
  lossy: false,
  migrate: appending(4),
});

/** Three steps, ascending, no defects. Declared 1, target 4. */
export const wellFormedChain = Object.freeze([stepTwo, stepThree, stepFour]);

/** Differs in one way: revision 3 is missing, so the window has a hole (MIGRATE-029). */
export const chainWithHole = Object.freeze([stepTwo, stepFour]);

/**
 * Differs in one way: a second record also declares revision 3 (MIGRATE-030).
 *
 * The two disagree about what revision 3 means — this one drops the trail entry the
 * other appends — so a runner that silently picked either would produce a different
 * document depending on supply order, which MIGRATE-016 has already established must not
 * happen.
 */
export const chainWithDuplicateVersion = Object.freeze([
  stepTwo,
  stepThree,
  Object.freeze({
    version: 3,
    changelog: CHANGELOG_THREE,
    lossy: true,
    migrate: (config) => ({ ...config, trail: [] }),
  }),
  stepFour,
]);

/** Differs in one way: the same three records, supplied newest first (MIGRATE-016). */
export const chainInDescendingOrder = Object.freeze([stepFour, stepThree, stepTwo]);

/**
 * Differs in one way: revision 3's transform raises (MIGRATE-018, MIGRATE-024).
 *
 * A `TypeError` with an ordinary message, because that is what a vendor transform
 * actually throws when it walks a shape the document does not have. Nothing exotic is
 * needed to break a runner that forgot to guard.
 */
export const chainWithThrowingStep = Object.freeze([
  stepTwo,
  Object.freeze({
    version: 3,
    changelog: CHANGELOG_THREE,
    lossy: true,
    migrate() {
      throw new TypeError("Cannot read properties of undefined (reading 'body')");
    },
  }),
  stepFour,
]);

/**
 * Differs in one way: the thrown value cannot be described.
 *
 * The second half of the totality argument, and the half a `try`/`catch` alone does not
 * cover. A transform may raise anything — MIGRATE-018 says "an exception", and nothing
 * makes the thrown value an `Error`. Deriving a reason string from a value whose own
 * `name` and `message` accessors raise is a second call into vendor code, made while
 * handling the first one's failure, and a runner that guarded the transform and not the
 * description raises from inside its own error path.
 */
export const chainWithUndescribableThrow = Object.freeze([
  stepTwo,
  Object.freeze({
    version: 3,
    changelog: CHANGELOG_THREE,
    lossy: true,
    migrate() {
      throw {
        get name() {
          throw new Error('the name accessor raises too');
        },
        get message() {
          throw new Error('and so does the message accessor');
        },
      };
    },
  }),
  stepFour,
]);

/**
 * Differs in one way: revision 2 produces values JSON cannot represent.
 *
 * A symbol, a bigint, a function, and an explicit `undefined`. None of the four survives
 * `JSON.stringify`, and each is a legal JavaScript value a transform may return. The
 * runner carries whatever a step produced into the next step and out to the caller
 * without inspecting it, so this fixture asserts an absence: no normalisation, no clone,
 * no JSON round trip. Research Pitfall 5's fourth route — the render-time validator
 * raising on `undefined` — is real and belongs at the validator's own boundary, where
 * the normalisation is that caller's decision and is visible in that caller's source.
 */
export const chainProducingUnrepresentableValues = Object.freeze([
  Object.freeze({
    version: 2,
    changelog: CHANGELOG_TWO,
    lossy: false,
    migrate: (config) => ({
      ...config,
      trail: [...(config?.trail ?? []), 2],
      token: Symbol.for('webnubs.fixture'),
      size: 10n,
      render: () => 'not data',
      cleared: undefined,
    }),
  }),
  stepThree,
  stepFour,
]);
