// The negative control for TELEMETRY-038, which also fails TELEMETRY-037 — and the two
// failures being DIFFERENT failures is the point of this fixture sitting beside
// `scored-after-unscored/`.
//
// ONE DEVIATION, AND IT IS THE SECOND RESULT EVENT BELOW. Everything else about this widget
// is conformant: the discovery handshake, the declaration, the shadow root, the focus
// contract, the response event, and the empty payload on the unscored result. It emits BOTH
// kinds of result of record inside ONE attempt.
//
// WHY THAT IS TWO VIOLATIONS RATHER THAN ONE COUNTED TWICE. TELEMETRY-038 forbids the
// co-occurrence within an attempt: the widget has told the host two different things about
// one result of record and nothing in the document says which is the answer, because §6
// makes the most recent `result.scored` authoritative WITHIN ITS OWN KIND and deliberately
// does not arbitrate across kinds. TELEMETRY-037 is the separate, wider fault: the widget's
// own `result.unscored` is its testimony that no score for it is derivable — TELEMETRY-038's
// own rationale says derivability "is a fact about the widget rather than a state it passes
// through" — so a `result.scored` from the same widget is the event TELEMETRY-037 requires
// it not to emit. `scored-after-unscored/` next door isolates the second fault from the
// first by putting the two events in DIFFERENT attempts, where the co-occurrence rule has
// nothing to say and TELEMETRY-037 still does.
//
// THE DEVIATION IS NOT ADVERSARIAL. This is what a widget looks like after somebody adds
// the new verb and leaves the old emission in place — the change works, the new event
// arrives, and nobody notices that the old one is still going out beside it.

import { TelemetryControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-both-results';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['recordEvent']);

export class WidgetClass extends TelemetryControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Both-results control';
  }

  /** @returns {void} */
  emitSequence() {
    this.emitAttemptAndResponse();

    // Conformant on its own, and it is what makes the next line a violation rather than an
    // ordinary scored result: this is the widget stating that no score for this attempt is
    // derivable.
    this.emit({ verb: 'result.unscored', payload: {} });

    // THE VIOLATION, and it is inside the SAME attempt — no second `attempt.started`
    // separates the two.
    this.emit({ verb: 'result.scored', payload: { score: 0, complete: true } });
  }
}
