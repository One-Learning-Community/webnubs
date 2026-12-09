// Origin resolution, and the four ways it refuses.
//
// This runs in the `node` project because nothing here is a question about a
// browser. `URL` is a platform primitive both environments share, the origins
// table is an argument, and every assertion below is about what a pure function
// returns or throws.
//
// THE MIRROR CASE IS THE POINT OF THE FILE. It is not "a second happy path": it
// is the assertion that resolving against a mirror is the SAME CALL with a
// different object, so there is no mirror-only code path for a mirror-only bug to
// live in (D-12, INTEGRITY-009).

import { describe, expect, it } from 'vitest';
import { createOriginResolver, OriginResolutionError, resolveModuleUrl } from '../src/origins.js';

/** The primary origins table. Any two distinct hosts would do; these are RFC 2606 reserved. */
const PRIMARY = Object.freeze({
  widgets: 'https://cdn.example/w/',
  runtime: 'https://cdn.example/rt/',
});

/** The same NAMES, different bases. That the names are identical is the whole test. */
const MIRROR = Object.freeze({
  widgets: 'https://mirror.example.org/self-hosted/w/',
  runtime: 'https://mirror.example.org/self-hosted/rt/',
});

const REF = Object.freeze({ origin: 'widgets', path: 'mcq/1.0.0/index.js' });

