// The property bag the slot binds onto a custom field's host element.
//
// THIS IS THE ONLY PLACE IN THE PACKAGE THAT BINDS TO A CUSTOM ELEMENT, and the fact
// that it is one place is what makes the rule below checkable rather than a habit.
//
// EVERY KEY FORCES A PROPERTY ASSIGNMENT. NOT ONE OF THEM LETS THE FRAMEWORK DECIDE.
//
// The hazard, in full, because it is a LOAD-ORDER RACE and reproduces only on a cold
// load. Vue's `patchProp` decides between a property and an attribute in
// `shouldSetAsProp`, and that function's last line — verified against
// `@vue/runtime-dom@3.5.41`, `dist/runtime-dom.cjs.js`, not against documentation — is:
//
//     return key in el;
//
// Before a custom element upgrades it is an ordinary `HTMLElement`, so `'siblings' in
// el` is `false` and Vue calls `setAttribute('siblings', String(value))`. The field
// receives the eight characters `[object` and the rest of `[object Object]`, as an
// ATTRIBUTE, and the property it was told to read is `undefined`. After the definition
// registers, the same binding starts working. So the defect appears on a first load and
// vanishes on a hot reload, and it reads to everybody involved as an intermittent
// field defect rather than as a binding mistake.
//
// THE FRAMEWORK'S OWN ESCAPE HATCH DOES NOT APPLY, WHICH IS THE PART THAT SURPRISES
// PEOPLE. Two branches after that one, `patchProp` forces a property when `el._isVueCE`
// — but `_isVueCE` and the `_def` it reads are set only on elements Vue itself defined
// through `defineCustomElement`. A Lit element never has them. A vanilla `HTMLElement`
// implementer, who is the whole thesis of this project, certainly never has them.
//
// So the mechanism is the framework's OTHER branch, the one before `shouldSetAsProp` is
// consulted at all:
//
//     key[0] === "." ? (key = key.slice(1), true) : …
//
// A leading `.` is stripped and `patchDOMProp` is called unconditionally. Every key in
// the bag below carries it, including the ones whose values are strings and could not
// be mangled by a round trip through an attribute — because a rule of the form "prefix
// the ones that need it" requires every future editor to classify a value correctly,
// and the classification is wrong exactly when a value that used to be a string starts
// being an object. `adapt/layout.js` makes the identical argument about `__raw__`, and
// makes it uniform for the identical reason.
//
// THE ONE KEY THAT IS NOT A PROPERTY IS THE LISTENER, and it uses the framework's
// verbatim-event form. `parseName` reads `name[2] === ':'` and takes the rest of the
// string as the event type with no case conversion, so `on:webnubs:field-change`
// subscribes to exactly `webnubs:field-change`. The camel-cased alternative would go
// through `hyphenate`, which is a transformation to reason about for a type that
// already contains a colon and a hyphen.
//
// WHAT IS NOT IN THE BAG. No `class`, no `style`, and no `aria-labelledby` or
// `aria-describedby`. The first two are intercepted by `patchProp` before the `.`
// branch is reached, so a dot-prefixed `class` would not be the same thing as a class;
// they belong in the slot's template, where they are the studio's own markup. The last
// two are AUTHORING-019 and are absent on purpose — see `../CustomFieldSlot.vue`.
//
// This module imports nothing.

/**
 * The prefix that forces a DOM property assignment.
 *
 * A constant rather than a literal in ten places, so the test asserting that every
 * emitted key carries it is comparing against the same string the emitter used.
 */
export const FORCE_PROPERTY = '.';

/**
 * The event type a custom field reports a change to its own value with
 * (AUTHORING-012).
 *
 * FIXED BY THE SPECIFICATION RATHER THAN BY EACH IMPLEMENTATION, on CHANNEL-001's
 * reasoning: an unnamed event is not a contract, and two conformant implementations can
 * miss each other entirely while satisfying every other requirement. The colon is a
 * namespace rather than decoration and it matches `webnubs:host`; MODULE-013's reserved
 * element-tag prefix uses a hyphen and cannot collide with it.
 */
export const FIELD_CHANGE_EVENT = 'webnubs:field-change';

/** The listener key, in the framework's verbatim-event form. See this file's header. */
export const FIELD_CHANGE_LISTENER = `on:${FIELD_CHANGE_EVENT}`;

/**
 * Every property the studio pushes at a custom field, in the order the specification
 * introduces them.
 *
 * `test/custom-field.test.js` asserts this list against the one the stub field declares
 * — which was written from the specification text by a fixture that imports nothing of
 * ours. Two independent readings agreeing is worth more than one list imported twice.
 *
 * @type {ReadonlyArray<string>}
 */
export const PUSHED_PROPERTIES = Object.freeze([
  'value',
  'siblings',
  'config',
  'path',
  'label',
  'description',
  'errorMessage',
  'required',
  'invalid',
  'locale',
  'reducedMotion',
  'contrast',
]);

