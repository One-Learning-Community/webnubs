// The registration cache, against a real custom element registry and a real dynamic
// import of real verified bytes.
//
// Three claims live here, and each one is here rather than in `test/register.test.js`
// because it is a claim about the PLATFORM that a function-level test would restate
// rather than measure:
//
//   registration           One pinned URL asked for by two mount points at once
//                          produces ONE import, ONE constructor and ONE registration,
//                          and both callers get the same name (MODULE-016/017/018).
//   duplicate-constructor  Registering an already-registered CLASS OBJECT under a tag
//                          name nobody has taken throws. This is the fact that makes
//                          the pinned-URL key a necessity rather than a preference,
//                          and `register.js`'s docstring cites a three-engine run for
//                          it. Asserting it here keeps that fact live
//                          in CI instead of resident in a comment nobody re-runs.
//   independent-mounts     A module whose bytes fail the hash check costs its own
//                          mount point and ONE fetch — not the page, and not one
//                          fetch per mount point (UI-SPEC M-3).
//
// ── HOW THE BYTES GET HERE, AND WHY NOT FROM A FIXTURE ON DISK ──
//
// The origin is a `fetchImpl` closed over a `Map` from URL to source text, injected
// through `resolveElement` into `./integrity.js` on the construction-argument
// discipline both files already use. That choice buys three things a real file could
// not: the fetch count is OBSERVED rather than inferred, a hash mismatch is produced
// by serving bytes that differ from the declared digest rather than by lying to the
// comparison, and no origin literal is needed anywhere in viewer source.
//
// Everything downstream of the fetch is real. The digest is `crypto.subtle` against
// the served bytes, the module is imported out of a blob built from the same buffer,
// and `customElements.define` is the page's own registry — the `defineElement` seam
// counts the calls and passes every one of them through.
//
// NO CONFORMANCE FIXTURE IS REACHED INTO. `packages/conformance/fixtures/**` belongs
// to the suite, and a viewer test importing one would be the same boundary breach in
// the opposite direction from the one `register.js`'s header refuses.
//
// AND NO CASE BELOW ASSERTS A RESOLVED TAG NAME EQUALS A LITERAL, OR AGREES WITH THE
// CONFORMANCE HARNESS'S DERIVATION. MODULE-019 makes the name host-determined. What
// is asserted is the properties MODULE-016/017/018 actually state: one import, one
// registration, and both mounts holding whatever name was derived.

import { describe, expect, it } from 'vitest';
import { WidgetIntegrityError } from '../../src/integrity.js';
import { resolveElement, resolvedCount } from '../../src/register.js';

const encoder = new TextEncoder();

/** Distinct per fixture, so no case can register a name another case already took. */
let fixtureCounter = 0;

/**
 * SHA-256 of a string, lowercase hex.
 *
 * Written out rather than imported from `../../src/integrity.js`. The comparison
 * under test runs both of its sides through that module's `toHex`, so an encoder
 * that dropped a leading zero would drop the same one on both sides and every case
 * in this file would pass. A second, independent encoder here is what makes a
 * mismatch case mean "these bytes differ" rather than "these two calls agree".
 *
 * @param {string} text
 * @returns {Promise<string>}
 */
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * The source of a conformant widget module, with a static marker so a test can tell
 * WHICH module a registered constructor came from.
 *
 * The marker matters for more than tidiness: the failure this file exists to catch
 * produces two class objects that are byte-identical in source and distinct in
 * identity, and "the right module got registered" is not the same claim as "a module
 * got registered".
 *
 * @param {{tagName: string, marker: string}} options
 * @returns {string}
 */
const widgetSource = ({ tagName, marker }) => `
  export const suggestedTagName = ${JSON.stringify(tagName)};
  export class WidgetClass extends HTMLElement {
    static FIXTURE_MARKER = ${JSON.stringify(marker)};
    connectedCallback() { this.dataset.upgraded = ${JSON.stringify(marker)}; }
  }
`;

/**
 * An origin: a URL-to-bytes table, a `fetch` that serves it, and a record of every
 * request it received.
 *
 * @returns {{
 *   publish: (options?: {corrupt?: boolean}) => Promise<{pinnedUrl: string, hash: string, marker: string}>,
 *   fetchImpl: typeof fetch,
 *   fetchesFor: (url: string) => number,
 *   fetchCount: () => number,
 * }}
 */
