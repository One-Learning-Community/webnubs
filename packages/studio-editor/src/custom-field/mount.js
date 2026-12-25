// The mount path: a name, a membership test, and nothing else.
//
// THIS MODULE PERFORMS NO NETWORK CALL AND RESOLVES NO MODULE. It holds no address, it
// builds no address, and it concatenates nothing into one. That is not a statement about
// intent — it is a property of the text below, and `test/no-remote-fields.test.js`
// establishes it by walking this file's reachable graph and asserting over the source it
// collects, with the anti-vacuity assertions in front so that a walk which resolved
// nothing cannot report a clean result.
//
// WHAT THIS MODULE DOES, AND WHERE THE ELEMENT ACTUALLY COMES FROM. It answers one
// question — may this tag be used, and is its definition here yet — and returns a name
// only after the answer is yes. The element itself is constructed by the framework's
// dynamic-element path, which is `document.createElement(tag)` in
// `@vue/runtime-dom`'s `nodeOps`, reached with a name this module has already tested for
// membership. THIS FILE DELIBERATELY DOES NOT CALL `createElement` ITSELF. A second
// construction here would be an element nothing mounts, and dead code in the one module
// whose whole value is that a reviewer can read it end to end and see there is no
// address in it. What matters for SCHEMA-02 is that the tag passes the membership test
// BEFORE it reaches any factory, and that is a property of the ordering below rather
// than of which factory runs.
//
// THE SECOND HALF OF THE PROVENANCE ARGUMENT LIVES HERE, and it is AUTHORING-005. The
// first half is `registry.js`: the set of legal names was derived from the installed
// bundle's element manifest and is covered by the install manifest's content hashes. On
// its own that is not enough, because the custom-element registry is global and a name
// is a string — a tag could be a member of a properly-derived set and still resolve to
// an element that some other party registered under it first. What closes that is the
// fact that the element rendering a custom field was registered as a consequence of
// loading the administrator-installed bundle, verified by hash, and by no other route.
// MODULE-016 makes registration the host's job precisely so that there is ONE party who
// can answer for what a tag name means on a page. A second registration route would be a
// second answer, and there is not one: this module registers nothing, and nothing
// reachable from it loads anything.
//
// WHAT HAPPENS WHEN THE ELEMENT NEVER ARRIVES IS SPECIFIED RATHER THAN LEFT TO THE
// IMPLEMENTATION, because the plausible readings of "cannot render" are a blank space
// and a stalled form, and both are worse than an error (AUTHORING-006 through
// AUTHORING-009). Three outcomes, and the caller renders a different thing for each:
//
//   ABSENT   the tag is not in the install record. There is nothing to wait for, so the
//            error state is rendered at once, naming the field and the tag.
//   PENDING  the tag is legal and no definition is registered yet. The element is
//            rendered ANYWAY, so it upgrades in place the moment its definition arrives;
//            the caller draws a field-shaped placeholder over it and starts the wait.
//   READY    the tag is legal and its definition is already registered.
//
// PENDING RENDERS THE ELEMENT RATHER THAN WAITING TO, AND THAT IS THE WHOLE COLD-LOAD
// STORY. An element created before its definition registers upgrades in place when the
// definition arrives, so rendering now is what lets the studio push properties at it
// during the window in which it is still a plain `HTMLElement` — which is precisely the
// window `bindings.js` exists to survive. A slot that waited before rendering would have
// nothing to push at, and the properties pushed after the upgrade would be the only ones
// the field ever saw. It would also pass every test written the other way round.
//
// THE BOUNDED WAIT IS FINITE AND FIXED IN ADVANCE, AND NO PARTICULAR DURATION IS CLAIMED
// TO BE THE RIGHT ONE. AUTHORING-006 deliberately fixes no number, on A11Y-022's
// reasoning: a duration written into a specification would be somebody's guess and would
// need a unit and a tie-break to be testable, while the property that actually matters is
// that a host which waits forever has not satisfied the requirement. The constant below
// takes a per-call override, which is what lets a test observe expiry without sleeping
// through it.
//
// AND THE WAIT NEVER BLOCKS THE REST OF THE FORM (AUTHORING-008). It is a promise the
// caller starts after mounting, never something a render awaits. The obvious
// implementation of a bounded wait blocks, and a studio that awaited every custom field's
// registration before drawing any of the form would turn one vendor's packaging defect
// into an authoring tool that will not open — on a form where the field that failed is
// usually not the field the author came to edit.
//
// This module imports `./registry.js`.

import { isCustomElementName } from './registry.js';

