// The chain, in front of the person whose document it changed (MIGRATE-046).
//
// WHY A REAL BROWSER FOR MOST OF IT. Three of the properties below are properties of
// a rendered document and of nothing else: that the notice is ABSENT rather than
// empty when nothing migrated, that the chain rows are not in the document until the
// disclosure is expanded, and that a twenty-step chain leaves the collapsed notice
// exactly as tall as a three-step one. The last is a measurement, and an approximated
// document answers every measurement with zero — which would make it pass on a notice
// that rendered nothing at all.
//
// THE FIRST ASSERTION IS THE ANTI-VACUITY ONE, and it is the one this file would
// otherwise be most at risk from. Every interesting assertion here is about a chain
// being rendered; a summariser that returned no rows, or a template whose `v-for` had
// been broken, would satisfy "no rows are in the tree while collapsed", "the collapsed
// notice does not grow", and half of the rest, and would report a clean run. So a
// three-step chain is expanded and its three rows are counted before anything else is
// concluded.

import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick } from 'vue';
import { FormRoot } from '../src/components.js';
import { CHROME_EN, summariseChain } from '../src/index.js';

const WIDE = Object.freeze({ width: 1024, height: 800 });

/** A schema with one ordinary field, so the form has something to render beside the notice. */
function schema() {
  return {
    type: 'object',
    required: ['title'],
    properties: {
      title: {
        type: 'string',
        'x-grout': { field: 'string', label: 'deck.title.label', order: 10 },
      },
    },
  };
}

/**
 * One applied step.
 *
 * @param {number} version The revision applying it PRODUCES (MIGRATE-002).
 * @param {{lossy?: boolean, changelog?: string}} [options]
 * @returns {object}
 */
const applied = (version, options = {}) => ({
  kind: 'applied',
  fromVersion: version - 1,
  toVersion: version,
  changelog: options.changelog ?? `Changed something on the way to revision ${version}.`,
  lossy: options.lossy ?? false,
});

/** A three-step chain, the middle one lossy. */
const THREE_STEPS = Object.freeze([
  applied(2),
  applied(3, { lossy: true, changelog: 'Collapsed two properties into one list.' }),
  applied(4),
]);

/**
 * Mount a ready form carrying a chain.
 *
 * @param {object} [props]
 * @returns {object}
 */
function mount(props = {}) {
  const Harness = defineComponent({
    name: 'MigrationNoticeHarness',
    setup: () => () =>
      h(FormRoot, {
        formSchema: schema(),
        ready: true,
        catalogs: { field: { bundle: { 'deck.title.label': 'Deck title' } } },
        ...props,
      }),
  });
  return render(Harness);
}

const notice = () => document.querySelector('.wn-migration');
const disclosure = () => document.querySelector('.wn-migration__disclosure');
const steps = () => [...document.querySelectorAll('.wn-migration__step')];
const liveRegion = () => document.querySelector('.wn-live-region');

/** Expand the disclosure and let the rows arrive. */
async function expand() {
  disclosure().click();
  await nextTick();
  await nextTick();
}

/**
 * The announcement queue writes one message per TASK, deliberately — a microtask
 * would coalesce, which is the distinction `test/announce.test.js` exists to make. So
 * observing an announcement means crossing a real task boundary rather than awaiting
 * a tick.
 *
 * @returns {Promise<void>}
 */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the chain renders before anything is concluded about it', () => {
  it('renders three rows for a three-step chain once expanded', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: THREE_STEPS });

    expect(notice()).not.toBeNull();
    await expand();
    expect(steps()).toHaveLength(3);
  });
});

describe('the notice appears only when something happened', () => {
  it('renders no notice element at all for an empty chain', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: [] });

    // ABSENCE, NOT EMPTINESS. MIGRATE-028 makes an empty chain the report for a
    // document that did not migrate, and an "up to date" banner on every open is what
    // teaches an author to dismiss the notice that matters. Asserting on the element's
    // text content would pass for a notice rendered with nothing in it.
    expect(notice()).toBeNull();
    expect(document.querySelector('.wn-migration__heading')).toBeNull();

    // The complement, so the absence is evidence about the chain rather than about a
    // form that failed to render.
    expect(document.querySelector('.wn-control')).not.toBeNull();
  });

  it('renders no notice when the chain is not an array', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: undefined });
    expect(notice()).toBeNull();
  });
});