function createOrigin() {
  /** @type {Map<string, string>} */
  const bodies = new Map();
  /** @type {string[]} */
  const requested = [];

  return {
    /**
     * Put a widget module on this origin and return the pin a manifest would carry.
     *
     * `corrupt` publishes a DIFFERENT body from the one that was hashed, which is what
     * a substituted module looks like from the viewer's side: the pin is honest, the
     * bytes are not. Nothing about the comparison is weakened to produce it.
     */
    async publish({ corrupt = false } = {}) {
      fixtureCounter += 1;
      const marker = `fixture-${fixtureCounter}`;
      const pinnedUrl = `https://cdn.example.test/widgets/${marker}/index.js`;
      const honest = widgetSource({ tagName: `vendor-${marker}`, marker });
      const hash = `sha256-${await sha256Hex(honest)}`;

      bodies.set(pinnedUrl, corrupt ? `${honest}\nexport const TAMPERED = true;` : honest);
      return { pinnedUrl, hash, marker };
    },

    fetchImpl: async (url) => {
      requested.push(String(url));
      const body = bodies.get(String(url));
      if (body === undefined) return new Response('', { status: 404 });
      return new Response(body, { headers: { 'content-type': 'text/javascript' } });
    },

    fetchesFor: (url) => requested.filter((requestedUrl) => requestedUrl === url).length,
    fetchCount: () => requested.length,
  };
}

/**
 * A `defineElement` that counts and then registers for real.
 *
 * @returns {{defineElement: (tagName: string, elementClass: CustomElementConstructor) => void, names: string[]}}
 */
function countingRegistry() {
  /** @type {string[]} */
  const names = [];
  return {
    names,
    defineElement(tagName, elementClass) {
      names.push(tagName);
      customElements.define(tagName, elementClass);
    },
  };
}

describe('registration', () => {
  it('resolves one pinned URL from two mount points with one import and one registration', async () => {
    const origin = createOrigin();
    const registryCalls = countingRegistry();
    const { pinnedUrl, hash, marker } = await origin.publish();

    // Started together and awaited together. Sequential calls would prove the cache
    // returns a settled value; overlapping calls are what prove the entry is written
    // BEFORE the first await, which is the half MODULE-018 loses to a race.
    const [first, second] = await Promise.all([
      resolveElement(pinnedUrl, hash, {
        fetchImpl: origin.fetchImpl,
        defineElement: registryCalls.defineElement,
      }),
      resolveElement(pinnedUrl, hash, {
        fetchImpl: origin.fetchImpl,
        defineElement: registryCalls.defineElement,
      }),
    ]);

    // ONE import. Counted at the origin rather than inferred from the absence of an
    // error, because the failure being ruled out has no error: a second import would
    // produce a second module instance and a second class object, and — under a
    // key that missed — a second successful registration under a second name.
    expect(origin.fetchesFor(pinnedUrl)).toBe(1);

    // ONE registration, and both callers hold the same name. The name itself is not
    // asserted against anything (MODULE-019).
    expect(registryCalls.names).toHaveLength(1);
    expect(first).toBe(second);
    expect(first).toBe(registryCalls.names[0]);

    // ONE constructor, and it is the one this module published. `customElements.get`
    // returns the registered class; its static marker says which module body produced
    // it, so this distinguishes "the right constructor" from "a constructor".
    const registered = customElements.get(first);
    expect(registered).toBeTypeOf('function');
    expect(registered.FIXTURE_MARKER).toBe(marker);

    // And the registration is live: an element created under the derived name upgrades.
    const element = document.createElement(first);
    document.body.append(element);
    expect(element.dataset.upgraded).toBe(marker);
    element.remove();
  });

  it('gives two different pinned URLs two distinct names and two registrations', async () => {
    const origin = createOrigin();
    const registryCalls = countingRegistry();
    const before = resolvedCount();

    const a = await origin.publish();
    const b = await origin.publish();

    const [nameA, nameB] = await Promise.all([
      resolveElement(a.pinnedUrl, a.hash, {
        fetchImpl: origin.fetchImpl,
        defineElement: registryCalls.defineElement,
      }),
      resolveElement(b.pinnedUrl, b.hash, {
        fetchImpl: origin.fetchImpl,
        defineElement: registryCalls.defineElement,
      }),
    ]);

    expect(nameA).not.toBe(nameB);
    expect(registryCalls.names).toHaveLength(2);
    expect(origin.fetchCount()).toBe(2);
    expect(resolvedCount()).toBe(before + 2);

    // Two entries, two constructors, and each name resolves to ITS OWN module. Two
    // pinned builds of one widget on one page is the ordinary case this protects.
    expect(customElements.get(nameA).FIXTURE_MARKER).toBe(a.marker);
    expect(customElements.get(nameB).FIXTURE_MARKER).toBe(b.marker);
  });

  it('returns the cached name without a second fetch once a URL has resolved', async () => {
    const origin = createOrigin();
    const registryCalls = countingRegistry();
    const { pinnedUrl, hash } = await origin.publish();

    const first = await resolveElement(pinnedUrl, hash, {
      fetchImpl: origin.fetchImpl,
      defineElement: registryCalls.defineElement,
    });
    const second = await resolveElement(pinnedUrl, hash, {
      fetchImpl: origin.fetchImpl,
      defineElement: registryCalls.defineElement,
    });

    // The settled case as well as the in-flight one. A cache that held only in-flight
    // promises would pass every concurrency assertion above and still re-import for
    // the sixth mount point on a page that renders its widgets one at a time.
    expect(second).toBe(first);
    expect(origin.fetchesFor(pinnedUrl)).toBe(1);
    expect(registryCalls.names).toHaveLength(1);
  });
});

