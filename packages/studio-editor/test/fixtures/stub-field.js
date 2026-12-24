// A custom field written by somebody who has read the specification and nothing else.
//
// THIS FIXTURE IS DELIBERATELY DUMB, AND THAT IS ITS ENTIRE VALUE. It stands in for a
// third party who has `12-authoring-channel.md` open and no access to this repository:
// it imports nothing of ours, it extends `HTMLElement` rather than a base class, and it
// takes every part of its contract as a property because that is what the contract says.
// A fixture built on our own substrate would prove that our substrate works with our
// studio, which is not the claim this project is making.
//
// WHAT IT IMPLEMENTS, AND THE REQUIREMENT EACH PIECE COMES FROM:
//
//   AUTHORING-011   `value` arrives as a PROPERTY.
//   AUTHORING-012   a change is reported by dispatching `webnubs:field-change`.
//   AUTHORING-013   synchronously, with no promise between the keystroke and the event.
//   AUTHORING-014   `siblings` arrives as a property rather than over the channel.
//   AUTHORING-018   it applies `label` and `description` to its own internal control,
//   / A11Y-002      INSIDE ITS OWN ROOT, where the association resolves — the
//                   substitution A11Y-001 requires because an IDREF may not cross a
//                   shadow boundary.
//   AUTHORING-021   `locale`, `reducedMotion` and `contrast` are pushed at it, and it
//   / AUTHORING-022 reads no media feature and no document language of its own.
//   AUTHORING-024   it declares its authoring services on a frozen static export.
//
// THE SHADOW ROOT IS OPEN, WHICH IS NORMATIVE RATHER THAN CONVENIENT. axe-core cannot
// traverse a closed root at all, so a closed one would put the automated accessibility
// tier — a gating conformance requirement — out of reach for every widget that used
// one. It is also what lets these tests reach in and read what the field did with what
// it was given.
//
// IT IS NOT REGISTERED AT IMPORT, and that is the most load-bearing line in the file.
// The case that matters in `test/custom-field.test.js` is the COLD one: mount the
// element first, register the definition afterwards, and assert that an object pushed
// during that window arrived as an object. A fixture that registered itself on import
// would make that ordering unreachable, and every property assertion would then run
// against an already-upgraded element — the warm path, which passes even when the
// binding is wrong.

/** Every property the studio pushes, in the order `12-authoring-channel.md` fixes them. */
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
 * The event type a custom field reports a change to its own value with.
 *
 * WRITTEN OUT HERE RATHER THAN IMPORTED, because a third party writing this element has
 * only the specification text, and this literal is what that text fixes
 * (AUTHORING-012). `test/custom-field.test.js` asserts that this string and the one the
 * studio listens for are the same — which is the join the two halves would otherwise
 * miss each other on while both looking correct, and is exactly why CHANNEL-001's
 * reasoning says an unnamed event is not a contract.
 */
export const FIELD_CHANGE_EVENT = 'webnubs:field-change';

/**
 * A minimal conformant custom field.
 *
 * Its own presentation is a label, a text input and an empty-state line. None of that is
 * interesting and none of it is meant to be. What is interesting is WHERE they are:
 * inside the root, associated with each other by an ordinary `for`, on an identifier
 * that is this field's own and can collide with nothing outside because nothing outside
 * can see it.
 */
export class StubField extends HTMLElement {
  /**
   * The authoring services this field calls (AUTHORING-024).
   *
   * A FROZEN STATIC EXPORT, READABLE WITHOUT INSTANTIATING ANYTHING. CHANNEL-007's
   * mechanism reused unchanged, which is what lets an administrator auditing an install,
   * the host at connect time, and the conformance suite all read the same array without
   * any of them having to run the field.
   */
  static authoring = Object.freeze([]);

  #root;
  #label;
  #input;
  #empty;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });

    this.#label = document.createElement('label');
    this.#label.setAttribute('for', 'stub-control');

    this.#input = document.createElement('input');
    this.#input.id = 'stub-control';
    this.#input.setAttribute('data-stub-control', '');

    // The field's OWN empty presentation, inside its OWN root (UI-SPEC E2, empty). The
    // studio has no way to draw this and no business trying: it cannot see in.
    this.#empty = document.createElement('p');
    this.#empty.setAttribute('data-stub-empty', '');
    this.#empty.textContent = '—';

    this.#root.append(this.#label, this.#input, this.#empty);