describe('the heading names the revisions the content moved between', () => {
  it('names both endpoints of a completed chain', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: THREE_STEPS });

    const heading = document.querySelector('.wn-migration__heading-text').textContent;
    // Asserted against the RESOLVED catalog string rather than against a hand-typed
    // sentence, so a copy edit is not a failing test here and a wrong SUBSTITUTION is.
    expect(heading).toBe(
      CHROME_EN['studio.migration.heading'].replace('{from}', '1').replace('{to}', '4'),
    );
    expect(heading).toContain('1');
    expect(heading).toContain('4');
  });

  it('names no revision at all when an endpoint was never a revision', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    // The earlier change's runner reports a non-integer endpoint as `ahead-of-schema` with
    // fromVersion and toVersion of ZERO — sentinels, because MIGRATE-020 requires two
    // integers and there were none — carrying the arrived values beside them. A notice
    // that rendered the sentinels would tell an author their content was updated FROM
    // VERSION 0, which ENVELOPE-029 makes impossible.
    mount({
      warnings: [
        {
          kind: 'ahead-of-schema',
          fromVersion: 0,
          toVersion: 0,
          declaredValue: 'three',
          targetValue: 4,
        },
      ],
    });

    const heading = document.querySelector('.wn-migration__heading-text').textContent;
    expect(heading).toBe(CHROME_EN['studio.migration.heading.unreadable']);
    expect(heading).not.toContain('0');

    await expand();
    // The values that actually arrived, unrepaired (MIGRATE-027).
    expect(steps()[0].textContent).toContain('three');
  });
});

describe('the count reads in the right plural', () => {
  it('resolves a different string for one change and for three', async () => {
    await page.viewport(WIDE.width, WIDE.height);

    mount({ warnings: [applied(2)] });
    const one = document.querySelector('.wn-migration__body').textContent;
    document.body.replaceChildren();

    mount({ warnings: THREE_STEPS });
    const three = document.querySelector('.wn-migration__body').textContent;

    expect(one).toBe(CHROME_EN['studio.migration.body.one'].replace('{n}', '1'));
    expect(three).toBe(CHROME_EN['studio.migration.body.other'].replace('{n}', '3'));
    // The two catalog rows are different strings, so a resolver that ignored the count
    // and always took `.other` is a failing test rather than a sentence that reads
    // "1 changes were applied".
    expect(one).not.toBe(three);
  });

  it('says nothing was changed rather than counting zero', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: [{ kind: 'gap', fromVersion: 2, toVersion: 3 }] });

    const body = document.querySelector('.wn-migration__body').textContent;
    expect(body).toBe(CHROME_EN['studio.migration.body.none']);
    expect(body).not.toContain('0');
  });
});

describe('a lossy step says so in words', () => {
  it('carries the word for lossy as text in its own row', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: THREE_STEPS });
    await expand();

    const lossyRows = [...document.querySelectorAll('.wn-migration__lossy')];
    expect(lossyRows).toHaveLength(1);

    // ON TEXT CONTENT, NOT ON STYLE (1.4.1). The assertion is deliberately blind to
    // every colour in the row: removing all colour from the notice must leave the
    // state distinguishable, and the only thing that survives that is the word.
    expect(lossyRows[0].textContent.trim()).toBe(CHROME_EN['studio.migration.lossy']);
    expect(lossyRows[0].closest('.wn-migration__step')).toBe(steps()[1]);

    // The complement: the two steps that declared themselves lossless carry no such
    // row, so the presence above is evidence about the declaration rather than about a
    // row this template always draws.
    expect(steps()[0].querySelector('.wn-migration__lossy')).toBeNull();
    expect(steps()[2].querySelector('.wn-migration__lossy')).toBeNull();
  });

  it('reports a declared lossy step on a run where nothing was lost', () => {
    // `lossy` is a declaration about the RECORD (MIGRATE-005) and never an observation
    // about the run, so nothing in the summariser may derive it. Asserted against the
    // pure summariser as well as in the document, because this is the one property a
    // renderer cannot be wrong about on its own.
    const summary = summariseChain([applied(2, { lossy: true })]);
    expect(summary.rows[0].lossy).toBe(true);
    expect(summary.lossyCount).toBe(1);
    // And the shortcut that would look identical on every fixture anybody writes: a
    // truthiness test would report the string "false" as a loss the author was never
    // warned about by its declarer.
    expect(summariseChain([{ ...applied(2), lossy: 'false' }]).rows[0].lossy).toBe(false);
  });
});

