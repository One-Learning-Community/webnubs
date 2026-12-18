// The viewer refuses a structurally contradictory container on its own authority.
//
// ── THIS IS NOT DEFENCE IN DEPTH, AND THE DISTINCTION IS THE WHOLE FILE ──
//
// D-04 puts the cross-entry checks in `packages/content-validate` and has the host repeat
// them at render time. Written down that way it reads as belt and braces, and belt-and-braces
// code is the first thing a later reader deletes. It is not belt and braces here. NOTHING ON
// THIS REPOSITORY'S RUNTIME PATH VALIDATES A CONTENT ENVELOPE: the viewer imports no
// validator, `packages/studio-editor` carries no duplicate check, and until the container checks the
// envelope schema's only consumer in the tree was a `protocol-types` test. So the checks in
// `../src/container-plan.js` are not a second opinion. They are the opinion — the only one a
// learner's browser ever forms — and the independence is asserted below rather than left to
// a comment somebody could read as caution.
//
// ── WHAT A LEARNER SEES, AND THE ABSENCE THAT MATTERS MORE THAN THE PRESENCE ──
//
// `04-UI-SPEC.md` M-2 already has an error surface and `05.4-UI-SPEC.md` CW-8 adds ONE string
// to it. No new surface, no new treatment, no new placement. The interesting assertion is
// therefore not that the right sentence appears; it is that nothing else does —
// `LIFECYCLE-026` rules a module path, a URL, a hash and a stack out of anything a learner
// reads, and an absence proves nothing unless the check that reports it would have reported a
// leak. So the hygiene case runs its predicate in BOTH directions, on
// `no-context-in-payload.test.js`'s discipline: over the real copy, where it must find
// nothing, and over manufactured strings carrying exactly one leak each, where it must find
// every one.
//
// ── WHAT LIVES HERE AND WHAT LIVES IN THE BROWSER TIER ──
//
// Everything here is a question about a pure function, a JSON catalog, or a source file, so
// this file is in the `node` project. WHERE the refusal renders — inside the container's own
// mount box, with the widgets either side untouched (M-3) — is a claim about a composed DOM
// and is asserted in `browser/container-mount.test.js`, which is where a containment
// relationship can actually be observed.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import CATALOG from '../src/i18n/en.json' with { type: 'json' };
import {
  CONTAINER_STRUCTURE_CODES,
  CONTAINER_STRUCTURE_NOTICE,
  ContainerPlanError,
  flatPlan,
  depthOf,
  planContainers,
} from '../src/container-plan.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/**
 * One ordinary widget entry. No `slots`, so no container structure at all.
 *
 * @param {string} widgetId
 * @returns {object}
 */
const leaf = (widgetId) => ({
  widgetId,
  configVersion: 1,
  config: {},
  module: { url: 'https://cdn.example.test/w.js', integrity: 'sha256-x' },
});

/**
 * One container entry.
 *
 * @param {string} widgetId
 * @param {Array<string>} childWidgetIds
 * @returns {object}
 */
const container = (widgetId, childWidgetIds) => ({
  ...leaf(widgetId),
  slots: childWidgetIds.map((childWidgetId, index) => ({
    slotId: `slot-${index}`,
    childWidgetId,
    label: `Step ${index + 1}`,
  })),
  aggregationPolicy: 'mean',
  unattemptedChildPolicy: 'exclude-from-denominator',
});

/**
 * One container whose every slot answers to the same `slotId`.
 *
 * @param {string} widgetId
 * @param {Array<string>} childWidgetIds
 * @param {string} [slotId]
 * @returns {object}
 */
const containerWithRepeatedSlotId = (widgetId, childWidgetIds, slotId = 'shared') => {
  const entry = container(widgetId, childWidgetIds);
  entry.slots = entry.slots.map((slot) => ({ ...slot, slotId }));
  return entry;
};

/**
 * The refusal `planContainers` raises for one widget list, or `undefined`.
 *
 * @param {Array<object>} widgets
 * @returns {any}
 */
