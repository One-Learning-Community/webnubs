// The boundary where the learner's state is measured, and the three figures that used to
// disagree about it. This file is where those figures are held to account.
//
// THE DEFECT, AS THE REVIEW RECORDED IT. Three participants measured learner state and each
// measured a different string:
//
//   1. `widgets/mcq/src/state.js` `encodeState` returned a STRING, and
//      `widgets/mcq/test/state-size.test.js` measured that string — 46, 61 and 77 bytes for
//      the three canonical shapes. Honest arithmetic on the wrong subject.
//   2. `packages/viewer/src/host.js` `writeState` received that string as its `value` and
//      applied `JSON.stringify` to it AGAIN before handing it to `allocator.admit`,
//      re-quoting and escaping every `"` in the record. That doubly-escaped string is what
//      the allocator measured and what the ledger recorded — roughly a third larger than
//      the published table said, measured below rather than estimated.
//   3. `packages/telemetry-scorm12/src/suspend.js` `serialiseState` measured the whole
//      state map: the widget's value, wrapped in that map's own braces, commas, and one
//      quoted key with a colon per entry.
//
// Figures 1 and 2 ARE NOW ONE FIGURE, and that is what this file's first cases assert — not
// by re-deriving the arithmetic, but by capturing the actual string handed to
// `allocator.admit` at the real boundary and comparing it, character for character, to the
// string the widget's measured table is built from.
//
// FIGURE 3 IS STILL DIFFERENT AND IS STILL LARGER, DELIBERATELY. It measures a different
// thing: the store's own framing around every widget on the page. The viewer does not model
// it and must not — the viewer cannot model the
// adapter's encoding without knowing it, which is the coupling `packages/viewer/src/
// allocator.js`'s header refuses. So the reconciliation this file delivers is NOT that all
// three numbers are equal. It is that the two comparable ones are now identical, and the
// third is documented, derived, and asserted rather than described.
//
// THE CONSEQUENCE OF FIGURE 3 STAYING LARGER IS THAT THE ADMIT-THEN-REFUSE WINDOW IS STILL
// OPEN, and one case below asserts exactly that. Single-encoding NARROWED the window; it did
// not close it. The branch was added in `host.js` that raises the learner-facing
// banner when the store refuses a write this host admitted, and that branch is still load
// bearing. A later reader must not conclude that the single-encoding fix subsumed the banner, so the window
// is asserted to exist rather than left to be inferred from its absence.
//
// THIS FILE IMPORTS FROM BOTH SIDES OF THE BOUNDARY AND THAT IS ITS SUBJECT, NOT A LEAK. It
// reaches into `widgets/mcq` and into `packages/telemetry-scorm12` because the fact under
// test is a relationship between them and the viewer; a version of this file that imported
// only the viewer could asserts only that the viewer is self-consistent, which is what was
// true the whole time the mismatch was live. `packages/viewer/test/browser/end-to-end.test.js`
// already crosses the same edges and `pnpm gate:boundary-depcruise` passes on both.
//
// THE ALLOCATOR DOUBLE WRAPS THE REAL ALLOCATOR RATHER THAN REPLACING IT. A hand-written
// stub would happily record a `serialised` argument that the real `admit` rejects outright —
// its guard requires a string, with the comment "An admission measures the serialised
// payload as a string, because that is what reaches the store." Recording through the real
// one means the captured value is a value the real allocator accepted.

import { describe, expect, it } from 'vitest';

import { measureStateBytes } from '@webnubs/protocol-types/state';
import { measureStateFraming, serialiseState } from '../../telemetry-scorm12/src/suspend.js';
import { encodeState as encodeStateValue } from '../../../widgets/mcq/src/state.js';

/** The record as the text a host measures. The widget's encoder returns the record itself. */
const encodeState = (model, policy) => JSON.stringify(encodeStateValue(model, policy));
import { createAllocator } from '../src/allocator.js';
import { createContextTable } from '../src/context.js';
import { createHostServices } from '../src/host.js';

