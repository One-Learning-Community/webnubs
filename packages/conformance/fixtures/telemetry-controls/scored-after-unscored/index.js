// The negative control that separates TELEMETRY-037 from TELEMETRY-038, and the reason it
// exists is that without it the two identifiers would be one requirement graded twice.
//
// ONE DEVIATION, AND IT IS THE VERB OF THE SECOND ATTEMPT'S RESULT. Everything else about
// this widget is conformant, INCLUDING TELEMETRY-038: the two result events are in two
// different attempts, separated by a second `attempt.started`, so no single attempt carries
// both and the co-occurrence rule has nothing to say about it.
//
// WHAT IS STILL WRONG. TELEMETRY-038's rationale is the load-bearing sentence: "A widget
// either derived a score for this attempt or it did not, and that is a fact about the
// WIDGET rather than a state it passes through." This widget's first attempt emitted
// `result.unscored`, which is its own testimony that it is a widget for which no score is
// derivable. Its second attempt then emits `result.scored` — the event TELEMETRY-037
// requires it not to emit, for a result of record that is final and whose score, by the
// widget's own account of itself, cannot be derived.
//
// THIS IS WHY THE ASSERTION READS THE WHOLE RUN FOR TELEMETRY-037 AND ONE ATTEMPT FOR
// TELEMETRY-038, and it is the only evidence in the package that the two questions are
// different questions. Delete this fixture and the two identifiers become indistinguishable
// — every verdict either would produce, the other would produce too — which is exactly the
// shape of a requirement that has stopped being graded without anybody's report changing.
//
// THE DEVIATION IS NOT ADVERSARIAL. It is what a widget looks like when the new verb is
// wired into one code path and the old one is left standing in another: a first attempt
// through the reviewed path, a retry through the path nobody reread.

import { TelemetryControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-scored-after-unscored';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['recordEvent']);

export class WidgetClass extends TelemetryControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Scored-after-unscored control';
  }

  /** @returns {void} */
  emitSequence() {
    // Attempt one, entirely conformant.
    this.emitAttemptAndResponse();
    this.emit({ verb: 'result.unscored', payload: {} });

    // Attempt two. The boundary is real — this is what keeps TELEMETRY-038 satisfied.
    this.emitAttemptAndResponse();

    // THE VIOLATION. A second attempt at the same item, from a widget that has already said
    // it cannot derive a score, reported with a number.
    this.emit({ verb: 'result.scored', payload: { score: 0, complete: true } });
  }
}