describe('the chain is behind a disclosure', () => {
  it('is collapsed on first render and its rows are not in the tree', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: THREE_STEPS });

    expect(disclosure().getAttribute('aria-expanded')).toBe('false');
    // REMOVED, NOT HIDDEN. A `v-show` row is still in the accessibility tree under
    // some arrangements and is still measured; an assertion on visibility would pass
    // for both and the difference is what a screen reader meets.
    expect(steps()).toHaveLength(0);
    expect(disclosure().textContent).toContain(CHROME_EN['studio.migration.show']);

    await expand();
    expect(disclosure().getAttribute('aria-expanded')).toBe('true');
    expect(disclosure().textContent).toContain(CHROME_EN['studio.migration.hide']);
    expect(document.getElementById(disclosure().getAttribute('aria-controls'))).not.toBeNull();
  });

  it('stays one heading and one line however long the chain is', async () => {
    await page.viewport(WIDE.width, WIDE.height);

    mount({ warnings: THREE_STEPS });
    const short = notice().getBoundingClientRect().height;
    document.body.replaceChildren();

    const twenty = Array.from({ length: 20 }, (unused, index) => applied(index + 2));
    mount({ warnings: twenty });
    const long = notice().getBoundingClientRect().height;

    // MEASURED, and equal. UI-SPEC E4's `overflow` row: a chain of any length collapses
    // behind the disclosure, and the notice itself stays a heading plus a one-line
    // summary. A notice that grew with the chain would displace the whole form on open.
    expect(long).toBeGreaterThan(0);
    expect(long).toBe(short);

    await expand();
    expect(steps()).toHaveLength(20);
    expect(notice().getBoundingClientRect().height).toBeGreaterThan(long);
  });
});

describe('a step that did not complete is reported, and the form still opened', () => {
  it('renders the failed step with its reason beside a rendered form', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({
      warnings: [
        applied(2),
        {
          kind: 'failed',
          fromVersion: 2,
          toVersion: 3,
          changelog: 'Split the answer key into its own list.',
          reason: 'TypeError: Cannot read properties of undefined',
        },
      ],
    });

    // The whole point of the runner being total: the chain stopped and the editor
    // opened anyway. If this assertion ever fails, the notice has become a gate.
    expect(document.querySelector('.wn-control')).not.toBeNull();

    const heading = document.querySelector('.wn-migration__heading-text').textContent;
    expect(heading).toBe(
      CHROME_EN['studio.migration.heading.incomplete'].replace('{from}', '1').replace('{to}', '3'),
    );

    await expand();
    expect(steps()).toHaveLength(2);
    expect(steps()[1].textContent).toContain('TypeError: Cannot read properties of undefined');
    // The changelog is carried VERBATIM (MIGRATE-021), including for a step that
    // raised — it is read before the transform is called for exactly this reason.
    expect(steps()[1].textContent).toContain('Split the answer key into its own list.');
  });

  it('renders a row for a kind this build has no name for', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    // A sixth `kind` is a specification minor and not an edit to a consumer — but a
    // consumer that fell through on one would render the entry as NOTHING, and an
    // author would read a chain with a hole in it as a chain that was fine. So an
    // unrecognised kind still produces a row that says so.
    mount({ warnings: [{ kind: 'reticulated', fromVersion: 2, toVersion: 3 }] });

    await expand();
    expect(steps()).toHaveLength(1);
    expect(steps()[0].textContent).toContain(CHROME_EN['studio.migration.outcome.unknown']);
    expect(steps()[0].getBoundingClientRect().height).toBeGreaterThan(0);
  });
});

describe('the notice announces once, through the one live region', () => {
  it('writes the heading and the body into the region and adds no second one', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: THREE_STEPS });

    // Nothing yet: every write lands in a later task, including the first, so the
    // region exists in the document before text is put into it.
    expect(liveRegion().textContent).toBe('');

    await nextTask();
    const announced = liveRegion().textContent;
    expect(announced).toContain(document.querySelector('.wn-migration__heading-text').textContent);
    expect(announced).toContain(document.querySelector('.wn-migration__body').textContent);

    // A-4: exactly one region for the whole editor. A notice that had added
    // `role="alert"` to its own surface would be a second one.
    expect(document.querySelectorAll('[aria-live], [role="alert"], [role="status"]')).toHaveLength(
      1,
    );
  });

  it('announces nothing when there was no chain', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ warnings: [] });
    await nextTask();
    expect(liveRegion().textContent).toBe('');
  });
});