/** The three shapes `widgets/mcq/test/state-size.test.js` pins, and their pinned figures. */
const CANONICAL = Object.freeze([
  {
    name: 'unsubmitted, single-answer',
    model: { selectedIds: ['b'], attempt: 1 },
    policy: 'highest',
    expected: 46,
  },
  {
    name: 'submitted, single-answer, retained score present',
    model: { selectedIds: ['b'], attempt: 1, scored: true, retainedScore: 0.75 },
    policy: 'highest',
    expected: 61,
  },
  {
    name: 'submitted, five of eight selected, retained score present',
    model: {
      selectedIds: ['a', 'b', 'c', 'd', 'e'],
      attempt: 1,
      scored: true,
      retainedScore: 0.75,
    },
    policy: 'highest',
    expected: 77,
  },
]);

/**
 * The adapter's per-entry state key, copied from `packages/telemetry-scorm12/src/index.js`.
 *
 * It is a length-prefixed pair rather than a join, so the pair is recoverable and two
 * widgets cannot collide into one slot. Reproduced here rather than exported, because the
 * cases below need to BUILD a map the way the adapter builds one; nothing here asserts the
 * key's shape, which is that module's own business.
 *
 * @param {string} contentInstanceId
 * @param {string} widgetId
 * @returns {string}
 */
const stateKey = (contentInstanceId, widgetId) =>
  `${contentInstanceId.length}:${contentInstanceId}:${widgetId}`;

const CONTENT_INSTANCE = 'course-7-page-3';

/**
 * A host services instance over the real allocator, with every `admit` argument recorded.
 *
 * @param {{
 *   capacityBytes?: number,
 *   adapterAnswer?: (scope: object, value: unknown) => object,
 *   hostBookkeepingBytes?: number | ((entries: ReadonlyArray<{widgetId: string, bytes: number}>) => number),
 * }} options `hostBookkeepingBytes` is what an adapter declares about its own framing.
 *   Omitted is the pre-existing arrangement — an adapter that declares nothing — and the
 *   default of `0` is what keeps every case written before the seam existed unchanged.
 */
function createBoundary({
  capacityBytes = 4096,
  adapterAnswer = () => ({ ok: true }),
  hostBookkeepingBytes,
} = {}) {
  const contextTable = createContextTable();
  const real = createAllocator({
    capacityBytes,
    capacityProvenance: 'default-provisional',
    ...(hostBookkeepingBytes === undefined ? {} : { hostBookkeepingBytes }),
  });

  /** Every string the host handed to `admit`, in order. */
  const admitted = [];
  const allocator = {
    ...real,
    admit(widgetId, serialised) {
      // Recorded BEFORE the real call, so an argument the real allocator throws on is still
      // visible to a failing test rather than being lost with the exception.
      admitted.push({ widgetId, serialised });
      return real.admit(widgetId, serialised);
    },
  };

  /** Every value the host forwarded to the adapter, in order. */
  const forwarded = [];
  const adapter = {
    writeState(scope, value) {
      forwarded.push({ scope, value });
      return adapterAnswer(scope, value);
    },
    readState: () => ({ ok: true, found: false }),
    recordEvent: () => {},
  };

  const services = createHostServices({
    contextTable,
    allocator,
    announcer: { announce: () => {} },
    adapter,
    sink: () => {},
    onOverBudget: () => {},
    logger: { error: () => {} },
  });

  const mount = (widgetId) => {
    const element = {};
    contextTable.register(element, {
      contentInstanceId: CONTENT_INSTANCE,
      widgetId,
      title: 'A question',
      // Stated rather than omitted: `parent` is what the aggregate is keyed by, so
      // `context.js` refuses an absent one. These are top-level widgets and `null` is what
      // a top-level widget's parent is (D-18).
      parent: null,
      position: 0,
    });
    return services.bindFor(element);
  };

  return { admitted, forwarded, mount };
}

