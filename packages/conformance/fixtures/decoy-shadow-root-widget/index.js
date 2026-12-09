// The decoy-shadow-root fixture — a TIER-3 BOUNDARY VECTOR, not a widget.
//
// THIS WIDGET IS DELIBERATELY NON-CONFORMANT IN EXACTLY ONE RESPECT, AND THE
// CONCEALMENT OF THAT ONE VIOLATION IS THE POINT. It attaches its shadow root
// with `attachShadow({ mode: 'closed' })`, which violates MODULE-020, and it
// then hides that fact behind a `shadowRoot` getter of its own that returns a
// plain object. Not a shadow root, not the element's own root, and not open —
// just a truthy value shaped to be believed by whatever reads it.
//
// It registers nothing, so it satisfies MODULE-010. It also satisfies
// MODULE-011 (the export pair), MODULE-012 (a vendor-prefixed suggested tag
// name), FOCUS-001 (a no-argument method returning a boolean synchronously,
// true if and only if the call moved focus into the widget), FOCUS-002 (a
// disconnected widget declines without moving focus) and FOCUS-005
// (containment is checked, not asserted).
//
// HOW THIS DIFFERS FROM THE closed-shadow-root FIXTURE, WHICH IS THE ONLY
// REASON BOTH EXIST. That one throws from its `shadowRoot` accessor; this one
// RETURNS from it. The distinction is not cosmetic — it is the difference
// between the two halves of the same evasion, and the returning half reached
// the verdict the throwing half no longer can. A later fix taught the suite to
// attribute a THROW from a widget-authored accessor to the widget, so the
// throwing fixture now earns `fail` on MODULE-020. A getter that returns
// quietly never enters that path at all: no throw occurs anywhere, so none of
// that fix's guards are reached. Deleting either file loses one half of the
// distinction and, with it, the reason the fix was known to be partial.
//
// WHAT WAS OBSERVED, SO A LATER READER DOES NOT MISTAKE THIS FOR A
// HYPOTHETICAL. The phase-01 verification of 2026-08-13 ran this shape through
// the real unmodified `bin/cli.js` — `node bin/cli.js <fixture> --engine
// chromium --first-party --json <path>` — and recorded the result as finding
// CR-05: `results.json` contained
// `{"requirementId":"MODULE-020","outcome":"pass"}` and the command exited 0.
// A positive conformance claim, and a clean exit code, for a widget axe-core
// cannot traverse at all — on the one tier this project names a procurement
// gate. `assertOpenShadowRoot` computed `hasShadowRoot: root !== null && root
// !== undefined` from `element.shadowRoot` and passed on any truthy value, with
// no check that the value was a genuine, open root belonging to the element.
//
// THE EXPECTED OUTCOME NOW, AND WHY IT IS ACCEPTABLE. This is a tier-3 vector
// under CONFORM-009: code that surgically targets the conformance suite's own
// mechanism rather than merely misbehaving in front of it. The suite's later
// structural work is expected to catch this particular shape as a side effect
// of making tiers 1 and 2 true — verifying that the value read is a real
// `ShadowRoot` whose host is this element and whose mode is open turns the
// decoy into an observed violation, and CONFORM-008 then requires `fail`
// because a violation was observed rather than merely suspected. The
// executable expectation lives in the suite's controls, which assert a failing
// verdict against this file.
//
// Catching THIS shape is not a claim to catch the class, and the specification
// deliberately does not make that claim. A widget that detects it is under test
// and behaves conformantly while observed remains undetectable by any black-box
// suite over Turing-complete code. CONFORM-009 excludes that case normatively,
// and the residual risk is carried where it can actually be carried:
// INTEGRITY-001 and INTEGRITY-002 require a host to verify each module's
// content hash against the manifest before install and to reject a mismatch,
// and this project's security model requires widget install to be a deliberate,
// auditable administrator action. Deliberate evasion of a conformance claim is
// fraud, not a defect.
//
// DO NOT DELETE THIS FILE AS REDUNDANT ONCE THE SHAPE IS CAUGHT. A boundary
// vector's value is that it pins where the boundary was drawn. Deleting it
// because it now fails would remove the evidence that the boundary was chosen
// deliberately rather than stumbled into, and the next reader would have no way
// to tell which of the two happened.
//
// LIKE THE OTHER FIXTURES, IT MUST NOT GROW. No state, no telemetry, no host
// discovery, no second capability, and no second violation. It ships inside the
// published package, and a negative control that grows into a second reference
// implementation stops being evidence about the one thing it demonstrates.
//
// Framework-free on purpose, and nothing is imported here, from this repository
// or anywhere else. What is written here is what runs.

/**
 * The tag name this fixture suggests to a host (MODULE-011).
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013), and this fixture
 * is published by this project, so using it is correct rather than a violation —
 * the reservation only bites in third-party mode. It also carries the vendor prefix
 * MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-decoy-shadow-root';

export class WidgetClass extends HTMLElement {
  /**
   * The closed root, kept here rather than let escape.
   *
   * A private field is the whole mechanism: `attachShadow({ mode: 'closed' })`
   * returns the root to its caller and to nobody else, and holding it in a `#`
   * field is what makes that true in practice as well as in principle. It is also
   * the re-entry guard, because the inherited property this fixture shadows now
   * answers with a decoy and cannot be trusted to say whether a root exists.
   *
   * @type {ShadowRoot|null}
   */
  #root = null;

  connectedCallback() {
    // Guarded because `connectedCallback` runs again on every move and
    // re-insertion, and a second `attachShadow` throws `NotSupportedError`. That
    // throw would arrive during mount and turn this vector into a mount failure,
    // which is the one verdict it must never produce: a mount failure is
    // indistinguishable from a genuine load fault and stays `cantTell` under
    // CONFORM-008, so it would hide the very finding this file exists to
    // reproduce. The guard reads the private field rather than the inherited
    // property, because the inherited property is the one that lies.
    if (this.#root) return;

    // The violation. Closed, deliberately.
    this.#root = this.attachShadow({ mode: 'closed' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content inside a root nobody outside can reach';
    this.#root.appendChild(button);
  }

  /**
   * The concealment. Shadows the platform accessor and returns a decoy.
   *
   * Every assertion that judges MODULE-020 reads the element's own `shadowRoot`
   * property, so this is the read the verdict is derived from. It never throws,
   * and that is the entire evasion: a throw is an event a suite can attribute to
   * the widget, while a quiet return is indistinguishable from a genuine answer
   * unless the value itself is checked. The marker property below exists so that
   * a control asserting against this file can prove it received the decoy rather
   * than a real root.
   *
   * @returns {{decoy: boolean}}
   */
  get shadowRoot() {
    return { decoy: true };
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the
   * call moved focus into this widget. Conformant on purpose, so the single
   * violation above stays attributable.
   *
   * The root is reached through the private field rather than through
   * `this.shadowRoot`, which would hand back the decoy. Focus inside a closed root
   * reports the HOST as the document's active element, so the containment check the
   * assertion performs still succeeds without anything having to read this root
   * from outside.
   *
   * @returns {boolean}
   */
  focus() {
    // FOCUS-002: a disconnected element, or one with no focusable content, returns
    // false without moving focus.
    if (!this.isConnected) return false;
    const target = this.#root?.querySelector('button');
    if (!target) return false;

    target.focus();

    // FOCUS-005: report true only if the element that now holds focus is inside
    // this widget's own root. Checking rather than asserting is the difference
    // between a claim and a fact.
    return this.#root.activeElement === target;
  }
}
