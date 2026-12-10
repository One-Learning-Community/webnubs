// A negative control for MODULE-030: a widget that finds itself through the document.
//
// It looks itself up with `document.querySelector(this.localName)` and renders only when
// that finds it. In a document's light tree it does, so this widget works there. Inside a
// shadow root it does not own, the document's query cannot see it, so it renders nothing
// and never looks for a host. That difference is exactly what MODULE-030 forbids, and the
// suite must report it as a failure.
//
// Everything else about it is ordinary: an open shadow root, the discovery handshake by
// hand, no import of anything from this project.

export const suggestedTagName = 'vendor-document-bound';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // THE DEFECT. A widget that wanted to find itself should use `this`.
    if (document.querySelector(this.localName) !== this) return;

    const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    const text = document.createElement('p');
    text.textContent = 'rendered';
    root.replaceChildren(text);

    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }));
    if (typeof detail.connect === 'function') {
      detail.connect({ capabilities: [], widgetName: 'document-bound' });
    }
  }
}
