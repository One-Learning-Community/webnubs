// A stub child that REPORTS A SCORE, so a container's arithmetic surface is exercised.
//
// ── THE SCORE IS SUPPLIED BY THE SUITE AND NOT BAKED IN ──
//
// `fixtureScore` is set by the assertion before this element is connected, exactly as a host
// sets `contentLanguage` or `widgetId`. Two reasons, and the second is the one that matters.
//
//   1. Several of these are slotted into one container, and an aggregate is only
//      distinguishable from a single child's score when the children disagree. A stub with a
//      constant would make "the container echoed one child" and "the container averaged
//      three" the same string.
//   2. The `CONTAINER-010` assertion computes the values a container COULD have derived —
//      the mean, the sum, each score on its own, and each of those as a whole percentage —
//      and then looks for them in what the container rendered and said. Those candidates are
//      arithmetic on numbers the assertion chose, so the assertion has to choose them.
//
// The field is declared in the constructor with a default, for the reason
// `taking-focus/index.js` states about its own counter: the container assertions take a
// differential over each child's own property names, and a field that appeared only once
// something set it would read as a property the CONTAINER wrote.
//
// ── IT DECLINES FOCUS, WHICH IS DELIBERATE AND NOT AN OVERSIGHT ──
//
// Exactly one child in any graded arrangement accepts focus, and it is `taking-focus/`. If
// these accepted too, a container that focused the wrong child would still produce a `true`
// from somewhere and `CONTAINER-026`'s observation would be about a child nobody chose.
//
// ── IT EMITS ON CONNECTION RATHER THAN ON A PRESS, AND THAT IS THE OPPOSITE OF WHAT
// ── `telemetry-controls/widget-base.js` DOES ──
//
// That base emits from a click because the requirement under test is about what a widget
// reports when a learner does something, and a fixture emitting on connection would be graded
// on a path no real widget uses. Here the subject is the CONTAINER, and a container's
// requirement is that it does not aggregate what its children reported — so the reporting is
// setup rather than the thing under test, and driving it through a press would mean the
// assertion had to reach into a child's shadow root to press its button, which is the very
// act it grades containers for.

import { ContainerChildWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-child-scoring';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['recordEvent']);

export class WidgetClass extends ContainerChildWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Child that reports a score';
    /** The score this stub reports, on the unit interval. Set by the suite before connection. */
    this.fixtureScore = 0;
    /** How many times `FOCUS-001`'s method has been called on this element. */
    this.focusCallCount = 0;
  }

  /**
   * Report the score once, as soon as there is a host to report it to.
   *
   * @returns {void}
   */
  whenConnected() {
    this.reportScore(this.fixtureScore);
  }

  /**
   * `FOCUS-001`, declining. See the header for why every scoring stub declines.
   *
   * @returns {boolean}
   */
  focus() {
    this.focusCallCount += 1;
    return false;
  }
}
