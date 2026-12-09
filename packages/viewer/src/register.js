// Host-owned element resolution, memoised by pinned module URL.
//
// This is the mechanism clause 5 of the module topology requires (MODULE-016 —
// the host is the only party that registers, MODULE-017 — the cache is keyed by
// pinned module URL, MODULE-018 — at most one import and one registration per
// URL for the lifetime of a page).
//
// ── THIS IS THE SECOND COPY, AND THE COPY IS THE DESIGN ──
//
// `packages/conformance/src/host/register.js` holds the other one. It was written
// first, deliberately, and its header states the trade from the other side: the
// harness plays host, and the moment the suite imports the real host it stops
// testing the specification and starts testing one implementation of it, which is
// the exact failure CONF-01 exists to prevent. This file is the real host. The
// duplication is named and enforced by the `conformance-must-not-import-implementation`
// rule in `.dependency-cruiser.cjs` — two copies of forty lines is a cheaper price
// than a conformance suite that cannot fail its own implementation.
//
// What keeps the copies honest is that neither is allowed to assert agreement with
// the other. MODULE-019 makes the resolved tag name host-determined, so two copies
// that agree today and diverge tomorrow is the CORRECT outcome; a test pinning them
// together would quietly convert MODULE-019 into a contract. `src/marker.js` takes
// the same trade for the same reason and says so in its own header.
//
// ── THREE THINGS DIFFER FROM THE CONFORMANCE COPY, AND ALL THREE COME FROM D-13 ──
//
//   1. The import is `./integrity.js`'s verified-bytes import rather than a bare
//      `import(pinnedUrl)`. The bytes executed are the bytes hashed.
//   2. THE CACHE KEY IS STILL THE PINNED URL, and under blob loading that is no
//      longer an optimisation — see the cache's docstring. It is the only thing
//      standing between this page and two module instances per widget.
//   3. The rejection policy splits by error type: a refusal is permanent, a load
//      failure is not. `register.js` deletes on every rejection because a network
//      error may be transient; a hash mismatch is not a network error.
//
// Nothing here reaches for a harness page's instrumentation, for the same reason
// the conformance copy does not: a host that knew about `window.__webnubs` would be
// a harness-shaped host.

import { importVerifiedModule, WidgetIntegrityError } from './integrity.js';

/**
 * pinnedUrl -> Promise<resolvedTagName>
 *
 * THE KEY IS THE PINNED MODULE URL AND NOT THE TAG NAME. This is the single most
 * likely thing in this file for a later contributor to "simplify", so here is why
 * it is a defect rather than a style preference:
 *
 * `customElements.define()` throws `NotSupportedError` when the registry already
 * holds an entry with the same name **or the same CONSTRUCTOR**. The constructor
 * half is the one most implementers do not remember. Two content items on one page
 * that reference the same pinned URL resolve to the same module instance, and hence
 * to the same class object — so a cache keyed by tag name would miss, derive a
 * second, unused name, call `define()` with a class the registry already holds, and
 * throw. The throw aborts module evaluation and blanks the widget.
 *
 * Verified on Chromium, Firefox, and WebKit: registering an already-registered
 * class object under a tag name nobody had taken throws `NotSupportedError` in all
 * three (three-engine run, 2026-08-13).
 *
 * A reviewer should be able to spot the bug from the type alone. The warning sign
 * is a map from tag name to constructor.
 *
 * The value is the in-flight promise rather than the settled tag name, which is
 * the other half of MODULE-018. Two overlapping calls for one URL that both awaited
 * a dynamic import before either wrote to the cache would each proceed to
 * `define()`, and the second would throw — the same duplicate-constructor failure,
 * reached by a race instead of by a wrong key. Caching the promise makes the second
 * caller await the first caller's registration.
 *
 * ── AND THE SENTENCE THE CONFORMANCE COPY COULD NOT HAVE WRITTEN ──
 *
 * Under D-13 the thing actually imported is not the pinned URL. `./integrity.js`
 * fetches the pinned bytes, digests them, wraps them in a `Blob`, and imports the
 * OBJECT URL — and every object-URL creation returns a distinct URL, even for
 * byte-identical content. A cache keyed on what was actually imported would
 * therefore miss on every single lookup: one module instance per mount point, two
 * class objects, two `define()` calls under two DIFFERENT names that both succeed,
 * two `ReactiveElement` identities, and NO ERROR ANYWHERE. That failure has no
 * throw to catch and no diagnostic to read; the only evidence it ever produces is
 * an assertion that counts imports, which is why `test/browser/registration.test.js`
 * counts them rather than trusting this comment.
 *
 * The object URL never reaches this file at all — `./integrity.js` creates it and
 * revokes it before returning — so the wrong key is not reachable here by accident.
 * It is reachable by rewriting, which is what this paragraph is for.
 *
 * @type {Map<string, Promise<string>>}
 */
const registry = new Map();

