// A widget's authoring module, as a distribution ships one (MODULE-042): one export,
// `customFields`, keyed by tag name. It registers nothing. Imports nothing of ours.

class SwatchField extends HTMLElement {
  #value = '';

  constructor() {
    super();
    const input = document.createElement('input');
    input.setAttribute('part', 'control');
    this.attachShadow({ mode: 'open' }).append(input);
    input.addEventListener('input', (event) => {
      this.dispatchEvent(
        new CustomEvent('webnubs:field-change', { detail: { value: event.target.value } }),
      );
    });
  }

  set value(next) {
    this.#value = next ?? '';
    this.shadowRoot.querySelector('input').value = this.#value;
  }

  get value() {
    return this.#value;
  }

  focus() {
    this.shadowRoot.querySelector('input').focus();
    return true;
  }
}

export const customFields = {
  'acme-swatch-field': SwatchField,
  // Listed in the descriptor, and not a class: a packaging fault the host must skip.
  'acme-broken-field': 42,
};
