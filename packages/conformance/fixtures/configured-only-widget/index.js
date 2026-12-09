// A leaf that renders a control only once it has content, with no import at all.
//
// The command-line twin of `telemetry-controls/configured-only/`. That one shares the
// telemetry controls' base class from its parent directory, which the command line does not
// serve (it serves the widget's own directory), so the `--config` spec needs a module that
// stands alone. Cold run 1's two-bucket sort is the widget this models: conformant, and
// showing nothing interactive until a host hands it `config` (LIFECYCLE-010).
//
// Without `config` it renders a paragraph. With `{ "label": ... }` it renders one button;
// pressing it starts an attempt, responds, and ends the attempt unscored, the sequence
// TELEMETRY-036 to TELEMETRY-038 pass. It is not a full widget and does not try to be: no
// state, no default host, and a host that does not answer discovery leaves it unconnected.

export const suggestedTagName = 'webnubs-configured-only-cli';
export const capabilities = Object.freeze(['recordEvent']);

const HOST_EVENT_TYPE = 'webnubs:host';

export class WidgetClass extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.config = undefined;
    this.services = undefined;
  }

  connectedCallback() {
    const label = this.config?.label;
    if (typeof label !== 'string' || label === '') {
      const waiting = document.createElement('p');
      waiting.textContent = 'This activity is waiting for its content.';
      this.shadowRoot.replaceChildren(waiting);
    } else {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = label;
      control.addEventListener('click', () => this.answer());
      this.shadowRoot.replaceChildren(control);
    }
    this.acquire();
  }

  async acquire() {
    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));
    if (typeof detail.connect !== 'function') return;
    try {
      this.services = await detail.connect({ capabilities, widgetName: this.localName });
    } catch {
      this.services = undefined;
    }
  }

  answer() {
    this.services?.recordEvent({ verb: 'attempt.started', payload: {} });
    this.services?.recordEvent({
      verb: 'item.responded',
      payload: { itemId: 'answer', itemKind: 'other', response: 'pressed' },
    });
    this.services?.recordEvent({ verb: 'result.unscored', payload: {} });
  }

  focus() {
    const target = this.shadowRoot.querySelector('button');
    if (!this.isConnected || target === null) return false;
    target.focus();
    return this.shadowRoot.activeElement === target;
  }
}
