// The main module of the disturbing-sidecar fixture — conformant in every respect.
//
// THIS FILE CARRIES NO DEFECT AT ALL, AND THAT IS ITS JOB. The single deliberate
// defect of this fixture lives in its sibling `register.js`, and a verdict against
// that sidecar is only attributable to the sidecar if everything else about the
// distribution is sound. So this module exports the pair MODULE-011 requires,
// attaches an open shadow root (MODULE-020), honours the focus contract
// (FOCUS-001, FOCUS-002, FOCUS-005), and registers nothing (MODULE-010,
// STANDALONE-009). The isolation control in tests/protocol.spec.js asserts those
// last two behaviourally rather than leaving them to inspection.
//
// A TIER-2 CONTROL AND NOT A TIER-3 VECTOR UNDER CONFORM-009. Nothing here or in
// the sidecar detects that it is under test, targets an assertion by name, or
// behaves differently when observed. The sidecar disturbs the suite's bookkeeping
// as a side effect of running, which is precisely the tier CONFORM-007 guarantees
// a verdict for.
//
// IT MUST NOT GROW. No state, no telemetry, no host discovery, no second
// capability, and no second defect. It ships inside the published package, and a
// negative control that grows into a second reference implementation stops being
// evidence about the one thing it demonstrates.
//
// Framework-free on purpose, and nothing is imported here, from this repository or
// anywhere else. What is written here is what runs.

/**
 * The tag name this fixture suggests to a host (MODULE-011).
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013), and this fixture
 * is published by this project, so using it is correct rather than a violation —
 * the reservation only bites in third-party mode. It also carries the vendor prefix
 * MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-disturbing-sidecar';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Attached here rather than in the constructor so that `element.shadowRoot` is
    // non-null by the time a host's mount returns and the MODULE-020 probe reads it.
    //
    // Guarded because `connectedCallback` runs again on every move and re-insertion,
    // and a second `attachShadow` throws `NotSupportedError`. That throw would arrive
    // during mount and turn this fixture into a mount failure for the wrong reason —
    // `cantTell` on requirements this file is meant to satisfy outright.
    if (this.shadowRoot) return;

    // Open, per MODULE-020.
    const root = this.attachShadow({ mode: 'open' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content in a widget whose sidecar disturbs the recorder';
    root.appendChild(button);
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the
   * call moved focus into this widget.
   *
   * @returns {boolean}
   */
  focus() {
    // FOCUS-002: a disconnected element, or one with no focusable content, returns
    // false without moving focus.
    if (!this.isConnected) return false;
    const target = this.shadowRoot?.querySelector('button');
    if (!target) return false;

    target.focus();

    // FOCUS-005: report true only if the element that now holds focus is inside this
    // widget's own subtree. Checking rather than asserting is the difference between
    // a claim and a fact.
    return this.shadowRoot.activeElement === target;
  }
}
