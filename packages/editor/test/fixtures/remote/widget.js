// A plain HTMLElement widget with no imports, served from a second origin. It renders its title
// as text, and its own check refuses a title of exactly "one".
export const suggestedTagName = 'editor-test-card';
export class WidgetClass extends HTMLElement {
  static checkConfig(config) {
    return config?.title === 'one' ? [{ pointer: '/title', message: 'A title needs more than one word.' }] : [];
  }
  set config(value) {
    this._config = value;
    this.textContent = `card: ${value?.title ?? ''}`;
  }
  get config() {
    return this._config;
  }
  connectedCallback() {
    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }));
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({ capabilities: [], widgetName: 'editor-test-card' });
    }
    this.textContent = `card: ${this._config?.title ?? ''}`;
  }
}