function refusalFor(widgets) {
  try {
    planContainers(widgets);
    return undefined;
  } catch (error) {
    return error;
  }
}

describe('container-refusal-is-coded', () => {
  describe('the five codes', () => {
    it('container-refusal-is-coded publishes five distinct, enumerable codes', () => {
      // ENUMERABLE FROM THE MODULE, so a diagnostic reader can switch on them exhaustively
      // rather than discovering the set by reading the source — and discovering a new one by
      // shipping a default branch that says nothing.
      expect([...CONTAINER_STRUCTURE_CODES].sort()).toEqual([
        'claim-cycle',
        'dangling-slot',
        'double-claim',
        'duplicate-slot-id',
        'self-claim',
      ]);
      expect(new Set(CONTAINER_STRUCTURE_CODES).size).toBe(5);
      expect(Object.isFrozen(CONTAINER_STRUCTURE_CODES)).toBe(true);
    });

    it('container-refusal-is-coded refuses two slots of one container sharing a slotId', () => {
      // THE FAILURE WITH NO SYMPTOM. Shadow-DOM assignment gives every light-DOM node named
      // for a slot to the FIRST `<slot name=…>` in tree order, so the repeated place is blank
      // for the whole session; the availability record is keyed by slotId, so the two
      // collapse to one key and one gate is discarded. Nothing renders and nothing reports,
      // which is why this refuses here rather than being left to the validator tier that
      // nothing on the runtime path calls.
      const error = refusalFor([
        containerWithRepeatedSlotId('assembly', ['alpha', 'beta']),
        leaf('alpha'),
        leaf('beta'),
      ]);

      expect(error).toBeInstanceOf(ContainerPlanError);
      expect(error.code).toBe('duplicate-slot-id');
      expect(error.widgetId).toBe('assembly');
      expect(error.detail.slotId).toBe('shared');
      expect(error.detail.firstPosition).toBe(0);
      expect(error.detail.position).toBe(1);
    });

    it('container-refusal-is-coded lets two DIFFERENT containers name a slot the same', () => {
      // PER ENTRY, NOT PER PAGE. A slotId names one place within ONE container; a page-wide
      // set would refuse a document that is entirely well formed.
      const first = container('one', ['alpha']);
      const second = container('two', ['beta']);

      expect(first.slots[0].slotId).toBe(second.slots[0].slotId);
      expect(refusalFor([first, second, leaf('alpha'), leaf('beta')])).toBeUndefined();
    });

    it('container-refusal-is-coded refuses a slot naming a widgetId no entry carries', () => {
      const error = refusalFor([container('assembly', ['ghost']), leaf('alpha')]);

      expect(error).toBeInstanceOf(ContainerPlanError);
      expect(error.code).toBe('dangling-slot');
      expect(error.widgetId).toBe('assembly');

      // ANTI-VACUITY: the same shape with the child present does not refuse, so the refusal
      // is about the missing entry rather than about a container being present at all.
      expect(refusalFor([container('assembly', ['ghost']), leaf('ghost')])).toBeUndefined();
    });

    it('container-refusal-is-coded refuses one widgetId claimed by two containers', () => {
      const error = refusalFor([
        container('first', ['shared']),
        container('second', ['shared']),
        leaf('shared'),
      ]);

      expect(error.code).toBe('double-claim');
      expect(error.message).toContain('ENVELOPE-040');

      // NAMED AGAINST THE SECOND CLAIMANT, because that is the container whose mount point
      // renders the refusal: the first claim is unobjectionable on its own and it is the
      // second that contradicts it. `detail` carries the other half so an operator does not
      // have to search the document for it.
      expect(error.widgetId).toBe('second');
      expect(error.detail.claimedBy).toBe('first');
      expect(error.detail.childWidgetId).toBe('shared');
    });

    it('container-refusal-is-coded refuses two slots on ONE container naming one child', () => {
      // THE ADJACENCY EDGE: "two containers" is one container twice. A check that recorded
      // claimants in a set of container identities would see one identity, conclude there was
      // no contradiction, and render the child twice — or once, depending on which slot won.
      // Neither is a structure the author wrote.
      const error = refusalFor([container('assembly', ['alpha', 'alpha']), leaf('alpha')]);

      expect(error.code).toBe('double-claim');
      expect(error.widgetId).toBe('assembly');
      expect(error.detail.claimedBy).toBe('assembly');
      expect(error.detail.slotId).toBe('slot-1');
      expect(error.detail.claimedBySlotId).toBe('slot-0');
    });

    it('container-refusal-is-coded refuses a container naming its own widgetId', () => {
      const error = refusalFor([leaf('lead'), container('assembly', ['assembly'])]);

      expect(error.code).toBe('self-claim');
      expect(error.widgetId).toBe('assembly');
    });

    it('container-refusal-is-coded plans a container in a slot rather than refusing it', () => {
      // CONTAINER-032: a container may hold a container, to any depth.
      const entries = [container('stepper', ['video']), container('video', ['q']), leaf('q')];
      const plan = planContainers(entries);

      expect(plan.topLevel).toEqual([entries[0]]);
      expect(plan.claimedBy.get('video')).toBe('stepper');
      expect(plan.claimedBy.get('q')).toBe('video');
      expect(plan.slotsOf.get('stepper')?.map((s) => s.childWidgetId)).toEqual(['video']);
      expect(plan.slotsOf.get('video')?.map((s) => s.childWidgetId)).toEqual(['q']);
    });

    it('container-refusal-is-coded refuses a ring of claims as claim-cycle', () => {
      // ENVELOPE-047. Every slot is fine alone; neither container is on any page.
      const error = refusalFor([leaf('lead'), container('a', ['b']), container('b', ['a'])]);

      expect(error).toBeInstanceOf(ContainerPlanError);
      expect(error.code).toBe('claim-cycle');
      expect(error.widgetId).toBe('a');
      expect(error.message).toContain('ENVELOPE-047');
      // It names the whole ring, and says only what the viewer did: no container on the page
      // was assembled from its slots. It must not claim the other ring members were unmounted,
      // because the fallback renders them as ordinary top-level widgets.
      expect(error.detail.ring).toEqual(['a', 'b']);
      expect(error.message).toContain('"b"');
      expect(error.message).not.toContain('were not mounted');
    });

    it('depthOf answers 1 at the top level and one more per container above', () => {
      const plan = planContainers([
        container('a', ['b']),
        container('b', ['c']),
        container('c', ['q']),
        leaf('q'),
      ]);

      expect(['a', 'b', 'c', 'q'].map((id) => depthOf(plan, id))).toEqual([1, 2, 3, 4]);
    });

    it('container-refusal-is-coded accepts a page with no container, unchanged', () => {
      // THE REGRESSION CASE. Every page published before the container existed is this one,
      // and a refusal path that found something to say about it would have made a container's
      // arrival a breaking change for content that has no container in it.
      const entries = [leaf('a'), leaf('b'), leaf('c')];
      const plan = planContainers(entries);

      expect(plan.topLevel).toEqual(entries);
      expect(plan.slotsOf.size).toBe(0);
      expect(plan.claimedBy.size).toBe(0);
    });

    it('container-refusal-is-coded accepts a container whose slots array is present and empty', () => {
      // ABSENT IS NOT EMPTY (ENVELOPE-031). A childless container is a container and is
      // present in `slotsOf` with an empty list.
      const plan = planContainers([container('assembly', [])]);

      expect(plan.slotsOf.get('assembly')).toEqual([]);
      expect(plan.slotsOf.has('assembly')).toBe(true);
    });
  });

  describe('the refusal reaches the page as a value, not as a dead page', () => {
    it('container-refusal-is-coded leaves every entry top-level in the fallback plan', () => {
      // M-3 AT THE PLAN LEVEL. `flatPlan` is what the call site falls back to, and every
      // entry top-level is what a page with no container is — so the widgets either side of a
      // refused container still get a mount box. Rendering nothing at all would make one bad
      // slot list cost a learner every activity on the page.
      const entries = [leaf('lead'), container('assembly', ['assembly']), leaf('trailer')];

      expect(refusalFor(entries).code).toBe('self-claim');

      const fallback = flatPlan(entries);
      expect(fallback.topLevel).toEqual(entries);
      expect(fallback.slotsOf.size).toBe(0);
      expect([...fallback.placementOf.values()].map((place) => place.parent)).toEqual([
        null,
        null,
        null,
      ]);
    });

    it('container-refusal-is-coded names the container whose mount point renders it', () => {
      // A refusal that could not say which mount point it belonged to would have to take down
      // the page. Every code carries the offending CONTAINER's identity for that reason.
      for (const entries of [
        [container('assembly', ['ghost'])],
        [container('assembly', ['x', 'x']), leaf('x')],
        [container('assembly', ['assembly'])],
        [container('assembly', ['inner']), container('inner', ['assembly'])],
        [containerWithRepeatedSlotId('assembly', ['x', 'y']), leaf('x'), leaf('y')],
      ]) {
        const error = refusalFor(entries);
        expect(CONTAINER_STRUCTURE_CODES).toContain(error.code);
        expect(error.widgetId).toBe('assembly');
      }
    });
  });

  describe('the two tiers are independent', () => {
    /**
     * Every `.js` file under `packages/viewer/src`, with its source.
     *
     * @returns {Array<{path: string, source: string}>}
     */
    function viewerSources() {
      /** @type {Array<{path: string, source: string}>} */
      const found = [];
      /** @param {string} directory */
      const walk = (directory) => {
        for (const name of readdirSync(directory)) {
          const path = join(directory, name);
          if (statSync(path).isDirectory()) {
            walk(path);
            continue;
          }
          if (path.endsWith('.js')) found.push({ path, source: readFileSync(path, 'utf8') });
        }
      };
      walk(SRC);
      return found;
    }

    /**
     * Import specifiers naming the validator package.
     *
     * @param {string} source
     * @returns {Array<string>}
     */
    const validatorImports = (source) =>
      [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]*content-validate[^'"]*)['"]/g)].map(
        (match) => match[1],
      );

    it('container-refusal-is-coded finds no import of the validator anywhere in viewer source', () => {
      const offenders = viewerSources()
        .flatMap(({ path, source }) => validatorImports(source).map((spec) => `${path}: ${spec}`))
        .sort();

      expect(offenders).toEqual([]);

      // The scan reached real files, so "nothing found" is a measurement rather than an empty
      // directory walk reported as a clean bill of health.
      expect(viewerSources().length).toBeGreaterThan(5);
    });

    it('container-refusal-is-coded would catch a validator import if one were added', () => {
      // ANTI-VACUITY, in both import forms, because a dynamic import is the shape somebody
      // reaches for when a static one is the thing being watched for.
      expect(
        validatorImports(
          "import { validateEnvelopeStructure } from '@webnubs/content-validate/envelope-structure';",
        ),
      ).toEqual(['@webnubs/content-validate/envelope-structure']);
      expect(validatorImports("const m = await import('@webnubs/content-validate');")).toEqual([
        '@webnubs/content-validate',
      ]);

      // And the specificity half: an unrelated import is not reported, so this is a check
      // somebody will leave switched on.
      expect(validatorImports("import { resolveElement } from '../register.js';")).toEqual([]);
    });

    it('container-refusal-is-coded declares no dependency on the validator package', () => {
      const manifest = JSON.parse(readFileSync(resolve(HERE, '../package.json'), 'utf8'));
      const declared = Object.keys({
        ...manifest.dependencies,
        ...manifest.devDependencies,
        ...manifest.peerDependencies,
      });

      expect(declared.filter((name) => name.includes('content-validate'))).toEqual([]);
    });
  });

  describe('what the learner is shown', () => {
    // UI-SPEC CW-8's copy, transcribed without edit. Held here as the expected value rather
    // than read from the catalog, so an edit to the catalog fails this case instead of
    // silently redefining what the contract says.
    const CW8_HEADING = 'Part of this activity could not be shown.';
    const CW8_BODY =
      'It was published with a structure this activity cannot read, so that part was not run. ' +
      'This is a content fault, not a problem with your work. Ask whoever published this ' +
      'content to correct it.';

    it('container-refusal-is-coded adds exactly one heading/body pair to the catalog', () => {
      const added = Object.keys(CATALOG).filter((key) => key.includes('structure'));

      expect(added.sort()).toEqual([
        'viewer/mount/structure/body',
        'viewer/mount/structure/heading',
      ]);
    });

    it('container-refusal-is-coded carries CW-8’s copy verbatim', () => {
      expect(CATALOG['viewer/mount/structure/heading']).toBe(CW8_HEADING);
      expect(CATALOG['viewer/mount/structure/body']).toBe(CW8_BODY);
    });

    it('container-refusal-is-coded points every refusal at that one key pair', () => {
      // NO NEW SURFACE, NO NEW TREATMENT, NO NEW PLACEMENT. Every code names the same two
      // keys, on `chrome/mount.js`'s own reasoning for the integrity refusals: the
      // learner-facing distinction between them is nil — all of them mean this part of the
      // activity is not here and whoever published it has to fix it — and inventing a copy
      // per code would be one more chance each to leak an internal.
      for (const entries of [
        [container('assembly', ['ghost'])],
        [container('assembly', ['x', 'x']), leaf('x')],
        [container('assembly', ['assembly'])],
        [container('assembly', ['inner']), container('inner', ['assembly'])],
        [containerWithRepeatedSlotId('assembly', ['x', 'y']), leaf('x'), leaf('y')],
      ]) {
        expect(refusalFor(entries).noticeCopy).toEqual(CONTAINER_STRUCTURE_NOTICE);
      }

      // And the keys it names RESOLVE. `renderNotice` falls back to rendering the key itself
      // when a string is missing — a visible `viewer/mount/structure/heading` on a learner's
      // screen is a bug somebody reports, but it is still a bug, and this is where it is
      // caught instead.
      expect(CATALOG[CONTAINER_STRUCTURE_NOTICE.headingKey]).toBeTypeOf('string');
      expect(CATALOG[CONTAINER_STRUCTURE_NOTICE.bodyKey]).toBeTypeOf('string');
      expect(CATALOG[CONTAINER_STRUCTURE_NOTICE.headingKey].length).toBeGreaterThan(0);
      expect(CATALOG[CONTAINER_STRUCTURE_NOTICE.bodyKey].length).toBeGreaterThan(0);
    });

    /**
     * Everything `LIFECYCLE-026` keeps out of a string a learner reads.
     *
     * Named individually rather than as one regular expression, so a failure says WHICH kind
     * of internal leaked instead of only that something did.
     */
    const LEAKS = Object.freeze({
      url: /\bhttps?:\/\//,
      path: /(?:^|[\s"'(])\.{0,2}\/[\w./-]+/,
      moduleFile: /\b[\w-]+\.(?:js|mjs|cjs|ts|json)\b/,
      hash: /\bsha(?:256|384|512)-[A-Za-z0-9+/=_-]{4,}/,
      hex: /\b[0-9a-f]{16,}\b/,
      stack: /\n\s+at\s|\bat\s+\w+\s+\(/,
      brace: /\{[A-Za-z0-9_]+\}/,
    });

    /**
     * @param {string} text
     * @returns {Array<string>} The names of every leak kind found.
     */
    const leaksIn = (text) =>
      Object.entries(LEAKS)
        .filter(([, pattern]) => pattern.test(text))
        .map(([kind]) => kind)
        .sort();

    it('container-refusal-is-coded shows a learner nothing but the sentence', () => {
      expect(leaksIn(CW8_HEADING)).toEqual([]);
      expect(leaksIn(CW8_BODY)).toEqual([]);
    });

    it('container-refusal-is-coded would catch a leak in that sentence', () => {
      // THE MANUFACTURED COUNTEREXAMPLE, one per kind. Without it, "no leaks found" is
      // indistinguishable from a predicate that finds nothing in anything — which is the
      // failure mode this whole file is about, arriving one level up.
      // `path` does not fire on the tail of a URL, by design: it looks for a path token at a
      // word boundary, so it reports a bare filesystem path without also double-reporting
      // every URL. `url` and `moduleFile` are what catch this one, and a predicate that
      // reported all three would be one nobody could read a failure from.
      expect(leaksIn('It was published at https://cdn.example.test/w.js — ask an admin.')).toEqual([
        'moduleFile',
        'url',
      ]);
      expect(leaksIn('The file ../src/container-plan.js could not be read.')).toEqual([
        'moduleFile',
        'path',
      ]);
      expect(leaksIn('Expected sha384-AbC123def456 for that module.')).toEqual(['hash']);
      expect(leaksIn('Digest 0123456789abcdef0 did not match.')).toEqual(['hex']);
      expect(leaksIn('TypeError\n    at planContainers (x)')).toEqual(['stack']);
      expect(leaksIn('It was published with {pinnedUrl} missing.')).toEqual(['brace']);
    });

    it('container-refusal-is-coded keeps the identifiers in the diagnostic and out of the copy', () => {
      // THE SPLIT, ASSERTED IN BOTH DIRECTIONS. `04-UI-SPEC.md` C-2 puts the consequence in
      // front of the learner and the cause in the console, so an OPERATOR must be able to
      // find the offending slot from `error.message` and `error.detail` — and a LEARNER must
      // never see either. The learner-facing surface renders the catalog string and nothing
      // else, which is why the assertion below is that the two objects are disjoint from what
      // is rendered rather than that the message has been filtered.
      const error = refusalFor([container('assembly', ['ghost'])]);

      expect(error.message).toContain('assembly');
      expect(error.message).toContain('ghost');
      expect(error.message).toContain('ENVELOPE-031');
      expect(error.detail.childWidgetId).toBe('ghost');

      // The diagnostic still carries no MODULE internal: an operator needs the authored
      // identifiers, and nothing about the bytes.
      expect(leaksIn(error.message)).toEqual([]);

      // And nothing the learner reads carries either identifier.
      expect(CW8_BODY).not.toContain('assembly');
      expect(CW8_BODY).not.toContain('ghost');
    });

    it('container-refusal-is-coded says what the viewer did NOT do', () => {
      // "The container was not mounted" is the load-bearing half of `integrity.js`'s message
      // pattern: a message that describes a problem without saying what was declined leaves
      // the reader to guess whether anything happened.
      expect(CW8_BODY).toContain('was not run');

      for (const entries of [
        [container('assembly', ['ghost'])],
        [container('assembly', ['x', 'x']), leaf('x')],
        [container('assembly', ['assembly'])],
        [container('assembly', ['inner']), container('inner', ['assembly'])],
      ]) {
        expect(refusalFor(entries).message).toMatch(/was not (mounted|assembled|placed)|not mount/);
      }
    });
  });

  describe('authored identifiers never become property lookups', () => {
    for (const hazard of ['__proto__', 'constructor', 'prototype']) {
      it(`container-refusal-is-coded treats ${hazard} as an ordinary identifier`, () => {
        // A bare object would answer a `constructor` lookup with a function and report the
        // slot matched against an entry that does not exist; for `__proto__` it would refuse
        // to store the entry at all and report the slot dangling. The `Map` is what makes
        // both impossible, and this case is the behavioural form of that claim.
        const plan = planContainers([container('assembly', [hazard]), leaf(hazard)]);

        expect(plan.claimedBy.get(hazard)).toBe('assembly');
        expect(plan.slotsOf.get('assembly')).toHaveLength(1);
        expect(plan.topLevel.map((entry) => entry.widgetId)).toEqual(['assembly']);
      });

      it(`container-refusal-is-coded refuses ${hazard} when no entry carries it`, () => {
        const error = refusalFor([container('assembly', [hazard]), leaf('alpha')]);
        expect(error.code).toBe('dangling-slot');
      });
    }
  });
});
