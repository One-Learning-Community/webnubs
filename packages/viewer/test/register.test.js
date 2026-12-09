// Everything about the registration cache that does not need a live registry.
//
// The division is deliberate and it follows the browser-project directory convention:
// a file directly under `test/` runs in `node`, a file under `test/browser/` runs in a
// real browser. `customElements` does not exist in this environment, which is exactly
// why the cases below are here — the export contract, the name production, and the
// discriminator are pure functions, and asserting them in a browser would buy nothing
// while costing a Playwright start.
//
// What is NOT here, and where it is: one URL yielding one import and one registration,
// two mounts sharing one name, and the platform throwing on a duplicate CONSTRUCTOR.
// Those are claims about the page's registry and about concurrency against a real
// dynamic import, and `test/browser/registration.test.js` makes them where they mean
// something.
//
// NOTHING IN THIS FILE COMPARES A DERIVED NAME TO THE CONFORMANCE HARNESS'S. MODULE-019
// makes the derivation host-determined; a test asserting the two copies agree would
// convert it into a contract, and the copies are supposed to be free to diverge.

import { describe, expect, it } from 'vitest';
import {
  checkExportContract,
  resolveElement,
  resolvedCount,
  shortHash,
  WidgetContractError,
} from '../src/register.js';

/** The production a resolved tag name has to stay inside (MODULE-012, MODULE-015). */
const VALID_TAG_NAME = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;

/** A pinned URL shape, distinct per call so no case can lean on another's cache entry. */
let urlCounter = 0;
const pinned = () => `https://cdn.example.test/w/1.0.0/index-${(urlCounter += 1)}.js`;

/** The smallest namespace that satisfies MODULE-011. */
const conformantNamespace = (suggestedTagName = 'vendor-thing') => ({
  WidgetClass: class {},
  suggestedTagName,
});

