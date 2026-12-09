// Host-owned element resolution, memoised by pinned module URL.
//
// This is the mechanism clause 5 of the module topology requires (MODULE-016 —
// the host is the only party that registers, MODULE-017 — the cache is keyed by
// pinned module URL, MODULE-018 — at most one import and one registration per
// URL for the lifetime of a page).
//
// It is written in the conformance package first, deliberately, even though the
// viewer in a later phase needs the same logic. The harness plays host. The
// moment the suite imports the real host it stops testing the specification and
// starts testing one implementation of it, which is the exact failure CONF-01
// exists to prevent. When the viewer needs this, it gets its own copy — two
// copies of forty lines is a cheaper price than a conformance suite that cannot
// fail its own implementation.
//
// Nothing here reaches for the harness page's instrumentation. A host that knew
// about `window.__webnubs` would be a harness-shaped host, and this file has to
// be a plausible viewer to be worth anything as a reference.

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
 * @type {Map<string, Promise<string>>}
 */
const registry = new Map();

/**
 * Thrown when a widget module cannot be registered because its exports do not
 * satisfy the module contract. Named, because MODULE-014 requires a host to report
 * the rejection as a named failure rather than inventing a tag name and carrying on.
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
 * FNV-1a, 32-bit, rendered base36. Deliberately not a cryptographic digest: the
 * only property required is that two different pinned URLs are very unlikely to
 * collide, and `crypto.subtle` is asynchronous, unavailable outside a secure
 * context, and would make this function's contract depend on where the page came
 * from. The output is `[0-9a-z]+`, which keeps the derived tag name inside the
 * valid production above.
 *
 * MODULE-019 is why the exact derivation does not matter and must not be depended
 * on: the resolved tag name is host-determined, and content, style selectors, and
 * conformance assertions must never reference it.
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
 * Import a pinned widget module, register its element under a host-derived tag
 * name, and return that name. Idempotent per URL.
 *
 * @param {string} pinnedUrl
 * @returns {Promise<string>} The resolved tag name. Host-determined; see MODULE-019.
 */
export function resolveElement(pinnedUrl) {
  const cached = registry.get(pinnedUrl);
  if (cached) return cached;

  const pending = (async () => {
    const moduleNamespace = await import(/* @vite-ignore */ pinnedUrl);
    const suggestedTagName = checkExportContract(moduleNamespace, pinnedUrl);

    // The suggestion plus a discriminator that distinguishes two pinned builds of
    // one widget. Appending rather than replacing keeps the author's name legible
    // in a DOM inspector, which is worth something during a failure investigation.
    const tagName = `${suggestedTagName}-${shortHash(pinnedUrl)}`;

    customElements.define(tagName, moduleNamespace.WidgetClass);
    return tagName;
  })();

  // Written before the first await resolves, so an overlapping call for the same
  // URL joins this registration instead of starting a second one.
  registry.set(pinnedUrl, pending);

  // A rejected registration must not be cached: the failure may be a transient
  // network error, and a poisoned cache entry would make one bad fetch permanent
  // for the lifetime of the page.
  pending.catch(() => registry.delete(pinnedUrl));

  return pending;
}

/**
 * How many distinct pinned URLs this host has resolved. Exposed for assertions
 * about MODULE-018; not part of what a viewer needs.
 *
 * @returns {number}
 */
export function resolvedCount() {
  return registry.size;
}
