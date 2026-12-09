// The negative control for CONTAINER-017: a container that reaches into a child.
//
// > A container MUST NOT reach into a child element: it may neither read a property of a child
// > element, nor call a method on it other than the focus method, nor traverse a child's shadow
// > root.
//
// ── THE VIOLATION IS THE ONE THAT LOOKS LIKE HELPFULNESS ──
//
// It reads `child.title` to make its step heading nicer. That is the shape a real container
// author reaches for — not an attack, a courtesy — and it is exactly the coupling the
// requirement names: a container that reads a child's internals only works with children whose
// internals it knows, and the coupling is invisible until a child is updated.
//
// All three of the requirement's arms are exercised, because they are three different
// prohibitions and an assertion that caught only the first would look identical in a summary
// line: a PROPERTY READ (`title`), a METHOD CALL that is not `focus` (`getAttribute`), and a
// TRAVERSAL of the child's own root (`shadowRoot.querySelector`).
//
// It is wrong about nothing else. It computes no aggregate, stores nothing, writes nothing
// onto the child, and its focus delegation is the base's.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-reaching';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ContainerControlWidget {
  static capabilities = capabilities;

  /**
   * @param {ShadowRoot} root
   * @param {Array<{slotId: string, label: string}>} places
   * @returns {void}
   */
  decorate(root, places) {
    if (places.length === 0) return;
    const child = this.assignedToCurrentStep();
    if (child === null) return;

    // ── THE VIOLATION, ALL THREE ARMS. ──
    const borrowedTitle = child.title;
    const borrowedAttribute =
      typeof child.getAttribute === 'function' ? child.getAttribute('slot') : null;
    const insideTheChild = child.shadowRoot?.querySelector('button')?.textContent ?? null;

    const note = document.createElement('p');
    note.textContent = [borrowedTitle, borrowedAttribute, insideTheChild]
      .filter((value) => typeof value === 'string' && value !== '')
      .join(' · ');
    root.append(note);
  }
}
