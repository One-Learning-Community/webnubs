// The context table on its own: what it holds, what it refuses, and what it will not
// accept a parameter for.
//
// THIS IS THE PURE-MODULE TIER AND THE MODULE'S OWN HEADER IS WHY IT CAN EXIST. `context.js`
// has no imports, holds no DOM API, reads no global and constructs nothing, so every element
// below is a bare `{}` — an object identity and nothing more, which is exactly what the table
// keys by. The browser tier (`test/browser/container-mount.test.js`) drives the same module
// with real elements through a real mount; this file drives the rules directly, which is the
// only place a refusal can be asserted without first building a page that fails.
//
// ── THE ONE CLAIM THIS FILE EXISTS TO CARRY ──
//
// D-18 re-based `position`: it is a widget's zero-based place among its PARENT's children,
// which for a top-level widget is its place on the page. That re-basing is invisible to a
// test that only ever registers top-level widgets, because on a page with no container the
// two readings produce identical numbers for every widget. So the fixture here is built the
// one way that tells them apart — a top-level widget BEFORE the container, so a child's
// place among its siblings and its place in the page's widget order are different integers —
// and the assertions name both numbers rather than one.
//
// The sharper discriminator is below it and does not depend on the fixture's arithmetic at
// all: under the page-wide reading, two entries on one page CANNOT share a position, because
// a page order is a total order over the page. Under the within-parent reading two entries
// sharing `position: 0` is not merely permitted but required — one is the first widget on
// the page and the other is the container's first child. A table still implementing the old
// meaning cannot hold both.
//
// ── AND THE ABSENCE, WHICH IS THE HALF THAT CANNOT BE DEMONSTRATED BY WORKING ──
//
// TELEMETRY-021 makes context the host's derivation, and `context.js`'s header states the
// design that follows from it: THE GUARANTEE IS AN ABSENCE, NOT A CHECK. A widget cannot
// supply its parent, its position or its identity because there is no parameter to supply
// them through — not because a validator would catch it. `register` takes an element and a
// record, both of which the viewer made. Two assertions here hold that line at the unit
// tier: `register.length` is 2, and a record carrying extra properties yields an entry with
// exactly the five fields the viewer computed. `no-context-in-payload.test.js` carries the
// source-level half and `browser/container-mount.test.js` carries the end-to-end half, in
// which a child actively forges all three.

import { describe, expect, it } from 'vitest';

import { createContextTable } from '../src/context.js';

/**
 * A complete, valid context record.
 *
 * EVERY FIELD IS WRITTEN OUT, INCLUDING `parent: null`, and that is the fixture obeying the
 * rule rather than a verbosity. An omitted `parent` is refused by the module under test, for
 * the reason its typedef gives: an omitted key is indistinguishable from a key nobody got
 * round to setting, and `parent` is what the aggregate is keyed by — so a caller that forgot
 * it would attribute a child's score to nobody and the container's readout would simply never
 * move, silently, forever.
 *
 * @param {Record<string, unknown>} [over]
 * @returns {Record<string, unknown>}
 */
const entry = (over = {}) => ({
  contentInstanceId: 'course-7-page-3',
  widgetId: 'q1',
  title: 'Photosynthesis check',
  parent: null,
  position: 0,
  ...over,
});

/**
 * The page the position assertions are made against, in authored order.
 *
 * `lead` is deliberately FIRST. With the container first, `child-alpha`'s two readings would
 * both be 0 and every assertion below would agree with a viewer that had implemented either
 * meaning — which is a fixture that passes whatever the code does. With a top-level widget
 * ahead of it, the container's children sit at page-order indexes 2 and 3 while their places
 * among their siblings are 0 and 1, and the two readings can be told apart by their values.
 */
const AUTHORED_ORDER = Object.freeze(['lead', 'assembly', 'child-alpha', 'child-beta', 'trail']);