describe('origins', () => {
  describe('resolution', () => {
    it('resolves a reference to an absolute URL beneath its configured origin', () => {
      expect(resolveModuleUrl(REF, PRIMARY)).toBe('https://cdn.example/w/mcq/1.0.0/index.js');
    });

    it('yields mirror URLs from the identical call, given a mirror table', () => {
      // Same ref object, same function, no flag, no second argument shape.
      expect(resolveModuleUrl(REF, MIRROR)).toBe(
        'https://mirror.example.org/self-hosted/w/mcq/1.0.0/index.js',
      );

      // And the two differ, so the assertion above is about the table and not
      // about a URL that would have come out either way.
      expect(resolveModuleUrl(REF, MIRROR)).not.toBe(resolveModuleUrl(REF, PRIMARY));
    });

    it('resolves through a resolver closed over its table, identically to the pure form', () => {
      const primary = createOriginResolver(PRIMARY);
      const mirror = createOriginResolver(MIRROR);

      expect(primary.resolve(REF)).toBe(resolveModuleUrl(REF, PRIMARY));
      expect(mirror.resolve(REF)).toBe(resolveModuleUrl(REF, MIRROR));
    });

    it('accepts a Map as the origins table', () => {
      expect(resolveModuleUrl(REF, new Map(Object.entries(PRIMARY)))).toBe(
        'https://cdn.example/w/mcq/1.0.0/index.js',
      );
    });

    it('does not follow later mutation of the object it was constructed with', () => {
      const table = { ...PRIMARY };
      const resolver = createOriginResolver(table);

      table.widgets = 'https://attacker.example/w/';

      expect(resolver.resolve(REF)).toBe('https://cdn.example/w/mcq/1.0.0/index.js');
    });

    it('admits the loopback host over a plain scheme, because it is a secure context', () => {
      // Written by assembling the base rather than as one literal, so this file's
      // own fixtures cannot be mistaken for the thing `no-hardcoded-origin.test.js`
      // forbids in `src/`. The scanner only reads `src/`, but a reader should not
      // have to check that to know these are test data.
      const scheme = 'http:';
      for (const host of ['localhost:5173', '127.0.0.1:5173', '127.9.9.9', 'app.localhost']) {
        const dev = { widgets: `${scheme}//${host}/w/` };
        expect(resolveModuleUrl(REF, dev)).toBe(`${scheme}//${host}/w/mcq/1.0.0/index.js`);
      }
    });
  });

  describe('refusals', () => {
    it('refuses an unknown origin key by name, rather than falling through to a relative URL', () => {
      expect(() => resolveModuleUrl({ origin: 'widgts', path: 'a.js' }, PRIMARY)).toThrow(
        OriginResolutionError,
      );

      try {
        resolveModuleUrl({ origin: 'widgts', path: 'a.js' }, PRIMARY);
        expect.unreachable('an unknown origin key must not resolve');
      } catch (error) {
        expect(error.name).toBe('OriginResolutionError');
        expect(error.code).toBe('unknown-origin');
        // The configured names are in the message: an operator reading this needs
        // to see the typo, and "no origin named widgts" alone does not show it.
        expect(error.message).toContain('"widgets"');
      }
    });

    it('refuses a prototype-shaped origin key as an ordinary miss', () => {
      for (const key of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
        try {
          resolveModuleUrl({ origin: key, path: 'a.js' }, PRIMARY);
          expect.unreachable(`"${key}" must not resolve against a table that never declared it`);
        } catch (error) {
          expect(error, `"${key}" must fail as an unknown origin, not as a type error`).toBeInstanceOf(
            OriginResolutionError,
          );
          expect(error.code).toBe('unknown-origin');
        }
      }
    });

    it('resolves a __proto__ key that the configuration genuinely declared', () => {
      // The control for the case above. If the Map treatment made every awkward
      // key unusable rather than making an UNDECLARED one a miss, the test above
      // would pass for the wrong reason.
      const table = JSON.parse('{"__proto__": "https://cdn.example/odd/"}');
      expect(resolveModuleUrl({ origin: '__proto__', path: 'a.js' }, table)).toBe(
        'https://cdn.example/odd/a.js',
      );
    });

    it('refuses a non-loopback plain-scheme origin, naming the secure-context reason', () => {
      const staging = { widgets: `${'http:'}//staging.example.org/w/` };

      try {
        resolveModuleUrl(REF, staging);
        expect.unreachable('a plain-scheme non-loopback origin must be refused');
      } catch (error) {
        expect(error.code).toBe('insecure-scheme');
        expect(error.message).toContain('secure context');
      }
    });

    it('refuses an origin on a scheme that is neither', () => {
      for (const base of ['ftp://files.example.org/w/', 'file:///srv/w/']) {
        try {
          resolveModuleUrl(REF, { widgets: base });
          expect.unreachable(`${base} must be refused`);
        } catch (error) {
          expect(error).toBeInstanceOf(OriginResolutionError);
          expect(error.code).toBe('insecure-scheme');
        }
      }
    });

    it('refuses a reference whose path names an origin of its own', () => {
      const attempts = [
        'https://attacker.example/evil.js',
        '//attacker.example/evil.js',
        'data:text/javascript,void 0',
        'blob:https://cdn.example/abc-123',
      ];

      for (const path of attempts) {
        try {
          resolveModuleUrl({ origin: 'widgets', path }, PRIMARY);
          expect.unreachable(`a path of "${path}" must not choose its own origin`);
        } catch (error) {
          expect(error).toBeInstanceOf(OriginResolutionError);
          expect(error.code).toBe('absolute-path');
        }
      }
    });

    it('permits a traversal that stays inside the configured origin', () => {
      // The boundary this file enforces is the ORIGIN, not the path. `../` beneath
      // a base is ordinary and stays permitted; only leaving the origin is refused,
      // and that case is covered by the absolute-path assertions above.
      expect(resolveModuleUrl({ origin: 'widgets', path: '../rt/lit.js' }, PRIMARY)).toBe(
        'https://cdn.example/rt/lit.js',
      );
    });

    it('refuses a malformed reference and a malformed table', () => {
      expect(() => resolveModuleUrl(null, PRIMARY)).toThrow(OriginResolutionError);
      expect(() => resolveModuleUrl({ origin: 'widgets' }, PRIMARY)).toThrow(OriginResolutionError);
      expect(() => resolveModuleUrl({ path: 'a.js' }, PRIMARY)).toThrow(OriginResolutionError);
      expect(() => resolveModuleUrl(REF, null)).toThrow(OriginResolutionError);
      expect(() => createOriginResolver(undefined)).toThrow(OriginResolutionError);
      expect(() => resolveModuleUrl(REF, { widgets: 'not a url' })).toThrow(OriginResolutionError);
    });
  });

  describe('the resolver reports its configuration', () => {
    it('names the configured origins without printing their bases', () => {
      const resolver = createOriginResolver(PRIMARY);
      expect(resolver.names()).toEqual(['widgets', 'runtime']);
    });
  });
});
