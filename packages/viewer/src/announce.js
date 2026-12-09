// The one live region the page has, and the queue in front of it.
//
// ── THIS FILE IS A DELIBERATE SECOND COPY, AND THE COPY IS THE DESIGN ──
//
// `packages/studio-editor/src/announce.js` and `LiveRegion.vue` already implement this
// queue and this clip. They are Vue modules in a package the viewer must not depend on:
// the viewer ships to a learner's browser, where the studio's framework has no business
// being. `.dependency-cruiser.cjs` names `viewer` and `studio-editor` in one alternation
// in its `conformance-must-not-import-implementation` rule — the two are peers there,
// two reference implementations of one specification, rather than a layer and its
// consumer.
//
// STATED EXACTLY, BECAUSE THE NEAR MISS IS WORSE THAN THE GAP: that rule constrains
// `packages/conformance/` only. NO RULE IN `.dependency-cruiser.cjs` CURRENTLY FORBIDS
// AN EDGE FROM THE VIEWER TO THE STUDIO. What holds today is weaker and less legible —
// `packages/viewer/package.json` does not declare `@webnubs/studio-editor`, so under
// pnpm's strict layout the import does not resolve. That is a real barrier and it is not
// a stated one: it disappears the day somebody adds the dependency for an unrelated
// reason, and nothing would then report the edge. Writing "the rule forbids it" here
// when no rule does would be worse than saying nothing, because the next person would
// stop looking. Logged as a deviation when this file was written, because that file was out of scope.
//
// This is the shape `packages/conformance/src/host/register.js` established in Phase 1
// and stated in its own header: "when the viewer needs this, it gets its own copy — two
// copies of forty lines is a cheaper price than a conformance suite that cannot fail its
// own implementation". The same trade applies here for the same reason, so the
// duplication is recorded rather than left to look like an oversight. A later reviewer
// who "fixes" it by importing the studio has pulled a framework into the viewer's
// bundle and coupled the learner's page to the authoring tier.
//
// What is transcribed rather than re-derived: the behaviour, the clip declarations, and
// the blank-before-identical-rewrite repair. That repair was MEASURED in the studio, not
// assumed, and its 55-line header is the artifact. Re-deriving this code without the
// header is exactly how a measured property gets lost to a later simplification.
//
// ── WHY A QUEUE IS CORRECTNESS RATHER THAN POLITENESS ──
//
// A11Y-006 requires a host to write queued announcements one at a time, in the order
// they were enqueued. A11Y-007 requires that no announcement is written in the same task
// as the one before it. The second is the one that looks like a nicety and is not: TWO
// MUTATIONS OF A LIVE REGION WITHIN ONE TASK ARE ONE MUTATION as far as the
// accessibility tree is concerned. The screen reader sees the final text, and the first
// announcement is not merely delayed — it is never spoken.
//
// That failure is invisible from every direction a developer normally looks. The state
// is right, the region's text is right, the last message is announced, and the only
// evidence that anything went wrong is a message somebody did not hear. Six widgets on
// one page finishing a scored attempt in the same turn write six verdicts in one task,
// and without this file five of them do not exist.
//
// A TASK AND NOT A DURATION, which is A11Y-007's own choice and worth restating. The
// microtask forms — a microtask callback, or a resolved promise — are the SAME task:
// both drain before the browser does anything else, so neither separates two writes. A
// timeout of zero is a new task, which is a condition an implementation can satisfy
// exactly and a test can observe exactly, and it introduces no number that would need a
// unit and a rounding rule. A11Y-022 records that the absence of numeric bounds in the
// accessibility document is deliberate; this file introduces none.
//
// THE FIRST WRITE IS DEFERRED TOO, AND THAT IS DELIBERATE. A live region has to exist in
// the document before text is put into it, or the platform has nothing to observe a
// change against and announces nothing. Deferring every write, including the first,
// means an announcement made during the same turn that mounts the region still works —
// and it removes the ordering question entirely rather than leaving a first-write
// special case for somebody to get wrong.
//
// AN IDENTICAL MESSAGE IS STILL A MESSAGE. Writing a string a node already holds mutates
// nothing: the text node is not touched and the accessibility tree sees no change, which
// is the entire mechanism a live region announces by. So "the same verdict twice" is
// enqueued, dequeued, written, and never spoken. Two attempts scored the same is a
// routine MCQ event, and a learner using a screen reader would be told about it once.
//
// The region is therefore BLANKED before an identical string is rewritten, and the blank
// takes a turn of its own. Measured in the studio rather than assumed: a blank and a
// rewrite inside ONE task leave the node holding the string it already held and the DOM
// is never mutated at all. Split across two scheduled turns the same pair mutates twice,
// with `''` and then the string. Anyone tempted to collapse the two turns back into one
// as an optimisation is reintroducing the bug in its original form.
//
// THE BLANK IS NOT AN ANNOUNCEMENT AND DOES NOT GO THROUGH `announce`. That function
// drops the empty string, correctly — an empty announcement is a mutation of the region
// with nothing in it, which costs a screen-reader user a pause and tells them nothing.
// This is a region RESET, written directly, and conflating the two would make the whole
// repair a no-op.
//
// This module imports nothing. It is framework-free by requirement, not by accident.