describe('duplicate-constructor', () => {
  it('throws when an already-registered class object is registered under a free name', async () => {
    // THE REASON THE CACHE IS KEYED ON THE MODULE URL, ASSERTED RATHER THAN CITED.
    //
    // A cache keyed by tag name cannot help here, because the name is not known until
    // after the import — so the second mount point of one pinned URL would import
    // again, get the SAME class object out of the module map, derive the SAME name,
    // and call `define()` with a constructor the registry already holds. The throw
    // aborts module evaluation and blanks the widget, which looks like the widget
    // failed rather than the host.
    class AlreadyRegistered extends HTMLElement {}

    const takenName = `vendor-dup-${(fixtureCounter += 1)}`;
    const freeName = `vendor-dup-${(fixtureCounter += 1)}`;
    customElements.define(takenName, AlreadyRegistered);

    let thrown;
    try {
      customElements.define(freeName, AlreadyRegistered);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    // The name is `NotSupportedError` on every engine `register.js` cites. Asserted
    // as well as the throw, because "it threw" would also be satisfied by a name
    // validation error, which is a different fact.
    expect(thrown.name).toBe('NotSupportedError');
  });

  it('registers a DIFFERENT class under that same free name — the name really was free', async () => {
    // ANTI-VACUITY, AND IT IS NOT OPTIONAL. Without it the case above is equally well
    // explained by "the second name was already taken", which would make the whole
    // duplicate-CONSTRUCTOR claim vacuous while still passing.
    class First extends HTMLElement {}
    class Second extends HTMLElement {}

    const takenName = `vendor-dup-${(fixtureCounter += 1)}`;
    const freeName = `vendor-dup-${(fixtureCounter += 1)}`;
    customElements.define(takenName, First);

    expect(() => customElements.define(freeName, Second)).not.toThrow();
    expect(customElements.get(freeName)).toBe(Second);
  });

  it('throws on a duplicate NAME too, so both halves of the rule are live', async () => {
    class First extends HTMLElement {}
    class Second extends HTMLElement {}
    const name = `vendor-dup-${(fixtureCounter += 1)}`;

    customElements.define(name, First);
    expect(() => customElements.define(name, Second)).toThrow();
  });
});

describe('independent-mounts', () => {
  it('registers the two good modules, refuses the tampered one, and blames only its own mount', async () => {
    const origin = createOrigin();
    const registryCalls = countingRegistry();

    const good = await origin.publish();
    const tampered = await origin.publish({ corrupt: true });
    const alsoGood = await origin.publish();

    // All three at once, which is what a page of six widgets does. Sequential
    // resolution would let a rejection abort the batch and the independence claim
    // would be about `await` rather than about the viewer.
    const settled = await Promise.allSettled([
      resolveElement(good.pinnedUrl, good.hash, {
        fetchImpl: origin.fetchImpl,
        defineElement: registryCalls.defineElement,
      }),
      resolveElement(tampered.pinnedUrl, tampered.hash, {
        fetchImpl: origin.fetchImpl,
        defineElement: registryCalls.defineElement,
      }),
      resolveElement(alsoGood.pinnedUrl, alsoGood.hash, {
        fetchImpl: origin.fetchImpl,
        defineElement: registryCalls.defineElement,
      }),
    ]);

    expect(settled.map((outcome) => outcome.status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
    ]);

    // The refusal is the named one, and it names the URL an operator has to act on.
    const refusal = /** @type {PromiseRejectedResult} */ (settled[1]).reason;
    expect(refusal).toBeInstanceOf(WidgetIntegrityError);
    expect(refusal.code).toBe('hash-mismatch');
    expect(refusal.pinnedUrl).toBe(tampered.pinnedUrl);

    // THE TAMPERED MODULE WAS NEVER REGISTERED — asserted as the absence of a define
    // call, not as the absence of an element. The registry received exactly the two
    // good names and nothing else. `INTEGRITY-011`'s refusal is only worth anything if
    // nothing from the refused module reached the page.
    const goodNames = [
      /** @type {PromiseFulfilledResult<string>} */ (settled[0]).value,
      /** @type {PromiseFulfilledResult<string>} */ (settled[2]).value,
    ];
    expect([...registryCalls.names].sort()).toEqual([...goodNames].sort());

    // One widget failing does not block the others (M-3): both good elements upgrade.
    for (const [name, fixture] of [
      [goodNames[0], good],
      [goodNames[1], alsoGood],
    ]) {
      const element = document.createElement(name);
      document.body.append(element);
      expect(element.dataset.upgraded).toBe(fixture.marker);
      element.remove();
    }
  });

  it('refuses a known-bad module a second time without fetching it again', async () => {
    const origin = createOrigin();
    const registryCalls = countingRegistry();
    const tampered = await origin.publish({ corrupt: true });

    const deps = {
      fetchImpl: origin.fetchImpl,
      defineElement: registryCalls.defineElement,
    };

    await expect(resolveElement(tampered.pinnedUrl, tampered.hash, deps)).rejects.toBeInstanceOf(
      WidgetIntegrityError,
    );
    expect(origin.fetchesFor(tampered.pinnedUrl)).toBe(1);

    // Six mount points referencing one known-bad module must cost one fetch
    // and one diagnostic, not six of each. The refusal is cached BECAUSE it is
    // permanent: a pinned URL is immutable, so a retry cannot produce different bytes.
    await expect(resolveElement(tampered.pinnedUrl, tampered.hash, deps)).rejects.toBeInstanceOf(
      WidgetIntegrityError,
    );
    await expect(resolveElement(tampered.pinnedUrl, tampered.hash, deps)).rejects.toBeInstanceOf(
      WidgetIntegrityError,
    );

    expect(origin.fetchesFor(tampered.pinnedUrl)).toBe(1);
    expect(registryCalls.names).toHaveLength(0);
  });

  it('evicts a transient load failure, so a retry is possible', async () => {
    // THE OTHER HALF OF THE PERMANENCE SPLIT, AND THE ANTI-VACUITY FOR THE CASE ABOVE.
    // "The refusal is cached" and "every rejection is cached" are indistinguishable
    // without this: a viewer that cached both would make one 404 during a deploy
    // permanent for the rest of the session.
    const origin = createOrigin();
    const registryCalls = countingRegistry();
    const missing = 'https://cdn.example.test/widgets/never-published/index.js';
    const hash = `sha256-${await sha256Hex('anything')}`;

    const deps = {
      fetchImpl: origin.fetchImpl,
      defineElement: registryCalls.defineElement,
    };

    await expect(resolveElement(missing, hash, deps)).rejects.toThrow();
    await expect(resolveElement(missing, hash, deps)).rejects.toThrow();

    expect(origin.fetchesFor(missing)).toBe(2);
  });
});
