// One live region, one announcement at a time, and one call site into the validator.
//
// THE QUEUE CASE IS THE REASON THIS FILE IS IN A BROWSER. A11Y-007's requirement is
// that two announcements never share a task, and the failure it prevents is
// invisible everywhere except in the platform's own scheduling: two writes to one
// region within a task are ONE mutation, the reader speaks the last text, and the
// first message is never spoken at all. Every state assertion about the queue would
// pass on an implementation that wrote both immediately. What distinguishes them is
// the sequence of values the region actually held, observed across task boundaries —
// which is what the case below records.
//
// ANTI-VACUITY FIRST, AND IT IS THE ONE THAT MATTERS MOST HERE. Four of these five
// cases are absences: exactly one region, no per-field region, nothing while busy,
// no second import. An editor that announced NOTHING AT ALL satisfies three of them
// outright. So the first case proves a message reaches the region before anything is
// concluded from a region that stayed empty.

import { describe, expect, it, beforeEach } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, reactive } from 'vue';
import { FormRoot } from '../src/components.js';

const WIDE = Object.freeze({ width: 1024, height: 800 });

/**
 * Every element the platform treats as a live region.
 *
 * THE ROLES ARE LISTED ALONGSIDE THE ATTRIBUTE, DELIBERATELY. `role="status"`,
 * `role="alert"`, `role="log"`, `role="marquee"` and `role="timer"` each carry an
 * IMPLICIT live-region semantic, so a check that looked only for `aria-live` would
 * report one region on a form whose error paragraphs all carried `role="alert"` —
 * which is the exact implementation A-4 forbids, and the exact one a developer
 * reaches for first.
 */
const LIVE_SELECTOR =
  '[aria-live], [role="status"], [role="alert"], [role="log"], [role="marquee"], [role="timer"]';

const liveRegions = () =>
  [...document.querySelectorAll(LIVE_SELECTOR)].filter(
    (node) => node.getAttribute('aria-live') !== 'off',
  );

/** A schema of several fields, so "exactly one region" is asserted against many errors. */
function schemaOf(count) {
  return {
    type: 'object',
    required: Array.from({ length: count }, (_, index) => `f${index}`),
    properties: Object.fromEntries(
      Array.from({ length: count }, (_, index) => [
        `f${index}`,
        {
          type: 'string',
          'x-grout': { field: 'string', label: `f${index}.label`, order: index * 10 },
        },
      ]),
    ),
  };
}

/** A verdict per field, each a DISTINCT string, so the sequence below is legible. */
const distinctVerdicts = (pointer) => `${pointer} is not valid.`;

function mount(props) {
  const Harness = defineComponent({
    name: 'LiveRegionHarness',
    setup: () => () => h(FormRoot, props),
  });
  return render(Harness);
}

/**
 * Submit the form and let the framework re-render.
 *
 * The await is what `chrome-builtin.test.js` learned the hard way: errors do not
 * exist until the framework has re-rendered, so a case that asserted immediately
 * would conclude the fields were valid and pass.
 */
async function publish() {
  document.querySelector('form').requestSubmit();
  await nextTick();
}

/** One turn of the task queue — the boundary A11Y-007 is specified in terms of. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  await page.viewport(WIDE.width, WIDE.height);
});

describe('a validation failure reaches the region at all', () => {
  it('puts non-empty text into the live region', async () => {
    // ANTI-VACUITY, FIRST. Three of the four cases below are satisfied by an editor
    // that announces nothing, which is also the commonest way this feature is
    // broken.
    mount({ formSchema: schemaOf(1), ready: true, validateField: distinctVerdicts });

    await publish();
    await nextTask();

    expect(liveRegions()).toHaveLength(1);
    expect(liveRegions()[0].textContent.trim()).toBe('f0.label: /f0 is not valid.');
  });
});

describe('there is exactly one live region', () => {
  it('renders one across a form whose fields are all invalid', async () => {
    mount({ formSchema: schemaOf(5), ready: true, validateField: distinctVerdicts });
    await publish();
    await nextTask();

    // The count, not "at least one". Several regions on a form is the failure, and
    // it is a failure that only shows up when more than one thing has gone wrong.
    expect(document.querySelectorAll('.wn-field__error').length).toBe(5);
    expect(liveRegions()).toHaveLength(1);
    expect(liveRegions()[0].getAttribute('aria-live')).toBe('polite');
  });

  it('gives no per-field error element a live-region role', async () => {
    mount({ formSchema: schemaOf(5), ready: true, validateField: distinctVerdicts });
    await publish();

    const errors = [...document.querySelectorAll('.wn-field__error')];
    expect(errors.length).toBe(5);

    const live = errors.filter((node) => node.matches(LIVE_SELECTOR)).map((node) => node.id);
    expect(live).toEqual([]);
  });

  it('renders the region outside the form, so it survives every whole-form state', () => {
    // Including the one where no form is drawn at all. A region that lived inside the
    // form would not exist in the could-not-be-built state, which is the state the
    // publish refusal and the migration notice both have to be announced against
    // later.
    mount({ formSchema: schemaOf(1), problem: { artifact: 'a', reason: 'b' }, ready: true });

    expect(document.querySelector('form')).toBeNull();
    expect(liveRegions()).toHaveLength(1);
  });
});

describe('two failures in one task', () => {
  it('produce two announcements across two tasks, in order, and never both in one', async () => {
    /*
     * THE OBSERVATION IS THE SEQUENCE OF VALUES THE REGION HELD, not its final value.
     * An implementation that wrote both messages immediately ends with the same text
     * as this one, and a screen reader would have spoken only the second. Recording
     * the region's content once per scheduled task is what tells the two apart.
     */
    const seen = [];
    const region = () => liveRegions()[0]?.textContent.trim() ?? '';

    /** @type {Array<() => void>} */
    const pending = [];
    // A schedule that DEFERS, exactly as the real one does, but hands the turn back
    // so the test can look at the region between writes. Running the callback
    // synchronously here would be the coalescing bug, written into the test.
    const schedule = (run) => pending.push(run);

    mount({
      formSchema: schemaOf(2),
      ready: true,
      validateField: distinctVerdicts,
      schedule,
    });

    // One task: the submit validates both fields, so both verdicts are enqueued
    // together.
    await publish();
    expect(document.querySelectorAll('.wn-field__error').length).toBe(2);
    // Nothing has been written yet — the first write is deferred too.
    expect(region()).toBe('');

    /*
     * Drain one scheduled turn at a time, recording the region's content WHEN IT
     * CHANGES and which turn changed it.
     *
     * On change rather than every turn, because the queue schedules one final turn
     * that finds nothing left and writes nothing — a reading taken unconditionally
     * would report the last message twice and say nothing about either property. The
     * content sequence with the turn it landed on is exactly the two things
     * A11Y-006 and A11Y-007 require: the order, and the separation.
     */
    let last = '';
    for (let turn = 0; pending.length > 0; turn += 1) {
      pending.shift()();
      await nextTick();
      if (region() !== last) {
        last = region();
        seen.push({ turn, text: last });
      }
    }

    // Two contents, in enqueue order, on two DIFFERENT turns. A coalescing
    // implementation produces one entry — the second message — and the first is never
    // spoken; an implementation that wrote both on one turn produces two entries
    // sharing a turn number.
    expect(seen).toEqual([
      { turn: 0, text: 'f0.label: /f0 is not valid.' },
      { turn: 1, text: 'f1.label: /f1 is not valid.' },
    ]);
  });
});

