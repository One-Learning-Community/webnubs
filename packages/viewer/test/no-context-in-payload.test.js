// TELEMETRY-020 asserted three ways: no field, no merge, no parameter.
//
// Criterion 5 of this phase is that no widget contains any reference to its parent or its
// position, yet the viewer records both correctly. That is a claim about an ABSENCE, and
// an absence is the one thing a passing behaviour cannot demonstrate — a recording path
// that works proves nothing about whether a context field exists somewhere unused. So the
// absence is asserted directly, at the three places a context could enter the stream:
//
//   1. THE SHAPE. No telemetry event shape declares a parent, a container, an ancestry, a
//      context, or a position property — checked against the published types and against
//      the JSON Schema, which are the two forms an implementer in another language reads.
//   2. THE MERGE. The viewer never adds a property to an event on its way past. A context
//      merged into the event by the host is the forbidden payload field arriving one
//      layer later, and it would satisfy every check aimed only at the widget.
//   3. THE PARAMETER. The bound recording service takes exactly one argument, so there is
//      no slot for a context to be supplied in and therefore none to spoof. Asserted in
//      `over-budget.test.js`, which is the file that builds a bound service, and again in
//      `browser/origin-derivation.test.js` against two real elements in a document.
//
// ANTI-VACUITY IS NOT OPTIONAL HERE AND IT IS THE HARDER HALF. Every check in this file
// is healthy when it finds nothing, which is indistinguishable from a check that finds
// nothing in anything. So each scanner is run in both directions, following the
// discipline `no-hardcoded-origin.test.js` established in this same package: against the
// real sources, where it must report nothing, and against a manufactured source carrying
// exactly one violation, where it must report exactly that one. The second is what makes
// the first mean anything.
//
// AND THE SPECIFICITY HALF, WHICH IS WHAT KEEPS THE CHECK BELIEVED. A scanner that
// reported `contentInstanceId` because it starts with `cont`, or reported this package's
// own context table because it has a `position` field, would be switched off within a
// week — and a check that is off reports nothing, which is the same failure as vacuity
// reached socially. Both controls are asserted below.
//
// ── AND A FOURTH PLACE, ADDED BY D-18: THE WIDGET'S OWN SOURCE ──
//
// The three above are all downstream of a widget. They would all stay green against a
// widget that never put a parent in an event because it walked the DOM for one instead —
// `this.assignedSlot`, `this.parentElement`, `getRootNode().host` — and then rendered it,
// stored it, or branched on it. That widget has learned exactly the fact TELEMETRY-020
// exists to keep out of its hands; it simply did not use the forbidden envelope to carry
// it. So a fourth scanner reads the widget sources themselves and reports both the
// forbidden property declarations and the DOM ascent that could escape a widget's own root.
//
// `.closest()` IS DELIBERATELY NOT ON THAT LIST, and the omission is the specificity control
// for this scanner rather than an oversight. `closest` walks up and STOPS at the shadow
// boundary — it cannot return an ancestor outside the root it started in — so it is a safe
// call that `widgets/ordering/src/index.js` already makes correctly against its own list
// rows. A scanner that reported it would be reporting correct code on its first run, which
// is how a check gets switched off.
//
// `widgets/container/src/` IS IN THE SCANNED SET AND IS THE REASON THE SET IS DERIVED FROM
// THE DIRECTORY RATHER THAN LISTED. The container is the widget most likely to want an
// identity for something other than itself, and CONTAINER-024 is precisely the requirement
// that it must never be given one. A set that had to be edited to include it is a set
// somebody forgets to edit; the membership assertion below is what says it is really there,
// and the counterfactual beside it is what says its being there is load-bearing.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { createContextTable } from '../src/context.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../../..');
const SRC = resolve(HERE, '../src');

/**
 * The property names TELEMETRY-020 forbids, plus the identifier-suffixed spellings of
 * each, because `parentId` is the same fact wearing a different name.
 *
 * `position` is in the list and `index` is not. TELEMETRY-020 names position explicitly;
 * `index` is a word every array walk in the repository uses and putting it here would
 * produce a scanner nobody trusts, which is worse than a narrower one that fires.
 */
