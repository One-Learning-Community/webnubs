// The host-provided runtime table is @webnubs/host-runtime's, the one copy. It is re-exported
// here so this repository's pages, and their tests, keep reading it from the install step
// they already use.
export { HOST_PROVIDED_MODULES } from '@webnubs/host-runtime';

/**
 * Where `installHostRuntime` puts the runtime, relative to the published document.
 */
export const VENDOR_DIR = 'vendor';
