// Moving focus to one field, including to a field that may decline it.
//
// WHAT THIS IS FOR. UI-SPEC A-6 step 4: every entry in the publish refusal is a
// control that moves focus to the field it names. For a built-in field that is an
// ordinary `focus()` on the control the studio rendered. For a CUSTOM field it is
// not, and the difference is the whole reason this file exists rather than being
// four lines inside a component.
//
// AUTHORING-023 — A HOST MOVING FOCUS TO A CUSTOM FIELD MUST CALL THE ELEMENT'S
// `focus` AND HONOUR ITS BOOLEAN RETURN, PLACING FOCUS ON THE HOST'S OWN WRAPPER
// WHEN THAT RETURN IS `false`. That is FOCUS-001's signature — no arguments,
// synchronous, `true` if and only if the call moved focus into the element — reused
// verbatim, and FOCUS-003's "move on to the next focus candidate" with the next
// candidate named. It is named because "move on" is under-specified when there is
// nowhere obvious to move on to: a host that dropped the attempt would leave a
// keyboard user on the refusal entry they just activated, being told to go to a
// field that focus never reached.
//
// FOCUS-002 enumerates when a field returns `false` — no focusable content, inside a
// collapsed or hidden region, not yet hydrated, not connected — and the second and
// third are ordinary in an authoring surface rather than exotic. A custom element
// that has not upgraded has only `HTMLElement.prototype.focus`, which returns
// `undefined`; that is not `true`, so the fallback runs, which is the correct
// outcome for an element that cannot yet take focus.
//
// FOCUS-004 FORBIDS CALLING `focus` TWICE FOR ONE ATTEMPT, so there is no retry
// anywhere below. The four cases FOCUS-002 enumerates are all states a widget cannot
// leave inside the same task, so a retry cannot succeed and a retry loop cannot
// terminate.
//
// HOW A FIELD IS FOUND: BY ITS POINTER, ON ITS WRAPPER. Every field's wrapper
// carries `data-wn-pointer` holding the absolute config pointer the field reads and
// writes — the same pointer a needs-attention entry names, so the refusal's entry
// and the form's field are joined by the one value both derive from. The
// alternatives were considered: an identifier would need the studio to emit one on a
// custom element host, which AUTHORING-019's neighbourhood is arranged to avoid; and
// a registry of live element references would be a second place a field's identity
// is recorded, which drifts the first time one unmounts.
//
// THIS MODULE IMPORTS NOTHING, AND READS NO GLOBAL AT MODULE SCOPE. It is on the
// package's pure barrel with the rest of the modules that hold no framework, and it
// is importable under Node: the document it works in arrives as an option and is
// only reached for when a caller actually asks it to move focus.

/**
 * The attribute a field's wrapper carries its absolute config pointer in.
 *
 * Exported because the components that emit it and the tests that assert on it must
 * name the same thing, and a string typed in three places is a join that drifts
 * without failing.
 */
export const FIELD_POINTER_ATTRIBUTE = 'data-wn-pointer';

/** The custom-element host `CustomFieldSlot.vue` mounts a third-party field on. */
export const CUSTOM_FIELD_HOST_SELECTOR = '.wn-custom-field__host';

/**
 * The event a field's wrapper is sent just before it is focused, so a container that
 * hides it can show it first: a list-layout repeat keeps its unselected items
 * `hidden`, and a hidden control cannot take focus. Bubbling and synchronous, so
 * every enclosing repeat answers before focus moves, whoever called `focusField`.
 */
export const REVEAL_EVENT = 'wn-reveal';

/** The controls a built-in field renders. One class, applied by `FieldChrome.vue`. */
export const CONTROL_SELECTOR = '.wn-control';

/**
 * Where focus landed.
 *
 * A CLOSED SET WITH A NAME FOR EVERY OUTCOME, INCLUDING THE ONES THAT ARE NOT
 * SUCCESSES, for the reason `@webnubs/migrate`'s five kinds are closed: a caller
 * branches on this, and a catch-all is a value no caller can handle specifically.
 * `declined` is separate from `wrapper` even though focus lands in the same place,
 * because the two are different facts about the field and only one of them is
 * AUTHORING-023's case.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const FOCUS_OUTCOME = Object.freeze({
  /** A built-in field's control took focus. */
  control: 'control',
  /** A custom field's element took focus and said so. */
  customField: 'custom-field',
  /** A custom field returned `false`; focus is on the studio's own wrapper. */
  declined: 'declined',
  /** The field has no control of its own — a group, say — so its wrapper took focus. */
  wrapper: 'wrapper',
  /** No wrapper carries that pointer. Nothing was focused. */
  absent: 'absent',
});

/**
 * Move focus to the field at a pointer.
 *
 * @param {string} pointer The absolute config pointer, exactly as a needs-attention
 *   entry carries it.
 * @param {{root?: ParentNode, document?: Document}} [options] `root` is where the
 *   search happens and `document` is whose `activeElement` is consulted; both
 *   default to the ambient document, and both exist so a test can scope the search
 *   without the module reaching for a global at import.
 * @returns {Readonly<{outcome: string, element: Element | null}>} Total: every input
 *   returns an outcome and none throws, including a pointer nothing carries and a
 *   custom field whose own `focus` raises.
 */
