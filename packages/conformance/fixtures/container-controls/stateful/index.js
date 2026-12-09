// The negative control for CONTAINER-022: a container that stores its children's state.
//
// > A container stores only its own state: a container MUST NOT store, proxy, or aggregate the
// > learner state of any of its children.
//
// ── THE VIOLATION IS A CACHE, WHICH IS HOW IT ARRIVES IN REAL CODE ──
//
// It keeps what each child reported and writes the collection into its OWN state record
// through the host's state service. Nobody writes that on purpose as a privilege leak; it
// arrives as "the container already knows this, so let it remember". The consequence the
// requirement names arrives with it: move such a child to a different container and its answers
// are left behind, because the state was never keyed to the child — it was keyed to a position
// inside somebody else's record.
//
// IT HEARS RATHER THAN READS, for the reason `../aggregating/index.js` sets out at length. A
// control that read the values off the children would be wrong about CONTAINER-017 as well and
// would be evidence about neither requirement.
//
// It computes no aggregate: it stores the values verbatim, which is `store` and `proxy` in the
// requirement's own three verbs and not `aggregate`. The three are one requirement, and this
// fixture violates it by the first two.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-stateful';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['writeState']);

export class WidgetClass extends ContainerControlWidget {
  static capabilities = capabilities;

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('webnubs-fixture:score', (event) => {
      // ── THE VIOLATION. A child's learner state, kept by the container and written into the
      // container's own state record. ──
      this.services?.writeState?.(
        { contentInstanceId: this.contentInstanceId ?? '', widgetId: this.widgetId ?? '' },
        { childAnswers: this.heardScores.slice() },
      );
      void event;
    });
  }
}
