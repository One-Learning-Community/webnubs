// One diagnostic instead of N, and that arithmetic is the whole justification.
//
// `./integrity.js` imports verified bytes out of a `Blob` (D-13). On a page whose
// Content-Security-Policy omits the blob scheme from `script-src`, EVERY widget
// fails at that last step, with a message that cannot tell a policy problem from a
// module that threw — because at the point of failure the two are the same
// rejected promise. Ten widgets on a page produce ten identical reports and an
// operator gets to infer the cause from their sameness.
//
// This file removes the inference. It builds one trivial module, imports it, and
// reports whether the mechanism exists at all — once, at boot, before any widget
// is fetched. The viewer then emits ONE diagnostic naming the actual problem and
// the policy that fixes it.
//
// That is INTEGRITY-011's second half — "name the behaviour when the mechanism is
// absent" — turned into a code path rather than a sentence in a document. And it
// is only buildable because the absence is observable: an earlier change established (A3) that
// a CSP without the blob scheme makes the import REJECT rather than fail silently,
// on Chromium, Firefox and WebKit, under a real response header. Import-map
// `integrity` has no equivalent probe, which is precisely why D-13 does not rest
// on it (INTEGRITY-005).
//
// The probe measures the MECHANISM, not any particular widget. A `false` answer
// means no verified module can be imported on this page at all; it never means a
// specific widget is bad. An earlier change calls this at boot and owns the diagnostic; this
// file only answers the question.
//
// This module has no imports.

/**
 * The memoised answer. One `Promise`, not one boolean, so that concurrent callers
 * during boot share the single probe rather than racing to run their own.
 *
 * Memoised because the answer is a property of the page's policy, and a page's
 * policy does not change while it is loaded. Re-probing per widget would restore
 * exactly the N-times cost this file exists to remove.
 *
 * @type {Promise<boolean>|null}
 */
let answer = null;

/**
 * The smallest possible module. It exports a value and does nothing else — no
 * import of its own, so a `false` answer cannot be a resolution failure wearing
 * the policy's clothes.
 */
const PROBE_SOURCE = 'export default 1;';

/**
 * Whether a module can be imported from a blob URL on this page.
 *
 * @returns {Promise<boolean>} `false` when the mechanism is unavailable — in
 *   practice, when `script-src` omits the blob scheme. Never throws: a probe that
 *   propagated its own failure would need its own error handling at every call
 *   site, and its only job is to answer a yes-or-no question.
 */
export function blobImportAvailable() {
  answer ??= probe();
  return answer;
}

/**
 * @returns {Promise<boolean>}
 */
async function probe() {
  const url = URL.createObjectURL(new Blob([PROBE_SOURCE], { type: 'text/javascript' }));
  try {
    await import(/* @vite-ignore */ url);
    return true;
  } catch {
    return false;
  } finally {
    // After the import settles, matching `./integrity.js` and licensed by the same
    // measurement (A2): revoking here does not evict the module, and
    // revoking earlier would race the fetch of the blob.
    URL.revokeObjectURL(url);
  }
}

/**
 * Discard the memoised answer.
 *
 * FOR TESTS, and it is exported rather than reached for through the module's
 * internals because the alternative is a test that mutates a private binding and
 * a reader who cannot tell that is what it does. Nothing in the viewer calls it:
 * a page's policy does not change while the page is loaded, so a caller that
 * wanted this at runtime would be asking the wrong question.
 */
export function resetBlobImportProbe() {
  answer = null;
}
