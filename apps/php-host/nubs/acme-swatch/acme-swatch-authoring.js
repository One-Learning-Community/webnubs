// The swatch's authoring module (MODULE-042): one export, `customFields`, keyed by tag name.
// It registers nothing; the host does. It imports nothing.
//
// The control edits an object value, `{ name, hue }`. It renders no label, description or
// error of its own (FORM-016): the host draws those around it. It reads nothing from its
// environment; it uses what it is given, including the whole config (AUTHORING-032), which
// it shows here only to prove it arrived.

const FIELD_CHANGE_EVENT = 'webnubs:field-change';

class SwatchField extends HTMLElement {
    #value = { name: '', hue: 0 };
    #config = {};
    #path = '';
    #label = '';
    #name = document.createElement('input');
    #hue = document.createElement('input');
    #chip = document.createElement('span');
    #seen = document.createElement('p');

    constructor() {
        super();
        this.#name.type = 'text';
        this.#hue.type = 'range';
        this.#hue.min = '0';
        this.#hue.max = '359';
        this.#chip.style.cssText =
            'display:inline-block;inline-size:1.5em;block-size:1.5em;border:1px solid currentColor;vertical-align:middle;margin-inline:0.5em';
        this.#seen.style.cssText = 'font-size:0.85em;margin:0.25em 0 0';
        const row = document.createElement('div');
        row.append(this.#name, this.#chip, this.#hue);
        this.attachShadow({ mode: 'open' }).append(row, this.#seen);
        const report = () => {
            const next = { name: this.#name.value, hue: Number(this.#hue.value) };
            this.dispatchEvent(new CustomEvent(FIELD_CHANGE_EVENT, { detail: { value: next } }));
        };
        this.#name.addEventListener('input', report);
        this.#hue.addEventListener('input', report);
    }

    set value(next) {
        this.#value = next !== null && typeof next === 'object' ? next : { name: '', hue: 0 };
        this.draw();
    }

    get value() {
        return this.#value;
    }

    set config(next) {
        this.#config = next !== null && typeof next === 'object' ? next : {};
        this.draw();
    }

    get config() {
        return this.#config;
    }

    set path(next) {
        this.#path = typeof next === 'string' ? next : '';
        this.draw();
    }

    get path() {
        return this.#path;
    }

    set label(next) {
        this.#label = typeof next === 'string' ? next : '';
        this.draw();
    }

    get label() {
        return this.#label;
    }

    draw() {
        const name = typeof this.#value.name === 'string' ? this.#value.name : '';
        const hue = Number(this.#value.hue) || 0;
        if (this.#name.value !== name) this.#name.value = name;
        if (Number(this.#hue.value) !== hue) this.#hue.value = String(hue);
        this.#name.setAttribute('aria-label', `${this.#label} name`.trim());
        this.#hue.setAttribute('aria-label', `${this.#label} hue`.trim());
        this.#chip.style.background = `hsl(${hue} 70% 50%)`;
        const title = typeof this.#config.title === 'string' ? this.#config.title : '';
        this.#seen.textContent = `Editing ${this.#path || '(no path)'} of "${title}".`;
    }

    focus() {
        this.#name.focus();
        return this.shadowRoot.activeElement === this.#name;
    }
}

export const customFields = { 'acme-swatch-field': SwatchField };
