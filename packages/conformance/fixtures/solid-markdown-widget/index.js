// A deliberately boring widget on the second substrate, for the copy-count assertions.
//
// It imports `solid-js` by bare specifier, so a page that instantiates it loads a substrate
// that publishes no version registry in production, and it imports `@webnubs/markdown`, whose
// registry the suite can count. That combination is the one a count over registries alone would
// pass: the parser counts as one copy, the substrate is not counted at all. The widget renders a
// text node and nothing more; it is not a demonstration of Solid.

import { createRoot, createSignal } from 'solid-js';
import '@webnubs/markdown';

export const suggestedTagName = 'webnubs-solid-markdown-probe';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    createRoot(() => {
      const [text] = createSignal('solid markdown probe');
      root.append(text());
    });
  }
}
