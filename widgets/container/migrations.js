// The container's migration records (MIGRATE-001), the entry MIGRATE-009 keeps apart from the one
// a host imports to render. Plain data transformation with no import of any kind: MIGRATE-007
// forbids a transform from reaching anything but its argument.

/**
 * Revision 2 places each step with a slot field (FORM-056). Revision 1 had no settings at all, so
 * there is nothing to carry over. A migration sees only the config and cannot read the entry's
 * slots, so it writes no steps; a host then reports each slot as `config-slot-missing`
 * (ENVELOPE-048) until an editor places them.
 */
export const migrations = [
  {
    version: 2,
    changelog: 'Steps are now listed in the container’s settings. Place each step again.',
    lossy: false,
    migrate: () => ({ steps: [] }),
  },
];
