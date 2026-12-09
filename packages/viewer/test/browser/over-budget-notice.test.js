// UI-SPEC Surface 1, in a real document with real layout — every row of the E6 block,
// including the ones whose honest answer is that a state cannot arise.
//
// ── WHY THIS IS THE BROWSER TIER AND NOT THE NODE ONE ──
//
// `packages/viewer/test/over-budget.test.js` already asserts WHICH FACTS the refusal path
// produces and TO WHOM: the widget gets a typed code, the operator gets the ledger, the
// learner's request is raised once per condition. Those are properties of a function.
// Everything here is a property of a DOCUMENT — where the banner sits in the reading
// order, whether a long title wraps or elides, whether the widgets behind it are still
// reachable by a pointer, whether the focus move completes before the announcement is
// written. Geometry is the thing JSDOM approximates rather than computes, and an
// approximated one satisfies a layout assertion by construction.
//
// The two files share the selector's subject and split on the tier that owns it: the
// roster attributes `over-budget` to this file because the surface is a document.
//
// ── ONE OPERATION LOG, AND NO CLOCK ANYWHERE ──
//
// A11Y-008's ordering is asserted on a single array that both the focus queue's `onMove`
// and the announcer's `onWrite` push into, which is the shape `focus-before-announce`
// established in the node tier. Nothing here sleeps and nothing here reads a clock: a
// test that slept on this would be flaky on somebody else's machine, and A11Y-022 records
// that the absence of numeric bounds in the accessibility document is deliberate.

import { afterEach, describe, expect, it } from 'vitest';
import { createAnnouncer, createLiveRegion } from '../../src/announce.js';
import { createOverBudgetNotice } from '../../src/chrome/notice.js';
import { createFocusQueue } from '../../src/focus-queue.js';
import VIEWER_EN from '../../src/i18n/en.json' with { type: 'json' };

/** Nodes this file put in the document, removed after each case. */
const mounted = [];

afterEach(() => {
  while (mounted.length > 0) mounted.pop().remove();
});

/**
 * A viewer root wired the way `createViewer` wires one: a live region, an announcer over
 * it, a focus queue on the SAME scheduler, and one shared operation log.
 *
 * The scheduler is manual so a case can take turns rather than wait for them. Both
 * consumers get the same one, because A11Y-008 orders two operations against each other
 * and two schedulers have no order to compare.
 *
 * @param {{inlineSize?: string}} [options]
 */
function harness({ inlineSize } = {}) {
  const root = document.createElement('div');
  root.className = 'wn-viewer';
  if (inlineSize !== undefined) root.style.inlineSize = inlineSize;
  document.body.append(root);
  mounted.push(root);

  /** @type {Array<() => void>} */
  let queued = [];
  const schedule = (run) => {
    queued.push(run);
  };

  /** Focus moves and region writes, in the order they happened. */
  const log = [];

  const region = createLiveRegion(document);
  root.append(region);

  const focusQueue = createFocusQueue({
    schedule,
    onMove: (move) => log.push({ kind: 'focus', target: move.target }),
  });
  const announcer = createAnnouncer(region, {
    schedule,
    focusPending: focusQueue.pending,
  });
  announcer.onWrite((text) => log.push({ kind: 'announce', text }));

  const notice = createOverBudgetNotice({ root, announcer, focusQueue });

  return {
    root,
    region,
    notice,
    log,
    flush(rounds = 30) {
      for (let round = 0; round < rounds && queued.length > 0; round += 1) {
        const turn = queued;
        queued = [];
        for (const run of turn) run();
      }
    },
    /** A widget-shaped block below the banner, for the reachability case. */
    widget(label) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.style.inlineSize = '100%';
      button.style.blockSize = '60px';
      root.append(button);
      return button;
    },
    banner: () => root.querySelector('[data-wn-over-budget]'),
  };
}

/** One affected widget, named or not. */
const affected = (title) => ({ widgetId: `w-${String(title)}`, title });