/**
 * Hand a function to a later task.
 *
 * `setTimeout` rather than the microtask forms: see this file's header. Both of those
 * run in the SAME task, so both would coalesce.
 *
 * @param {() => void} run
 * @returns {void}
 */
const laterTask = (run) => {
  setTimeout(run, 0);
};

/**
 * Build the page's one live region.
 *
 * A11Y-004 fixes the count at one, in the host's own node tree, and A11Y-005 forbids a
 * widget creating a second — including by way of a role carrying an implicit
 * live-region semantic. One region is also what fixes the politeness at one: see
 * `createAnnouncer` for why that makes `announce` a one-message call.
 *
 * VISUALLY HIDDEN, NOT HIDDEN. The two hiding declarations UI-SPEC's A-4 table forbids —
 * the `display` one and the `visibility` one — each remove the element from the
 * accessibility tree, which would make this an announcement channel that announces
 * nothing and does it silently, which is the whole class of failure this file exists
 * inside. The clip technique below leaves the element rendered and exposed and merely
 * takes it out of the visual layout.
 *
 * Every declaration is load-bearing and is transcribed from the studio's `LiveRegion.vue`
 * rather than rewritten:
 *
 *   - a size of ONE PIXEL rather than zero, because a zero-sized element is dropped from
 *     the accessibility tree by some engines;
 *   - `clip-path` rather than the deprecated `clip`;
 *   - `white-space: nowrap`, so an arbitrarily long announcement does not wrap inside a
 *     one-pixel box and give the page a scroll height (UI-SPEC E8, overflow). Combined
 *     with `aria-atomic`, length then affects speech duration and nothing visual, so a
 *     long announcement has no visual failure mode at all.
 *
 * THE STYLE IS SET THROUGH THE CSSOM RATHER THAN AS A STYLESHEET OR A MARKUP ATTRIBUTE.
 * The viewer's deployment target is an LMS embedding under a policy that does not carry
 * `style-src 'unsafe-inline'`; a `<style>` element or a `style` attribute parsed from
 * markup is exactly what such a policy refuses, and the refusal would leave this element
 * visible in the page. Property assignment through the CSSOM is not policy-checked, so
 * the region is hidden under a strict policy as well as a lax one.
 *
 * @param {Document} ownerDocument The document the region belongs to. Passed rather than
 *   reached for, so this function is callable against a document the caller chose — a
 *   test fixture, or a viewer that was handed one.
 * @returns {HTMLElement} The region. The caller inserts it; this function does not, so
 *   that where it lives in the host's tree stays the host's decision.
 */
export function createLiveRegion(ownerDocument) {
  const region = ownerDocument.createElement('div');

  // POLITE, AND FIXED. `polite` waits for a pause; `assertive` interrupts whatever the
  // learner is currently being told, which is usually the widget they are working in.
  // Nothing a widget announces is worth interrupting somebody mid-word for, and an
  // interrupt would fight the focus-before-speak ordering the queue exists to preserve.
  region.setAttribute('aria-live', 'polite');

  // `aria-atomic="true"` so the whole message is read rather than the diff between this
  // one and the last. Two verdicts sharing a prefix would otherwise be announced as the
  // few words that differ, which is unintelligible on its own.
  region.setAttribute('aria-atomic', 'true');

  region.setAttribute('data-wn-live-region', '');

  for (const [property, value] of [
    ['position', 'absolute'],
    ['inline-size', '1px'],
    ['block-size', '1px'],
    ['margin', '-1px'],
    ['padding', '0'],
    ['border', '0'],
    ['overflow', 'hidden'],
    ['clip-path', 'inset(50%)'],
    ['white-space', 'nowrap'],
  ]) {
    region.style.setProperty(property, value);
  }

  return region;
}

