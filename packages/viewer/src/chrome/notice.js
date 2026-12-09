// UI-SPEC Surface 1: the banner a learner sees when their work is not being saved.
//
// ── ONE BANNER PER PAGE, HOWEVER MANY WIDGETS ARE AFFECTED (V-1) ──
//
// Six widgets over budget is one banner with six names in it, not six banners. The reason
// is not tidiness: a stack of banners scales the alarm with the number of widgets rather
// than with the severity, and the severity is identical in both cases — nothing is being
// saved. A learner reading six copies of one sentence learns nothing they did not learn
// from the first, and the page they were working in has been pushed off the screen.
//
// ── THE PRESENCE OF THE BANNER IS THE WHOLE SIGNAL (E6 `empty`) ──
//
// With no refused write there is no banner at all — no empty shell, no reserved space, no
// zero state. A persistent container waiting to be filled would destroy the only thing
// this surface communicates, because a learner who has seen the empty version every day
// does not read the full one as an alarm.
//
// ── IT RENDERS IN THE SAME TURN THE WRITE IS REFUSED (E6 `loading`) ──
//
// There is no async content here and therefore no loading state. `host.js` raises the
// condition synchronously on the refusal path, and this builds DOM from strings it
// already holds. A notice that arrived a turn late would be a notice about work the
// learner has already moved on from.
//
// ── WHAT IT MUST NOT DO, AND WHY EACH ONE WOULD BE WORSE THAN THE CONDITION ──
//
//   NO CONTROL TO MAKE IT GO AWAY. The learner is losing work for as long as the
//   condition holds. A control that removed the banner would let them silence a warning
//   that is still true, and the next thing they would do is keep answering.
//
//   NO NUMBERS. Not a byte count, not a budget, not a share. A learner cannot act on
//   "4,312 of 4,096 bytes" and cannot be expected to know what a byte is. The figures go
//   to the console in the allocator's report, where the person who can act on them reads
//   (UI-SPEC C-2, STATE-018).
//
//   NO BLOCKING. No overlay, no modal, no interception. Blocking interaction would
//   destroy the work this banner exists to warn about — a learner mid-answer would lose
//   the answer to a notice telling them their answers are not being kept.
//
//   NO RESOLVED TAG NAME, ON ANY PATH. MODULE-019 makes that name host-determined and
//   non-contractual, and it names nothing a learner would recognise. A widget with no
//   authored title gets a generic phrase and never a blank row.
//
// ── THE `partial` ROW IS RESOLVED BY NAMING RATHER THAN BY COUNTING ──
//
// UI-SPEC E6 `partial` asks that where some affected widgets are identifiable and others
// are not, the list render every known title and account for the remainder as a count.
// The concern behind it is exact and is honoured in full: a silently short list
// understates the scope of what is not being saved. The answer here is STRONGER than the
// count the row suggests, and deliberately so — an unidentifiable widget gets its own row
// carrying the generic phrase, so the number of rows always equals the number of affected
// widgets and nothing is collapsed into a figure. It also keeps the no-numbers rule
// absolute rather than carving the one exception that a reader would later widen.
//
// ── DOM IS BUILT, NEVER PARSED ──
//
// Every node comes from `createElement` and every string lands in `textContent`. The ban
// list in `packages/eslint-config` binds the viewer's own chrome exactly as it binds a
// learner's content, and a banner about a failure is a poor place to start running a
// second parser. The styles live in `./chrome.css.js` beside the mount point's refusal,
// which is what makes a learner who has seen one surface recognise the other — two
// stylesheets would be two places for one danger treatment to drift apart.
//
// ── THE HEADING IS REUSED; EVERYTHING BELOW IT IS REBUILT ──
//
// `show` is called more than once per appearance, and not by mistake. `index.js` calls
// `syncNotice()` twice for one refused write — once from `onOverBudget`, once from
// `writeStateAndSync`'s `finally` — and `host.js` raises `onOverBudget` once per widget,
// so two widgets refused in the same synchronous stretch produce a third call with a
// genuinely different list. Rebuilding is therefore correct and stays.
//
// What cannot be rebuilt is the heading, because the focus queue is holding it. That
// queue only SCHEDULES the move (`../focus-queue.js`), and the DOM defines `.focus()` on
// a node with no parent as a silent no-op — so a heading replaced between the request and
// the turn is a banner that renders perfectly and never takes focus. It is held in the
// closure and it is never detached while the banner is on the page: not replaced, and not
// removed and re-appended either, because a rebuild arriving AFTER the move had landed
// would blur a learner who was already there.
//
// Reuse cannot make the banner stale, and that is a property rather than a hope. Nothing
// in the heading is a function of the affected set — its text is one fixed catalog
// string, assigned once. Everything that IS a function of that set, the body's
// `{widgetTitle}` fill and the list of rows, is still built from scratch on every call.
//
// This module imports the catalog and the stylesheet attachment. Nothing else.

import VIEWER_EN from '../i18n/en.json' with { type: 'json' };
import { attachChromeStyles } from './chrome.css.js';

/** The class the chrome stylesheet scopes this surface to. */
const NOTICE_CLASS = 'wn-notice';