/**
 * The preferences a host supplies rather than a field discovers.
 *
 * AUTHORING-021 requires a host to push the active locale, the reduced-motion
 * preference and the contrast preference; AUTHORING-022 forbids a field determining any
 * of them by reading its own environment. THE ASYMMETRY IS THE POINT AND IT IS NOT
 * ARBITRARY: the document around an embedded authoring tool belongs to whoever embedded
 * it, its language attribute describes that system's interface rather than the content
 * being authored, and the host is the only party that knows which preferences the person
 * at the keyboard actually chose. The host reading a media feature is therefore correct
 * and the field reading the same one is not.
 *
 * The studio additionally sets `--wn-motion-duration` to zero on its scope root under
 * `prefers-reduced-motion` — see `tokens.css` — so a field that inherits the token gets
 * the right behaviour without reading anything at all. The property is the contract and
 * the token is the convenience; a field is entitled to use either.
 *
 * @param {{reducedMotion?: boolean, contrast?: string}} [overrides] What the embedder
 *   knows. An embedder that tracks a person's account preference rather than their
 *   device's should pass it here, because it is the better answer.
 * @returns {{reducedMotion: boolean, contrast: string}}
 */
export function resolvePreferences(overrides = {}) {
  return Object.freeze({
    reducedMotion:
      typeof overrides.reducedMotion === 'boolean'
        ? overrides.reducedMotion
        : matches('(prefers-reduced-motion: reduce)'),
    contrast:
      typeof overrides.contrast === 'string'
        ? overrides.contrast
        : matches('(prefers-contrast: more)')
          ? 'more'
          : 'normal',
  });
}

/**
 * Ask the platform about a media feature, and answer `false` where there is no platform
 * to ask.
 *
 * `matchMedia` is absent under Node and may be absent in an exotic embedding. A studio
 * that threw here would fail to build a form because it could not determine a
 * preference, which is a worse outcome than defaulting to the unreduced case and letting
 * an embedder correct it.
 *
 * @param {string} query
 * @returns {boolean}
 */
function matches(query) {
  return typeof matchMedia === 'function' && matchMedia(query).matches;
}

/**
 * Build the bag.
 *
 * @param {object} pushed The ten values, already resolved by the caller. `label` and
 *   `description` have been through the widget field catalog; `errorMessage` has been
 *   through the studio's verdict and the chrome catalog. Neither resolution belongs
 *   here: this module's job is the SHAPE of the push and not its content.
 * @param {(event: Event) => void} onFieldChange The synchronous commit. See below.
 * @returns {Readonly<Record<string, unknown>>}
 */
export function customFieldBindings(pushed, onFieldChange) {
  /** @type {Record<string, unknown>} */
  const bag = {};

  for (const name of PUSHED_PROPERTIES) {
    bag[`${FORCE_PROPERTY}${name}`] = pushed[name];
  }

  /*
   * THE CHANGE HANDLER COMMITS SYNCHRONOUSLY. NO ROUND TRIP, EVER.
   *
   * AUTHORING-013 forbids routing a field's own value, or a change to it, over the
   * authoring channel, and the requirement is structural rather than a performance note
   * somebody may decide they can afford to ignore. A field's own value is the
   * highest-frequency thing on this surface — it changes once per keystroke — and a form
   * with conditionally visible fields re-evaluates its own shape every time it does. A
   * request/response service in that path puts a microtask between a keystroke and the
   * form's response to it, and the observable result is a conditionally visible field
   * appearing a frame after the value that reveals it. An author sees the form flicker
   * under their hands as they type.
   */
  bag[FIELD_CHANGE_LISTENER] = onFieldChange;

  return Object.freeze(bag);
}

/**
 * The value a change event carries.
 *
 * AUTHORING-012 fixes that the new value is on the event and deliberately does not fix
 * where — a host listens on the element it created and needs neither `bubbles` nor
 * `composed` to be anything in particular. What it does need is to read the value the
 * same way every time, so the two shapes a field plausibly uses are both accepted here
 * rather than in the component: `detail.value`, which is what a `CustomEvent` carries,
 * and the element's own `value` property, which is what a field that mutated itself
 * before dispatching has already set.
 *
 * READ IN THAT ORDER, and the order matters. The event is what the field is REPORTING;
 * the property is what it happens to be holding. A field that dispatched a change and
 * then, in a later task, corrected its own property would otherwise have the correction
 * read as the change.
 *
 * @param {Event} event
 * @returns {unknown}
 */
export function changedValue(event) {
  const detail = /** @type {CustomEvent} */ (event).detail;
  if (detail !== null && typeof detail === 'object' && 'value' in detail) {
    return /** @type {{value: unknown}} */ (detail).value;
  }
  return /** @type {{value?: unknown}} */ (event.target)?.value;
}
