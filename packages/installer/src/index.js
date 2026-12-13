// The package's programmatic surface. `bin/cli.js` is the command a host's adapter runs;
// this is what a JavaScript host imports to make the same decision in process.
export { SUPPORTED_ALGORITHMS, computeDigest, parseIntegrity, verifyBytes } from './integrity.js';
export { checkExternals } from './externals.js';
export { install } from './install.js';
export { checkDescriptor, checkListedManifest } from './descriptor.js';
