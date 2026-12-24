// A small widget whose form has one custom field: a named colour, shown as a chip.
//
// It exists to prove the custom editor control path end to end on this host: its distribution
// carries an authoring module (`acme-swatch-authoring.js`), and its form schema names the
// element that module supplies. Hand-written, no build, no imports.

export const suggestedTagName = 'acme-swatch';
export const capabilities = Object.freeze([]);

const HOST_EVENT_TYPE = 'webnubs:host';

export class WidgetClass extends HTMLElement {
    #config = undefined;

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
    }

    set config(next) {
        this.#config = next;
        if (this.isConnected) this.draw();
    }

    get config() {
        return this.#config;
    }

    connectedCallback() {
        this.draw();
        const detail = { version: null, connect: null };
        this.dispatchEvent(
            new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }),
        );
        if (typeof detail.connect === 'function') {
            Promise.resolve(detail.connect({ capabilities, widgetName: this.localName })).catch(
                () => {},
            );
        }
    }

    draw() {
        const title = typeof this.#config?.title === 'string' ? this.#config.title : '';
        const colour = this.#config?.colour;
        const text = document.createElement('p');
        if (title === '' || colour === null || typeof colour !== 'object') {
            text.textContent = 'This swatch is waiting for its content.';
            this.shadowRoot.replaceChildren(text);
            return;
        }
        const chip = document.createElement('span');
        chip.style.cssText = `display:inline-block;inline-size:1em;block-size:1em;margin-inline-end:0.5em;border:1px solid currentColor;background:hsl(${Number(colour.hue) || 0} 70% 50%)`;
        text.append(chip, `${title}: ${colour.name ?? ''}`);
        this.shadowRoot.replaceChildren(text);
    }

    focus() {
        return false;
    }
}