export function focusField(pointer, options = {}) {
  const owner = options.document ?? globalThis.document;
  const root = options.root ?? owner;
  if (typeof pointer !== 'string' || root === undefined || root === null) {
    return result(FOCUS_OUTCOME.absent, null);
  }

  const wrapper = wrapperFor(root, pointer);
  if (wrapper === null) return result(FOCUS_OUTCOME.absent, null);

  wrapper.dispatchEvent(new CustomEvent(REVEAL_EVENT, { bubbles: true, detail: { pointer } }));

  const host = ownDescendant(wrapper, CUSTOM_FIELD_HOST_SELECTOR);
  if (host !== null) {
    // AUTHORING-023, and the boolean is HONOURED rather than observed. Guarded
    // because `focus` here is third-party code called on the studio's own publish
    // path: a field that raised would otherwise take the refusal down with it, and
    // a raise is not a `true`, so it takes the same branch a decline does.
    let moved;
    try {
      moved = host.focus() === true;
    } catch {
      moved = false;
    }

    if (moved) return result(FOCUS_OUTCOME.customField, host);
    focusFallback(wrapper);
    return result(FOCUS_OUTCOME.declined, wrapper);
  }

  const control = ownDescendant(wrapper, CONTROL_SELECTOR);
  if (control !== null) {
    control.focus();
    if (owner?.activeElement === control) return result(FOCUS_OUTCOME.control, control);

    // THE CONTROL DECLINED, AND THE WRAPPER IS THE NEXT CANDIDATE ON THE SAME TERMS
    // AUTHORING-023 APPLIES ONE BRANCH UP. A built-in control declines for the ordinary
    // reasons FOCUS-002 enumerates for a widget — it is disabled, it is inside a hidden
    // or collapsed region, an ancestor is `inert` — and a built-in field is not exempt
    // from the consequence. This branch used to report the wrapper outcome WITHOUT
    // focusing the wrapper, and returned the control as the element it claimed had
    // taken focus: an author who activated a refusal entry naming such a field was left
    // exactly where the header's fourteen lines say nobody may be left, on the entry
    // they just activated, while every caller was told focus had moved. The symmetry
    // with the custom-field branch is the point — the two look alike, and that is why
    // the difference between them was invisible.
    focusFallback(wrapper);
    return result(FOCUS_OUTCOME.wrapper, wrapper);
  }

  // A field with no control of its own — an object group, which is a fieldset and a
  // legend. Its wrapper is a real element focus can land on, and landing there puts
  // the author at the group rather than nowhere.
  focusFallback(wrapper);
  return result(FOCUS_OUTCOME.wrapper, wrapper);
}

/**
 * The wrapper carrying a pointer.
 *
 * `CSS.escape` because a JSON Pointer contains `/` and, after RFC 6901 escaping, `~0`
 * and `~1` — and a property name can contain anything JSON allows, which is anything
 * at all, including a quotation mark that would end the attribute selector's string
 * early. The fallback is a linear scan, which is slower and correct in every engine.
 *
 * @param {ParentNode} root
 * @param {string} pointer
 * @returns {Element | null}
 */
function wrapperFor(root, pointer) {
  const escape = globalThis.CSS?.escape;
  if (typeof escape === 'function') {
    return root.querySelector(`[${FIELD_POINTER_ATTRIBUTE}="${escape(pointer)}"]`);
  }
  return (
    [...root.querySelectorAll(`[${FIELD_POINTER_ATTRIBUTE}]`)].find(
      (element) => element.getAttribute(FIELD_POINTER_ATTRIBUTE) === pointer,
    ) ?? null
  );
}

/**
 * A descendant matching a selector, belonging to THIS field rather than to one
 * nested inside it.
 *
 * A GROUP CONTAINS ITS CHILDREN'S CONTROLS, so a plain `querySelector` from a group's
 * wrapper would return the first control of the first field inside it — moving focus
 * to a field the refusal did not name, which reads as the entry pointing at the wrong
 * place. Filtering on the nearest pointer-bearing ancestor is what keeps an entry's
 * target its own.
 *
 * @param {Element} wrapper
 * @param {string} selector
 * @returns {HTMLElement | null}
 */
function ownDescendant(wrapper, selector) {
  return (
    [...wrapper.querySelectorAll(selector)].find(
      (element) => element.closest(`[${FIELD_POINTER_ATTRIBUTE}]`) === wrapper,
    ) ?? null
  );
}

/**
 * Focus an element that is not ordinarily a focus target.
 *
 * `tabindex="-1"` is applied HERE, at the moment the element is needed as a target,
 * rather than rendered on every field wrapper in the form. It does not add anything
 * to the tab order either way — that is what `-1` means — but a wrapper that carried
 * it unconditionally would advertise itself as a focus target in every inspector and
 * every keyboard audit of a form where nothing ever focuses it. UI-SPEC A-6 applies
 * the same attribute to the refusal's own heading for the same reason and at the same
 * moment.
 *
 * @param {Element} element
 * @returns {void}
 */
function focusFallback(element) {
  if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1');
  /** @type {HTMLElement} */ (element).focus();
}

/**
 * @param {string} outcome
 * @param {Element | null} element
 * @returns {Readonly<{outcome: string, element: Element | null}>}
 */
function result(outcome, element) {
  return Object.freeze({ outcome, element });
}