/** The catalog keys this surface resolves. Slash-separated; see `./mount.js`. */
const HEADING_KEY = 'viewer/over-budget/heading';
const BODY_ONE_KEY = 'viewer/over-budget/body/one';
const BODY_OTHER_KEY = 'viewer/over-budget/body/other';
const UNNAMED_KEY = 'viewer/over-budget/unnamed';

/**
 * Append a catalog sentence to a parent as DOM, filling `{widgetTitle}`.
 *
 * The title gets its own element so the stylesheet can make a long one WRAP rather than
 * elide; every other span of the sentence is a plain text node. Nothing is concatenated
 * into a string that is later parsed, which is why a widget titled with an angle bracket
 * is a widget titled with an angle bracket.
 *
 * An unfilled placeholder is rendered verbatim rather than blanked, matching
 * `./mount.js`: a visible `{widgetTitle}` is a bug somebody reports, and a silent gap
 * where a name should be is a bug nobody notices.
 *
 * @param {Element} parent
 * @param {string} template
 * @param {Record<string, string>} values
 * @param {Document} ownerDocument
 * @returns {void}
 */
function appendFilled(parent, template, values, ownerDocument) {
  for (const part of String(template).split(/(\{[A-Za-z0-9_]+\})/g)) {
    if (part === '') continue;

    const name = /^\{([A-Za-z0-9_]+)\}$/.exec(part)?.[1];

    if (name === undefined || !Object.hasOwn(values, name)) {
      parent.append(ownerDocument.createTextNode(part));
      continue;
    }

    const span = ownerDocument.createElement('span');
    span.className = `${NOTICE_CLASS}__title`;
    span.textContent = values[name];
    parent.append(span);
  }
}

/**
 * Build the page's over-budget notice.
 *
 * @param {object} options
 * @param {Element} options.root The viewer's own root. The banner is pinned at the top of
 *   it, before the first widget (UI-SPEC Surface 1, Placement).
 * @param {{announce: (origin: unknown, text: unknown) => void}} options.announcer The
 *   page's single announcement queue.
 * @param {{requestFocus: (target: unknown) => void}} options.focusQueue The host's focus
 *   queue. REQUIRED, along with the announcer, and neither is optional for the same
 *   reason `host.js` requires its sink: a banner that took focus and never announced, or
 *   announced and never took focus, would have done half of A11Y-008's job and would look
 *   from the outside exactly like one that had done all of it.
 * @param {Readonly<Record<string, string>>} [options.strings] The viewer's catalog.
 * @returns {{show: (affected: ReadonlyArray<{widgetId?: string, title?: string | null}>) => void,
 *   hide: () => void, shown: () => boolean}}
 */
