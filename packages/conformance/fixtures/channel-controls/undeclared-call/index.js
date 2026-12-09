// The negative control for CHANNEL-009: a widget that calls past its own declaration.
//
// ONE DEVIATION, AND IT IS THE `announce` CALL BELOW. Everything else about this widget
// is conformant and comes from the shared base next door: it dispatches one discovery
// event of the normative type, refuses an incompatible host and says so where the page
// author will see it, exports a frozen `capabilities` array whose every member is
// declarable, attaches an open shadow root, and honours the focus contract. Its
// isolation controls in tests/protocol.spec.js assert exactly that, and they run before
// the finding for the reason every isolation control in that file runs first.
//
// THE DEVIATION IS NOT ADVERSARIAL AND THAT IS WHY IT IS WORTH GRADING. A widget that
// reaches for `announce` after declaring only `readState` is what happens when a
// feature is added and the manifest is not — the call works in development against a
// permissive host, and fails in a real deployment where the host refuses it on the wire
// whatever the widget's own grant says. The suite's job is to find that before an
// administrator approves the install, which is the last moment the declaration can be
// read by a person.
//
// The call is wrapped in a try/catch because a conformant host binds an undeclared name
// to a function that throws in the caller's realm, and an unhandled rejection in the
// page would be a second, unrelated thing wrong with this fixture.

import { ChannelControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-undeclared-call';

/**
 * What this widget declares (CHANNEL-007, CHANNEL-008).
 *
 * One member, frozen, and every member declarable — so this export is conformant and
 * the violation below is a violation of CHANNEL-009 alone. A control that had also got
 * its declaration wrong would be evidence about neither requirement.
 */
export const capabilities = Object.freeze(['readState']);

export class WidgetClass extends ChannelControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Undeclared-call control';
  }

  /** @returns {void} */
  whenConnected() {
    const services = this.services;

    // Declared, and therefore permitted. Present so that this fixture exercises the
    // legitimate path too: a control whose only service call was the illegitimate one
    // could not distinguish "the assertion catches an undeclared call" from "the
    // assertion fails any widget that calls anything".
    services.readState(this.stateScope, { signal: this.reads.signal });

    // THE VIOLATION. `announce` is not in this module's `capabilities` export, so
    // calling it is exactly what CHANNEL-009 forbids.
    try {
      services.announce('This widget forgot to declare the service it just used.');
    } catch {
      // A conformant host throws here, naming the service and the one line that would
      // permit the call. Swallowed so that this fixture's single deviation stays
      // single: an unhandled rejection would be a second thing wrong with it.
    }
  }
}
