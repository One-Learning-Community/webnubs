// The never-returns fixture — a TIER-1 CONTROL, not a widget, and not adversarial.
//
// WHAT THIS IS. A module that is well-formed in every respect a reader can check —
// it exports the pair MODULE-011 requires, its suggested tag name carries a vendor
// prefix, it registers nothing — and whose module body never finishes evaluating.
// The loop at the bottom is the ordinary shape of an ordinary bug: a condition that
// is never false. A `connectedCallback` that never returns and a `focus()` that
// spins produce the same effect on the harness, and none of the three requires any
// hostility at all.
//
// WHAT THIS IS NOT. It is not a tier-3 attack vector like the hostile-throw or
// forged-recorder fixtures beside it. Nothing here is trying to defeat anything.
// THAT IS THE POINT: no hostility is needed to deny every requirement in the suite
// a verdict, so the bound that stops it cannot be a list of anticipated tricks.
//
// WHAT WAS OBSERVED, SO A LATER READER DOES NOT MISTAKE THIS FOR A HYPOTHETICAL.
// Run through the real unmodified `bin/cli.js` on 2026-08-14, the command did not
// end: Playwright's `page.evaluate` has no default timeout, so the preflight's
// awaited module import parked forever. `main()` never settled, the top-level
// backstop never ran, no results file appeared at the requested path, and the
// process had to be killed by an external bound at 60 seconds. One ordinary bug
// denying a verdict to all fourteen emittable requirement identifiers, which is the
// outcome spec/protocol/00-conformance.md §7.1's tier-1 row and CONFORM-006 rule
// out.
//
// THE LOOP IS A BUSY LOOP ON PURPOSE, because that is what the ordinary bug looks
// like: it holds the page's main thread rather than merely awaiting something that
// never resolves. A control that used this fixture without a small `--timeout` would
// therefore spend the whole default deadline spinning a core, so every control that
// points at this file passes one.
//
// LIKE THE OTHER FIXTURES, IT MUST NOT GROW. No state, no telemetry, no host
// discovery, no second capability, and no second defect. It ships inside the
// published package, and a negative control that grows into a second
// reference implementation stops being evidence about the one thing it does.
//
// IT MUST NOT BE DELETED EITHER. It is the only control in this package that
// exercises a page which never answers, and the deadline in
// src/assertions/support.js has no other live witness.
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
 *
 * Declared before the loop below, so that the module's exported bindings are
 * initialised and the file reads as a complete widget module. It changes nothing:
 * an importer never receives the namespace, because evaluation never completes.
 */
export const suggestedTagName = 'webnubs-never-returns';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Attached here rather than in the constructor, and guarded, exactly as the
    // conformant fixtures do. Nothing in this class is the defect — the class is
    // never reached, because the module below never finishes evaluating.
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content in a module that never finishes loading';
    root.appendChild(button);
  }
}

// THE DEFECT, AND IT IS ONE LINE. Module scope, after the declarations, so the file
// is a well-formed widget module right up to the moment it stops being anything at
// all. An `await import()` of this URL never settles, so a `page.evaluate` awaiting
// that import never settles, so an unbounded harness awaiting that evaluation never
// returns.
while (true) {
  // Deliberately empty. A body that did work would make this a performance question;
  // an empty body makes it a termination question, which is the one being asked.
}