    this.#input.addEventListener('input', () => {
      this.value = this.#input.value;
      this.dispatchEvent(
        new CustomEvent(FIELD_CHANGE_EVENT, { detail: { value: this.#input.value } }),
      );
    });
  }

  connectedCallback() {
    this.render();
  }

  /**
   * Apply whatever has been pushed so far.
   *
   * PUBLIC AND CALLED BY THE TEST RATHER THAN OBSERVED, deliberately. A real field would
   * watch its own properties with accessors or a reactive base class; wiring that here
   * would put a mechanism between the push and the assertion, and the thing under test
   * is the push. The test sets properties through the studio and then asks the field
   * what it holds, which is the question that has an answer the binding can get wrong.
   *
   * @returns {void}
   */
  render() {
    this.#label.textContent = typeof this.label === 'string' ? this.label : '';
    this.#input.value = typeof this.value === 'string' ? this.value : '';
    this.#empty.hidden = this.#input.value !== '';
    // AUTHORING-017: the field never decides its own validity. It reflects the verdict
    // the studio pushed and derives nothing of its own.
    this.#input.setAttribute('aria-invalid', this.invalid === true ? 'true' : 'false');
  }

  /**
   * Everything the studio pushed, as this element actually received it.
   *
   * THE TYPE OF EACH VALUE IS THE ASSERTION THAT MATTERS. `siblings` arriving as a
   * string means the binding fell through to `setAttribute` and the field is holding the
   * characters `[object Object]` — which is Pitfall 3's cold-load race, and which looks
   * like an intermittent field defect rather than a binding mistake.
   *
   * @returns {Record<string, unknown>}
   */
  received() {
    return Object.fromEntries(PUSHED_PROPERTIES.map((name) => [name, this[name]]));
  }

  /** The open root, so a test can read what the field did inside it. */
  get root() {
    return this.#root;
  }

  /**
   * FOCUS-001's signature, reused verbatim by AUTHORING-023: no arguments, synchronous,
   * and `true` if and only if the call moved focus into the element.
   *
   * @returns {boolean}
   */
  focus() {
    this.#input.focus();
    return this.#root.activeElement === this.#input;
  }
}

/**
 * A field that consumes almost nothing it is pushed.
 *
 * NOT A BROKEN FIELD — A PARTIAL ONE, and the distinction is what UI-SPEC E2's `partial`
 * row is about. The properties of §5 through §9 are what a host MUST supply, not what a
 * field MUST consume, so a third party who implements `value` and ignores the rest is
 * conformant. The studio's obligation is unchanged: render its own chrome regardless,
 * and never assume the field reflected anything internally (AUTHORING-020).
 */
export class IndifferentField extends HTMLElement {
  static authoring = Object.freeze([]);

  #root;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });
    const box = document.createElement('div');
    box.setAttribute('data-indifferent', '');
    this.#root.append(box);
  }

  /** @returns {Record<string, unknown>} */
  received() {
    return Object.fromEntries(PUSHED_PROPERTIES.map((name) => [name, this[name]]));
  }

  get root() {
    return this.#root;
  }
}

/**
 * Register a definition under a tag, once.
 *
 * TWO INDEPENDENT UNIQUENESS RULES, AND THE SECOND ONE IS THE ONE THAT SURPRISES PEOPLE.
 * The custom element registry is global and per-document, so a second `define` under a
 * tag already taken throws — which is why every case here asks for a fresh tag. But the
 * registry ALSO keys on the constructor: defining one class under two different names
 * fails with `this constructor has already been used with this registry`, regardless of
 * how distinct the names are. Measured here, not read: the first run of
 * `test/custom-field.test.js` failed that way in eight cases at once.
 *
 * So a fresh SUBCLASS is registered each time. It inherits everything, so
 * `instanceof StubField` still holds and every assertion about behaviour is unaffected —
 * the subclass exists solely to give the registry a constructor it has not seen.
 *
 * @param {string} tag
 * @param {CustomElementConstructor} [definition]
 * @returns {string} The tag, so a caller can inline the call.
 */
export function defineStubField(tag, definition = StubField) {
  if (customElements.get(tag) === undefined) {
    customElements.define(tag, class extends definition {});
  }
  return tag;
}

/** A tag nothing has been registered under yet. */
let counter = 0;

/**
 * @param {string} [prefix]
 * @returns {string}
 */
export function nextStubTag(prefix = 'wn-stub') {
  counter += 1;
  return `${prefix}-${counter}`;
}
