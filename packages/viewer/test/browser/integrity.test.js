// Render-time integrity, in a real browser, against the real `crypto.subtle`.
//
// This is a browser test and not a node one for a reason that is not convenience:
// the thing under test is a fetch, a `SubtleCrypto` digest, a `Blob`, an object
// URL and a dynamic `import()` — five platform behaviours, four of which a node
// harness would have to approximate. The one thing that IS injected is the fetch,
// because a test that needs a server to prove a hash mismatch is refused would be
// a test of the server.
//
// ── WHAT EACH ASSERTION HAS TO EARN ──
//
// "A mismatch throws" is nearly worthless on its own: a function that threw for
// every input would satisfy it, and so would one that threw AFTER importing. Both
// are real failure modes and the second is the dangerous one, because the module's
// side effects have already happened by the time the caller sees the error. So
// every fixture module below announces its own evaluation by pushing to a probe
// array, and the mismatch case asserts the probe is EMPTY. That is the difference
// between "the caller was told" and "nothing ran".
//
// The CSP half of the import-failure path — a page whose `script-src` omits the
// blob scheme — is asserted in `packages/conformance/tests/blob-csp.spec.js`, with
// a real response header on Chromium, Firefox and WebKit. It is not repeated here:
// this file cannot set a response header on its own document, and a `<meta>`
// approximation would test the approximation. The evaluation-throw case below
// exercises the same catch branch through the same code.

import { beforeEach, describe, expect, it } from 'vitest';
import { blobImportAvailable, resetBlobImportProbe } from '../../src/blob-probe.js';
import { importVerifiedModule, toHex, WidgetIntegrityError, WidgetLoadError } from '../../src/integrity.js';

/** Where every fixture module records that it was evaluated. */
const PROBE = '__webnubsIntegrityProbe';

/** A URL that is never fetched — `fetchImpl` is injected in every case below. */
const PINNED = 'https://cdn.example/w/fixture/1.0.0/index.js';

/** Distinct per fixture, so no assertion can be satisfied by a neighbour's evaluation. */
let nonce = 0;

/**
 * A widget-module-shaped source that announces its own evaluation.
 *
 * @param {{throws?: boolean}} [options]
 * @returns {{source: string, mark: string}}
 */
function fixtureModule({ throws = false } = {}) {
  const mark = `fixture-${(nonce += 1)}`;
  const source = [
    `globalThis[${JSON.stringify(PROBE)}].push(${JSON.stringify(mark)});`,
    throws ? `throw new Error(${JSON.stringify(`${mark} refuses to evaluate`)});` : '',
    `export const SENTINEL = ${JSON.stringify(mark)};`,
  ]
    .filter(Boolean)
    .join('\n');

  return { source, mark };
}

/** @param {string} source @returns {Uint8Array} */
const bytesOf = (source) => new TextEncoder().encode(source);

/**
 * The pinned hash for some bytes, in the manifest's `<algorithm>-<hex>` form.
 *
 * @param {Uint8Array} bytes
 * @returns {Promise<string>}
 */
async function pinnedHashFor(bytes) {
  return `sha256-${toHex(await crypto.subtle.digest('SHA-256', bytes))}`;
}

/**
 * A `fetchImpl` that answers with these bytes, and records that it was called.
 *
 * @param {Uint8Array} bytes
 * @param {ResponseInit} [init]
 */
function servesBytes(bytes, init) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return new Response(bytes, init);
  };
  return { fetchImpl, calls };
}