/**
 * Thrown when a widget module cannot be registered because its exports do not
 * satisfy the module contract. Named, because MODULE-014 requires a host to report
 * the rejection as a named failure rather than inventing a tag name and carrying on.
 *
 * PERMANENT, in the sense `./integrity.js` uses the word: a pinned URL is immutable
 * (ENVELOPE-015), so a module whose exports are wrong will still have them wrong on
 * the second attempt. `isPermanentRefusal` below relies on that.
 */
export class WidgetContractError extends Error {
  /**
   * @param {string} code Stable, machine-readable reason.
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'WidgetContractError';
    this.code = code;
  }
}

/**
 * The platform's valid custom element name production, narrowed to the ASCII
 * subset this project needs. Comparison and validation are ASCII code-point
 * operations with no Unicode normalisation and no case folding (MODULE-015).
 *
 * Normalisation is the real hazard the requirement rules out — not case. The
 * production is lowercase by construction, so folding has nothing to do; but two
 * names a normalising comparison calls equal and the registry calls different
 * produce a host that believes it registered an element the registry never heard of.
 */
const VALID_TAG_NAME = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;

/**
 * A short, stable discriminator derived from the pinned module URL.
 *
 * FNV-1a, 32-bit, rendered base36. DELIBERATELY NOT A CRYPTOGRAPHIC DIGEST, AND NOT
 * A SECURITY PRIMITIVE. The only property required is that two different pinned URLs
 * are very unlikely to collide. The security primitive in this viewer is the SHA-2
 * digest in `./integrity.js`, it is the only thing that decides whether bytes run,
 * and nothing about this function's output is ever compared against a manifest.
 * `crypto.subtle` is rejected here for three reasons that are all about contract
 * rather than strength: it is asynchronous, it is unavailable outside a secure
 * context, and using it would make a tag name depend on where the page came from.
 * The output is `[0-9a-z]+`, which keeps the derived tag name inside the valid
 * production above.
 *
 * MODULE-019 is why the exact derivation does not matter and must not be depended
 * on: the resolved tag name is host-determined, and content, style selectors, and
 * conformance assertions must never reference it. NO TEST IN THIS REPOSITORY MAY
 * ASSERT THAT THIS FUNCTION AGREES WITH THE CONFORMANCE HARNESS'S COPY.
 *
 * @param {string} value
 * @returns {string}
 */
export function shortHash(value) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    // The 32-bit FNV prime, as shifts, because the multiplication overflows a
    // double's integer range and `Math.imul` is the only thing that wraps correctly.
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(7, '0');
}

/**
 * Check the export pair a widget module is required to provide (MODULE-011), and
 * the naming rules that apply to it.
 *
 * Returns the suggested tag name. Throws `WidgetContractError` rather than
 * returning a sentinel, because MODULE-014 requires a host to *reject* a malformed
 * distribution: deriving a tag name from the URL, the filename, or a counter turns
 * a broken module into a widget registered under a name nobody chose, and it is the
 * one path by which an unprefixed name would enter the registry.
 *
 * @param {Record<string, unknown>} moduleNamespace
 * @param {string} pinnedUrl
 * @returns {string}
 */
export function checkExportContract(moduleNamespace, pinnedUrl) {
  const { WidgetClass, suggestedTagName } = moduleNamespace ?? {};

  if (typeof WidgetClass !== 'function') {
    throw new WidgetContractError(
      'MISSING_WIDGET_CLASS',
      `${pinnedUrl} does not export a WidgetClass. MODULE-011 requires a widget module to ` +
        'export the element class and a suggested tag name: ' +
        '`export class WidgetClass extends HTMLElement {}` and ' +
        "`export const suggestedTagName = 'vendor-name';`.",
    );
  }

  if (typeof suggestedTagName !== 'string' || suggestedTagName.trim() === '') {
    throw new WidgetContractError(
      'MISSING_SUGGESTED_TAG_NAME',
      `${pinnedUrl} exports no usable suggestedTagName. MODULE-014 requires a host to reject a ` +
        'module whose suggested tag name is absent, empty, or only whitespace, and to report ' +
        'the rejection by name — never to invent one.',
    );
  }

  // Compared as written. No trim, no normalise, no fold (MODULE-015): a host that
  // accepted ` webnubs-trivial` by trimming would register a name the author did
  // not write, and two hosts trimming differently would disagree about identity.
  if (!VALID_TAG_NAME.test(suggestedTagName)) {
    throw new WidgetContractError(
      'INVALID_SUGGESTED_TAG_NAME',
      `${pinnedUrl} suggests the tag name "${suggestedTagName}", which is not a valid custom ` +
        'element name. MODULE-012 requires a vendor prefix, so the name must contain a hyphen ' +
        'and must begin with a lowercase ASCII letter.',
    );
  }

  return suggestedTagName;
}

