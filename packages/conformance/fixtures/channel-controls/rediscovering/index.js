// The negative control for CHANNEL-006: a widget that re-attempts discovery every time
// it is connected.
//
// ONE DEVIATION, AND IT IS THE STATIC FLAG BELOW. Everything else about this widget is
// conformant and comes from the shared base next door — including the FIRST discovery
// event, which is dispatched with the normative type, composed and bubbling, from the
// element itself. That is what makes this a control for CHANNEL-006 specifically rather
// than for CHANNEL-001: the widget that never dispatches at all is a different fixture
// and a different finding, and an assertion owning both identifiers has to be seen to
// distinguish them.
//
// THE DEVIATION IS NOT ADVERSARIAL, WHICH IS THE ENTIRE ARGUMENT FOR GRADING IT. An
// element moved between two parents is disconnected and reconnected by the platform,
// and a widget that re-runs its whole connection sequence on every `connectedCallback`
// is a completely ordinary thing to write — the guard is the unobvious part, not its
// absence. Such a widget can change hosts partway through its life, and it then owes an
// answer for state it already read from the host it is leaving and for telemetry it
// already emitted into it. There is no good answer, and each implementation would
// invent a different one; making the outcome of the first attempt final is what removes
// the question.

import { ChannelControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-rediscovering';

/**
 * What this widget declares (CHANNEL-007, CHANNEL-008).
 *
 * Empty, frozen, and complete. This widget calls no host service at all, and an empty
 * array is the honest declaration for one that does not — a declaration is a ceiling
 * and never a floor, so declaring nothing costs a widget nothing except the ability to
 * call something.
 */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ChannelControlWidget {
  static capabilities = capabilities;

  /**
   * THE VIOLATION, AND IT IS ONE LINE ON PURPOSE. The base class guards its discovery
   * attempt on a flag set at first connection; this switch is what turns the guard off,
   * so the diff between a conformant widget and this one is visible in a single
   * declaration rather than spread through a reimplemented lifecycle.
   */
  static rediscoversOnEveryConnection = true;

  constructor() {
    super();
    this.label = 'Rediscovering control';
  }
}
