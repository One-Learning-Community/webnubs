// The negative control for CHANNEL-018: a widget that passes a value no transport can
// carry.
//
// ONE DEVIATION, AND IT IS THE `response: this` BELOW. Everything else about this widget
// is conformant and comes from the shared base next door. It declares `recordEvent` and
// calls `recordEvent` and nothing else, so it does not violate CHANNEL-009 — which
// matters, because the assertion that owns that requirement runs against this fixture
// as an isolation control and must pass.
//
// THE DEVIATION IS THE FAILURE THAT LOOKS LIKE NOTHING UNTIL THE DAY IT MATTERS. A DOM
// node cannot cross a message port at all. A widget that puts one in a telemetry
// payload works perfectly against a same-realm host — the call is a direct function
// call, the node arrives by reference, nothing anywhere complains — and breaks the first
// time anybody runs it under isolation, months later, in a way that looks nothing like
// the change that caused it. Grading it against the platform's own clone algorithm
// rather than against a hand-written list of permitted types is what makes the two
// transports one definition that neither this suite nor an implementation gets to
// reinterpret.
//
// `this` is the element, which is the honest shape of the mistake: an author reaching
// for "which thing was interacted with" and handing over the thing rather than its
// identifier.

import { ChannelControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-unclonable-payload';

/**
 * What this widget declares (CHANNEL-007, CHANNEL-008).
 *
 * One member, frozen, declarable, and it is the service the widget actually calls — so
 * the only requirement this fixture violates is the one about what it puts in the call.
 */
export const capabilities = Object.freeze(['recordEvent']);

export class WidgetClass extends ChannelControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Unclonable-payload control';
  }

  /** @returns {void} */
  whenConnected() {
    // THE VIOLATION. Every other property here is plain JSON data and would cross any
    // transport; `response` is a DOM node, and the structured clone algorithm refuses
    // it outright. Fire and forget, never awaited, because `recordEvent` returns
    // nothing precisely so that there is nothing to await.
    this.services.recordEvent('item.responded', {
      itemId: 'selection',
      itemKind: 'choice',
      response: this,
    });
  }
}