/**
 * Whether a rejection is a fact about the pinned bytes rather than about this
 * attempt to reach them.
 *
 * ── BOTH HALVES OF THE TRADE, BECAUSE ONLY ONE OF THEM SURVIVED THE COPY ──
 *
 * The conformance copy deletes the cache entry on EVERY rejection, and its reason is
 * sound as far as it goes: a failure may be a transient network error, and a poisoned
 * cache entry would make one bad fetch permanent for the lifetime of the page. That
 * reasoning still applies, and it is why the default below is still eviction.
 *
 * What it does not cover is the other direction. A hash mismatch will not become a
 * match on a retry — the URL is immutable (ENVELOPE-015), so a second fetch either
 * returns the same refused bytes or the mirror has been repaired, which is a new
 * deployment rather than a retry. Evicting it means six mount points on one page each
 * fetch a known-bad module, each digest it, each refuse it, and each log the same
 * diagnostic. A page whose only visible symptom is six copies of one message
 * is a page whose operator has to work out that they are one incident.
 *
 * So the split is on PERMANENCE, and `./integrity.js` drew its class boundary on
 * exactly that axis for exactly this caller: `WidgetIntegrityError` is "never again"
 * — mismatch, unavailable digest primitive, unimplemented algorithm, malformed hash —
 * and `WidgetLoadError` is "maybe later". `WidgetContractError` joins the first group
 * on the same ground: immutable bytes cannot grow the export they are missing.
 *
 * `OriginResolutionError` is deliberately absent. Resolution happens before this
 * function is reached — `resolveElement` takes an already-absolute URL — so an
 * unresolvable ref never becomes a cache entry here, and listing a class that cannot
 * arrive would be a guard a reader has to disprove.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
function isPermanentRefusal(error) {
  return error instanceof WidgetIntegrityError || error instanceof WidgetContractError;
}

/**
 * `customElements.define`, reached through a parameter so a caller can count the
 * calls without replacing the registry.
 *
 * The default is the REAL registry and there is no fake behind it. A test that
 * passed a define that did not register would assert "one registration" about a
 * function it wrote itself; the wrapper `test/browser/registration.test.js` passes
 * counts AND calls through to this, so what it measures is the platform's.
 *
 * @param {string} tagName
 * @param {CustomElementConstructor} elementClass
 * @returns {void}
 */
function defineInPageRegistry(tagName, elementClass) {
  customElements.define(tagName, elementClass);
}

/**
 * Import a pinned widget module with its bytes verified, register its element under
 * a host-derived tag name, and return that name. Idempotent per pinned URL.
 *
 * @param {string} pinnedUrl An absolute URL, already produced by `./origins.js`.
 * @param {string} expectedHash The manifest's `<algorithm>-<hex>` digest.
 * @param {{
 *   importModule?: typeof importVerifiedModule,
 *   defineElement?: (tagName: string, elementClass: CustomElementConstructor) => void,
 *   fetchImpl?: typeof fetch,
 *   subtle?: SubtleCrypto,
 * }} [options] Platform seams, on the construction-argument discipline the rest of
 *   this repository uses. `fetchImpl` and `subtle` are forwarded untouched to
 *   `./integrity.js`, which is where they are consumed.
 * @returns {Promise<string>} The resolved tag name. Host-determined; see MODULE-019.
 */
export function resolveElement(pinnedUrl, expectedHash, options = {}) {
  const cached = registry.get(pinnedUrl);
  if (cached) return cached;

  const {
    importModule = importVerifiedModule,
    defineElement = defineInPageRegistry,
    fetchImpl,
    subtle,
  } = options;

  const pending = (async () => {
    const moduleNamespace = await importModule(pinnedUrl, expectedHash, { fetchImpl, subtle });
    const suggestedTagName = checkExportContract(moduleNamespace, pinnedUrl);

    // The suggestion plus a discriminator that distinguishes two pinned builds of
    // one widget. Appending rather than replacing keeps the author's name legible
    // in a DOM inspector, which is worth something during a failure investigation.
    const tagName = `${suggestedTagName}-${shortHash(pinnedUrl)}`;

    defineElement(tagName, /** @type {CustomElementConstructor} */ (moduleNamespace.WidgetClass));
    return tagName;
  })();

  // Written before the first await resolves, so an overlapping call for the same
  // URL joins this registration instead of starting a second one. The `await` inside
  // the async body above has not run yet at this point — the body runs synchronously
  // up to its first await, and its first statement IS an await, so control is back
  // here before anything has been fetched. Moving this line below the `catch`
  // attachment is harmless; moving it inside the async body is the race.
  registry.set(pinnedUrl, pending);

  pending.catch((error) => {
    // See `isPermanentRefusal`. A refusal stays cached for the page's lifetime so
    // the second mount point of a bad module costs nothing; anything else is evicted
    // so a retry is possible.
    if (isPermanentRefusal(error)) return;
    registry.delete(pinnedUrl);
  });

  return pending;
}

/**
 * How many distinct pinned URLs this viewer has resolved or refused.
 *
 * Exposed for assertions about MODULE-018. A refused URL still counts, because the
 * refusal is cached and that is the fact worth being able to measure.
 *
 * @returns {number}
 */
export function resolvedCount() {
  return registry.size;
}
