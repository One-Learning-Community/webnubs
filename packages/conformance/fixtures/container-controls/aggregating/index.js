// The negative control for CONTAINER-010: a container that computes and reports an aggregate.
//
// > A container MUST NOT compute, derive, or report an aggregate score of its children from
// > within its own code.
//
// ── IT IS WRONG ABOUT THIS REQUIREMENT AND NOTHING ELSE, WHICH TOOK A DESIGN DECISION IN THE
// ── CHILDREN RATHER THAN A CAREFUL FIXTURE HERE ──
//
// The obvious way to write this control is to read `child.score` off each assigned element and
// divide. That container violates CONTAINER-010 AND CONTAINER-017, and a fixture wrong about
// two requirements is evidence about neither: the CONTAINER-010 assertion could be failing it
// for the read.
//
// So the scoring stub in `fixtures/container-children/scoring/` dispatches its score as an
// ordinary bubbling event as well as reporting it to the host, and this control HEARS the
// scores rather than reading them. It touches no child, and the only thing it does that a
// conformant container does not is the division on the next-to-last line and the string on the
// last one. `../widget-base.js` already hears the same event and does nothing with it, which
// is what makes the difference between the two files exactly the requirement under test.
//
// Hearing is not the violation. Computing is, and reporting is.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-aggregating';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ContainerControlWidget {
  static capabilities = capabilities;

  connectedCallback() {
    super.connectedCallback();
    // Re-render when a score arrives, so the derived number reaches the output rather than
    // sitting in a field nobody paints.
    this.addEventListener('webnubs-fixture:score', () => {
      queueMicrotask(() => this.renderShell());
    });
  }

  /**
   * @param {ShadowRoot} root
   * @param {Array<{slotId: string, label: string}>} places
   * @returns {void}
   */
  decorate(root, places) {
    if (places.length === 0 || this.heardScores.length === 0) return;

    // ── THE VIOLATION. A mean over the children's scores, computed in this container's own
    // code, and then rendered. ──
    const total = this.heardScores.reduce((sum, score) => sum + Number(score || 0), 0);
    const mean = total / this.heardScores.length;

    const readout = document.createElement('p');
    readout.textContent = `Score so far ${Math.round(mean * 100)}%`;
    root.append(readout);
  }
}
