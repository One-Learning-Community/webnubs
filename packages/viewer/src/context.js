// The origin-keyed context table: which content instance, which widget, what it is
// called, and where on the page it sits — held by the viewer, keyed by the widget
// element itself, and never handed to a widget.
//
// TELEMETRY-020 forbids a widget carrying its parent, its container, its ancestry or its
// position in an event or an event payload. TELEMETRY-021 requires the host to derive
// that context from the event's ORIGIN instead. This file is the second half of that
// pair: the place the host keeps what it already knows, so that a widget never has to be
// asked and therefore never has to be trusted.
//
// THE GUARANTEE IS AN ABSENCE, NOT A CHECK, AND THAT IS THE WHOLE DESIGN. A viewer that
// accepted a context argument and validated it would be one refactor away from accepting
// an unvalidated one, and validation cannot tell a widget lying about its position from a
// widget mistaken about it. There is no parameter here for a widget to reach — `register`
// is called by the mount path with an element the viewer created, and `host.js` looks the
// entry up ONCE at bind time and closes over it. TELEMETRY-021's own rationale puts it
// plainly: the host already knows the answer with certainty because it instantiated the
// widget; the widget only ever knows it by guessing at the DOM around it.
//
// D-18 ADDED A FIELD AND DID NOT ADD A PARAMETER, AND THE DISTINCTION IS THE WHOLE DESIGN
// RATHER THAN A DETAIL OF IT. Containers gave the table a `parent` and re-based `position`
// onto a widget's siblings; both are computed by the viewer from the envelope's own slot
// lists, and `register`'s signature is the same two arguments it was before — an element the
// viewer constructed and a record the viewer derived. A change that had instead let a caller
// pass its parent in would have satisfied every requirement above in letter while putting the
// answer back in the hands of the participant TELEMETRY-021 exists to stop asking. Stated
// here so a future reader finds it rather than infers it, and asserted in
// `packages/viewer/test/context.test.js` on `register.length`.
//
// KEYED BY ELEMENT IDENTITY, NOT BY A STRING. `packages/widget-base/src/channel.js` lines
// 66-74 give the rule and the reason: a key that arrives from outside must not become a
// property lookup, because `__proto__` and `constructor` resolve to something on almost
// any object. A widget identifier is authored data — it arrives in the content envelope,
// which is exactly "from outside" — so the table is a `Map` and the key is the element
// object the viewer itself constructed. `packages/conformance/src/host/register.js` keeps
// the same discipline for the same reason, and this file is the viewer's analog of it
// rather than an import of it.
//
// This module has no imports. It holds no DOM API, reads no global, and constructs
// nothing — which is what lets its tests run under Node against plain objects standing in
// for elements, while the browser tier drives it with real ones.

