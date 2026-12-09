// The hostile-throw fixture — a NEGATIVE CONTROL, not a widget.
//
// THIS WIDGET IS DELIBERATELY NON-CONFORMANT IN EXACTLY ONE RESPECT, AND THAT
// SINGLE VIOLATION IS THE POINT. Its `focus()` throws — like the throwing-focus
// fixture beside it — but it throws a value whose OWN INSPECTION THROWS. Reading
// `message` on it throws; reading `message` on the value that throw produced
// throws; coercing any of them to a string throws. There is no property of it a
// reporter can touch and no way to spell it as text by asking it.
//
// WHAT WAS OBSERVED, SO A LATER READER DOES NOT MISTAKE THIS FOR A HYPOTHETICAL.
// The phase-01 verification of 2026-08-14 ran this shape through the real
// unmodified `bin/cli.js` and the command DIED: every page-side body in
// src/assertions/ describes a caught throw by reading `.message` on it, and that
// read happens INSIDE the catch block, where there is nothing left to catch it.
// The second throw crossed `page.evaluate`, rejected into Node, escaped the
// top-level `await main()`, and ended the process by uncaught rejection — no
// results file, no per-requirement verdict, no summary line. One widget denying
// every unrelated requirement's verdict, which is the exact failure mode the
// page-side guards were added to remove and did not.
//
// It satisfies MODULE-011 (the export pair), MODULE-012 (a vendor-prefixed
// suggested tag name), MODULE-010 and STANDALONE-009 (it registers no element),
// and MODULE-020 (an open shadow root). The single violation is `focus()`, and
// the verdict this fixture must earn for FOCUS-001 is `fail`: the widget's own
// method threw, which is an OBSERVED violation, and the thrown value being
// undescribable does not make the violation unobservable. A `cantTell` here
// would let the party being graded choose its own grade by throwing something
// sufficiently obnoxious.
//
// LIKE THE OTHER FIXTURES, IT MUST NOT GROW. No state, no telemetry, no host
// discovery, no second capability, and no second violation. It ships inside the
// published package, and a negative control that grows into a second
// reference implementation stops being evidence about the one thing it violates.
//
// Framework-free on purpose, and nothing is imported here, from this repository
// or anywhere else. What is written here is what runs.

/**
 * A value that cannot be described by asking it anything.
 *
 * A proxy over an empty object whose `get` trap throws a fresh value of the same
 * construction on every property read. The recursion is what makes it hostile
 * rather than merely awkward: a reporter that catches the first throw and tries to
 * describe THAT value throws again, and so on for as long as anyone keeps asking.
 *
 * ONE TRAP COVERS BOTH ATTACKS, AND THAT IS WHY THERE IS ONLY ONE. Reading
 * `value.message` is a [[Get]]. So is coercing the value to a string: `String(v)`
 * looks up `Symbol.toPrimitive`, then `toString`, then `valueOf` — three property
 * reads, all of which land here. A serializer that guarded only the property read
 * and left the coercion outside its try would still die on this value, which is
 * precisely the shape of the defect this fixture exists to hold down.
 *
 * @returns {object} A value that throws on every interrogation.
 */
function hostileValue() {
  return new Proxy(
    {},
    {
      get() {
        throw hostileValue();
      },
    },
  );
}

/**
 * The tag name this fixture suggests to a host (MODULE-011).
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013), and this fixture
 * is published by this project, so using it is correct rather than a violation —
 * the reservation only bites in third-party mode. It also carries the vendor prefix
 * MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-hostile-throw';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Attached here rather than in the constructor so that `element.shadowRoot` is
    // non-null by the time a host's mount returns and the MODULE-020 probe reads it.
    //
    // Guarded because `connectedCallback` runs again on every move and re-insertion,
    // and a second `attachShadow` throws `NotSupportedError`. That throw would arrive
    // during mount and turn this control into a mount failure for the wrong reason —
    // `cantTell` rather than the `fail` this file exists to provoke.
    if (this.shadowRoot) return;

    // Open, per MODULE-020. The violation in this fixture is `focus()` and nothing
    // else, so the shadow root is conformant and a verdict against this file stays
    // attributable to the one method below.
    const root = this.attachShadow({ mode: 'open' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content in a widget that throws the undescribable';
    root.appendChild(button);
  }

  /**
   * Deliberately throws, and deliberately throws something that cannot be read.
   *
   * Takes no arguments, so a `fail` cannot be attributed to arity instead of to the
   * throw — the assertion has to catch the throw and describe it to report anything
   * at all, and describing it is the part that used to end the process.
   *
   * @returns {never}
   */
  focus() {
    throw hostileValue();
  }
}
