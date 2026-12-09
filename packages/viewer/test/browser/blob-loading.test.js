// The Wave-0 assertions the whole phase is gated on. This file tests the PLATFORM.
//
// NOTHING IN THIS REPOSITORY IS UNDER TEST HERE — there is no viewer yet, and that is
// the point of running it first. Decision D-13 verifies widget bytes at render time by
// fetching them, hashing them, and importing the verified bytes out of a `Blob` rather
// than importing the pinned URL a second time. Every part of that design rests on three
// browser behaviours that the design work could only rate MEDIUM confidence, because
// they were inferred from the import-maps and HTML specifications and never executed:
//
//   A1  A blob module resolves bare specifiers through the page import map's top-level
//       `imports`. If this is FALSE, externalising Lit is incompatible with D-13 and the
//       phase needs a different integrity mechanism entirely. It is the single
//       highest-value assertion in Phase 4 and the reason this plan runs alone.
//   A2  `URL.revokeObjectURL(u)` after the `import(u)` promise settles does not evict the
//       module. Wrong one way leaks a blob per widget; wrong the other way breaks the
//       second mount of the same widget.
//   A3  A CSP whose `script-src` omits `blob:` makes `import(blobUrl)` REJECT rather than
//       fail silently. ASSERTED ELSEWHERE — see the note at the bottom of this file, which
//       names where and why. It is not skipped and it is not missing.
//
// ── WHY A1 AND A2 RUN IN A FRAME, AND WHY THE FRAME IS BUILT AS DOM ──
//
// An import map governs resolution for the document it is in, and it has to be there
// before the specifiers it maps are resolved. Appending one to the test runner's own page
// would make the result depend on whether this engine accepts a late second import map —
// a property of the RUNNER, not of the claim, and one that could make A1 read as false
// when it is true. A fresh frame has resolved nothing yet, which is also how the viewer
// will do it in production: the map is written into the page before any widget mounts.
//
// The frame's content is composed as DOM rather than assigned as markup. `srcdoc` is
// banned by `packages/eslint-config` — a frame document built from a string is a second
// parse of author-adjacent content in a realm outside every constraint this project puts
// on the first — and the ban applies to a test as much as to shipped code. Elements are
// created and appended; only the module bodies are strings, because a script's source is
// a string by nature and `textContent` is not markup.
//
// The frame is `about:blank`, so it inherits this document's origin and base URL, and the
// explicit `<base>` makes the base a stated fact rather than an inherited one — the scope
// key below is compared against it, and a scope comparison against `about:blank` would
// mean something different from what this test claims to measure.

import { describe, expect, it } from 'vitest';

/** How long a frame gets to report before the failure is attributed to the frame. */
const FRAME_TIMEOUT_MS = 15_000;

/** The specifier mapped in top-level `imports`. Both halves of A1 turn on this name. */
const TOP_LEVEL_SPECIFIER = '@webnubs-spike/top-level';

/** The specifier mapped ONLY under `scopes`, to prove a blob referrer matches no scope. */
const SCOPED_SPECIFIER = '@webnubs-spike/scoped';

/** A module with no imports of its own, addressable by URL, exporting one known value. */
const sentinelModule = (value) =>
  `data:text/javascript,export const SENTINEL = ${encodeURIComponent(JSON.stringify(value))};`;

/**
 * The import map every frame in this file carries.
 *
 * `scopes` is keyed `/`, which resolves against the frame's `<base>` to the origin root.
 * A module served from this origin has a referrer under that prefix and therefore matches
 * it; a blob module's referrer is `blob:http://origin/uuid`, which does not begin with
 * `http://origin/` and therefore matches nothing. That asymmetry is the corollary A1 has
 * to establish, because it is what forces every widget-facing mapping into top-level
 * `imports` — a viewer that emitted its Lit mapping under a scope would work in every
 * hand test and fail for every widget.
 */
const IMPORT_MAP = {
  imports: { [TOP_LEVEL_SPECIFIER]: sentinelModule('top-level-import-resolved') },
  scopes: { '/': { [SCOPED_SPECIFIER]: sentinelModule('scoped-import-resolved') } },
};

/**
 * Run one body of JavaScript inside a fresh frame and return what it reported.
 *
 * The body becomes the source of an inline `type="module"` script in the frame, so its
 * `import()` calls resolve against the frame's import map and base URL — which is the
 * whole reason for the frame. It runs as the body of an async arrow function and its
 * return value is posted back, so it must return something structured-cloneable.
 *
 * @param {{body: string, importMap?: object}} options
 * @returns {Promise<any>} Whatever the body returned.
 */
