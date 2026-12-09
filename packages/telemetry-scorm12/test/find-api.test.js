// The three behaviours of the API discovery walk, each asserted on its own.
//
// That they CAN be asserted on their own is the whole return on injecting the start
// window. Every case below is a plain object graph: no iframe, no browser, no global, and
// no timing. A walk that read a global would need a real frame tree to exercise any of
// this, and a real frame tree cannot be nested eight deep with a cross-origin ancestor at
// level four inside a unit test.
//
// Each miss is paired with the nearest possible hit. "Not found at depth 8" is satisfied
// by a `findApi` that always returns null, by a fixture that placed the API nowhere, and
// by a walk that never ran — so the control at depth 7 is what makes the miss mean the
// cap rather than any of those.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { findApi } from '../src/find-api.js';
import {
  CROSS_ORIGIN_MESSAGE,
  makeApiObject,
  makeWindowChain,
  makeWindowChainLevels,
} from './support/fake-window-chain.js';

const HERE = dirname(fileURLToPath(import.meta.url));

describe('find-api', () => {
  describe('the published depth cap', () => {
    it('finds the API on the starting context itself, at depth 0', () => {
      const api = makeApiObject('depth-0');
      const start = makeWindowChain({ depth: 0, apiAt: 0, api });

      // Identity, not truthiness. The caller is about to invoke eight functions on this.
      expect(findApi(start)).toBe(api);
    });

    it('finds the API three levels up', () => {
      const api = makeApiObject('depth-3');
      const start = makeWindowChain({ depth: 3, apiAt: 3, api });

      expect(findApi(start)).toBe(api);
    });

    it('finds the API at exactly the cap of seven', () => {
      const api = makeApiObject('depth-7');
      const start = makeWindowChain({ depth: 7, apiAt: 7, api });

      expect(findApi(start)).toBe(api);
    });

    it('does not find the API one level beyond the cap, at depth 8', () => {
      const api = makeApiObject('depth-8');
      const levels = makeWindowChainLevels({ depth: 8, apiAt: 8, api });

      expect(findApi(levels[0])).toBeNull();
      // The walk stopped at the cap rather than reaching the API and rejecting it: level 7
      // was read, level 8 never was.
      expect(levels[7].apiReads).toBe(1);
      expect(levels[8].apiReads).toBe(0);
    });

    it('finds it in the same eight-level chain when the API sits at seven — so depth 8 fails on the cap', () => {
      // The control for the case above. Same chain shape, same fixture builder, one level
      // difference in where the API sits. Without it, "null at depth 8" is also what a
      // walk that never stepped at all would produce.
      const api = makeApiObject('control-7-of-8');
      const start = makeWindowChain({ depth: 8, apiAt: 7, api });

      expect(findApi(start)).toBe(api);
    });

    it('honours maxTries when it is overridden downwards', () => {
      const api = makeApiObject('override');

      expect(findApi(makeWindowChain({ depth: 2, apiAt: 2, api }), { maxTries: 2 })).toBe(api);
      expect(findApi(makeWindowChain({ depth: 3, apiAt: 3, api }), { maxTries: 2 })).toBeNull();
      // And the same chain the override refuses is found under the default, so the null
      // above is the parameter and not the fixture.
      expect(findApi(makeWindowChain({ depth: 3, apiAt: 3, api }))).toBe(api);
    });

    it('honours maxTries when it is overridden upwards', () => {
      const api = makeApiObject('deep');
      const deep = () => makeWindowChain({ depth: 9, apiAt: 9, api });

      expect(findApi(deep())).toBeNull();
      expect(findApi(deep(), { maxTries: 9 })).toBe(api);
    });
  });

  describe('the opener branch', () => {
    it('searches the opener after the ancestor chain finds nothing', () => {
      const api = makeApiObject('via-opener');
      const start = makeWindowChain({
        depth: 3,
        apiAt: null,
        opener: makeWindowChain({ depth: 2, apiAt: 2, api }),
      });

      expect(findApi(start)).toBe(api);
    });

    it('prefers the ancestor chain when both carry an API', () => {
      // The published algorithm searches ancestors first and the opener only if that
      // produced nothing. A nearest-wins ordering is not arbitrary here: the opener is a
      // launching page and the ancestor is the frameset the content was actually put in.
      const fromAncestors = makeApiObject('ancestors');
      const fromOpener = makeApiObject('opener');
      const start = makeWindowChain({
        depth: 2,
        apiAt: 2,
        api: fromAncestors,
        opener: makeWindowChain({ depth: 1, apiAt: 1, api: fromOpener }),
      });

      expect(findApi(start)).toBe(fromAncestors);
    });

    it('returns null when neither chain carries one', () => {
      const start = makeWindowChain({
        depth: 3,
        apiAt: null,
        opener: makeWindowChain({ depth: 3, apiAt: null }),
      });

      expect(findApi(start)).toBeNull();
    });

    it('returns null when there is no opener at all', () => {
      expect(findApi(makeWindowChain({ depth: 3, apiAt: null }))).toBeNull();
    });

    it('applies the cap to the opener chain too', () => {
      const api = makeApiObject('deep-opener');
      const start = makeWindowChain({
        depth: 1,
        apiAt: null,
        opener: makeWindowChain({ depth: 8, apiAt: 8, api }),
      });

      expect(findApi(start)).toBeNull();
      expect(findApi(start, { maxTries: 8 })).toBe(api);
    });
  });

  describe('a cross-origin ancestor', () => {
    it('ends that chain rather than the whole search — the opener still resolves', () => {
      const api = makeApiObject('after-the-throw');
      const start = makeWindowChain({
        depth: 6,
        apiAt: null,
        throwAt: 4,
        opener: makeWindowChain({ depth: 2, apiAt: 2, api }),
      });

      expect(findApi(start)).toBe(api);
    });

    it('really does end the ancestor chain — the same chain finds an API above the throw when the throw is removed', () => {
      // Two assertions that differ by one fixture option. The first proves the throw stops
      // the walk; the second proves the walk would otherwise have reached level 6, so the
      // stop is the throw and not the cap, the depth, or a missing fixture.
      const api = makeApiObject('above-the-throw');

      expect(findApi(makeWindowChain({ depth: 6, apiAt: 6, api, throwAt: 4 }))).toBeNull();
      expect(findApi(makeWindowChain({ depth: 6, apiAt: 6, api }))).toBe(api);
    });

    it('returns exactly null and leaks nothing from the thrown value', () => {
      const start = makeWindowChain({ depth: 6, apiAt: 6, throwAt: 2 });

      const result = findApi(start);

      expect(result).toBeNull();
      // The marker the fixture throws with is distinctive, and it appears nowhere in what
      // the caller receives. `null` carries no message, no path and no stack — which is
      // the entire disposition of this threat stated as an assertion rather than a comment.
      expect(JSON.stringify(result)).not.toContain(CROSS_ORIGIN_MESSAGE);
      expect(String(result)).toBe('null');
    });

    it('does not throw out of findApi', () => {
      const start = makeWindowChain({ depth: 3, apiAt: 3, throwAt: 1 });

      expect(() => findApi(start)).not.toThrow();
    });

    it('is a fixture that genuinely throws — the anti-vacuity check on the case above', () => {
      const start = makeWindowChain({ depth: 3, apiAt: 3, throwAt: 1 });

      // Reading the level below the throw is fine; reading the throwing level is not. If
      // this ever stops throwing, every case in this block passes for no reason.
      expect(() => start.parent.API).toThrow(CROSS_ORIGIN_MESSAGE);
    });
  });

  describe('a context that is its own parent', () => {
    it('ends the chain even though the try counter has room left', () => {
      // The API sits at level 5 and the cap is 7, so the counter is not what stops this.
      const api = makeApiObject('above-the-top');
      const levels = makeWindowChainLevels({ depth: 5, apiAt: 5, api, selfParentedAt: 2 });

      expect(findApi(levels[0])).toBeNull();
      // Same chain, same cap, same API level: only the early top is gone.
      expect(findApi(makeWindowChain({ depth: 5, apiAt: 5, api }))).toBe(api);
    });

    it('stops at the self-parented level rather than spinning on it until the cap', () => {
      // The assertion the null return cannot make. Delete the `parent === current` half of
      // the termination condition and the walk re-reads level 2 once per remaining try,
      // exhausts the counter, and returns null — the identical observable outcome for a
      // real defect. The read count is what separates the two.
      const levels = makeWindowChainLevels({ depth: 5, apiAt: 5, selfParentedAt: 2 });

      expect(findApi(levels[0])).toBeNull();
      expect(levels[2].apiReads).toBe(1);
      // And the levels below it were each read exactly once on the way up, so the walk did
      // run rather than stopping at the start.
      expect([levels[0].apiReads, levels[1].apiReads]).toEqual([1, 1]);
    });

    it('ends a lone context immediately', () => {
      expect(findApi(makeWindowChain({ depth: 0, apiAt: null }))).toBeNull();
    });
  });

  describe('the absence cases', () => {
    it('returns null rather than throwing when handed no starting context', () => {
      expect(findApi(null)).toBeNull();
      expect(findApi(undefined)).toBeNull();
    });

    it('treats a null API property as absent and keeps walking', () => {
      // The published condition is `win.API == null`, and an LMS that has torn its API
      // object down sets the property rather than deleting it. A walk that tested
      // `'API' in win` would stop at the first level and find a null.
      const api = makeApiObject('past-the-nulls');
      const start = makeWindowChain({ depth: 4, apiAt: 4, api });

      expect(start.API).toBeNull();
      expect(findApi(start)).toBe(api);
    });
  });

  describe('the source reaches for no global', () => {
    // The prohibition is the design, so it is asserted where it will keep being asserted
    // rather than only in the acceptance criteria of the plan that wrote the file. A walk
    // that acquired a global would keep every behavioural case above passing and would
    // silently make all of them untestable in the next package that needs a different
    // start.
    const source = readFileSync(resolve(HERE, '../src/find-api.js'), 'utf8');

    it('read the source it is about to make claims on', () => {
      expect(source).toContain('export function findApi(');
      expect(source.length).toBeGreaterThan(1000);
    });

    it('names no global browsing context, global object, or global alias', () => {
      expect(source).not.toMatch(/\bwindow\b/);
      expect(source).not.toMatch(/globalThis/);
      expect(source).not.toMatch(/self\./);
    });

    it('would catch one — the anti-vacuity check on the pattern itself', () => {
      const violating =
        'const start = window.top;\nconst g = globalThis;\nconst s = self.parent;\n';

      expect(violating).toMatch(/\bwindow\b/);
      expect(violating).toMatch(/globalThis/);
      expect(violating).toMatch(/self\./);
    });
  });
});