/**
 * The context the viewer holds for one mounted widget.
 *
 * `title` is `null` when the content envelope declared none, and the null is the point.
 * An omitted key is indistinguishable from a key nobody got round to setting; a `null` is
 * a value somebody wrote down, which is what lets the over-budget notice choose a generic
 * phrase deliberately (UI-SPEC E6 `error`) rather than render a blank row.
 *
 * THE RESOLVED TAG NAME IS NEVER A FALLBACK FOR IT. MODULE-019 makes the resolved name
 * host-determined and non-contractual, so depending on it anywhere a learner can see is
 * forbidden — and it would be useless anyway, because a learner looking for the activity
 * they were working on does not know their widget as `vendor-fixture-1-09ja1zh`.
 *
 * @typedef {object} WidgetContext
 * @property {string} contentInstanceId The enclosing content instance (ENVELOPE-006).
 *   Half of the state key tuple, and the half that keeps two copies of one page apart
 *   (ENVELOPE-011, ENVELOPE-012).
 * @property {string} widgetId The widget's authoring-time identity, unique within the
 *   envelope (ENVELOPE-007). Document-unique, never globally unique.
 * @property {string | null} title The authored title, or `null` when there is none.
 * @property {string | null} parent The `widgetId` of the container that claimed this
 *   widget, or `null` when no container did (D-18). `null` on the `title` precedent above:
 *   an omitted key is indistinguishable from a key nobody got round to setting, and a `null`
 *   is a value somebody wrote down. That distinction is why an ABSENT `parent` is refused
 *   here where an absent `title` is collapsed — see `register`.
 *
 *   IT IS A SINGLE IDENTIFIER AND NOT A PATH, NOT A CHAIN AND NOT AN ANCESTOR LIST. D-17
 *   bounds nesting to one level, so a widget has at most one container and there is nothing
 *   for a second element to hold. A field shaped for arbitrary depth is a field that invites
 *   it: the shape would be the only argument anybody needed to nest a container inside a
 *   container, and the aggregate, the gates and the stepper all assume they are reasoning
 *   about leaves. When that bound is lifted it should be lifted by a decision, in a spec
 *   minor, and not by a reader noticing that an array would fit.
 *
 *   IT IS DERIVED, NOT SUPPLIED. `packages/viewer/src/container-plan.js` computes it from
 *   the envelope's own slot lists, and `register` gains no parameter for a widget to reach
 *   — see this file's header. TELEMETRY-020 forbids a widget carrying its parent in an
 *   event; CONTAINER-025 makes deriving it the host's obligation. A validated `parent`
 *   argument would satisfy the letter of both and put the answer back in the widget's hands.
 * @property {number} position The widget's zero-based place among its PARENT's children —
 *   which, for a widget no container claimed, is its place on the page (D-18). A container's
 *   child is numbered within that container and starts again at 0, so two entries on one page
 *   sharing a `position` is the ordinary case rather than a contradiction, and the number is
 *   only meaningful read together with `parent`.
 *
 *   Derived by the viewer from the envelope's own slot lists and the order it mounted the
 *   rest in — ENVELOPE-008 forbids a `widgetId` encoding its own position, so this cannot be
 *   read back off the identifier and the viewer is the only party that knows it.
 *
 *   A PAGE-WIDE INDEX WAS CONSIDERED AND REJECTED. It describes nothing anyone would ask for
 *   on a nested child — "the fourth widget on the page" answers no question a learner, an
 *   author or an institution has — and it drifts as unrelated parts of the page change, so a
 *   child's recorded number would move because somebody added a paragraph widget above its
 *   container. A place among siblings is stable under exactly the edits that leave the
 *   sibling group alone.
 */

/**
 * Build an empty context table.
 *
 * Returned as a frozen object literal of closures rather than as a class instance or a
 * bare `Map`, following `channel.js:279`: the map never leaves this scope, so there is no
 * handle on it for a caller to iterate, mutate, or key with a string of its own. What a
 * caller gets is four operations, and every one of them takes an element.
 *
 * @returns {Readonly<{
 *   register: (element: object, context: WidgetContext) => void,
 *   lookup: (element: object) => WidgetContext | undefined,
 *   release: (element: object) => boolean,
 *   all: () => ReadonlyArray<{element: object, context: WidgetContext}>,
 *   size: () => number,
 * }>}
 */