/**
 * What a resolution produced.
 *
 * A closed set of three, exported so a caller's branches are over names rather than over
 * strings it wrote out for itself. `codes.js`'s discipline, applied to a much smaller
 * vocabulary.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const CUSTOM_FIELD_STATUS = Object.freeze({
  ready: 'ready',
  pending: 'pending',
  absent: 'absent',
});

/**
 * Why a custom field could not be rendered.
 *
 * Both are packaging faults and neither is ever the author's (AUTHORING-009). The copy
 * that renders them lives in the chrome catalog, keyed off these codes, for the reason
 * `DIAGNOSTIC_REASONS` gives about its own seven: a reason is a value the chrome branches
 * on to choose its sentence, and a message assembled here would be an untranslatable
 * string literal — the thing UI-SPEC I-3 forbids.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const CUSTOM_FIELD_REASONS = Object.freeze({
  /** The tag is not in the installed widget's element manifest. */
  notInstalled: 'element-not-installed',
  /** The tag is legal and no definition arrived inside the bounded wait. */
  neverDefined: 'element-never-defined',
});

/**
 * How a bounded wait ended.
 *
 * `aborted` is not a failure and produces no diagnostic: it is what a slot that unmounted
 * mid-wait reports, which happens every time somebody navigates away from a form that was
 * still settling.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const DEFINITION_OUTCOME = Object.freeze({
  defined: 'defined',
  timeout: 'timeout',
  absent: 'absent',
  aborted: 'aborted',
});

/**
 * The bounded wait, in milliseconds.
 *
 * Long enough that a bundle still evaluating on a slow connection is not reported as
 * broken; short enough that an author does not sit in front of a placeholder wondering.
 * The digit is not the decision — see this file's header for what is.
 */
export const DEFINITION_WAIT_MS = 3_000;

/**
 * The name a tag's element is registered under on this page.
 *
 * A registry from `createCustomFieldRegistry` answers it. A caller that waits on a tag
 * with a bare membership object (the preview does) has no host-chosen names, and the
 * tag is then its own name.
 *
 * @param {{definedTag?: (tag: string) => string}} registry
 * @param {string} tag
 * @returns {string}
 */
function definedName(registry, tag) {
  return typeof registry.definedTag === 'function' ? registry.definedTag(tag) : tag;
}

/**
 * Resolve one custom field's element tag.
 *
 * THE MEMBERSHIP TEST RUNS BEFORE THE TAG IS RETURNED FOR ANY USE AT ALL, and the
 * ordering is the security property rather than a stylistic preference. The tag arrived
 * inside widget-supplied JSON as `x-grout.element`, and every element factory in the
 * platform is total — handed `script` it builds a script element, handed `iframe` an
 * iframe. Checking first means a name the install record does not carry never reaches
 * one. This reproduces `packages/widget-base/src/grant.js`, which is this repository's
 * canonical statement of the pattern, and `adapt/layout.js`, which applies it to the
 * field-type vocabulary.
 *
 * TOTAL. Every input produces a result, and none of them throws — a slot that threw would
 * take the form down around it, which is AUTHORING-008 broken by the error path rather
 * than by the happy one.
 *
 * @param {unknown} tag The value of `x-grout.element`, unrepaired.
 * @param {{has: (tag: unknown) => boolean}} registry From `createCustomFieldRegistry`.
 * @param {{labelKey?: string | null}} [field] What a diagnostic names the field by.
 * @returns {Readonly<{status: string, tag: string | null, diagnostic: object | null}>}
 *   `tag` is non-null only when the name is legal, so a caller that renders `tag`
 *   cannot render one that failed the test.
 */
export function resolveCustomField(tag, registry, field = {}) {
  if (!registry.has(tag)) {
    return Object.freeze({
      status: CUSTOM_FIELD_STATUS.absent,
      tag: null,
      diagnostic: customFieldDiagnostic(tag, field.labelKey, CUSTOM_FIELD_REASONS.notInstalled),
    });
  }

  // Only now, with the tag proven to be a member of the install record, is it handed
  // back as something to build with.
  // The host named what it registered and this tag is not among it: the widget's authoring
  // module supplied no class for it. A packaging fault, shown now; an element some other
  // party defined under the declared tag is not this field's element (AUTHORING-005).
  if (typeof registry.isRegistered === 'function' && !registry.isRegistered(tag)) {
    return Object.freeze({
      status: CUSTOM_FIELD_STATUS.absent,
      tag: null,
      diagnostic: customFieldDiagnostic(tag, field.labelKey, CUSTOM_FIELD_REASONS.neverDefined),
    });
  }

  // The name on this page, which is the host's own where it chose one (AUTHORING-005). The
  // membership test above was on the tag the schema declared; this is only what to create.
  const defined = definedName(registry, /** @type {string} */ (tag));

  return Object.freeze({
    status: isCustomFieldDefined(defined) ? CUSTOM_FIELD_STATUS.ready : CUSTOM_FIELD_STATUS.pending,
    tag: defined,
    diagnostic: null,
  });
}

/**
 * Is a definition already registered under this tag?
 *
 * @param {unknown} tag
 * @returns {boolean}
 */
export function isCustomFieldDefined(tag) {
  return typeof tag === 'string' && customElements.get(tag) !== undefined;
}