describe('register', () => {
  describe('the export contract', () => {
    it('accepts a conformant namespace and returns the suggested name unchanged', () => {
      expect(checkExportContract(conformantNamespace('vendor-thing'), pinned())).toBe(
        'vendor-thing',
      );
    });

    it('rejects a namespace with no WidgetClass, by name', () => {
      const url = pinned();
      let thrown;
      try {
        checkExportContract({ suggestedTagName: 'vendor-thing' }, url);
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(WidgetContractError);
      expect(thrown.code).toBe('MISSING_WIDGET_CLASS');
      // The pinned URL is in the message because an operator reading this has a page
      // of widgets and needs to know which one. It is the only detail carried.
      expect(thrown.message).toContain(url);
    });

    it('rejects a WidgetClass that is not callable', () => {
      // A plain object is the shape a hand-written `export const WidgetClass = {...}`
      // produces, and `typeof` is the only check that separates it from a class.
      expect(() => checkExportContract({ WidgetClass: {}, suggestedTagName: 'vendor-thing' }, 'u'))
        .toThrowError(WidgetContractError);
    });

    it.each([
      ['absent', undefined],
      ['empty', ''],
      ['only whitespace', '   '],
      ['not a string', 42],
    ])('rejects a suggested tag name that is %s', (_label, suggestedTagName) => {
      let thrown;
      try {
        checkExportContract({ WidgetClass: class {}, suggestedTagName }, pinned());
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(WidgetContractError);
      expect(thrown.code).toBe('MISSING_SUGGESTED_TAG_NAME');
    });

    it.each([
      ['no hyphen, so no vendor prefix', 'thing'],
      ['a leading digit', '1vendor-thing'],
      ['an uppercase letter', 'Vendor-thing'],
      ['a leading space that a trimming host would have accepted', ' vendor-thing'],
      ['a trailing space', 'vendor-thing '],
      ['a character outside the production', 'vendor thing'],
    ])('rejects a suggested tag name with %s', (_label, suggestedTagName) => {
      let thrown;
      try {
        checkExportContract({ WidgetClass: class {}, suggestedTagName }, pinned());
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(WidgetContractError);
      expect(thrown.code).toBe('INVALID_SUGGESTED_TAG_NAME');
    });

    it('rejects a null namespace rather than reading a property off it', () => {
      // An import that resolved to nothing is a real outcome — a module whose body
      // threw after its exports were hoisted, for one — and reading `.WidgetClass`
      // off it would produce a TypeError instead of the named rejection MODULE-014
      // requires.
      expect(() => checkExportContract(null, pinned())).toThrowError(WidgetContractError);
    });

    it('rejects rather than inventing a name (MODULE-014)', () => {
      // The anti-vacuity for every case above: the failure mode being ruled out is a
      // host that RETURNS something for a broken module. If `checkExportContract` ever
      // starts returning a fallback, every `toThrowError` above fails, and this case
      // says out loud why that matters.
      let returned;
      try {
        returned = `returned ${String(checkExportContract({}, pinned()))}`;
      } catch {
        returned = 'threw';
      }
      expect(returned).toBe('threw');
    });
  });

  describe('the discriminator', () => {
    it('is stable for one URL', () => {
      const url = pinned();
      expect(shortHash(url)).toBe(shortHash(url));
    });

    it('differs for two URLs, including two builds of one widget', () => {
      const a = 'https://cdn.example.test/w/1.0.0/index.js';
      const b = 'https://cdn.example.test/w/1.0.1/index.js';
      expect(shortHash(a)).not.toBe(shortHash(b));
    });

    it('produces only characters the tag-name production allows', () => {
      for (const value of ['', 'a', pinned(), 'https://x.example.test/' + 'z'.repeat(400)]) {
        expect(shortHash(value)).toMatch(/^[0-9a-z]+$/);
        expect(shortHash(value).length).toBeGreaterThanOrEqual(7);
      }
    });

    it('keeps the derived name inside the valid production', () => {
      // The property that matters, asserted as a property rather than as a literal:
      // whatever the derivation produces, `define()` has to accept it.
      const derived = `${'vendor-thing'}-${shortHash(pinned())}`;
      expect(VALID_TAG_NAME.test(derived)).toBe(true);
    });
  });

  describe('the cache', () => {
    it('holds an entry for a pinned URL that is still in flight', async () => {
      // MODULE-018's other half. The entry has to exist BEFORE the import settles, or
      // two overlapping mount points each start their own registration and the second
      // `define()` throws. A never-settling import is the only way to observe the
      // window from outside it.
      const before = resolvedCount();
      const url = pinned();

      const importModule = () => new Promise(() => {});
      const first = resolveElement(url, 'sha256-' + '0'.repeat(64), { importModule });

      expect(resolvedCount()).toBe(before + 1);

      // The IDENTICAL promise, not an equivalent one. A second promise would mean a
      // second registration was already under way.
      const second = resolveElement(url, 'sha256-' + '0'.repeat(64), { importModule });
      expect(second).toBe(first);
      expect(resolvedCount()).toBe(before + 1);
    });

    it('does not start a second import for a URL it is already resolving', async () => {
      let imports = 0;
      const url = pinned();
      const importModule = () => {
        imports += 1;
        return new Promise(() => {});
      };

      resolveElement(url, 'sha256-' + '0'.repeat(64), { importModule });
      resolveElement(url, 'sha256-' + '0'.repeat(64), { importModule });
      resolveElement(url, 'sha256-' + '0'.repeat(64), { importModule });

      expect(imports).toBe(1);
    });

    it('keys on the URL and not on the suggested name — two URLs are two entries', async () => {
      const before = resolvedCount();
      const importModule = () => new Promise(() => {});

      // Two DIFFERENT pinned URLs whose modules would suggest the SAME tag name. A
      // name-keyed cache would collapse these into one entry and register one of the
      // two builds for both, which is the quiet half of the failure in the header.
      resolveElement(pinned(), 'sha256-' + '0'.repeat(64), { importModule });
      resolveElement(pinned(), 'sha256-' + '0'.repeat(64), { importModule });

      expect(resolvedCount()).toBe(before + 2);
    });
  });
});