const FORBIDDEN_FIELDS = [
  'parentId',
  'parent',
  'containerId',
  'container',
  'ancestry',
  'context',
  'position',
];

/**
 * A forbidden name used as a PROPERTY: declared in a TypeScript interface, written as an
 * object-literal key, or named in a JSON Schema `properties` block.
 *
 * The trailing `:` is what makes this a property rather than a mention. `contextTable`,
 * `contentInstanceId`, `positional` and every prose occurrence of the word "position" all
 * fail it, which is the specificity the control case below asserts. The optional quotes
 * are what lets one regex read both the `.ts` declarations and the `.json` schema.
 *
 * Built with `RegExp` from the list rather than written out, so the list is the single
 * place a name is added and the pattern cannot drift from it.
 */
const FORBIDDEN_PROPERTY = new RegExp(
  String.raw`(^|[{;,])\s*(['"]?)(${FORBIDDEN_FIELDS.join('|')})\2\s*\??\s*:`,
  'gm',
);

/**
 * Report every forbidden property declaration in one source text.
 *
 * @param {string} source
 * @param {string} label
 * @returns {Array<{label: string, field: string, evidence: string}>}
 */
function scanForContextFields(source, label) {
  const findings = [];
  // A fresh regex per call: `FORBIDDEN_PROPERTY` carries the `g` flag, so `lastIndex`
  // survives between calls and a shared instance would skip the start of the second file
  // it was handed. That is a scanner that reports less the more it is used.
  const pattern = new RegExp(FORBIDDEN_PROPERTY.source, 'gm');
  for (const match of source.matchAll(pattern)) {
    findings.push({ label, field: match[3], evidence: match[0].trim() });
  }
  return findings;
}

/**
 * Report every place a source merges into, or reads a context off, an event object.
 *
 * The second scanner, and it exists because the first cannot see the failure that matters
 * most on the host side. The published shapes could be perfectly clean while the viewer
 * spread a context into every event on its way to the adapter — and the result would be a
 * telemetry payload carrying a position, assembled by the one participant every check was
 * pointed away from.
 *
 * @param {string} source
 * @param {string} label
 * @returns {Array<{label: string, kind: string, evidence: string}>}
 */
