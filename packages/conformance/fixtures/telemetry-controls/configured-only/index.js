// The control for a leaf widget that renders nothing interactive until it has content.
//
// LIFECYCLE-010 lets a widget show nothing but a notice while it has no configuration, and a
// conformant widget often does. Before the suite accepted a configuration, every such widget
// was graded on its empty state only: the telemetry probe found no control, and the tier
// reported `cantTell` for an interface it never saw. Cold run 1's two-bucket sort was exactly
// this widget (spec/questions/cold-run-1.md, G1).
//
// Conformant in both states. Without `config` it renders a paragraph and no control; with
// one, it renders the control the shared base wires to `emitSequence`, and ends the attempt
// the way `unscored-result/` does. So the same module grades `cantTell` without a
// configuration and `pass` with one, and the difference is the configuration alone.

import { TelemetryControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-configured-only';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['recordEvent']);

export class WidgetClass extends TelemetryControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.config = undefined;
  }

  /** @returns {void} */
  renderShell() {
    if (this.shadowRoot.childElementCount > 0) return;
    const label = this.config?.label;
    if (typeof label !== 'string' || label === '') {
      const waiting = document.createElement('p');
      waiting.textContent = 'This activity is waiting for its content.';
      this.shadowRoot.replaceChildren(waiting);
      return;
    }
    this.label = label;
    super.renderShell();
  }

  /** @returns {void} */
  emitSequence() {
    this.emitAttemptAndResponse();
    this.emit({ verb: 'result.unscored', payload: {} });
  }
}