async function runInFrame({ body, importMap }) {
  const id = `spike-${Math.random().toString(36).slice(2)}`;

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.display = 'none';
  document.body.append(frame);

  try {
    const reported = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMessage);
        reject(
          new Error(
            `the frame never reported within ${FRAME_TIMEOUT_MS}ms. Its module script did ` +
              'not run to completion, so every assertion about what that script observed ' +
              'is meaningless rather than false.',
          ),
        );
      }, FRAME_TIMEOUT_MS);

      function onMessage(event) {
        if (event.data?.id !== id) return;
        clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        if (event.data.ok) {
          resolve(event.data.value);
          return;
        }
        reject(
          new Error(
            `the frame body threw: ${event.data.failure?.name}: ${event.data.failure?.message}`,
          ),
        );
      }

      window.addEventListener('message', onMessage);
    });

    const frameDocument = frame.contentDocument;
    const head = frameDocument.head ?? frameDocument.documentElement;

    // Before the import map, because the map's own base URL is the document's.
    const base = frameDocument.createElement('base');
    base.href = document.baseURI;
    head.append(base);

    const map = frameDocument.createElement('script');
    map.type = 'importmap';
    map.textContent = JSON.stringify(importMap ?? { imports: {} });
    head.append(map);

    const driver = frameDocument.createElement('script');
    driver.type = 'module';
    driver.textContent = [
      '(async () => {',
      `  const id = ${JSON.stringify(id)};`,
      '  try {',
      `    const value = await (async () => {${body}})();`,
      '    parent.postMessage({id, ok: true, value}, "*");',
      '  } catch (error) {',
      '    parent.postMessage({',
      '      id, ok: false,',
      '      failure: {name: String(error && error.name), message: String(error && error.message)},',
      '    }, "*");',
      '  }',
      '})();',
    ].join('\n');
    (frameDocument.body ?? head).append(driver);

    return await reported;
  } finally {
    frame.remove();
  }
}

/**
 * The body shared by A1's blob halves: build a module out of a `Blob`, import it by object
 * URL, and report what came back.
 *
 * `import(url)` takes a variable rather than a literal so no build step anywhere can
 * rewrite it into a static edge — which would silently turn this into a test of the
 * bundler rather than of the browser.
 */
const importFromBlob = (moduleSource) => `
  const url = URL.createObjectURL(new Blob([${JSON.stringify(moduleSource)}], {type: 'text/javascript'}));
  try {
    const namespace = await import(url);
    return {resolved: true, sentinel: namespace.SENTINEL ?? null};
  } catch (error) {
    return {resolved: false, name: String(error && error.name), message: String(error && error.message)};
  } finally {
    URL.revokeObjectURL(url);
  }
`;

