// The video's migration records (MIGRATE-001), the entry MIGRATE-009 keeps apart from the one a
// host imports to render. Plain data transformation with no import: MIGRATE-007.

/**
 * Revision 2 keeps each intermission's time in the video's own settings, beside the slot field
 * that places its child (FORM-056). Revision 1 kept times on the entry's slots, which a migration
 * cannot read, so it writes an empty list; a host reports each slot as not placed (ENVELOPE-048)
 * until an editor places it again with its time.
 */
export const migrations = [
  {
    version: 2,
    changelog: 'Intermission times are now part of the video’s settings. Place each one again.',
    lossy: false,
    migrate: (config) => ({ ...config, intermissions: [] }),
  },
];