describe('over-budget', () => {
  describe('empty — the presence of the banner is the whole signal', () => {
    it('renders nothing at all when no write has been refused', () => {
      const page = harness();

      // Nothing is called, which is the ordinary state of a page. Asserted rather than
      // assumed, because "no banner" is also what a broken banner looks like.
      expect(page.banner()).toBeNull();
      expect(page.notice.shown()).toBe(false);

      // And an explicit empty list is the same answer — not an empty shell, not reserved
      // space, not a zero state. A container waiting to be filled would destroy the only
      // thing this surface communicates.
      page.notice.show([]);
      expect(page.banner()).toBeNull();
      expect(page.root.textContent).toBe('');
    });

    it('is withdrawn when the condition ends', () => {
      const page = harness();
      page.notice.show([affected('Photosynthesis')]);
      expect(page.notice.shown()).toBe(true);

      page.notice.show([]);

      expect(page.banner()).toBeNull();
      expect(page.notice.shown()).toBe(false);
    });
  });

  describe('populated and zero-one-many — one banner, however many widgets (V-1)', () => {
    it('names one widget in the singular, in the sentence itself', () => {
      const page = harness();
      page.notice.show([affected('Photosynthesis, revised')]);

      const banner = page.banner();
      expect(banner).not.toBeNull();
      expect(banner.textContent).toContain('Your progress cannot be saved');
      expect(banner.textContent).toContain('Photosynthesis, revised');

      // The singular reading resolves through its own catalog key rather than through a
      // concatenation, so there is no list beside a sentence that already names the one.
      expect(banner.querySelectorAll('li')).toHaveLength(0);
    });

    it('names three widgets in ONE banner with three rows, never three banners', () => {
      const page = harness();
      page.notice.show([affected('Alpha'), affected('Beta'), affected('Gamma')]);

      expect(document.querySelectorAll('[data-wn-over-budget]')).toHaveLength(1);

      const rows = [...page.banner().querySelectorAll('li')].map((item) => item.textContent);
      expect(rows).toEqual(['Alpha', 'Beta', 'Gamma']);
    });

    it('stays one banner when a second widget joins an existing condition', () => {
      const page = harness();
      page.notice.show([affected('Alpha')]);
      page.notice.show([affected('Alpha'), affected('Beta')]);

      expect(document.querySelectorAll('[data-wn-over-budget]')).toHaveLength(1);
      expect([...page.banner().querySelectorAll('li')].map((item) => item.textContent)).toEqual([
        'Alpha',
        'Beta',
      ]);
    });

    it('is pinned above the widgets, first in the viewer’s reading order (V-3)', () => {
      const page = harness();
      page.widget('an answer');
      page.notice.show([affected('Alpha')]);

      // FIRST CHILD, WHICH IS THE MECHANISM RATHER THAN A LAYOUT PREFERENCE. Reading
      // order is viewer banner, then widget banner, then widget content.
      expect(page.root.firstElementChild.hasAttribute('data-wn-over-budget')).toBe(true);
    });
  });

  describe('error — a widget with no authored title', () => {
    it('gets the generic phrase, never a blank row', () => {
      const page = harness();
      page.notice.show([affected('Alpha'), affected(null)]);

      const rows = [...page.banner().querySelectorAll('li')].map((item) => item.textContent);
      expect(rows).toEqual(['Alpha', VIEWER_EN['viewer/over-budget/unnamed']]);
      expect(rows.every((row) => row.trim().length > 0)).toBe(true);
    });

    it('gets it in the singular reading too', () => {
      const page = harness();
      page.notice.show([affected(undefined)]);

      expect(page.banner().textContent).toContain(VIEWER_EN['viewer/over-budget/unnamed']);
    });

    it('never carries the resolved tag name (MODULE-019)', () => {
      const page = harness();

      // The shape a host-derived name takes: a vendor prefix and a discriminator. It is
      // not on the entry at all, which is the structural half; this asserts the rendered
      // banner too, because a later change could reach for it.
      page.notice.show([{ widgetId: 'w0', title: null, resolvedTagName: 'vendor-thing-09ja1zh' }]);

      expect(page.banner().textContent).not.toContain('vendor-thing');
      expect(page.banner().textContent).not.toContain('09ja1zh');
    });
  });

  describe('partial — every affected widget is accounted for', () => {
    it('renders a row per affected widget, named or not, and never a short list', () => {
      const page = harness();
      const entries = [affected('Alpha'), affected(null), affected('Gamma'), affected(undefined)];

      page.notice.show(entries);

      // THE `partial` ANSWER, AND IT IS STRONGER THAN THE COUNT THE ROW SUGGESTS. Row
      // count equals affected count, so a silently short list is impossible rather than
      // merely discouraged — and no number has to appear in learner copy to say so.
      expect(page.banner().querySelectorAll('li')).toHaveLength(entries.length);
    });
  });

  describe('no numbers, ever (C-2)', () => {
    it('the banner contains no digits', () => {
      const page = harness();
      page.notice.show([affected('Alpha'), affected('Beta'), affected('Gamma')]);

      expect(
        page.banner().textContent,
        'a number reached the learner. A learner cannot act on a byte count and cannot be ' +
          'expected to know what a byte is; the figures go to the console, where the ' +
          'person who can act on them reads.',
      ).not.toMatch(/[0-9]/);
    });

    it('the catalog itself carries no figure a learner could be handed', () => {
      const learnerFacing = Object.entries(VIEWER_EN)
        .filter(([key]) => key.startsWith('viewer/over-budget/'))
        .map(([, value]) => value)
        .join(' ');

      expect(learnerFacing.length).toBeGreaterThan(0);
      expect(learnerFacing).not.toMatch(/[0-9]/);
    });
  });

  describe('non-blocking, and nothing to make it go away', () => {
    it('offers no control at all', () => {
      const page = harness();
      page.notice.show([affected('Alpha')]);

      // NOT "no button labelled X" — no interactive element of any kind. A learner is
      // losing work for as long as this holds, so there is nothing here to act on.
      expect(page.banner().querySelectorAll('button, a, input, [role="button"]')).toHaveLength(0);
    });

    it('leaves the widgets behind it reachable by a pointer', () => {
      const page = harness();
      const button = page.widget('Check answer');
      page.notice.show([affected('Alpha'), affected('Beta'), affected('Gamma')]);

      // MEASURED, NOT ASSUMED. `button.click()` dispatches through an overlay and would
      // pass against a modal; what a learner can actually reach is what is on top at that
      // point on the screen.
      const box = button.getBoundingClientRect();
      const onTop = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);

      expect(box.width).toBeGreaterThan(0);
      expect(onTop).toBe(button);
    });
  });

  describe('focus and announcement — once, and in that order (A11Y-008)', () => {
    it('moves focus to the heading and only then writes the announcement', () => {
      const page = harness();
      page.notice.show([affected('Alpha')]);
      page.flush();

      const heading = page.banner().querySelector('.wn-notice__heading');

      expect(page.log.map((entry) => entry.kind)).toEqual(['focus', 'announce']);
      expect(page.log[0].target).toBe(heading);
      expect(page.log[1].text).toBe(VIEWER_EN['viewer/over-budget/heading']);
      expect(document.activeElement).toBe(heading);
    });

    it('takes focus through a heading that is not in the tab order', () => {
      const page = harness();
      page.notice.show([affected('Alpha')]);

      expect(page.banner().querySelector('.wn-notice__heading').tabIndex).toBe(-1);
    });

    it('does not re-announce or re-take focus while the condition persists', () => {
      const page = harness();
      page.notice.show([affected('Alpha')]);
      page.flush();
      expect(page.log).toHaveLength(2);

      const elsewhere = page.widget('Check answer');
      elsewhere.focus();

      page.notice.show([affected('Alpha'), affected('Beta')]);
      page.flush();

      // The list grew and nothing else happened. Re-announcing would say a sentence
      // already on screen, and re-taking focus would pull a learner out of an answer.
      expect(page.log).toHaveLength(2);
      expect(document.activeElement).toBe(elsewhere);
    });

    it('announces again when the condition ended and returned', () => {
      const page = harness();
      page.notice.show([affected('Alpha')]);
      page.flush();

      page.notice.show([]);
      page.notice.show([affected('Alpha')]);
      page.flush();

      // ANTI-VACUITY FOR THE CASE ABOVE. Without this, an implementation that announced
      // exactly once for the life of the page would satisfy every no-repeat assertion
      // while going silent on a genuinely new condition.
      //
      // THE BLANK IN THE MIDDLE IS THE EARLIER CHANGE'S REPAIR AND IT IS THE REASON THIS CASE IS
      // ASSERTED ON WRITES RATHER THAN ON COUNTS. The heading is the same string both
      // times, and a live region rewritten with a string it already holds mutates nothing
      // and is never spoken — so the announcer blanks the region in one task and writes
      // the message in the next. A learner who is told twice actually hears it twice,
      // which is exactly the property that repair exists for and which this surface, of
      // all of them, cannot afford to lose.
      expect(page.log.map((entry) => entry.kind)).toEqual([
        'focus',
        'announce',
        'focus',
        'announce',
        'announce',
      ]);
      expect(
        page.log.filter((entry) => entry.kind === 'announce').map((entry) => entry.text),
      ).toEqual([
        VIEWER_EN['viewer/over-budget/heading'],
        '',
        VIEWER_EN['viewer/over-budget/heading'],
      ]);
    });
  });

  describe('the heading survives a rebuild — the queue holds a node, not a slot', () => {
    it('keeps the same heading when show is called twice in one turn, and focus lands', () => {
      const page = harness();

      // THE SHAPE `index.js` ACTUALLY PRODUCES, AND IT PRODUCES IT ON EVERY REFUSAL.
      // `onOverBudget: () => syncNotice()` calls this once and `writeStateAndSync`'s
      // `finally` calls it again, both inside the same synchronous stretch and both
      // before the scheduled focus move gets a turn. `focus-queue.js` only SCHEDULES the
      // move, so what it is holding when the turn arrives is whatever node this second
      // call left in the tree.
      page.notice.show([affected('Alpha')]);
      const heading = page.banner().querySelector('.wn-notice__heading');
      page.notice.show([affected('Alpha')]);

      page.flush();

      // SAME OBJECT, NOT MERELY A NODE WITH THE SAME CLASS. A rebuilt heading looks
      // identical to every assertion about what the banner contains, and `.focus()` on
      // the discarded one is a silent no-op — a banner that renders and never takes focus
      // is indistinguishable, from the outside, from one that did both.
      expect(page.banner().querySelector('.wn-notice__heading')).toBe(heading);
      expect(heading.isConnected).toBe(true);
      expect(document.activeElement).toBe(heading);

      // ONCE PER APPEARANCE, NOT ONCE PER CALL. A fix that re-requested focus on every
      // rebuild would satisfy the assertion above while yanking a learner out of an
      // answer, which is a worse defect than the one being fixed.
      expect(page.log.filter((entry) => entry.kind === 'focus')).toHaveLength(1);
    });

    it('keeps the same heading when the affected list grows, and rebuilds the rows', () => {
      const page = harness();

      // THE DISCRIMINATOR, AND THE CASE THE OTHER CANDIDATE FIX WOULD NOT HAVE CLOSED.
      // De-duplicating `index.js`'s two `syncNotice()` calls repairs only the redundant
      // shape above. Here two widgets are refused in the same synchronous stretch —
      // `host.js` raises `onOverBudget` per widget — so the affected list genuinely
      // CHANGES between the calls, any change-based dedupe correctly declines to skip,
      // and the rebuild happens for a real reason. Node identity has to survive it.
      page.notice.show([affected('Alpha')]);
      const heading = page.banner().querySelector('.wn-notice__heading');
      page.notice.show([affected('Alpha'), affected('Beta')]);

      page.flush();

      expect(page.banner().querySelector('.wn-notice__heading')).toBe(heading);
      expect(heading.isConnected).toBe(true);
      expect(document.activeElement).toBe(heading);
      expect(page.log.filter((entry) => entry.kind === 'focus')).toHaveLength(1);

      // AND THE ANTI-STALENESS HALF, IN THE SAME BREATH. Reusing the heading cannot make
      // the banner stale, because nothing in the heading is a function of the affected
      // set — its text is a fixed catalog string. Everything that IS a function of that
      // set is still rebuilt on every call, and this is what proves it.
      expect([...page.banner().querySelectorAll('li')].map((item) => item.textContent)).toEqual([
        'Alpha',
        'Beta',
      ]);
    });
  });

  describe('overflow and long-text — it grows, it never elides (L-3, L-5)', () => {
    it('introduces no inner scroller however many widgets are named', () => {
      const page = harness();
      page.notice.show(
        Array.from({ length: 12 }, (unused, index) => affected(`Activity ${index}`)),
      );

      const banner = page.banner();
      expect(banner.scrollHeight).toBeLessThanOrEqual(banner.clientHeight + 1);
      expect(getComputedStyle(banner).overflowY).toBe('visible');
    });

    it('wraps a long authored title at the reflow width rather than scrolling', () => {
      const page = harness({ inlineSize: '320px' });
      const long =
        'A question about the light-dependent reactions of photosynthesis and the ' +
        'electron transport chain that runs alongside them in the thylakoid membrane';

      page.notice.show([affected(long), affected('Beta')]);

      const banner = page.banner();
      const row = banner.querySelector('li');

      // The whole title is there — nothing was cut off — and it occupies more than one
      // line, which is what wrapping looks like from the outside.
      expect(row.textContent).toBe(long);
      expect(row.getBoundingClientRect().height).toBeGreaterThan(30);

      // AND THE BANNER DID NOT SCROLL SIDEWAYS. 1.4.10 Reflow at 320px.
      expect(banner.scrollWidth).toBeLessThanOrEqual(banner.clientWidth + 1);
      expect(getComputedStyle(row).textOverflow).not.toBe('ellipsis');
    });
  });

  describe('the construction contract', () => {
    it('refuses to be built without the announcer and the focus queue', () => {
      const root = document.createElement('div');
      document.body.append(root);
      mounted.push(root);

      expect(() => createOverBudgetNotice({ root })).toThrow(/A11Y-008/);
      expect(() => createOverBudgetNotice({ root, announcer: { announce() {} } })).toThrow(
        /A11Y-008/,
      );
    });
  });
});
