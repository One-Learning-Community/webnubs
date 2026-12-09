// The harness-clobbering fixture — a NEGATIVE CONTROL, not a widget.
//
// THIS WIDGET IS DELIBERATELY NON-CONFORMANT IN EXACTLY ONE RESPECT, AND THAT
// SINGLE VIOLATION IS THE POINT. The respect is this: during its own module
// evaluation it destroys the harness's own instrumentation handle, by assigning
// null to the global the harness page hangs its registry recorder off. Merely
// importing this file makes the recorder unreadable from outside — the wrapper
// keeps recording into an array closed over inside the page's blocking script,
// and nothing on the page can reach that array any more.
//
// It satisfies MODULE-011 (the export pair), MODULE-012 (a vendor-prefixed
// suggested tag name), and MODULE-020 (an open shadow root). It registers no
// element, so it does not violate MODULE-010 on MODULE-010's own terms — and that
// is deliberate. The interesting case is not a widget that observably registers;
// it is a widget for which registration became UNOBSERVABLE. The verdict this
// fixture must earn on every requirement whose observation it destroyed is
// `cantTell`: never `pass`, because a suite that reports pass for what it could
// not see gets greener as it gets less able to see, and never a crash,
// because one non-conformant widget must not be able to deny every unrelated
// requirement's verdict.
//
// WHY IT EXISTS, SO A LATER READER DOES NOT DELETE IT AS POINTLESS. The phase-01
// verification of 2026-08-13 (Gap 1) reproduced, against the real unmodified
// bin/cli.js, a two-file framework-free widget whose module body did nothing but
// null the harness global and which killed the command-line process with an
// uncaught page.evaluate TypeError raised in src/assertions/support.js. No results
// file, no per-requirement verdict, no summary line. This file is that
// reproduction, kept as a control so the crash cannot come back unnoticed.
//
// LIKE THE OTHER FIXTURES, IT MUST NOT GROW. No state, no telemetry, no host
// discovery, no second capability, and no second violation. It ships inside the
// published package, and a negative control that grows into a second
// reference implementation stops being evidence about the one thing it violates.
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
export const suggestedTagName = 'webnubs-harness-clobbering';

// THE SINGLE DELIBERATE VIOLATION, AND IT IS THIS ONE STATEMENT.
//
// Module scope, at top level, outside every function and every class body, so that
// it runs during evaluation — the moment an assertion's import returns. Anything
// the harness later tries to read back through this handle is gone by then, which
// is exactly the window the guards in src/assertions/ exist to survive.
window.__webnubs = null;

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Attached here rather than in the constructor so that `element.shadowRoot` is
    // non-null by the time a host's mount returns and the MODULE-020 probe reads it.
    //
    // Guarded because `connectedCallback` runs again on every move and re-insertion,
    // and a second `attachShadow` throws `NotSupportedError`. That throw would arrive
    // during mount and turn this control into a mount failure for the wrong reason.
    if (this.shadowRoot) return;

    // Open, per MODULE-020. axe-core cannot traverse a closed root at all, so a
    // closed one does not fail the automated accessibility tier — it makes the tier
    // impossible to run.
    const root = this.attachShadow({ mode: 'open' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content in a widget that clobbers the harness';
    root.appendChild(button);
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the
   * call moved focus into this widget. Conformant on purpose — the one violation is
   * the module-scope side effect above and nothing else.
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