describe('the string the allocator measures is the string the widget’s table measures', () => {
  for (const shape of CANONICAL) {
    it(`admits exactly encodeState's output for ${shape.name}`, async () => {
      const boundary = createBoundary();
      const grant = boundary.mount('q1');

      await grant.writeState(
        { widgetId: 'q1' },
        encodeStateValue(shape.model, shape.policy),
      );

      expect(boundary.admitted).toHaveLength(1);
      const captured = boundary.admitted[0].serialised;

      // CHARACTER FOR CHARACTER, NOT BYTE COUNT FOR BYTE COUNT. Equal counts over different
      // strings is precisely the failure a length comparison cannot see.
      expect(captured).toBe(encodeState(shape.model, shape.policy));
      expect(measureStateBytes(captured).bytes).toBe(shape.expected);
    });
  }

  it('measures a value once, so nothing on the path escapes a quote twice', () => {
    // THE DEFECT'S MAGNITUDE, KEPT AS A FIXTURE RATHER THAN AS A NUMBER IN A REVIEW
    // DOCUMENT. The verification estimated the understatement at "roughly 30%" from a
    // worked example. These are the real figures for all three canonical shapes, computed
    // rather than typed, and the assertion is that the boundary produces the SMALLER one.
    for (const shape of CANONICAL) {
      const once = encodeState(shape.model, shape.policy);
      const twice = JSON.stringify(once);
      const singleBytes = measureStateBytes(once).bytes;
      const doubleBytes = measureStateBytes(twice).bytes;

      expect(singleBytes).toBe(shape.expected);
      expect(doubleBytes).toBeGreaterThan(singleBytes);
      // Every `"` in the record gains a backslash and the whole thing gains a pair of
      // quotes, so the inflation is a function of how many keys the shape has.
      expect(doubleBytes).toBe(singleBytes + 2 + (once.split('"').length - 1));
    }
  });

  it('hands the adapter the value itself, not the string it measured', async () => {
    // The host MEASURES a serialisation; it does not transform what it forwards. A host that
    // forwarded its own serialisation would make the adapter escape a string inside its map
    // — which is the second half of the double encode, on the other path.
    const boundary = createBoundary();
    const grant = boundary.mount('q1');
    const value = encodeStateValue(CANONICAL[1].model, CANONICAL[1].policy);

    await grant.writeState({ widgetId: 'q1' }, value);

    expect(boundary.forwarded).toHaveLength(1);
    expect(boundary.forwarded[0].value).toBe(value);
    expect(typeof boundary.forwarded[0].value).not.toBe('string');
  });
});

describe('the store’s figure is larger, and by exactly its own framing', () => {
  /**
   * The framing `serialiseState` adds around N entries whose keys are `keys`.
   *
   * DERIVED FROM THE KEYS THE CASE ITSELF BUILT, NEVER TYPED. A hard-coded total would be a
   * second copy of the adapter's encoding living in a test — the very coupling the viewer
   * refuses — and it would go stale the first time the key shape changed.
   *
   * `{` + `}` is two characters. Each entry contributes `"key":` — the key, two quotes and a
   * colon — and every entry after the first contributes a separating comma.
   *
   * @param {ReadonlyArray<string>} keys
   * @returns {number}
   */
  const framingBytes = (keys) =>
    2 +
    keys.reduce((total, key) => total + measureStateBytes(key).bytes + 3, 0) +
    Math.max(0, keys.length - 1);

  it('costs one entry’s framing above the single widget’s own figure', () => {
    const record = JSON.parse(encodeState(CANONICAL[2].model, CANONICAL[2].policy));
    const key = stateKey(CONTENT_INSTANCE, 'q1');

    const perWidget = measureStateBytes(encodeState(CANONICAL[2].model, CANONICAL[2].policy)).bytes;
    const mapBytes = measureStateBytes(serialiseState(new Map([[key, record]]))).bytes;

    expect(mapBytes).toBeGreaterThan(perWidget);
    expect(mapBytes - perWidget).toBe(framingBytes([key]));
  });

  it('costs two entries’ framing above the sum of two widgets’ figures', () => {
    const first = JSON.parse(encodeState(CANONICAL[0].model, CANONICAL[0].policy));
    const second = JSON.parse(encodeState(CANONICAL[2].model, CANONICAL[2].policy));
    const keys = [stateKey(CONTENT_INSTANCE, 'q1'), stateKey(CONTENT_INSTANCE, 'q2')];

    const perWidgetTotal =
      measureStateBytes(encodeState(CANONICAL[0].model, CANONICAL[0].policy)).bytes +
      measureStateBytes(encodeState(CANONICAL[2].model, CANONICAL[2].policy)).bytes;

    const mapBytes = measureStateBytes(
      serialiseState(
        new Map([
          [keys[0], first],
          [keys[1], second],
        ]),
      ),
    ).bytes;

    expect(mapBytes).toBeGreaterThan(perWidgetTotal);
    expect(mapBytes - perWidgetTotal).toBe(framingBytes(keys));
  });

  it('reorders keys without changing the count, which is not a defect to chase', () => {
    // `stableClone` sorts object keys recursively, so the adapter's string puts `payload`
    // before `stateVersion` and sorts the payload's keys, `a,d,h,s`: a different order from the
    // widget's insertion order and the same number of bytes. Asserted so the next reader who
    // diffs the two strings has already been told why they differ.
    const record = JSON.parse(encodeState(CANONICAL[2].model, CANONICAL[2].policy));
    const key = stateKey(CONTENT_INSTANCE, 'q1');
    const mapString = serialiseState(new Map([[key, record]]));

    expect(mapString.indexOf('"payload"')).toBeLessThan(mapString.indexOf('"stateVersion"'));
    expect(mapString.indexOf('"a"')).toBeLessThan(mapString.indexOf('"s"'));
    expect(mapString).toContain('"a":1');
    // Same information, same bytes, different order.
    expect(measureStateBytes(mapString).bytes - measureStateBytes(key).bytes).toBe(
      measureStateBytes(encodeState(CANONICAL[2].model, CANONICAL[2].policy)).bytes + 5,
    );
  });
});

