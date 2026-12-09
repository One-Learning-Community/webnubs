// The UNOBSERVED arm: a widget that connects, reports a response, and never reports a
// result of record at all.
//
// IT IS NOT A DEVIANT CONTROL AND NOTHING ABOUT IT IS WRONG. Reporting an item and no
// attempt-level result is what every widget in this repository did before §3.5 existed, and
// it is still conformant: TELEMETRY-037's antecedent is a result of record that is FINAL,
// and this widget never claims to have one.
//
// WHAT IT IS FOR IS THE THIRD OUTCOME. The assertion's hardest branch is the one where the
// widget never reached the situation the requirement is about, because the tempting answer
// there is `pass` — nothing was seen to go wrong. `pass` would be a suite getting greener as
// it got less able to see, and this fixture is what pins `cantTell` instead. Deleting it
// would leave that branch reachable only by widgets that are ALSO wrong about something
// else, which is how an unobservable case quietly becomes an observed one.
//
// IT MUST CONNECT, WHICH IS WHY IT IS NOT THE TRIVIAL FIXTURE. A widget that never reached
// the host produces a different `cantTell` with a different sentence — "it had no recording
// service to emit through" rather than "it emitted no `result.unscored`" — and the two are
// different facts. A control that could not tell them apart would let the assertion report
// the first while believing it had observed the second.

import { TelemetryControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-no-result';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['recordEvent']);

export class WidgetClass extends TelemetryControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'No-result control';
  }

  // `emitSequence` is NOT overridden. The base emits an attempt and a response and stops,
  // which is the whole of this fixture's contribution — and writing it out here would be a
  // second copy of the base's body that could drift from it.
}
