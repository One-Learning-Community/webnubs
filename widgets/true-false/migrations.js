// The true/false widgets' migration records (MIGRATE-001), the entry MIGRATE-009 keeps apart from
// the one a host imports to render. Plain data transformation with no import: MIGRATE-007.
// The Solid build carries a byte-identical copy (`true-false-solid/test/shared-files.test.mjs`).

/**
 * Revision 2 turns the answer key from a boolean into a two-value choice, so that "not chosen
 * yet" has a visible state instead of an unticked box that looks like "false" (FORM-060).
 * Only a real boolean is converted. An absent answer stays absent and anything else is left as
 * it was found: a migration cannot know what an author meant, and inventing an answer key
 * would publish a guess.
 */
export const migrations = [
  {
    version: 2,
    changelog: 'The answer is now a choice between true and false. Check that each statement’s answer is still the one you meant.',
    lossy: false,
    migrate: (config) =>
      typeof config.answer === 'boolean' ? { ...config, answer: config.answer ? 'true' : 'false' } : { ...config },
  },
];