describe('integrity', () => {
  beforeEach(() => {
    globalThis[PROBE] = [];
  });

  describe('the hex encoder', () => {
    it('encodes a known digest, so the comparison is not two wrongs agreeing', () => {
      // Both sides of the mismatch check run through `toHex`. If it dropped a
      // leading zero, expected and actual would drop the same one and every test in
      // this file would pass while the viewer verified nothing. This vector is the
      // independent anchor: SHA-256 of the empty input, from the algorithm's own
      // published test vectors.
      return crypto.subtle.digest('SHA-256', new Uint8Array(0)).then((digest) => {
        expect(toHex(digest)).toBe(
          'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        );
      });
    });

    it('pads a byte below 0x10 to two characters', () => {
      expect(toHex(new Uint8Array([0, 1, 15, 16, 255]))).toBe('00010f10ff');
    });
  });

  describe('a matching hash', () => {
    it('imports the module and the namespace is the module’s', async () => {
      const { source, mark } = fixtureModule();
      const bytes = bytesOf(source);
      const { fetchImpl, calls } = servesBytes(bytes);

      const namespace = await importVerifiedModule(PINNED, await pinnedHashFor(bytes), {
        fetchImpl,
      });

      // The VALUE, not merely the absence of a throw. An empty namespace would
      // satisfy "it resolved" and prove nothing about what was executed.
      expect(namespace.SENTINEL).toBe(mark);
      expect(globalThis[PROBE]).toEqual([mark]);
      expect(calls).toEqual([PINNED]);
    });

    it('revokes the object URL afterwards, and the module survives the revocation', async () => {
      const { source, mark } = fixtureModule();
      const bytes = bytesOf(source);
      const { fetchImpl } = servesBytes(bytes);

      /** @type {string[]} */
      const created = [];
      const realCreate = URL.createObjectURL;
      URL.createObjectURL = (blob) => {
        const url = realCreate.call(URL, blob);
        created.push(url);
        return url;
      };

      let namespace;
      try {
        namespace = await importVerifiedModule(PINNED, await pinnedHashFor(bytes), { fetchImpl });
      } finally {
        URL.createObjectURL = realCreate;
      }

      expect(created).toHaveLength(1);

      // Revoked: the URL no longer names anything fetchable.
      await expect(fetch(created[0])).rejects.toThrow();

      // And not evicted: the module map still holds it, and holds the SAME
      // namespace object. This is the earlier change's A2 re-asserted through the real code
      // path — it is what licenses the `finally` placement in `integrity.js`, and
      // it is what lets an earlier change key its cache on the pinned URL.
      const again = await import(/* @vite-ignore */ created[0]);
      expect(again).toBe(namespace);
      expect(again.SENTINEL).toBe(mark);

      // Evaluated exactly once across both imports.
      expect(globalThis[PROBE]).toEqual([mark]);
    });
  });

  describe('a mismatched hash', () => {
    it('refuses the import and the module is never evaluated', async () => {
      const { source } = fixtureModule();
      const bytes = bytesOf(source);
      const { fetchImpl } = servesBytes(bytes);

      // A well-formed digest of different bytes, not a garbage string: the refusal
      // has to be the comparison failing, not the parser rejecting the input.
      const wrong = await pinnedHashFor(bytesOf('export const SENTINEL = "not it";'));

      await expect(importVerifiedModule(PINNED, wrong, { fetchImpl })).rejects.toThrow(
        WidgetIntegrityError,
      );

      expect(
        globalThis[PROBE],
        'THE MODULE RAN. A refusal that throws after importing has already executed ' +
          'everything the bytes wanted to execute, which is the whole failure D-13 exists ' +
          'to prevent — the caller is merely informed afterwards.',
      ).toEqual([]);
    });

    it('carries the pinned URL, the expected digest and the actual one', async () => {
      const { source } = fixtureModule();
      const bytes = bytesOf(source);
      const { fetchImpl } = servesBytes(bytes);

      const wrong = await pinnedHashFor(bytesOf('export const SENTINEL = "not it";'));
      const truth = await pinnedHashFor(bytes);

      try {
        await importVerifiedModule(PINNED, wrong, { fetchImpl });
        expect.unreachable('a mismatched hash must be refused');
      } catch (error) {
        expect(error.name).toBe('WidgetIntegrityError');
        expect(error.code).toBe('hash-mismatch');
        expect(error.pinnedUrl).toBe(PINNED);
        expect(error.expected).toBe(wrong.slice('sha256-'.length));
        expect(error.actual).toBe(truth.slice('sha256-'.length));
        // The two are different, so the assertions above are not both reading one
        // value written to two fields.
        expect(error.expected).not.toBe(error.actual);
      }
    });

    it('refuses a hash that is one character different, not merely a wildly wrong one', async () => {
      const { source } = fixtureModule();
      const bytes = bytesOf(source);
      const { fetchImpl } = servesBytes(bytes);

      const truth = await pinnedHashFor(bytes);
      const lastDigit = truth.slice(-1);
      const nudged = truth.slice(0, -1) + (lastDigit === '0' ? '1' : '0');

      await expect(importVerifiedModule(PINNED, nudged, { fetchImpl })).rejects.toThrow(
        WidgetIntegrityError,
      );
      expect(globalThis[PROBE]).toEqual([]);
    });
  });

  describe('an unavailable digest primitive', () => {
    it('fails closed rather than importing, and names the secure-context requirement', async () => {
      const { source } = fixtureModule();
      const bytes = bytesOf(source);
      const { fetchImpl, calls } = servesBytes(bytes);

      try {
        // `null` rather than omitting the option: a destructured default fires on
        // `undefined`, and this must exercise the absence and not the default.
        await importVerifiedModule(PINNED, await pinnedHashFor(bytes), {
          fetchImpl,
          subtle: null,
        });
        expect.unreachable('verification must not be skipped when the primitive is missing');
      } catch (error) {
        expect(error).toBeInstanceOf(WidgetIntegrityError);
        expect(error.code).toBe('digest-unavailable');
        expect(error.message).toContain('SECURE CONTEXT');
      }

      expect(globalThis[PROBE]).toEqual([]);
      // And it refused BEFORE the network, so a page that cannot verify does not
      // first pull every widget on it.
      expect(calls).toEqual([]);
    });

    it('fails closed when the primitive is present but not callable', async () => {
      const { source } = fixtureModule();
      const bytes = bytesOf(source);
      const { fetchImpl } = servesBytes(bytes);

      await expect(
        importVerifiedModule(PINNED, await pinnedHashFor(bytes), {
          fetchImpl,
          subtle: /** @type {never} */ ({}),
        }),
      ).rejects.toThrow(WidgetIntegrityError);
      expect(globalThis[PROBE]).toEqual([]);
    });
  });

  describe('a malformed or unimplemented pinned hash', () => {
    it('refuses an algorithm this viewer does not implement, rather than skipping the check', async () => {
      const { source } = fixtureModule();
      const { fetchImpl } = servesBytes(bytesOf(source));

      try {
        await importVerifiedModule(PINNED, `md5-${'0'.repeat(32)}`, { fetchImpl });
        expect.unreachable('an unimplemented algorithm must not be skipped');
      } catch (error) {
        expect(error).toBeInstanceOf(WidgetIntegrityError);
        expect(error.code).toBe('unsupported-algorithm');
      }
      expect(globalThis[PROBE]).toEqual([]);
    });

    it('distinguishes a malformed hash from a mismatch, because the incidents differ', async () => {
      const { source } = fixtureModule();
      const { fetchImpl } = servesBytes(bytesOf(source));

      for (const bad of ['', 'sha256-', 'sha256-nothex', `sha256-${'a'.repeat(63)}`, 'deadbeef']) {
        try {
          await importVerifiedModule(PINNED, bad, { fetchImpl });
          expect.unreachable(`"${bad}" must be refused`);
        } catch (error) {
          expect(error).toBeInstanceOf(WidgetIntegrityError);
          expect(['malformed-hash', 'unsupported-algorithm']).toContain(error.code);
          expect(error.code).not.toBe('hash-mismatch');
        }
      }
      expect(globalThis[PROBE]).toEqual([]);
    });
  });

  describe('load failures are a different kind from integrity failures', () => {
    // An earlier change caches an integrity refusal for the page's lifetime and evicts a load
    // failure so a retry is possible. That rule is only implementable if the two
    // are distinguishable by type, so each case below asserts BOTH what it is and
    // what it is not.

    it('reports a failed fetch as a load failure, not as tampering', async () => {
      const failing = async () => {
        throw new TypeError('the socket said no');
      };

      try {
        await importVerifiedModule(PINNED, `sha256-${'a'.repeat(64)}`, { fetchImpl: failing });
        expect.unreachable('a failed fetch must be reported');
      } catch (error) {
        expect(error).toBeInstanceOf(WidgetLoadError);
        expect(error).not.toBeInstanceOf(WidgetIntegrityError);
        expect(error.code).toBe('fetch-failed');
      }
    });

    it('reports a non-OK response as a load failure', async () => {
      const { source } = fixtureModule();
      const { fetchImpl } = servesBytes(bytesOf(source), { status: 404 });

      try {
        await importVerifiedModule(PINNED, `sha256-${'a'.repeat(64)}`, { fetchImpl });
        expect.unreachable('a 404 must be reported');
      } catch (error) {
        expect(error).toBeInstanceOf(WidgetLoadError);
        expect(error).not.toBeInstanceOf(WidgetIntegrityError);
        expect(error.code).toBe('response-not-ok');
      }
      expect(globalThis[PROBE]).toEqual([]);
    });

    it('reports a module that throws while evaluating as a load failure', async () => {
      const { source, mark } = fixtureModule({ throws: true });
      const bytes = bytesOf(source);
      const { fetchImpl } = servesBytes(bytes);

      try {
        await importVerifiedModule(PINNED, await pinnedHashFor(bytes), { fetchImpl });
        expect.unreachable('a module that throws must not resolve');
      } catch (error) {
        expect(error).toBeInstanceOf(WidgetLoadError);
        expect(error).not.toBeInstanceOf(WidgetIntegrityError);
        expect(error.code).toBe('import-failed');
      }

      // It got as far as evaluating, which is what separates this from every case
      // above — the bytes were the pinned bytes and the refusal is not about them.
      expect(globalThis[PROBE]).toEqual([mark]);
    });
  });

  describe('the boot probe', () => {
    // The probe's VALUABLE answer is `false`, and it cannot be produced here: this
    // file cannot deny its own document the blob scheme, and a `<meta>`
    // approximation would measure the approximation. That half is
    // `packages/conformance/tests/blob-csp.spec.js`, which serves a real
    // Content-Security-Policy header on three engines and asserts both the refusal
    // and — under the identical policy plus the blob scheme — the success.
    //
    // What IS assertable here is everything else, and it is not nothing: that the
    // probe answers at all rather than hanging, that it says `true` where the
    // mechanism genuinely exists (so a `false` elsewhere means the policy and not
    // a broken probe), that it never throws, and that it runs ONCE — which is the
    // entire reason the file exists.

    beforeEach(() => {
      resetBlobImportProbe();
    });

    it('answers true where the mechanism exists', async () => {
      await expect(blobImportAvailable()).resolves.toBe(true);
    });

    it('runs once per page, however many callers ask', async () => {
      // The N-versus-1 claim, measured. Counting object URLs rather than trusting
      // the memoisation: `answer ??= probe()` would still return one promise if the
      // probe had been called twice and the second result discarded.
      const realCreate = URL.createObjectURL;
      let created = 0;
      URL.createObjectURL = (blob) => {
        created += 1;
        return realCreate.call(URL, blob);
      };

      try {
        const first = blobImportAvailable();
        const second = blobImportAvailable();

        // Same promise, not merely equal answers — concurrent boot callers share
        // one probe rather than racing to run their own.
        expect(second).toBe(first);
        await expect(Promise.all([first, second, blobImportAvailable()])).resolves.toEqual([
          true,
          true,
          true,
        ]);
        expect(created).toBe(1);
      } finally {
        URL.createObjectURL = realCreate;
      }
    });

    it('re-probes after a reset, so the memoisation is a cache and not a constant', async () => {
      const first = blobImportAvailable();
      resetBlobImportProbe();
      const second = blobImportAvailable();

      expect(second).not.toBe(first);
      await expect(second).resolves.toBe(true);
    });

    it('resolves rather than throwing, whatever it finds', async () => {
      // The contract every call site depends on: a probe that propagated its own
      // failure would need error handling at each of them, and its only job is to
      // answer a yes-or-no question.
      await expect(blobImportAvailable()).resolves.toBeTypeOf('boolean');
    });
  });

  describe('resolution is not this module’s job', () => {
    it('refuses a relative URL rather than resolving one', async () => {
      await expect(
        importVerifiedModule('./widget.js', `sha256-${'a'.repeat(64)}`, {
          fetchImpl: async () => new Response(new Uint8Array(0)),
        }),
      ).rejects.toThrow(TypeError);
    });
  });
});