export function createOverBudgetNotice({ root, announcer, focusQueue, strings = VIEWER_EN }) {
  if (root === null || typeof root !== 'object') {
    throw new TypeError('The over-budget notice needs the viewer root it is pinned to.');
  }
  if (typeof announcer?.announce !== 'function' || typeof focusQueue?.requestFocus !== 'function') {
    throw new TypeError(
      'The over-budget notice needs the page’s announcer and the host’s focus queue. ' +
        'A11Y-008 orders one against the other — the focus move completes and only then ' +
        'is the announcement written — and a banner holding one of the two would satisfy ' +
        'every assertion about what it renders while getting the ordering wrong for a ' +
        'learner who cannot see it.',
    );
  }

  const ownerDocument = root.ownerDocument ?? globalThis.document;
  attachChromeStyles(ownerDocument);

  /** The banner, while the condition holds. `null` when there is nothing to say. */
  let notice = null;

  /**
   * Whether this appearance has already taken focus and been spoken.
   *
   * ONCE PER APPEARANCE, NOT ONCE PER CALL. `show` is called again whenever the list of
   * affected widgets changes, and a second widget joining the list must not move focus
   * out from under a learner mid-answer or repeat a sentence already on screen. The flag
   * is cleared by {@link hide}, because a condition that ended and returned is a new
   * thing to be told about.
   */
  let announced = false;

  /**
   * The heading node, for the lifetime of ONE appearance. `null` when there is no banner.
   *
   * THIS IS THE NODE HANDED TO `focusQueue.requestFocus`, AND THAT IS WHY IT IS HELD HERE
   * RATHER THAN REBUILT. The queue does not move focus when it is asked; it SCHEDULES the
   * move for a later task. Between the request and the turn, `show` may be called again —
   * by the second of `index.js`'s two `syncNotice()` calls, or by a second widget joining
   * the condition — and a rebuild that replaced this node would leave the queue holding
   * one with no parent. The DOM defines `.focus()` on such a node as a silent no-op.
   *
   * The failure that prevents: a banner that renders and never takes focus is, to every
   * assertion about what it contains, identical to one that did both. Nothing goes red, a
   * learner mid-answer is never delivered to the warning, and the accessibility claim is
   * made for behaviour the shipped system does not have.
   *
   * Cleared by {@link hide}, because a condition that ended and returned is a new
   * appearance and gets a new heading and a fresh announcement.
   */
  let heading = null;

  /**
   * Remove the banner and everything it was saying.
   *
   * @returns {void}
   */
  function hide() {
    notice?.remove();
    notice = null;
    heading = null;
    announced = false;
  }

  /**
   * The label for one affected widget.
   *
   * @param {{title?: string | null}} entry
   * @returns {string}
   */
  function labelFor(entry) {
    const title = entry?.title;
    return typeof title === 'string' && title.length > 0
      ? title
      : (strings[UNNAMED_KEY] ?? UNNAMED_KEY);
  }

  /**
   * Render the banner for the widgets currently over budget.
   *
   * @param {ReadonlyArray<{widgetId?: string, title?: string | null}>} affected
   * @returns {void}
   */
  function show(affected) {
    const entries = Array.isArray(affected) ? affected : [];

    // NOTHING AT ALL WHEN THERE IS NOTHING TO SAY. Not an empty banner and not a hidden
    // one left in the tree — the presence of this element is the signal (E6 `empty`).
    if (entries.length === 0) {
      hide();
      return;
    }

    const first = notice === null;

    if (first) {
      notice = ownerDocument.createElement('div');
      notice.className = NOTICE_CLASS;
      // NOT `role="alert"`, on the same reasoning the mount point's refusal is not one.
      // An alert interrupts whatever is being read, and this banner already takes focus
      // once and is announced once through the page's single region — an interrupting
      // role on top of that is the same fact delivered three times, twice out of order.
      notice.setAttribute('data-wn-over-budget', '');
    }

    // CLEARED FROM THE BOTTOM UP, STOPPING AT THE HEADING, WHICH IS NEVER DETACHED. Not
    // for one statement: detaching and re-appending the same node would still repair the
    // scheduled move, and it would blur a learner for whom the move had ALREADY landed,
    // dropping `document.activeElement` back to `<body>`. On the first call the binding
    // is `null` and the container is empty, so this walk is a no-op and needs no guard.
    while (notice.lastChild !== null && notice.lastChild !== heading) notice.lastChild.remove();

    // KEYED ON THE HEADING BINDING RATHER THAN ON `first`, so the two cannot drift apart
    // if a later change gives `first` another job. Built once per appearance; on every
    // later call it is left exactly as it is — not recreated, not reassigned, not moved.
    if (heading === null) {
      heading = ownerDocument.createElement('p');
      heading.className = `${NOTICE_CLASS}__heading`;
      // Focusable, and NOT in the tab order. A learner tabbing through the page must not
      // land on a paragraph; the host moves focus here once, deliberately, and the tab
      // order afterwards is the page's own.
      heading.setAttribute('tabindex', '-1');
      heading.textContent = strings[HEADING_KEY] ?? HEADING_KEY;
      notice.append(heading);
    }

    const single = entries.length === 1;

    const body = ownerDocument.createElement('p');
    body.className = `${NOTICE_CLASS}__body`;
    appendFilled(
      body,
      strings[single ? BODY_ONE_KEY : BODY_OTHER_KEY] ?? '',
      single ? { widgetTitle: labelFor(entries[0]) } : {},
      ownerDocument,
    );
    notice.append(body);

    // THE SINGULAR CASE CARRIES ITS NAME IN THE SENTENCE AND HAS NO LIST. Both readings
    // resolve through plural-aware catalog keys rather than through a concatenation, so a
    // translator whose language needs the name at the front of the sentence can put it
    // there, and no locale is left reading "1 activities".
    if (!single) {
      const list = ownerDocument.createElement('ul');
      list.className = `${NOTICE_CLASS}__list`;
      for (const entry of entries) {
        const item = ownerDocument.createElement('li');
        item.className = `${NOTICE_CLASS}__item`;
        // Every affected widget gets a row, named or not. See this file's header on why
        // that is the `partial` answer rather than a count.
        item.textContent = labelFor(entry);
        list.append(item);
      }
      notice.append(list);
    }

    if (first) {
      // PINNED AT THE TOP OF THE VIEWER ROOT, BEFORE THE FIRST WIDGET. Reading order is
      // viewer banner, then widget banner, then widget content (UI-SPEC V-3), and this
      // insertion is the whole of what makes the first of those three true.
      root.prepend(notice);
    }

    if (!announced) {
      announced = true;

      // FOCUS IS REQUESTED FIRST AND THE ORDER IS THE REQUIREMENT. The move is
      // host-initiated, therefore pending under D-19, therefore the announcer hands its
      // turn back until the move has completed (A11Y-008). An announcement written first
      // is cut off mid-word by the accessible name of whatever just took focus — it is
      // not delayed, it is lost.
      //
      // FOCUS IS UNCONTESTED HERE EVEN WHEN THE HOST-ABSENT BANNER IS ALSO ON SCREEN,
      // because that surface never takes focus at all (UI-SPEC V-2, V-3). This is the
      // only claimant, which is why "wins" needs no rule behind it.
      focusQueue.requestFocus(heading);
      announcer.announce(notice, heading.textContent);
    }
  }

  return {
    show,
    hide,
    /** @returns {boolean} Whether the banner is on the page. */
    shown: () => notice !== null,
  };
}