describe('while the form is busy', () => {
  /*
   * WHAT THIS CASE ESTABLISHES AND WHAT IT DOES NOT, stated because the distinction
   * was measured rather than guessed.
   *
   * The `enabled` gate in `src/announce.js` was deliberately removed to see whether
   * this case would notice. It did not. A busy form renders no fields, so a publish
   * attempt validates nothing and there is nothing to announce whether the gate is
   * there or not — the case is true, and it is not evidence about the gate.
   *
   * It is kept because the property it DOES assert is UI-SPEC E1's and is worth
   * having: the busy form is silent, and the same form is not silent once ready. The
   * gate itself is asserted in `test/announce.test.js`, against the function, where
   * it can be exercised without a form in the way.
   */
  it('announces nothing, and the same form does once it is ready', async () => {
    const state = reactive({ ready: false });
    const Harness = defineComponent({
      name: 'BusyHarness',
      setup: () => () =>
        h(FormRoot, {
          formSchema: schemaOf(2),
          ready: state.ready,
          validateField: distinctVerdicts,
        }),
    });
    render(Harness);

    // The busy form still has a region — it is outside the state branches — and the
    // region is empty. Asserting the region EXISTS first is what stops this case
    // passing because the selector matched nothing.
    expect(liveRegions()).toHaveLength(1);

    document.querySelector('form').requestSubmit();
    await nextTick();
    await nextTask();

    expect(liveRegions()[0].textContent.trim()).toBe('');

    // And the complement: once ready, the same form does announce. Without this the
    // case above is satisfied by an editor that never announces at all.
    state.ready = true;
    await nextTick();
    await publish();
    await nextTask();

    expect(liveRegions()[0].textContent.trim()).not.toBe('');
  });
});

describe('the validator has exactly one call site in this package', () => {
  /*
   * WALKED OVER SOURCE TEXT rather than over an imported module graph, for the reason
   * `packages/widget-base/test/no-lit-in-main.test.js` gives: an import resolves
   * through the loader and reports success, because the module does load. Reading the
   * files is what makes the specifier itself the thing under test.
   *
   * `import.meta.glob` with a raw query is how a browser test reads its own package's
   * source: the transform inlines every match at build time, so there is no file
   * system access at run time and no second copy of the file list to keep correct.
   */
  const sources = import.meta.glob('../src/**/*.{js,vue}', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  const importers = Object.entries(sources)
    .filter(([, source]) =>
      // The specifier in an import position, not in prose. Every file in this package
      // that mentions the validator at all mentions it in a comment as well.
      // `/tokens` is excluded by name: it checks a theming value against its declared type
      // and is not a door to the config validator (content-validate's own parity test argues
      // the entry), so the Theme section and the preview importing it are not call sites.
      /\bfrom\s*['"]@webnubs\/content-validate(?!\/tokens['"])(\/[^'"]*)?['"]/.test(source),
    )
    .map(([path]) => path);

  it('read the package source rather than an empty glob', () => {
    // Anti-vacuity: a glob that matched nothing reports zero importers, which is
    // "fewer than one" and would pass a naive check forever.
    expect(Object.keys(sources).length).toBeGreaterThanOrEqual(20);
    expect(Object.values(sources).join('').length).toBeGreaterThan(20000);
  });

  it('names one file, and it is the one whose job that is', () => {
    // A list rather than a count, so a failure names the second door.
    expect(importers).toEqual(['../src/validate-field.js']);
  });
});
