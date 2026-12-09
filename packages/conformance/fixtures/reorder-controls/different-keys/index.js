// THE SECOND POSITIVE CONTROL, AND THE ONLY FIXTURE IN THIS DIRECTORY THAT IS NOT ABOUT A
// REQUIREMENT. It is about the ASSERTION.
//
// `assertReorderOperation` claims to grade the third keyboard pattern without knowing which
// keys a widget chose. That claim is the whole reason the assertion is shaped the way it is —
// `packages/widget-base/src/keys-single.js` states verbatim that a conformance assertion
// pinning the technique would fail a CORRECT widget, and this project's thesis is a third party's widget
// passing cold. A claim like that cannot be established by reading the assertion's source: a
// candidate sweep and a pinned key look nearly alike in a file, and the difference is in what
// the verdicts depend on rather than in which strings appear.
//
// SO IT IS ESTABLISHED BY BEHAVIOUR. This widget is the conformant control in every respect
// except that it answers to the CONTROL modifier over the vertical arrows instead of the
// ALTERNATE modifier. The two chord sets are disjoint. tests/protocol.spec.js asserts that
// this widget and `conformant/` produce the SAME SEVEN VERDICTS — and the day the assertion
// starts pinning a key, that expectation is what fails.
//
// The choice of replacement matters only in that it must be a chord the reference
// implementation does NOT claim and that the candidate sweep DOES cover; a chord outside the
// sweep would make this fixture a test of the sweep's width rather than of the assertion's
// key-blindness.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-different-keys';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  /** Disjoint from the conformant control's, and covered by the assertion's candidate set. */
  static moveChords = Object.freeze({ 'Control+ArrowUp': -1, 'Control+ArrowDown': 1 });

  constructor() {
    super();
    this.label = 'Differently-keyed reorder control';
  }
}