/**
 * Build the announcement channel for one page.
 *
 * ONE MESSAGE ARGUMENT AND NO URGENCY PARAMETER (D-17). Exactly one region means exactly
 * one politeness, so an urgency argument would have nowhere to go but a second region,
 * and A11Y-004 fixes the count at one. Keeping the call one message wide also leaves
 * urgency addable later without a breaking change: a new option on this factory, or a
 * third argument, is additive, whereas removing an urgency argument callers had already
 * passed would not be.
 *
 * @param {{textContent: string}} region The live region, or any object carrying a
 *   `textContent` property. A stand-in is what lets the ordering and separation
 *   properties be asserted against a function under Node as well as against a document —
 *   the same separation `LiveRegion.vue` keeps between the component and the queue.
 * @param {object} [options]
 * @param {(run: () => void) => void} [options.schedule] How a later task is reached.
 *   Replaceable ONLY so a test can observe the boundary rather than wait on it; the
 *   default is the one that satisfies A11Y-007, and a substitute that runs its argument
 *   synchronously reintroduces exactly the coalescing this file prevents. A second test
 *   asserts the DEFAULT is not synchronous, so a substitute that was cannot pass by
 *   being installed as the default.
 * @param {number} [options.maxDepth] Total queue depth (D-18, A11Y-009).
 * @param {number} [options.maxPerOrigin] Any single origin's share (D-18, A11Y-009).
 * @param {() => boolean} [options.focusPending] Whether a host-initiated focus move is
 *   outstanding (A11Y-008). `focus-queue.js` exports the queue whose `pending` this is,
 *   and the two are joined here rather than by an import in either direction. The
 *   default reports none, so an announcer built without a focus queue behaves exactly as
 *   it did before one existed.
 * @returns {Readonly<{announce: (origin: unknown, text: unknown) => void,
 *   onWrite: (fn: (text: string) => void) => () => void, size: () => number}>}
 */