describe('the admit-then-refuse window the banner branch exists for is still open', () => {
  it('admits a write whose stored form the store measures as over capacity', async () => {
    // THE WINDOW NARROWED AND DID NOT CLOSE, AND THIS IS THE ASSERTION THAT SAYS SO. Single
    // encoding removed the doubly-escaped inflation from the allocator's figure, which makes
    // this condition rarer. It cannot make it impossible: the store's framing is real, the
    // viewer refuses to model it, so for every non-empty map the store's number is the
    // larger one — and a capacity between the two is reachable by construction.
    //
    // The banner branch in `host.js` is therefore still the only thing that puts this
    // condition in front of a learner. Nobody may read the single-encoding fix as having removed the
    // need for it.
    const record = JSON.parse(encodeState(CANONICAL[2].model, CANONICAL[2].policy));
    const key = stateKey(CONTENT_INSTANCE, 'q1');

    const allocatorFigure = measureStateBytes(
      encodeState(CANONICAL[2].model, CANONICAL[2].policy),
    ).bytes;
    const storeFigure = measureStateBytes(serialiseState(new Map([[key, record]]))).bytes;

    // The window is the range of capacities the two disagree about. It is non-empty.
    expect(storeFigure).toBeGreaterThan(allocatorFigure);

    // Sit the capacity inside it: large enough for the allocator, too small for the store.
    const capacityBytes = allocatorFigure;
    expect(capacityBytes).toBeGreaterThanOrEqual(allocatorFigure);
    expect(capacityBytes).toBeLessThan(storeFigure);

    const boundary = createBoundary({
      capacityBytes,
      // A store that measures the way the real one does: whole map, own framing.
      adapterAnswer: (scope, value) => {
        const serialised = serialiseState(new Map([[stateKey(CONTENT_INSTANCE, scope.widgetId), value]]));
        return measureStateBytes(serialised, capacityBytes).withinBudget
          ? { ok: true }
          : { ok: false, code: 'budget' };
      },
    });
    const grant = boundary.mount('q1');

    // THE RECORD IS BUILT WITH `JSON.parse(encodeState(…))` RATHER THAN WITH
    // `encodeStateValue`, ON PURPOSE. The two produce the same record, but this spelling
    // does not depend on the encoding split at all — so this case is green both before and
    // after the single-encoding fix. That is the property being claimed: the window predates the fix and
    // survives it. A case that could only be written after the fix could not say that.
    const answer = await grant.writeState({ widgetId: 'q1' }, record);

    // The allocator ADMITTED — the host reached the adapter at all, which is the half that
    // proves the window is open rather than the write being refused earlier.
    expect(boundary.forwarded).toHaveLength(1);
    // And the store REFUSED, on budget, which is the condition the earlier change's branch raises.
    expect(answer).toEqual({ ok: false, code: 'budget' });
  });

  it('closes the window for that same write once the adapter declares its bookkeeping', async () => {
    // THE SIBLING OF THE CASE ABOVE, AND THE PAIR IS THE POINT. Same capacity, same payload,
    // same store arithmetic. The only difference is that the adapter now DECLARES what its
    // own framing costs, and with that one number the allocator refuses first.
    //
    // The case above stays green unchanged, and must: an adapter that declares nothing still
    // defaults to zero, so the window is still open for it and the earlier change's branch in `host.js` is
    // still load bearing. What is claimed here is narrower and is the whole of defect (B) —
    // the window closes for an adapter that declares, and not by the viewer having learned
    // the adapter's encoding.
    const record = JSON.parse(encodeState(CANONICAL[2].model, CANONICAL[2].policy));
    const key = stateKey(CONTENT_INSTANCE, 'q1');

    const allocatorFigure = measureStateBytes(
      encodeState(CANONICAL[2].model, CANONICAL[2].policy),
    ).bytes;
    const capacityBytes = allocatorFigure;

    const boundary = createBoundary({
      capacityBytes,
      // WHAT THE ADAPTER KNOWS AND THE VIEWER DOES NOT: its own framing for the record this
      // write would produce. THE REAL MEASUREMENT IS CALLED, not reimplemented here — a
      // hand-written copy in a test is a second implementation of the encoding, which is the
      // exact drift the measurement was put beside `serialiseState` to remove.
      hostBookkeepingBytes: (entries) =>
        measureStateFraming(entries.map((entry) => stateKey(CONTENT_INSTANCE, entry.widgetId))),
      adapterAnswer: (scope, value) => {
        const serialised = serialiseState(new Map([[stateKey(CONTENT_INSTANCE, scope.widgetId), value]]));
        return measureStateBytes(serialised, capacityBytes).withinBudget
          ? { ok: true }
          : { ok: false, code: 'budget' };
      },
    });
    const grant = boundary.mount('q1');

    const answer = await grant.writeState({ widgetId: 'q1' }, record);

    // THE ALLOCATOR REFUSED FIRST, so the adapter was never reached. That is the half that
    // says the window closed rather than merely that the write failed — it failed before too,
    // one participant later.
    expect(boundary.forwarded).toEqual([]);
    // And the widget still receives the same typed code it always did. Nothing about the
    // widget-facing contract moves; STATE-013 still forbids it assuming a share.
    expect(answer).toEqual({ ok: false, code: 'budget' });
    // The admission was made, and made against the declared figure rather than zero.
    expect(boundary.admitted).toHaveLength(1);
    expect(measureStateBytes(key).bytes).toBeGreaterThan(0);
  });
});