describe('the context table', () => {
  describe('context-parent-is-derived: a parent is a value the viewer wrote down', () => {
    it('records a claiming container’s widgetId and hands it back frozen', () => {
      const table = createContextTable();
      const child = {};

      table.register(child, entry({ widgetId: 'child-alpha', parent: 'assembly', position: 0 }));

      const held = table.lookup(child);
      expect(held?.parent).toBe('assembly');
      expect(Object.isFrozen(held)).toBe(true);
    });

    it('records a top-level widget’s parent as null, which is a value and not an omission', () => {
      const table = createContextTable();
      const top = {};

      table.register(top, entry({ widgetId: 'lead', parent: null, position: 0 }));

      // `null` and not `undefined`: a reader asking "did a container claim this?" gets an
      // answer, and `Object.hasOwn` distinguishes a recorded absence from a key that was
      // never written — which is the whole of the `title: null` argument applied to the
      // field the aggregate is keyed by.
      expect(table.lookup(top)?.parent).toBeNull();
      expect(Object.hasOwn(/** @type {object} */ (table.lookup(top)), 'parent')).toBe(true);
    });

    it('refuses an entry whose parent was omitted, so a forgotten key is not read as top-level', () => {
      const table = createContextTable();
      const withoutParent = entry();
      delete withoutParent.parent;

      // THE FAILURE THIS REFUSAL PREVENTS IS SILENT AND PERMANENT. A child registered with
      // no parent is a child no container claimed, so its scores never reach the container's
      // ledger and the readout never moves — there is no error, no warning and nothing in
      // the learner's view that looks wrong. `title` collapses an absence because a wrong
      // title is visible; `parent` refuses one because a wrong parent is not.
      expect(() => table.register({}, withoutParent)).toThrow(TypeError);
      expect(() => table.register({}, withoutParent)).toThrow(/parent/);
      expect(table.size()).toBe(0);
    });

    it('refuses an explicit undefined, an empty string, a number and an object', () => {
      const table = createContextTable();

      expect(() => table.register({}, entry({ parent: undefined }))).toThrow(TypeError);
      expect(() => table.register({}, entry({ parent: '' }))).toThrow(TypeError);
      expect(() => table.register({}, entry({ parent: 3 }))).toThrow(TypeError);
      expect(() => table.register({}, entry({ parent: { widgetId: 'assembly' } }))).toThrow(
        TypeError,
      );
      // A number quietly becoming `null` is the same silent misattribution as an omission,
      // reached by a caller who thought a position was a parent.
      expect(table.size()).toBe(0);
    });

    it('names the field it refused, so the caller is told which of the five was wrong', () => {
      const table = createContextTable();
      expect(() => table.register({}, entry({ parent: 3 }))).toThrow(/parent/);
      expect(() => table.register({}, entry({ contentInstanceId: '' }))).toThrow(
        /contentInstanceId/,
      );
      expect(() => table.register({}, entry({ widgetId: '' }))).toThrow(/widgetId/);
      expect(() => table.register({}, entry({ position: -1 }))).toThrow(/position/);
    });
  });

  describe('position means a place among siblings, not a place on the page', () => {
    /**
     * Register the whole fixture page and return the elements by widgetId.
     *
     * @returns {{table: ReturnType<typeof createContextTable>, byId: Map<string, object>}}
     */
    function mountFixture() {
      const table = createContextTable();
      /** @type {Map<string, object>} */
      const byId = new Map();

      /**
       * @param {string} widgetId
       * @param {string | null} parent
       * @param {number} position
       */
      const place = (widgetId, parent, position) => {
        const element = {};
        byId.set(widgetId, element);
        table.register(element, entry({ widgetId, parent, position }));
      };

      place('lead', null, 0);
      place('assembly', null, 1);
      place('child-alpha', 'assembly', 0);
      place('child-beta', 'assembly', 1);
      place('trail', null, 2);

      return { table, byId };
    }

    it('gives a child the number of its place among its siblings and not its page index', () => {
      const { table, byId } = mountFixture();

      // Both readings, both named. `child-beta` is its parent's SECOND child and the page's
      // FOURTH widget, so a table that had kept the page-wide meaning fails on a value here
      // rather than passing on a coincidence.
      expect(AUTHORED_ORDER.indexOf('child-beta')).toBe(3);
      expect(table.lookup(byId.get('child-beta'))?.position).toBe(1);
      expect(table.lookup(byId.get('child-beta'))?.position).not.toBe(3);

      expect(AUTHORED_ORDER.indexOf('child-alpha')).toBe(2);
      expect(table.lookup(byId.get('child-alpha'))?.position).toBe(0);
      expect(table.lookup(byId.get('child-alpha'))?.position).not.toBe(2);
    });

    it('holds two entries at position 0, which a page-wide order could not', () => {
      const { table, byId } = mountFixture();

      // The discriminator that survives any change to the fixture's arithmetic. A page order
      // is a total order over the page, so two widgets sharing an index is a contradiction
      // under the old meaning. Under D-18 it is the ordinary case: the first widget on the
      // page and the container's first child are both firsts, of different things.
      expect(table.lookup(byId.get('lead'))?.position).toBe(0);
      expect(table.lookup(byId.get('child-alpha'))?.position).toBe(0);
      expect(table.lookup(byId.get('lead'))?.parent).toBeNull();
      expect(table.lookup(byId.get('child-alpha'))?.parent).toBe('assembly');
    });

    it('accepts zero and any positive integer, and refuses the three things that are not one', () => {
      const table = createContextTable();
      const zero = {};
      const large = {};

      table.register(zero, entry({ position: 0 }));
      table.register(large, entry({ position: 41 }));
      expect(table.lookup(zero)?.position).toBe(0);
      expect(table.lookup(large)?.position).toBe(41);

      expect(() => table.register({}, entry({ position: -1 }))).toThrow(TypeError);
      expect(() => table.register({}, entry({ position: 1.5 }))).toThrow(TypeError);
      expect(() => table.register({}, entry({ position: '2' }))).toThrow(TypeError);
    });

    it('enumerates children and top-level widgets alike, in the order they were registered', () => {
      const { table } = mountFixture();

      // `all()` is what the operator diagnostic reads, and a diagnostic that listed only the
      // widgets nobody claimed would report a page missing exactly the widgets a container
      // was introduced to hold.
      expect(table.all().map((row) => row.context.widgetId)).toEqual([...AUTHORED_ORDER]);
      expect(table.size()).toBe(5);
    });
  });

  describe('an entry is replaced, released, and never edited in place', () => {
    it('replaces the whole entry on re-mount, parent included, rather than merging', () => {
      const table = createContextTable();
      const element = {};

      table.register(element, entry({ widgetId: 'child-alpha', parent: 'assembly', position: 1 }));
      table.register(element, entry({ widgetId: 'child-alpha', parent: null, position: 4 }));

      // A re-mount that left the old parent behind would file a widget's work against a
      // container that no longer holds it, which is worse than filing it against nobody.
      expect(table.size()).toBe(1);
      expect(table.lookup(element)?.parent).toBeNull();
      expect(table.lookup(element)?.position).toBe(4);
      expect(table.all()).toHaveLength(1);
    });

    it('freezes the entry, so no reader can rewrite another reader’s attribution', () => {
      const table = createContextTable();
      const element = {};
      table.register(element, entry({ widgetId: 'child-alpha', parent: 'assembly', position: 1 }));

      const held = /** @type {any} */ (table.lookup(element));
      for (const field of ['parent', 'position', 'widgetId']) {
        expect(() => {
          held[field] = 'rewritten';
        }).toThrow(TypeError);
      }

      expect(table.lookup(element)?.parent).toBe('assembly');
      expect(table.lookup(element)?.position).toBe(1);
      expect(table.lookup(element)?.widgetId).toBe('child-alpha');
    });

    it('returns undefined for an element it never saw, rather than a manufactured default', () => {
      const table = createContextTable();
      table.register({}, entry());

      // A default here would let an unregistered widget record events attributed to nowhere
      // in particular for the rest of the page's life; `host.js` refuses to bind on a miss,
      // which is the one moment it can still be acted on.
      expect(table.lookup({})).toBeUndefined();
    });

    it('releases on teardown and reports whether there was anything to release', () => {
      const table = createContextTable();
      const element = {};
      table.register(element, entry({ parent: 'assembly' }));

      expect(table.release(element)).toBe(true);
      expect(table.lookup(element)).toBeUndefined();
      expect(table.release(element)).toBe(false);
    });
  });

  describe('there is no parameter for a widget to reach', () => {
    it('takes exactly two arguments: an element the viewer made and a record it derived', () => {
      const table = createContextTable();

      // THE ARITY IS THE GUARANTEE. A third parameter — a widget-supplied hint, a claimed
      // parent, an "asserted" identity — is the whole of the failure TELEMETRY-020 forbids,
      // and no amount of validation on it would help: validation cannot tell a widget lying
      // about its parent from a widget mistaken about it.
      expect(table.register.length).toBe(2);
      expect(table.lookup.length).toBe(1);
      expect(table.release.length).toBe(1);
      expect(table.all.length).toBe(0);
    });

    it('keeps exactly the five fields it computes, so extra properties do not survive', () => {
      const table = createContextTable();
      const element = {};

      table.register(
        element,
        entry({
          parent: 'assembly',
          // Everything below is what a record assembled from a widget's own claims would
          // carry. None of it is read, so none of it can be relied on later by code that
          // found it there.
          claimedParent: 'forged-parent',
          ancestry: ['forged-parent'],
          asserted: true,
        }),
      );

      expect(Object.keys(/** @type {object} */ (table.lookup(element))).sort()).toEqual([
        'contentInstanceId',
        'parent',
        'position',
        'title',
        'widgetId',
      ]);
    });

    it('refuses a key that is not an object, so no authored string can become one', () => {
      const table = createContextTable();

      // `channel.js:66-74`'s rule and its reason: a key that arrives from outside must not
      // become a property lookup, because `__proto__` and `constructor` resolve to something
      // on almost any object. A widgetId is authored data, so it is never a key here.
      expect(() => table.register('__proto__', entry())).toThrow(TypeError);
      expect(() => table.register('assembly', entry())).toThrow(TypeError);
      expect(() => table.register(null, entry())).toThrow(TypeError);
      expect(table.size()).toBe(0);
    });

    it('is handed out as a frozen set of operations with no handle on the map behind them', () => {
      const table = createContextTable();

      expect(Object.isFrozen(table)).toBe(true);
      expect(Object.keys(table).sort()).toEqual(['all', 'lookup', 'register', 'release', 'size']);
    });
  });
});