export function createAnnouncer(region, options = {}) {
  const {
    schedule = laterTask,
    maxDepth = 32,
    maxPerOrigin = 4,
    focusPending = () => false,
  } = options;

  /** @type {Array<{origin: unknown, text: string, repair: boolean}>} */
  const queue = [];
  /** @type {Array<(text: string) => void>} */
  const writeObservers = [];
  let draining = false;

  /**
   * Write the region and tell every observer what was written.
   *
   * THE BLANK IS REPORTED TOO. An observer that hid it would be a filtered view of the
   * writes, and the repair could then be removed without any observer noticing — which
   * is the failure this file's header spends fifteen lines on.
   *
   * @param {string} text
   */
  function write(text) {
    region.textContent = text;
    for (const observe of writeObservers) observe(text);
  }

  function drain() {
    // A11Y-008: FOCUS FIRST, THEN SPEAK. A host-initiated focus move outstanding means
    // this turn belongs to the move rather than to a write. Moving focus interrupts
    // speech in progress, so an announcement written first is cut off mid-word by the
    // accessible name of whatever just received focus — the announcement is not delayed,
    // it is lost. Give the turn back and try again on the next one.
    //
    // NOTHING IS DEQUEUED ON A GIVEN-BACK TURN, so the order the messages arrived in
    // survives the wait intact.
    //
    // THIS CANNOT WAIT FOREVER. A pending move is performed in its own scheduled turn
    // and settles there unconditionally — including when the widget refuses focus and
    // returns `false` under FOCUS-001, and including when the target throws. A blocked
    // queue is silence, which is this whole subsystem's failure mode, so `focus-queue.js`
    // never leaves a move pending.
    if (focusPending()) {
      schedule(drain);
      return;
    }

    const next = queue.shift();
    if (next === undefined) {
      draining = false;
      return;
    }

    if (region.textContent === next.text) {
      // A REPEAT. Blank the region this turn and put the message back at the FRONT of
      // the queue so the next turn writes it — two mutations, one per task, which is the
      // only shape the platform can observe as a change. Ordering is untouched: the
      // message goes back where it came from and nothing behind it moves up.
      //
      // This cannot spin. `announce` drops the empty string, so `next.text` is never
      // `''`, so the blank always makes the region's text differ from it and the turn
      // after this one takes the write branch.
      write('');
      queue.unshift({ ...next, repair: true });
      schedule(drain);
      return;
    }

    write(next.text);
    // The NEXT write is scheduled from here rather than from `announce`, which is what
    // guarantees the separation holds for a burst as well as for a pair: every message
    // in the queue lands one task after the message before it, however many arrived
    // together.
    schedule(drain);
  }

  /**
   * Choose which of one origin's queued entries to drop when that origin is at its cap.
   *
   * ITS OWN OLDEST, which is what makes the cap a fairness rule rather than a rate limit:
   * a widget that floods loses its own stale entries and never anybody else's.
   *
   * THE EXCEPTION IS A REPAIR IN FLIGHT. A repeat that has already been blanked sits at
   * the front of the queue waiting for its rewrite turn, and it is that origin's oldest
   * entry, so a naive "drop the oldest" would evict it — leaving the region blanked and
   * the message never spoken, which is the identical-announcement swallow arriving
   * through the fairness rule instead of through the equality check. Skip it and take
   * the next oldest; if it is the only candidate, drop nothing and let the depth cap
   * below do the bounding.
   *
   * @param {Array<{origin: unknown, text: string, repair: boolean}>} mine
   * @returns {{origin: unknown, text: string, repair: boolean} | undefined}
   */
  function victimAmong(mine) {
    return mine.find((entry) => !entry.repair);
  }

  /**
   * Enqueue one announcement.
   *
   * A non-string and the empty string are dropped. An empty announcement is a mutation
   * of the region with nothing in it, which costs a screen-reader user a pause and tells
   * them nothing.
   *
   * BOUNDED, WITH PER-ORIGIN FAIRNESS (D-18). A11Y-009 makes dropping a MAY rather than
   * a MUST, and the viewer adopts it because the viewer is multi-widget by construction:
   * the region is shared, any widget on the page can put text into it, and a widget
   * announcing in a loop would otherwise starve every other widget's announcements
   * indefinitely. The emitting origin is already known to the viewer from the
   * `TELEMETRY-021` context derivation, so there is an origin to be fair about.
   *
   * The per-origin cap is enforced FIRST, and that ordering is what makes the total
   * depth cap unreachable by any single origin: one widget can hold at most
   * `maxPerOrigin` entries however fast it announces. The depth cap is the backstop for
   * MANY origins at once — when the number of active origins times the per-origin cap
   * exceeds it, something has to go, and the oldest overall is the least useful.
   *
   * @param {unknown} origin Who is announcing. Compared by identity; the viewer passes
   *   the derived origin, and a test may pass any stable value.
   * @param {unknown} text
   * @returns {void}
   */
  function announce(origin, text) {
    if (typeof text !== 'string' || text === '') return;

    const mine = queue.filter((entry) => entry.origin === origin);
    if (mine.length >= maxPerOrigin) {
      const victim = victimAmong(mine);
      if (victim !== undefined) queue.splice(queue.indexOf(victim), 1);
    }
    // THE SAME EXCEPTION, BECAUSE THERE IS ONE RULE ABOUT REPAIRS AND NOT TWO. `victimAmong`
    // above skips a repair in flight and says why; this cap must skip it for the identical
    // reason, or it undoes the protection one scope up and the fairness rule's care is
    // wasted. Left naive, this is not a RISK of taking the repair — it takes it FIRST,
    // every time: `drain` puts a blanked repeat back at the FRONT (`queue.unshift`), and a
    // bare `shift` removes from the front, so the one entry that must survive is exactly
    // the one the naive form reaches for first.
    //
    // WHAT THAT COSTS IS A VERDICT NOBODY HEARS, and nothing reports it. The region keeps
    // the empty string the blank wrote, the rewrite never comes, the queue reads healthy,
    // and a blank region is what a region with nothing to say looks like. It is this file's
    // swallowed announcement arriving through the backstop instead of through the fairness
    // rule — the same failure, the same silence, a different door.
    //
    // THE `break` CANNOT BECOME AN UNBOUNDED QUEUE. `drain` creates a repair only on the
    // repeat branch and consumes it on the very next turn, leaving no turn in between for a
    // second to appear, so at most one is ever in flight and a queue of nothing but repairs
    // is one entry long. The bound can therefore be exceeded by that single entry, and only
    // until the next turn runs. That is reasoning rather than a mechanism, so
    // `queue-fairness.test.js` holds it to account instead of trusting this paragraph.
    while (queue.length >= maxDepth) {
      const at = queue.findIndex((entry) => !entry.repair);
      if (at === -1) break;
      queue.splice(at, 1);
    }

    queue.push({ origin, text, repair: false });
    if (draining) return;
    draining = true;
    schedule(drain);
  }

  /**
   * Observe every write to the region, in the order they happen.
   *
   * This exists so a test — and the earlier change's viewer boot — can record writes into a shared
   * ordered log without instrumenting the DOM. A11Y-008 is asserted on the ORDER of one
   * such log and never on a duration; A11Y-022 records that the absence of numeric
   * bounds is deliberate, and a test that sleeps is flaky on somebody else's machine.
   *
   * @param {(text: string) => void} fn
   * @returns {() => void} Removes the observer.
   */
  function onWrite(fn) {
    writeObservers.push(fn);
    return () => {
      const at = writeObservers.indexOf(fn);
      if (at !== -1) writeObservers.splice(at, 1);
    };
  }

  return Object.freeze({ announce, onWrite, size: () => queue.length });
}
