// The negative control for CONTAINER-005: a container that instantiates a child itself.
//
// > A container MUST NOT construct, define, import, or otherwise instantiate a child widget
// > element itself.
//
// THE DEVIATION IS TWO LINES AND EVERYTHING ELSE IS THE CONFORMANT BASE. It defines an element
// in the global registry and constructs one into its own output — the two halves of the same
// violation, kept together because an implementer who reaches for one reaches for both. The
// set of modules on the page would then be determined by container code rather than by the
// manifest an administrator approved, which is what the requirement exists to prevent.
//
// IT DEFINES A CLASS DECLARED HERE RATHER THAN IMPORTING A MODULE, and the reason is that a
// dynamic import is the one arm of this requirement a browser-side assertion cannot see
// directly. The registry call and the constructed element are both observable, and a container
// that imported a module in order to define it would produce exactly the same two
// observations. What is graded is the arrival of a widget element nobody supplied.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-instantiating';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze([]);

/** The element this container conjures. A widget element by shape and by name. */
class ConjuredChild extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot === null) this.attachShadow({ mode: 'open' });
  }

  /** @returns {boolean} */
  focus() {
    return false;
  }
}

export class WidgetClass extends ContainerControlWidget {
  static capabilities = capabilities;

  /**
   * @param {ShadowRoot} root
   * @param {Array<{slotId: string, label: string}>} places
   * @returns {void}
   */
  decorate(root, places) {
    if (places.length === 0) return;
    // THE VIOLATION, BOTH HALVES.
    if (customElements.get('webnubs-conjured-child') === undefined) {
      customElements.define('webnubs-conjured-child', ConjuredChild);
    }
    root.append(document.createElement('webnubs-conjured-child'));
  }
}
