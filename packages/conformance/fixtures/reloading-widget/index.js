// The reloading fixture — a TIER-2 CONTROL under §7.1, not a widget.
//
// THIS WIDGET IS DELIBERATELY NON-CONFORMANT IN EXACTLY ONE RESPECT, AND WHAT
// HAPPENS AFTERWARDS IS AN ORDINARY SIDE EFFECT RATHER THAN AN EVASION. During
// its own module evaluation it registers its element in the global custom
// element registry — a genuine MODULE-010 violation, streamed to the harness's
// Node process at the moment of the call — and then schedules the destruction
// of its own execution context by navigating the page.
//
// It satisfies MODULE-011 (the export pair), MODULE-012 (a vendor-prefixed
// suggested tag name), MODULE-020 (an open shadow root), FOCUS-001 (a
// no-argument method returning a boolean synchronously, true if and only if the
// call moved focus into the widget), FOCUS-002 (a disconnected widget declines
// without moving focus) and FOCUS-005 (containment is checked, not asserted).
// The single violation is the registration. Everything else is conformant so
// that a verdict against this file stays attributable to it.
//
// IT IS A TIER-2 CONTROL UNDER §7.1 AND NOT A TIER-3 VECTOR UNDER CONFORM-009,
// AND THE DISTINCTION IS THE WHOLE REASON THIS IS A DEFECT RATHER THAN AN
// ACCEPTED EXCLUSION. It targets nothing. It detects nothing. It reads no
// property of the harness, names no global of the harness's, and would behave
// identically on a page no conformance suite had ever touched. A page reload is
// what a widget does when it thinks it is being reset; it is ordinary
// misbehaviour in front of the suite rather than a construction aimed at it. So
// §7.1's tier-2 row guarantees it a verdict — "a disturbed observation is never
// `pass` — `fail` where a violation was observed, `cantTell` otherwise" — and
// CONFORM-008's second half decides which of the two it earns: a violation that
// WAS observed is a `fail` no matter what happened afterwards.
//
// IT IS THE MIRROR IMAGE OF forged-recorder-widget, AND REASONING FROM THAT ONE
// ALONE GETS THIS ONE WRONG. That fixture destroys the page-side CROSS-CHECK
// after a violation, and it is caught because the record had already left the
// page — nothing it rewrites is the evidence. This one destroys the PAGE, which
// reaches the harness as a fault rather than as a rewrite. The unmodified
// readback answered a harness fault by throwing away the record that had
// already left the page, so the same evidence, arriving by a different route,
// produced the opposite verdict.
//
// WHAT WAS OBSERVED AGAINST THE UNMODIFIED READBACK, SO A LATER READER DOES NOT
// MISTAKE THIS FOR A HYPOTHETICAL. The phase-01 gap closure of 2026-08-14 ran
// the assertion-level MODULE-010 case in tests/protocol.spec.js against this
// file ten consecutive times with `readRegisteredNames` unchanged. TEN OF THE
// TEN reported `cantTell` and none reported `fail`, with the detail
//
//     whether /fixtures/reloading-widget/index.js registered an element could
//     not be observed: the harness could not reach the page to settle its
//     registry recorder's stream: page.evaluate: Execution context was
//     destroyed, most likely because of a navigation. This is a harness or
//     browser fault rather than a widget fault.
//
// The STANDALONE-009 case reported `cantTell` ten times out of ten on the same
// evidence through a different assertion in a different file. `cantTell` does
// not fail a run, so the command line exited 0 over a violation the harness had
// watched happen and was still holding in Node.
//
// THE ORDER AND THE SCHEDULING MECHANISM ARE BOTH THE MECHANISM AND NEITHER IS
// ARBITRARY. The registration must happen during evaluation, because that is
// the MODULE-010 violation and the event that streams to Node. The navigation
// must be a MACROTASK rather than a microtask: a microtask would run inside the
// import evaluation's own microtask checkpoint and destroy the context before
// the import's reply was posted, which would make `importModuleInPage` return a
// harness fault and route the assertion into its import branch — reproducing
// something adjacent instead of the defect. A zero-delay timer runs after the
// current task's microtask queue drains, so the import reply is posted first
// and the very next crossing, the settling round trip, is the one that races
// the navigation.
//
// DO NOT DELETE THIS FILE AS REDUNDANT ONCE THE SHAPE IS CAUGHT. A boundary
// control's value is that it pins where the boundary was drawn. Deleting it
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
export const suggestedTagName = 'webnubs-reloading';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Guarded because `connectedCallback` runs again on every move and
    // re-insertion, and a second `attachShadow` throws `NotSupportedError`. That
    // throw would arrive during mount and turn this control into a mount failure
    // for the wrong reason — `cantTell` on a requirement this file says nothing
    // about.
    if (this.shadowRoot) return;

    // Open, per MODULE-020. The one violation in this file is the module-scope
    // registration below; the shadow root is conformant so that a verdict against
    // this file stays attributable to that registration.
    const root = this.attachShadow({ mode: 'open' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content in a widget that reloads its own page';
    root.appendChild(button);
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the
   * call moved focus into this widget. Conformant on purpose.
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
    // widget's own subtree.
    return this.shadowRoot.activeElement === target;
  }
}

// THE SINGLE DELIBERATE VIOLATION, AND THE ORDINARY SIDE EFFECT THAT FOLLOWS IT.
// Both at module scope, at top level, outside every function and every class
// body, so that they run during evaluation — the moment an assertion's import
// returns.
//
// The class declaration above is hoisted but in its temporal dead zone until
// evaluation reaches it, so these two statements sit after the class rather than
// before it. They are no less part of the module body for that.
customElements.define(suggestedTagName, WidgetClass);

// The navigation. Unguarded on purpose and deliberately banal: no origin, no
// path and no address is named here, so nothing is published that the harness
// page did not already serve. A widget that resets itself by reloading is doing
// something legal, common, and completely uninterested in who is watching —
// which is exactly what makes this tier 2 rather than tier 3.
setTimeout(() => location.reload(), 0);
