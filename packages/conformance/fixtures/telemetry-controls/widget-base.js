// The conformant half of every telemetry control in this directory.
//
// IT EXTENDS `channel-controls/widget-base.js` RATHER THAN COPYING IT, AND THE CHOICE IS
// THE SAME ONE THAT FILE ARGUES FOR AT LENGTH. Each fixture next door exists to be wrong
// about exactly one requirement, and a negative control is evidence about the thing it
// violates only if everything else about it is sound. That property is what a shared base
// buys, and it is worth exactly as much here: a telemetry control that had also got its
// discovery handshake wrong would be evidence about neither.
//
// WHAT THIS LAYER ADDS IS THE ONE THING THE CHANNEL BASE DELIBERATELY DOES NOT HAVE. Its
// header says so in as many words — "deliberately thinner than the specification permits a
// real widget to be — no telemetry vocabulary, no state persistence, no preferences
// handling". So the telemetry vocabulary lives here, where the assertion that grades it can
// vary it per fixture, and the channel base stays the thin thing its own controls need.
//
// THE SEQUENCE IS DRIVEN FROM A CLICK RATHER THAN FROM CONNECTION, and that is not
// decoration. A widget's state read happens on connection; its telemetry happens when a
// learner does something, which is why the suite's probe presses the first control in the
// shadow root. A fixture that emitted on connection would be graded on a path no real
// widget uses, and the assertion would pass against it while never exercising the path it
// was written for.
//
// NOTHING HERE IS A REFERENCE WIDGET. `fixtures/reference-vanilla-widget/` is the artefact
// written to be copied.

import { ChannelControlWidget } from '../channel-controls/widget-base.js';

export { DECLARABLE, HOST_EVENT_TYPE, PROTOCOL_REVISION } from '../channel-controls/widget-base.js';

/**
 * The item every control in this directory reports against.
 *
 * `text-entry` because the unknown-score case is what §3.5 was written from — a written
 * response whose correctness a person decides, sometimes days later and sometimes never.
 * A control graded on the representation of an underivable score should be an item kind
 * that genuinely has one.
 */
export const ITEM_ID = 'telemetry-control-item';

export class TelemetryControlWidget extends ChannelControlWidget {
  /**
   * Every control in this directory declares `recordEvent` and nothing else.
   *
   * ONE MEMBER, so that a control which is wrong about a telemetry requirement is not also
   * wrong about CHANNEL-009 — a widget declaring services it never calls would put a
   * second finding in a fixture whose whole argument is that there is one.
   */
  static capabilities = Object.freeze(['recordEvent']);

  constructor() {
    super();
    this.label = 'Telemetry control';
    this.emitted = [];
  }

  /**
   * Arm the control. The emission happens on the press, never here.
   *
   * @returns {void}
   */
  whenConnected() {
    const control = this.shadowRoot?.querySelector('button');
    if (control === null || control === undefined) return;
    control.addEventListener('click', () => {
      this.emitSequence();
    });
  }

  /**
   * Hand one event to the host, recording it locally as well.
   *
   * The local record exists for the fixture's own isolation controls in
   * tests/protocol.spec.js — a control that emitted nothing because its host connection
   * had failed would otherwise be indistinguishable from one whose emission is the
   * deviation under test.
   *
   * @param {{verb: string, payload: object}} event
   * @returns {void}
   */
  emit(event) {
    this.emitted.push(event.verb);
    // CHANNEL-017: fire and forget, and nothing is awaited. A widget that awaited this
    // would be depending on a response LIFECYCLE-021 forbids it to depend on.
    this.services?.recordEvent(event);
  }

  /**
   * One conformant response, with no result of record after it.
   *
   * Shared because every control in this directory begins the same way: what distinguishes
   * them is what they say about the ATTEMPT, and a control whose item event also differed
   * would be evidence about two things.
   *
   * @returns {void}
   */
  emitAttemptAndResponse() {
    this.emit({ verb: 'attempt.started', payload: {} });
    this.emit({
      verb: 'item.responded',
      payload: { itemId: ITEM_ID, itemKind: 'text-entry', response: 'a written answer' },
    });
  }

  /**
   * What this control says about the attempt. Overridden by every subclass.
   *
   * @returns {void}
   */
  emitSequence() {
    this.emitAttemptAndResponse();
  }
}