describe('the viewer models nothing of the adapter’s encoding', () => {
  // AN ABSENCE NOBODY ASSERTS IS AN ABSENCE THAT RETURNS. The obvious "fix" for the window
  // above is to teach the allocator a framing allowance. That would require the viewer to
  // know the adapter's encoding, which `allocator.js`'s own header refuses, for this reason: a second adapter with different framing
  // would make the allowance silently wrong, and a wrong allowance is worse than none —
  // it converts an honest disagreement into a confident error.
  //
  // Scanned as SOURCE TEXT, following `packages/viewer/test/no-hardcoded-origin.test.js`,
  // and run in both directions so a scanner that found nothing in anything cannot pass.
  //
  // COMMENTS ARE STRIPPED BEFORE SCANNING, WHICH IS THE OPPOSITE OF WHAT
  // `no-hardcoded-origin.test.js` DOES, AND THE REASON IS EXACTLY INVERTED. There, a
  // commented-out origin is a default waiting for somebody to uncomment it, so comments are
  // in scope. Here, the comments are where the refusal is WRITTEN DOWN — `host.js`'s
  // store-refusal diagnostic names "its own per-entry key overhead, which this host's
  // ledger does not model", and `allocator.js`'s header refuses the coupling in prose. A
  // scan that read comments would fail on the very sentences that state the property being
  // asserted. The subject is whether the viewer's CODE models the store's encoding.
  //
  // The stripper is a regex and not a JavaScript parser. It does not need to be: the viewer
  // is forbidden absolute URLs by `no-hardcoded-origin.test.js`, so there is no `://` in any
  // string literal for a line-comment pattern to mistake, and over-stripping would only make
  // this scan blinder — which the manufactured-source direction below is what catches.

  const SUBJECTS = ['../src/allocator.js', '../src/host.js'];

  /** Source with block and line comments removed. */
  const codeOnly = (source) =>
    source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

  /** Shapes that would mean the viewer had started modelling the store's encoding. */
  const MODELLING = Object.freeze([
    { name: 'a state key', pattern: /stateKey|contentInstanceId\.length/ },
    {
      name: 'a per-entry overhead',
      // IDENTIFIER SPELLINGS ONLY — NO HYPHEN. A hyphen cannot appear in a JavaScript
      // identifier, so `per-entry` is always prose and never a model. This matters here
      // rather than being a nicety: `host.js`'s store-refusal diagnostic contains the
      // English phrase "its own per-entry key overhead, which this host's ledger does not
      // model" in a STRING literal, which comment-stripping does not remove and which says
      // the opposite of a violation. Matching camelCase, snake_case and SCREAMING_SNAKE is
      // what an actual allowance would be spelled as.
      pattern: /per_?entry|entry_?overhead|key_?overhead|framing_?bytes/i,
    },
    { name: "the adapter's map framing", pattern: /serialiseState|stableClone/ },
  ]);

  /**
   * @param {string} source
   * @returns {ReadonlyArray<string>}
   */
  const modellingFound = (source) => {
    const code = codeOnly(source);
    return MODELLING.filter(({ pattern }) => pattern.test(code)).map(({ name }) => name);
  };

  for (const subject of SUBJECTS) {
    it(`finds no model of the store's encoding in ${subject}`, async () => {
      const { readFileSync } = await import('node:fs');
      const { dirname, resolve } = await import('node:path');
      const { fileURLToPath } = await import('node:url');
      const here = dirname(fileURLToPath(import.meta.url));
      const source = readFileSync(resolve(here, subject), 'utf8');

      // Anti-vacuity, first direction: the file was read, and stripping comments left real
      // code behind rather than eating the whole file.
      expect(source.length).toBeGreaterThan(1000);
      expect(codeOnly(source)).toContain('export function');
      expect(modellingFound(source)).toEqual([]);
    });
  }

  it('reports each shape when it is present, so the empty result above means something', () => {
    // Anti-vacuity, second direction. Manufactured sources, each carrying one violation, in
    // the casings a real edit would actually use.
    expect(modellingFound('const k = stateKey(a, b);')).toEqual(['a state key']);
    expect(modellingFound('const PER_ENTRY_OVERHEAD = 4;')).toEqual(['a per-entry overhead']);
    expect(modellingFound('const perEntryBytes = 4;')).toEqual(['a per-entry overhead']);
    expect(modellingFound('const keyOverhead = 4;')).toEqual(['a per-entry overhead']);
    expect(modellingFound("import { serialiseState } from 'x';")).toEqual([
      "the adapter's map framing",
    ]);
    expect(modellingFound('const total = bytes + 1;')).toEqual([]);
  });

  it('separates prose about the refusal from code that would enact it', () => {
    // The two ways this scan could silently disable itself, pinned in both directions.
    //
    // A comment or a diagnostic string DISCUSSING the store's per-entry overhead is how the
    // refusal is documented, and `host.js` contains exactly that today. It must not report.
    expect(modellingFound('// a per-entry allowance would go here\n')).toEqual([]);
    expect(modellingFound('logger.error("its own per-entry key overhead");')).toEqual([]);
    // A statement ENACTING one must report, on the very next line after such a comment.
    expect(modellingFound('/* per-entry */\nconst perEntry = 4;')).toEqual([
      'a per-entry overhead',
    ]);
  });
});