function scanForEventMerges(source, label) {
  const findings = [];
  const patterns = [
    // Spreading an event is the whole of the merge failure in one token.
    { kind: 'event-spread', pattern: /\.\.\.\s*event\b/g },
    { kind: 'event-assign', pattern: /Object\.assign\(\s*event\b/g },
    // Reading a context off an event is the same defect from the other end: it means
    // something upstream was expected to have put one there.
    {
      kind: 'event-context-read',
      pattern: new RegExp(String.raw`\bevent\s*(\.\s*(${FORBIDDEN_FIELDS.join('|')})\b)`, 'g'),
    },
  ];

  for (const { kind, pattern } of patterns) {
    for (const match of source.matchAll(pattern)) {
      findings.push({ label, kind, evidence: match[0].trim() });
    }
  }
  return findings;
}

/**
 * Report every place a source climbs out of its own root to find out where it is.
 *
 * The third scanner, and the one D-18 made necessary. The other two watch what a widget
 * SENDS; this one watches what a widget could go and LOOK UP, which is the same forbidden
 * fact acquired by the one route no payload check can see. Each pattern is an API whose
 * whole purpose is to cross out of the element it is called on:
 *
 *   `assignedSlot`   the slot a child was placed into — whose root's host is its container.
 *                    One property access away from the parent's identity.
 *   `parentElement`  the host-created mount box, whose own parent is the container element.
 *   `parentNode`     the same ascent by its older name.
 *   `getRootNode`    with `{composed: true}` this walks straight past the shadow boundary.
 *   `.host`          a shadow root's element, which is how a child names the thing holding
 *                    the root it found.
 *
 * `closest` is not here, for the reason the header gives: it stops at the shadow boundary,
 * so it cannot return an ancestor a widget is not entitled to, and reporting it would mean
 * reporting `widgets/ordering/src/index.js`'s correct use of it on the first run.
 *
 * @param {string} source
 * @param {string} label
 * @returns {Array<{label: string, kind: string, evidence: string}>}
 */
function scanForDomAscent(source, label) {
  const findings = [];
  const patterns = [
    { kind: 'assigned-slot', pattern: /\.\s*assignedSlot\b/g },
    { kind: 'parent-element', pattern: /\.\s*parentElement\b/g },
    { kind: 'parent-node', pattern: /\.\s*parentNode\b/g },
    { kind: 'composed-root', pattern: /\.\s*getRootNode\s*\(/g },
    { kind: 'shadow-host', pattern: /\.\s*host\b/g },
  ];

  for (const { kind, pattern } of patterns) {
    for (const match of source.matchAll(pattern)) {
      findings.push({ label, kind, evidence: match[0].trim() });
    }
  }
  return findings;
}

const WIDGETS = resolve(REPO, 'widgets');

/**
 * Every widget package's `src` directory, derived from the directory rather than listed.
 *
 * DERIVED, BECAUSE A LIST IS A THING SOMEBODY FORGETS TO ADD TO. The container arrived in
 * this phase and a hand-maintained list would have gone on reporting a clean widget line
 * with the one widget the requirement is about excluded from it — a green tick over a set
 * that no longer matches the repository. The same reasoning `jsFilesUnder` already applies
 * one level down, and the same reasoning `packages/viewer/vitest.config.ts` gives for using
 * a glob rather than a file list.
 *
 * @param {ReadonlyArray<string>} [omit] Package names to leave out, for the counterfactual.
 * @returns {string[]}
 */
function widgetSourceDirs(omit = []) {
  return readdirSync(WIDGETS)
    .filter((name) => !omit.includes(name))
    .map((name) => join(WIDGETS, name, 'src'))
    .filter((dir) => existsSync(dir) && statSync(dir).isDirectory())
    .sort();
}

/**
 * Every scannable source file under a set of widget `src` directories.
 *
 * `.json` is included as well as `.js` because a widget's locale catalogue is source it
 * ships, and a `"parent":` key in one would be a forbidden property declared in the one
 * file type the `.js` walk would step over. `.jsx` is included because a Solid widget's source
 * is JSX (`widgets/true-false-solid/src/index.jsx`), and a walk that stepped over it would
 * report that widget clean having read none of it.
 *
 * @param {ReadonlyArray<string>} dirs
 * @returns {string[]}
 */
function widgetSourceFiles(dirs) {
  return dirs.flatMap((dir) => filesUnder(dir, ['.js', '.jsx', '.json'])).sort();
}

const TELEMETRY_TYPES = resolve(REPO, 'packages/protocol-types/src/telemetry.ts');
const TELEMETRY_SCHEMA = resolve(
  REPO,
  'packages/protocol-types/schemas/telemetry-event.schema.json',
);

/**
 * Every `.js` file under a directory, recursively.
 *
 * Membership by directory rather than by a list, which is the same reasoning
 * `no-hardcoded-origin.test.js` and `packages/viewer/vitest.config.ts` both use: a file
 * added by a later plan is scanned without anybody remembering to add it here.
 *
 * @param {string} directory
 * @returns {string[]}
 */
function jsFilesUnder(directory) {
  return filesUnder(directory, ['.js']);
}

/**
 * Every file with one of the given extensions under a directory, recursively.
 *
 * `jsFilesUnder`'s body, generalised over the extension list rather than copied beside it.
 * The widget scan wants `.json` as well, because a locale catalogue is source a widget
 * ships and a `"parent":` key in one is a forbidden property declared in the file type a
 * `.js`-only walk steps straight over.
 *
 * @param {string} directory
 * @param {ReadonlyArray<string>} extensions
 * @returns {string[]}
 */
function filesUnder(directory, extensions) {
  const found = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      found.push(...filesUnder(full, extensions));
      continue;
    }
    if (extensions.some((extension) => entry.endsWith(extension))) found.push(full);
  }
  return found.sort();
}

const viewerSources = jsFilesUnder(SRC);

