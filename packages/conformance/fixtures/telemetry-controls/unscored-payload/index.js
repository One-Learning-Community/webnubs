// The negative control for TELEMETRY-036: a widget that puts a completion flag in a
// payload the specification makes empty.
//
// ONE DEVIATION, AND IT IS THE `complete: true` BELOW. Everything else about this widget is
// conformant and comes from the shared bases: it dispatches one discovery event of the
// normative type, declares exactly the one service it calls, attaches an open shadow root,
// honours the focus contract, and emits an `attempt.started` and an `item.responded` that
// both validate. It also picks the RIGHT VERB, which is what makes it evidence about
// TELEMETRY-036 alone — an assertion that failed it on TELEMETRY-037 as well would be
// reporting the verb choice, and the verb choice here is correct.
//
// THE DEVIATION IS NOT ADVERSARIAL AND THAT IS WHY IT IS WORTH GRADING. `complete: true` is
// what a well-meaning implementer writes: it says the thing the three findings in this
// repository wanted said, and it looks like an improvement on an empty object. The
// specification refuses it because its FALSE value would say what `progress.changed`
// already says under TELEMETRY-019, and two spellings of one fact hand every reader a
// choice for no gain. A widget shipping this field would find its events rejected by the
// schema at a host it had never tested against, months after the line was written.

import { TelemetryControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-unscored-payload';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['recordEvent']);

export class WidgetClass extends TelemetryControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Unscored-payload control';
  }

  /** @returns {void} */
  emitSequence() {
    this.emitAttemptAndResponse();

    // THE VIOLATION. TELEMETRY-036 makes this payload an empty object.
    this.emit({ verb: 'result.unscored', payload: { complete: true } });
  }
}