describe('blob-loading', () => {
  describe('A1 — a blob module resolves bare specifiers through the import map', () => {
    it('resolves a specifier mapped in top-level imports', async () => {
      const value = await runInFrame({
        importMap: IMPORT_MAP,
        body: importFromBlob(`export {SENTINEL} from ${JSON.stringify(TOP_LEVEL_SPECIFIER)};`),
      });

      expect(
        value.resolved,
        'A1 FAILED — a module imported from a blob URL could not resolve a bare specifier ' +
          "through the page import map's top-level `imports`. DECISION D-13 IS NOT " +
          'IMPLEMENTABLE AS WRITTEN: the viewer cannot both verify widget bytes before ' +
          'executing them and externalise Lit, because the verified bytes cannot reach the ' +
          'externalised dependency. Stop the phase and re-decide D-13 rather than working ' +
          `around this. The engine reported: ${value.name}: ${value.message}`,
      ).toBe(true);

      // The VALUE and not merely the absence of a throw. A resolution that produced an
      // empty namespace would satisfy `resolved` and prove nothing about what arrived.
      expect(value.sentinel).toBe('top-level-import-resolved');
    });

    it('does not resolve a specifier mapped only under scopes, because a blob matches no scope', async () => {
      const value = await runInFrame({
        importMap: IMPORT_MAP,
        body: importFromBlob(`export {SENTINEL} from ${JSON.stringify(SCOPED_SPECIFIER)};`),
      });

      expect(
        value.resolved,
        'a blob module resolved a specifier that is mapped ONLY under `scopes`. That is the ' +
          'opposite of what the import-maps specification implies for an opaque referrer, ' +
          'and it matters because the viewer is about to be written on the rule that every ' +
          'widget-facing mapping must live in top-level `imports`. If scopes DO match a ' +
          'blob referrer, that rule is unnecessary and this comment is wrong — but do not ' +
          'relax the rule without changing this test deliberately.',
      ).toBe(false);
      expect(value.name).toBe('TypeError');
    });

    it('resolves that same scoped specifier from a document-relative module — the scope entry is live', async () => {
      // ANTI-VACUITY FOR THE ASSERTION ABOVE, AND IT IS NOT OPTIONAL. A typo in the
      // `scopes` block produces exactly the failure the previous test asserts, so without
      // this the pair would read as "blobs match no scope" while actually measuring "that
      // mapping does not exist". Here the importing module is the frame's own module
      // script, whose referrer is the frame's base URL and therefore under the `/` scope.
      const value = await runInFrame({
        importMap: IMPORT_MAP,
        body: `
          const namespace = await import(${JSON.stringify(SCOPED_SPECIFIER)});
          return {resolved: true, sentinel: namespace.SENTINEL ?? null};
        `,
      });

      expect(value.resolved).toBe(true);
      expect(value.sentinel).toBe('scoped-import-resolved');
    });
  });

  describe('A2 — revoking the object URL after the import settles does not evict the module', () => {
    it('imports the same revoked URL a second time, from the module map', async () => {
      const value = await runInFrame({
        body: `
          const url = URL.createObjectURL(new Blob(['export const MARK = "a2-module";'], {type: 'text/javascript'}));
          const first = await import(url);
          URL.revokeObjectURL(url);
          const second = await import(url);
          return {
            firstMark: first.MARK ?? null,
            secondMark: second.MARK ?? null,
            sameNamespace: first === second,
          };
        `,
      });

      // Both directions the research names: the first import succeeded, and the import
      // after revocation did not throw.
      expect(value.firstMark).toBe('a2-module');
      expect(value.secondMark).toBe('a2-module');
      // The SAME namespace object, not merely an equal one. A second evaluation would
      // produce a second module instance — two constructors, two `customElements.define`
      // calls under different names, and no error anywhere, which is the failure the
      // viewer's pinned-URL-keyed cache exists to prevent.
      expect(value.sameNamespace).toBe(true);
    });

    it('rejects when the URL is revoked BEFORE the import — so revocation is not a no-op', async () => {
      // ANTI-VACUITY FOR THE CASE ABOVE. "Revocation does not evict the module" and
      // "revocation does nothing at all in this engine" are indistinguishable without
      // this. Revoking before the fetch must fail; revoking after must not.
      const value = await runInFrame({
        body: `
          const url = URL.createObjectURL(new Blob(['export const MARK = "a2-early";'], {type: 'text/javascript'}));
          URL.revokeObjectURL(url);
          try {
            const namespace = await import(url);
            return {resolved: true, mark: namespace.MARK ?? null};
          } catch (error) {
            return {resolved: false, name: String(error && error.name)};
          }
        `,
      });

      expect(value.resolved).toBe(false);
    });
  });
});

// ── A3 IS NOT HERE, AND THIS IS WHERE IT IS. ──
//
// A3 asserts that a policy whose `script-src` omits `blob:` makes `import(blobUrl)` REJECT
// rather than fail silently. Constructing that policy for a frame in this tier needs one
// of two things, and this file's plan allowed for exactly this case: assert it locally
// where the environment permits, and where it does not, name where the authoritative
// assertion lives rather than skipping in silence.
//
//   `srcdoc` carrying a `<meta http-equiv>` — BANNED by `packages/eslint-config`, and the
//   ban is right. It is enforced by lint, so this is not a preference to be argued with in
//   a comment.
//
//   A real URL whose RESPONSE carries the policy — correct, and it needs a request handler
//   serving a policied fixture. Adding one to `packages/viewer/vitest.config.ts` would put
//   a CSP concern into the file an earlier change copies as the template for the `mcq` project, which
//   is how an unrelated concern propagates through a repository.
//
// So A3 is asserted in `packages/conformance/tests/blob-csp.spec.js`, where a real
// `Content-Security-Policy` RESPONSE HEADER is route-injected and the run covers Chromium,
// Firefox and WebKit rather than Chromium alone. That is the stronger assertion on every
// axis — real header, three engines — so the deferral costs only the latency of the
// conformance tier. Run it with:
//
//   pnpm --filter @webnubs/conformance exec playwright test tests/blob-csp.spec.js
//
// `test-selectors.json` carries no selector for it because it is not a Vitest test; the
// roster covers `-t` filters, and that file is selected by path.
