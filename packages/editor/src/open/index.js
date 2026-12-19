// The opening path, on its own and free of Vue: load a widget's authoring files, check their
// shape, and run its upgrade steps from the stored settings version to the installed one.
//
// The editor opens a widget through these functions, and a host that also upgrades settings on
// a Node server (grout-host's run-migrations.mjs) imports this entry's built file, so the two
// can never open settings differently.

export { loadInputs, openEntry } from './open.js';
export { recordsFrom } from './records.js';
export { BUNDLE_STATE, PROBLEM_REASONS, resolveBundle } from './bundle.js';
export { openContent, typeKey } from './content.js';