describe('no-context-in-payload', () => {
  describe('the scanners have teeth', () => {
    it('reports a forbidden property declared in a type', () => {
      const manufactured = [
        'export interface ItemRespondedEvent {',
        "  verb: 'item.responded';",
        '  parentId: string;',
        '  payload: { itemId: string };',
        '}',
      ].join('\n');

      const findings = scanForContextFields(manufactured, 'manufactured');

      expect(
        findings.length,
        'THE FIELD SCANNER IS VACUOUS. It was handed a telemetry shape declaring parentId ' +
          'and reported nothing, which means its clean report against the real types below ' +
          'is evidence of nothing at all.',
      ).toBeGreaterThan(0);
      expect(findings.map((finding) => finding.field)).toContain('parentId');
    });

    it('reports a forbidden property named in a JSON Schema', () => {
      const manufactured = [
        '{',
        '  "properties": {',
        '    "position": { "type": "number" }',
        '  }',
        '}',
      ].join('\n');
      expect(scanForContextFields(manufactured, 'manufactured').map((f) => f.field)).toContain(
        'position',
      );
    });

    it('reports a context spread into an event by the host', () => {
      const manufactured = 'sink.record({ ...event, ...contextTable.lookup(element) });';
      expect(scanForEventMerges(manufactured, 'manufactured').map((f) => f.kind)).toContain(
        'event-spread',
      );
    });

    it('reports a host reading a context off an event it was handed', () => {
      const manufactured = 'const where = event.position ?? 0;';
      expect(scanForEventMerges(manufactured, 'manufactured').map((f) => f.kind)).toContain(
        'event-context-read',
      );
    });

    it('does not report the ordinary declarations real source is full of', () => {
      // The specificity half. Every line here is a real shape from this repository or one
      // structurally identical to it, and every one contains a substring of a forbidden
      // name. A scanner that swept these in would be turned off, and a scanner that is
      // off reports nothing — the same failure as vacuity, reached by a different route.
      const ordinary = [
        '  contentInstanceId: string;',
        '  positional: boolean;',
        '  const entry = contextTable.lookup(element);',
        '  const { position } = context;',
        '  parentheses(value);',
        '  // the host derives the context of an event from its origin',
        '  containerlessLayout();',
      ].join('\n');

      expect(scanForContextFields(ordinary, 'ordinary')).toEqual([]);
      expect(scanForEventMerges(ordinary, 'ordinary')).toEqual([]);
    });
  });

  describe('the published telemetry shapes are clean', () => {
    it('found the two sources to scan', () => {
      // A read that returned '' would make both assertions below pass having read
      // nothing, and would look exactly like a clean repository.
      expect(readFileSync(TELEMETRY_TYPES, 'utf8').length).toBeGreaterThan(1000);
      expect(readFileSync(TELEMETRY_SCHEMA, 'utf8').length).toBeGreaterThan(500);
    });

    it('declares no parent, container, ancestry, context or position (TELEMETRY-020)', () => {
      const findings = [
        ...scanForContextFields(readFileSync(TELEMETRY_TYPES, 'utf8'), 'telemetry types'),
        ...scanForContextFields(readFileSync(TELEMETRY_SCHEMA, 'utf8'), 'telemetry schema'),
      ];

      expect(
        findings,
        'A telemetry event shape carries a field TELEMETRY-020 forbids. The host derives ' +
          'context from the event origin (TELEMETRY-021); a field here is a field a widget ' +
          'can fill in, and validation is a weaker guarantee than absence.',
      ).toEqual([]);
    });

    it('carries the four verbs it is being scanned for, so the scan met real shapes', () => {
      // The other direction of the same anti-vacuity concern: a clean report over a file
      // that turned out to be a stub is a clean report over nothing.
      const types = readFileSync(TELEMETRY_TYPES, 'utf8');
      for (const verb of [
        'attempt.started',
        'item.responded',
        'result.scored',
        'progress.changed',
      ]) {
        expect(types).toContain(verb);
      }
    });
  });

  describe('the viewer never merges a context into an event', () => {
    it('found files to scan, including the two whose subject this is', () => {
      expect(viewerSources.length).toBeGreaterThan(0);
      expect(viewerSources.some((file) => file.endsWith('context.js'))).toBe(true);
      // `host.js` is the file that actually hands events on, so a walk that missed it
      // would report a clean viewer having skipped the only one that could be dirty.
      expect(viewerSources.some((file) => file.endsWith('host.js'))).toBe(true);
    });

    it('spreads no event, assigns into no event, and reads no context off one', () => {
      const findings = viewerSources.flatMap((file) =>
        scanForEventMerges(readFileSync(file, 'utf8'), file.slice(SRC.length + 1)),
      );

      expect(
        findings,
        'The viewer adds a property to a telemetry event on its way past. That is the ' +
          'payload field TELEMETRY-020 forbids, assembled one layer later by the one ' +
          'participant every check aimed at the widget was pointed away from. The context ' +
          'travels BESIDE the event, as a second argument, and never inside it.',
      ).toEqual([]);
    });
  });

  describe('no widget source reaches for its parent or its position', () => {
    /**
     * A widget that has gone looking, in the two ways it could.
     *
     * One violation each, so the specificity control below can assert that a scanner
     * reports THAT one and nothing else. Written as source text rather than planted on
     * disk: a fixture file under `widgets/` would be scanned by the real run above and
     * would fail it, which is a manufactured violation manufacturing a real failure.
     */
    const REACHING_WIDGET = [
      'export class WidgetClass extends WebNubsElement {',
      '  connectedCallback() {',
      '    super.connectedCallback();',
      '    this.container = this.assignedSlot;',
      '  }',
      '}',
    ].join('\n');

    const DECLARING_WIDGET = [
      'export class WidgetClass extends WebNubsElement {',
      '  static properties = {',
      '    parent: { attribute: false },',
      '  };',
      '}',
    ].join('\n');

    it('reports a widget that climbed out of its own root to find its container', () => {
      const findings = scanForDomAscent(REACHING_WIDGET, 'manufactured');

      expect(
        findings.length,
        'THE ASCENT SCANNER IS VACUOUS. It was handed a widget reading `assignedSlot` — one ' +
          'property access from its container’s identity — and reported nothing, which makes ' +
          'its clean report over the real widget line evidence of nothing at all.',
      ).toBe(1);
      expect(findings[0].kind).toBe('assigned-slot');
    });

    it('reports a widget declaring a parent property of its own', () => {
      const findings = scanForContextFields(DECLARING_WIDGET, 'manufactured');
      expect(findings.map((finding) => finding.field)).toContain('parent');
    });

    it('does not report the ordinary things widget source really contains', () => {
      // The specificity half for this scanner, and every line is real. `closest` stops at
      // the shadow boundary so it cannot return a forbidden ancestor; `:host` is a CSS
      // selector and not a property access; the prose lines are how these files actually
      // discuss the requirements, and a scanner that swept them in would be reporting the
      // documentation of the rule as a breach of it.
      const ordinary = [
        "    const row = control instanceof Element ? control.closest('li.item') : null;",
        '    :host { display: block; }',
        '  // CONTAINER-024’s whole subject is a child’s identity and position travelling',
        '  // through container code, and a container that never receives an identity cannot',
        '  // pass one on.',
        '  .item-position {',
        '  contentInstanceId: { attribute: false },',
      ].join('\n');

      expect(scanForDomAscent(ordinary, 'ordinary')).toEqual([]);
      expect(scanForContextFields(ordinary, 'ordinary')).toEqual([]);
    });

    it('scans all thirteen widget packages, both containers included (CONTAINER-024)', () => {
      const dirs = widgetSourceDirs();
      const files = widgetSourceFiles(dirs);

      // A read that found nothing would make both assertions below pass having scanned
      // nothing, and would look exactly like a clean widget line.
      expect(dirs).toHaveLength(13);
      expect(files.length).toBeGreaterThan(10);
      expect(dirs.some((dir) => dir.endsWith(join('widgets', 'container', 'src')))).toBe(true);
      expect(files.some((file) => file.includes(join('widgets', 'container', 'src')))).toBe(true);
    });

    it('scans JSX source too, so a Solid widget is not stepped over', () => {
      const files = widgetSourceFiles(widgetSourceDirs());
      expect(files).toContain(join(WIDGETS, 'true-false-solid', 'src', 'index.jsx'));
    });

    it('would stop seeing the container if the container left the set, so its membership is load-bearing', () => {
      // The mechanical form of "the container is really covered". The set is derived from
      // the directory, so nothing here can be satisfied by a name somebody typed: removing
      // the package removes its files from the scan, and the difference in the two file
      // lists is exactly what the container contributes.
      const withContainer = widgetSourceFiles(widgetSourceDirs());
      const without = widgetSourceFiles(widgetSourceDirs(['container']));

      expect(without.length).toBeLessThan(withContainer.length);
      expect(without.some((file) => file.includes(join('widgets', 'container')))).toBe(false);

      // And the violation that membership is standing between: the container's own file is
      // the most likely place for one, so a set that had dropped it would report a clean
      // widget line over precisely the widget CONTAINER-024 is about.
      const containerFiles = withContainer.filter((file) =>
        file.includes(join('widgets', 'container')),
      );
      expect(containerFiles.length).toBeGreaterThan(0);
      expect(scanForDomAscent(REACHING_WIDGET, containerFiles[0]).length).toBe(1);
    });

    it('declares no parent, container, ancestry, context or position property (TELEMETRY-020)', () => {
      const findings = widgetSourceFiles(widgetSourceDirs()).flatMap((file) =>
        scanForContextFields(readFileSync(file, 'utf8'), file.slice(REPO.length + 1)),
      );

      expect(
        findings,
        'A widget declares a property naming its parent, its container or its position. The ' +
          'host derives all three from the event origin (TELEMETRY-021, CONTAINER-025); a ' +
          'property here is a place for a widget to keep an answer it had to guess at, and a ' +
          'widget that keeps one will eventually act on it.',
      ).toEqual([]);
    });

    it('climbs out of no root, so no widget can learn what holds it (CONTAINER-024)', () => {
      const findings = widgetSourceFiles(widgetSourceDirs()).flatMap((file) =>
        scanForDomAscent(readFileSync(file, 'utf8'), file.slice(REPO.length + 1)),
      );

      expect(
        findings,
        'A widget walks out of its own root. That is the fact TELEMETRY-020 forbids it to ' +
          'carry, acquired by the one route no payload check can see — and a widget that has ' +
          'it will render it, store it, or branch on it. The host already knows the answer ' +
          'with certainty because it instantiated the widget.',
      ).toEqual([]);
    });
  });

  describe('the context the widget never sees', () => {
    // The positive half. Everything above says what is not there; these say the viewer
    // does in fact hold the four facts, keyed by the element, so the absences above are
    // an absence of a DUPLICATE rather than an absence of the information.

    const entry = (over = {}) => ({
      contentInstanceId: 'course-7-page-3',
      widgetId: 'q1',
      title: 'Photosynthesis check',
      // `parent` is written out rather than left off, because `context.js` refuses an
      // omitted one: it is the field the aggregate is keyed by, so a caller that forgot it
      // would file a child's work against nobody and nothing anywhere would report it
      // (D-18). `null` is what a top-level widget's parent is, and the widgets here are all
      // top-level.
      parent: null,
      position: 0,
      ...over,
    });

    it('is keyed by the element, so two widgets sharing a widgetId stay apart', () => {
      // Not hypothetical: ENVELOPE-007 makes `widgetId` unique within ONE envelope, and a
      // page assembled from two envelopes has no such guarantee at all.
      const table = createContextTable();
      const first = {};
      const second = {};

      table.register(first, entry({ contentInstanceId: 'page-a', position: 0 }));
      table.register(second, entry({ contentInstanceId: 'page-b', position: 1 }));

      expect(table.lookup(first)?.contentInstanceId).toBe('page-a');
      expect(table.lookup(second)?.contentInstanceId).toBe('page-b');
      expect(table.size()).toBe(2);
    });

    it('refuses a key that is not an object, so no authored string can become one', () => {
      const table = createContextTable();
      // A string key is how a table keyed by content data would be built, and
      // `__proto__` is why `channel.js:66-74` forbids it. Refused before it is used.
      expect(() => table.register('__proto__', entry())).toThrow(TypeError);
      expect(() => table.register('q1', entry())).toThrow(TypeError);
      expect(table.size()).toBe(0);
    });

    it('replaces on re-mount rather than duplicating, and the position is corrected', () => {
      const table = createContextTable();
      const element = {};

      table.register(element, entry({ position: 0 }));
      table.register(element, entry({ position: 4 }));

      expect(table.size()).toBe(1);
      expect(table.lookup(element)?.position).toBe(4);
      expect(table.all()).toHaveLength(1);
    });

    it('records an absent authored title as null, never as a blank and never as a tag name', () => {
      const table = createContextTable();
      const untitled = {};
      const blank = {};

      table.register(untitled, entry({ title: undefined }));
      table.register(blank, entry({ title: '' }));

      // `null` and not `''`: a caller choosing the generic phrase must be able to tell
      // "there is no title" from "the title is the empty string", and a blank row is what
      // it renders when it cannot. MODULE-019 is why the resolved tag name is not an
      // option either — and the table has no tag name to fall back to in any case.
      expect(table.lookup(untitled)?.title).toBeNull();
      expect(table.lookup(blank)?.title).toBeNull();
    });

    it('freezes what it hands out, so one reader cannot edit another reader’s attribution', () => {
      const table = createContextTable();
      const element = {};
      table.register(element, entry());

      const held = table.lookup(element);
      expect(Object.isFrozen(held)).toBe(true);
      expect(() => {
        // @ts-expect-error deliberately writing to a frozen field
        held.position = 99;
      }).toThrow(TypeError);
      expect(table.lookup(element)?.position).toBe(0);
    });

    it('releases on teardown and says whether there was anything to release', () => {
      const table = createContextTable();
      const element = {};
      table.register(element, entry());

      expect(table.release(element)).toBe(true);
      expect(table.lookup(element)).toBeUndefined();
      // A second release is a mount/unmount pairing bug in the caller, and the boolean is
      // what lets that caller notice rather than silently succeed twice.
      expect(table.release(element)).toBe(false);
    });

    it('enumerates in mount order, which is the page’s reading order', () => {
      const table = createContextTable();
      const elements = [{}, {}, {}];
      elements.forEach((element, index) => {
        table.register(element, entry({ widgetId: `q${index}`, position: index }));
      });

      expect(table.all().map((row) => row.context.widgetId)).toEqual(['q0', 'q1', 'q2']);
    });

    it('refuses an entry missing the facts the operator report is built from', () => {
      const table = createContextTable();
      expect(() => table.register({}, entry({ contentInstanceId: '' }))).toThrow(TypeError);
      expect(() => table.register({}, entry({ widgetId: '' }))).toThrow(TypeError);
      expect(() => table.register({}, entry({ position: -1 }))).toThrow(TypeError);
      expect(() => table.register({}, entry({ position: 1.5 }))).toThrow(TypeError);
    });

    it('records which container claimed a widget, though no widget source names one', () => {
      // The positive half of the scan above, and the pairing is the whole point: the widget
      // line contains no reference to a parent, and the viewer holds one anyway. An absence
      // in the widgets plus a presence here is an absence of a DUPLICATE rather than an
      // absence of the information — which is what makes the scan a guarantee rather than a
      // report that the feature was never built.
      const table = createContextTable();
      const child = {};
      const top = {};

      table.register(child, entry({ widgetId: 'child-alpha', parent: 'assembly', position: 0 }));
      table.register(top, entry({ widgetId: 'lead', parent: null, position: 0 }));

      expect(table.lookup(child)?.parent).toBe('assembly');
      expect(table.lookup(top)?.parent).toBeNull();
      // Both at position 0, which is the re-based meaning made visible: one is the page's
      // first widget and the other is the container's first child (D-18).
      expect(table.lookup(child)?.position).toBe(0);
      expect(table.lookup(top)?.position).toBe(0);
    });

    it('refuses an omitted parent, so a forgotten key cannot pass as top-level', () => {
      const table = createContextTable();
      const withoutParent = entry();
      delete withoutParent.parent;

      // `parent` is what the aggregate is keyed by, so an omission is not a small mistake
      // with a visible symptom — a child filed against nobody records where no container
      // reads, and the readout simply never moves. `title` collapses an absence because a
      // wrong title is on the screen; this one refuses because a wrong parent is nowhere.
      expect(() => table.register({}, withoutParent)).toThrow(TypeError);
      expect(() => table.register({}, entry({ parent: 'a-widget-supplied-claim' }))).not.toThrow();
    });
  });
});