/**
 * Wait, with a fixed budget, for a legal tag's definition to arrive.
 *
 * NEVER REJECTS. A rejection here would be one nobody is positioned to catch — the caller
 * is a component's mount hook — and both conditions it could report are ordinary rather
 * than exceptional.
 *
 * @param {unknown} tag
 * @param {{has: (tag: unknown) => boolean}} registry
 * @param {{timeoutMs?: number, signal?: AbortSignal}} [options] `timeoutMs` exists so a
 *   test can observe expiry rather than sleep through it. `signal` is how a slot that
 *   unmounted mid-wait releases its timer — without it, a form somebody closed keeps one
 *   timer per pending field alive for the rest of the budget.
 * @returns {Promise<string>} A member of {@link DEFINITION_OUTCOME}.
 */
export function whenCustomFieldDefined(tag, registry, options = {}) {
  const { timeoutMs = DEFINITION_WAIT_MS, signal } = options;

  // Nothing to wait for. Answered without allocating a timer, because a tag outside the
  // install record is never going to be defined by anything this studio did, and a
  // three-second pause before saying so would delay the one error state that is knowable
  // immediately.
  if (!registry.has(tag)) return Promise.resolve(DEFINITION_OUTCOME.absent);
  if (typeof registry.isRegistered === 'function' && !registry.isRegistered(tag)) {
    return Promise.resolve(DEFINITION_OUTCOME.absent);
  }

  return new Promise((settle) => {
    let settled = false;

    /**
     * SETTLE ONCE, ALWAYS CLEAR THE TIMER, ALWAYS REMOVE THE LISTENER. The three are one
     * rule with one implementation, for the reason `widget-base`'s channel gives about
     * the same shape: a timer left running holds its closure and everything that closure
     * captured, and a listener left on a signal a caller reuses accumulates one per
     * mount. Both leaks look like a working editor for the first hour.
     *
     * @param {string} outcome
     */
    const finish = (outcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      settle(outcome);
    };

    const onAbort = () => finish(DEFINITION_OUTCOME.aborted);

    const timer = setTimeout(() => finish(DEFINITION_OUTCOME.timeout), timeoutMs);

    // Read rather than waited for: an `abort` listener added to an already-aborted signal
    // never fires, so a wait started after teardown would sit out the whole budget for a
    // slot that is already gone.
    if (signal?.aborted) {
      finish(DEFINITION_OUTCOME.aborted);
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    customElements.whenDefined(definedName(registry, /** @type {string} */ (tag))).then(
      () => finish(DEFINITION_OUTCOME.defined),
      // The platform rejects for a name that is not a valid custom element name. The
      // registry filters those out when it is built, so reaching here means the filter
      // and the platform disagree — reported exactly as an expired wait is, because the
      // outcome for the author is the same and a second code would name a distinction
      // nobody can act on.
      () => finish(DEFINITION_OUTCOME.timeout),
    );
  });
}

/**
 * The record the error state is rendered from.
 *
 * IT CARRIES THE TAG VERBATIM AND THE FIELD'S LABEL KEY, and both are load-bearing.
 * AUTHORING-006 requires naming both the field and the element tag, because that is what
 * makes the error actionable by the only person who can act on it: "a field failed to
 * load" sends an author to an administrator with nothing, and "the field `hotspots`
 * expects the element `acme-hotspot-picker`, which this widget did not register" sends an
 * administrator to a vendor with everything. This is CHANNEL-005's discipline for the
 * incompatible-host notice, exactly — name the artefacts, carry no stack, carry no
 * internal path, and address the person who can fix it.
 *
 * The tag passes through UNREPAIRED, which is Shared Pattern D. A non-string is described
 * by its JSON type rather than coerced, because "the element name in your schema is a
 * number" ends the investigation and `[object Object]` starts a longer one.
 *
 * @param {unknown} tag
 * @param {string | null | undefined} labelKey
 * @param {string} reason A member of {@link CUSTOM_FIELD_REASONS}.
 * @returns {Readonly<{element: string, labelKey: string | null, reason: string}>}
 */
export function customFieldDiagnostic(tag, labelKey, reason) {
  return Object.freeze({
    element: typeof tag === 'string' ? tag : describeType(tag),
    labelKey: typeof labelKey === 'string' ? labelKey : null,
    reason,
  });
}

/**
 * The JSON type name of a value, for the case where the offender is not a string.
 *
 * `null` and an array are named as themselves rather than as `object`, which is
 * `adapt/layout.js`'s judgement about the same problem, made the same way here so that
 * two diagnostics about one schema do not describe it in two vocabularies.
 *
 * @param {unknown} value
 * @returns {string}
 */
function describeType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/**
 * Re-exported so a caller has one import for the mount path rather than two.
 *
 * `registry.js` is where the name rule is argued; this is a convenience and deliberately
 * not a second definition of it.
 */
export { isCustomElementName };