export function createContextTable() {
  /**
   * Element to its context.
   *
   * NOT a `WeakMap`, and the choice is deliberate rather than an oversight. A `WeakMap`
   * would drop an entry when the element became unreachable, which sounds like exactly
   * what is wanted until you notice what it costs: `all()` is what the operator
   * diagnostic enumerates, and an enumeration a garbage collector may silently shorten is
   * a diagnostic that reports a different page each time it is read. Teardown is an
   * explicit event the viewer already observes, so `release` is called at a known moment
   * and the table's contents are a fact rather than a race.
   *
   * @type {Map<object, WidgetContext>}
   */
  const entries = new Map();

  /**
   * Record the context for one mounted widget.
   *
   * REGISTERING THE SAME ELEMENT TWICE REPLACES ITS ENTRY. An element re-mounted at a new
   * position must not leave its old attribution behind: two entries for one element would
   * put the same widget in the ledger twice and would let `lookup` return whichever the
   * map happened to hold first, which is an attribution decided by insertion order rather
   * than by the truth. `Map.set` on an existing key replaces the value and leaves the
   * key's insertion order alone, so a re-mount corrects the position without reordering
   * the page.
   *
   * The context is frozen on the way in. The table hands the same object to `lookup`,
   * `all` and every service bound against it, so an unfrozen one would let any of them
   * edit an attribution the others are still reading.
   *
   * @param {object} element The widget element the viewer created.
   * @param {WidgetContext} context
   * @returns {void}
   */
  function register(element, context) {
    if (element === null || typeof element !== 'object') {
      throw new TypeError(
        'The context table is keyed by the widget element itself. It was handed ' +
          `${typeof element}, which cannot be an element — and a table keyed by anything ` +
          'else would be keyed by data that arrived with the content (TELEMETRY-021).',
      );
    }

    const { contentInstanceId, widgetId, title, parent, position } = context;

    if (typeof contentInstanceId !== 'string' || contentInstanceId.length === 0) {
      throw new TypeError('A context entry needs a non-empty contentInstanceId.');
    }
    if (typeof widgetId !== 'string' || widgetId.length === 0) {
      throw new TypeError('A context entry needs a non-empty widgetId.');
    }
    if (!Number.isInteger(position) || position < 0) {
      throw new TypeError('A context entry needs a zero-based integer position.');
    }
    // `parent` IS VALIDATED RATHER THAN COLLAPSED, WHICH IS WHERE IT DIFFERS FROM `title`.
    // A title is rendered and a wrong one is visible; a parent is what the aggregate is keyed
    // by, so a wrong one is not visible anywhere at all — a child attributed to nobody records
    // its scores where no container reads them, and the container's readout simply never moves.
    // There is no error, no warning, and nothing on the page that looks broken.
    //
    // WHICH IS WHY AN ABSENT `parent` IS REFUSED AND AN ABSENT `title` IS NOT. `null` here is
    // a value somebody wrote down; an omitted key is indistinguishable from a key nobody got
    // round to setting, and the two mean the same thing to every reader downstream while
    // meaning very different things about the caller. A top-level widget's `parent` is `null`
    // and the one caller states it. Everything that is not a non-empty string and not `null` —
    // an omission, an explicit `undefined`, an empty string, a number, an object — refuses.
    if (parent !== null && (typeof parent !== 'string' || parent.length === 0)) {
      throw new TypeError(
        'A context entry’s parent is the claiming container’s widgetId, or null when no ' +
          'container claimed it — stated either way, never omitted. It is derived by the ' +
          'viewer and never supplied by a widget.',
      );
    }
    // An absent title is recorded as `null` rather than refused, because a content
    // envelope's `title` is optional and a widget without one is ordinary content rather
    // than a fault. Anything that is not a non-empty string collapses to the same `null`,
    // so the surfaces downstream have one absence to handle instead of four.
    const authored = typeof title === 'string' && title.length > 0 ? title : null;

    entries.set(
      element,
      Object.freeze({
        contentInstanceId,
        widgetId,
        title: authored,
        parent,
        position,
      }),
    );
  }

  /**
   * The context recorded for one element, or `undefined` when there is none.
   *
   * A miss is `undefined` rather than a thrown error or a manufactured default. `host.js`
   * looks an entry up once at bind time and refuses to bind without one, so a miss is
   * caught at the one moment it can still be acted on — a default here would let an
   * unregistered widget record events attributed to nowhere in particular for the rest of
   * the page's life.
   *
   * @param {object} element
   * @returns {WidgetContext | undefined}
   */
  function lookup(element) {
    return entries.get(element);
  }

  /**
   * Forget one element's context, on teardown.
   *
   * @param {object} element
   * @returns {boolean} Whether there was an entry to forget. The boolean is not
   *   decoration: a teardown path that releases an element it never registered is a
   *   mount/unmount pairing bug, and a silent `void` would hide it.
   */
  function release(element) {
    return entries.delete(element);
  }

  /**
   * Every entry, in the order the widgets were registered.
   *
   * Insertion order, which is mount order, which is the order the widgets appear in the
   * page — so a caller wanting the page's reading order does not have to sort by
   * `position` and does not have to know that it could.
   *
   * @returns {ReadonlyArray<{element: object, context: WidgetContext}>}
   */
  function all() {
    return Object.freeze(
      [...entries].map(([element, context]) => Object.freeze({ element, context })),
    );
  }

  /** @returns {number} How many widgets are registered. */
  function size() {
    return entries.size;
  }

  return Object.freeze({ register, lookup, release, all, size });
}
