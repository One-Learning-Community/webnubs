// The POSITIVE control for TELEMETRY-036, TELEMETRY-037 and TELEMETRY-038: a widget that
// gets the unscorable attempt right.
//
// IT IS HERE FOR THE SAME REASON THE THREE DEVIANT CONTROLS ARE. An assertion graded only
// against widgets that violate it cannot distinguish "this finds the violation" from "this
// fails everything it is pointed at", and an assertion graded only against conformant ones
// cannot distinguish "this passes the conformant case" from "this returns pass". The four
// fixtures in this directory are one experiment with four arms, and the isolation controls
// in tests/protocol.spec.js assert that each arm produces the verdict vector it was built
// for rather than merely that the run went green.
//
// This is also the closest thing in the package to what Short Answer now does: an item
// whose correctness a person decides, a response reported honestly, and a result of record
// that says it is final and carries no number.

import { TelemetryControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-unscored-result';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['recordEvent']);

export class WidgetClass extends TelemetryControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Unscored-result control';
  }

  /** @returns {void} */
  emitSequence() {
    this.emitAttemptAndResponse();

    // THE CONFORMANT REPRESENTATION. The payload is empty and the emptiness IS the
    // message (TELEMETRY-036); no `result.scored` is emitted anywhere in this widget's
    // life, so TELEMETRY-037 and TELEMETRY-038 are both satisfied for the same reason.
    this.emit({ verb: 'result.unscored', payload: {} });
  }
}
