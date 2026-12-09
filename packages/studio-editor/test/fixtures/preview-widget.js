// A widget that records what a host pushed at it, written by somebody who has read the
// specification and nothing else.
//
// IT IS NOT REGISTERED AT IMPORT, and that is the most load-bearing line in the file.
// `test/custom-field.test.js` measured the reason against `@vue/runtime-dom@3.5.41`:
// Vue's `patchProp` decides between a property and an attribute in `shouldSetAsProp`,
// whose last line is `return key in el`. Before a custom element upgrades that is
// `false` for every property in the contract, so an unforced binding calls
// `setAttribute` and a value arrives as characters. After the definition registers, the
// same binding starts working. A fixture that registered itself on import would make
// the cold order unreachable, and every later assertion would run against an
// already-upgraded element — the warm path, which passes whether the binding is right
// or wrong. So the cases that matter mount FIRST and call `definePreviewWidget`
// AFTERWARDS, and this module's import must not do it for them.
//
// IT IMPORTS NOTHING OF OURS. It extends `HTMLElement` rather than any base class of
// ours, because the claim under test is that a third party who has read
// `spec/protocol/` and has no access to this repository gets a working preview subject.
// A fixture built on our own substrate would establish that our substrate works with
// our studio, which nobody doubted.
//
// THE SHADOW ROOT IS OPEN, WHICH IS NORMATIVE RATHER THAN CONVENIENT. axe-core cannot
// traverse a closed root at all, so a closed one would put the automated accessibility
// tier — a gating conformance requirement — out of reach. It is also what lets a test
// reach in and read what the widget did with what it was given.
//
// CONSUMED BY the preview tests that come after it. It is created first so that
// the file the unit needs is not also the unit's first commit.

/**
 * The three properties the studio's preview pushes, by name.
 *
 * Flat properties on the element, NOT a `preferences` object — D-02. `contrast` takes
 * `no-preference | more | less | custom`, which is D-06's four; `'normal'` is the
 * authoring channel's vocabulary and must never reach a widget (F-2).
 */
export const PUSHED_PROPERTIES = Object.freeze(['contentLanguage', 'reducedMotion', 'contrast']);

/**
 * A widget that renders a little and records everything.
 *
 * WHY THERE ARE NO ACCESSORS FOR THE THREE PROPERTIES, WHICH IS THE ONE DESIGN CHOICE
 * HERE WORTH ARGUING. An accessor per property would let this class capture the moment
 * of every assignment, which reads like the more thorough option. It would also make
 * `'contrast' in this` true from the instant the class is defined — and the presence
 * half of `pushed` below is exactly the fact that check exists to establish. A property
 * a host never set is answered by the widget's own default, which is not the same fact
 * as the host having sent `false`, and an accessor erases the difference. So the
 * properties stay plain, `in` keeps meaning what it means, and `latest` reads the
 * values back off the element instead — which is also what D-24 requires of every
 * delivery assertion in this phase.
 */
class PreviewWidget extends HTMLElement {
  #root;

  /**
   * The snapshot taken at the earliest tick any render could read, or `undefined` if
   * the element has not connected yet. Public, because the test asks the widget what it
   * holds rather than watching it hold it.
   *
   * @type {Readonly<Record<string, unknown>> | undefined}
   */
  atFirstRender;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });
    const box = document.createElement('div');
    box.setAttribute('data-preview-widget', '');
    this.#root.append(box);
  }

  connectedCallback() {
    // BEFORE FIRST RENDER IS A MOMENT, NOT AN EVENTUAL VALUE. A preference that arrives
    // after the first paint is a preference the first paint ignored, and a test that
    // simply awaited the mount and then read the property would not notice. A microtask
    // queued during `connectedCallback` is where a reactive base class schedules its own
    // first update, so this snapshot is taken at the earliest tick any render could read.
    queueMicrotask(() => {
      // Guarded, because a widget that is moved in the document connects again and a
      // second snapshot would overwrite the only record of the first mount.
      if (this.atFirstRender === undefined) this.atFirstRender = this.#snapshot();
    });
  }

  /**
   * The three properties as this element holds them right now, plus whether all three
   * are present on it at all.
   *
   * @returns {Readonly<Record<string, unknown>>}
   */
  #snapshot() {
    return Object.freeze({
      ...Object.fromEntries(PUSHED_PROPERTIES.map((name) => [name, this[name]])),
      // PRESENCE AS WELL AS VALUE. A property left undefined is a property the widget's
      // own default answers, and that is not the same fact as `false`.
      pushed: PUSHED_PROPERTIES.every((name) => name in this),
    });
  }

  /**
   * Every later value, read back off the element.
   *
   * THE TYPE OF EACH VALUE IS PART OF THE ASSERTION. `reducedMotion` arriving as the
   * string `'false'` means the binding fell through to `setAttribute` and the widget is
   * holding characters — the cold-load race, which looks like an intermittent widget
   * defect rather than a binding mistake.
   *
   * @returns {Readonly<Record<string, unknown>>}
   */
  get latest() {
    return this.#snapshot();
  }

  /**
   * The three by name, as this element actually received them.
   *
   * @returns {Record<string, unknown>}
   */
  received() {
    return Object.fromEntries(PUSHED_PROPERTIES.map((name) => [name, this[name]]));
  }

  /** The open root, so a test can read what the widget did inside it. */
  get root() {
    return this.#root;
  }
}

/** A tag nothing has been registered under yet. */
let counter = 0;

/**
 * @param {string} [prefix]
 * @returns {string}
 */
export function nextPreviewTag(prefix = 'wn-preview-subject') {
  counter += 1;
  return `${prefix}-${counter}`;
}

/**
 * Register a definition under a tag, once.
 *
 * TWO INDEPENDENT UNIQUENESS RULES, AND THE SECOND SURPRISES PEOPLE. The custom element
 * registry is global and per-document, so a second `define` under a taken tag throws —
 * which is why every case asks for a fresh tag. But the registry ALSO keys on the
 * constructor: defining one class under two names fails with `this constructor has
 * already been used with this registry`, however distinct the names are. So a fresh
 * SUBCLASS is registered each time; it inherits everything, and exists solely to give
 * the registry a constructor it has not seen.
 *
 * @param {string} tag
 * @param {CustomElementConstructor} [definition]
 * @returns {string} The tag, so a caller can inline the call.
 */
export function definePreviewWidget(tag, definition = PreviewWidget) {
  if (customElements.get(tag) === undefined) {
    customElements.define(tag, class extends definition {});
  }
  return tag;
}

export { PreviewWidget };
