// The shared shape of the config-check controls: a plain element with an open root that shows a
// notice while its configuration is missing or refused, and a button once it has a usable one.
// Each control changes one thing about it, so each grades one requirement differently.
//
// A usable configuration is an object with a non-empty string `label`.

/** The problems with a configuration, `[]` when it is usable. */
export function problemsOf(config) {
  if (config === null || typeof config !== 'object')
    return [{ pointer: '', message: 'Add settings.' }];
  if (typeof config.label !== 'string' || config.label === '') {
    return [{ pointer: '/label', message: 'Write a label.' }];
  }
  return [];
}

export class ConfigCheckControl extends HTMLElement {
  /** Override to render something else while unconfigured or refused. */
  static showsControlWhenRefused = false;
  static showsControlUnconfigured = false;

  #config = undefined;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  get config() {
    return this.#config;
  }

  set config(value) {
    this.#config = value;
    if (this.isConnected) this.render();
  }

  connectedCallback() {
    this.render();
  }

  focus() {
    const button = this.shadowRoot.querySelector('button');
    if (!this.isConnected || button === null) return false;
    button.focus();
    return true;
  }

  render() {
    const unconfigured = this.#config === undefined || this.#config === null;
    const usable = !unconfigured && problemsOf(this.#config).length === 0;
    const control =
      usable ||
      (unconfigured && this.constructor.showsControlUnconfigured) ||
      (!unconfigured && this.constructor.showsControlWhenRefused);
    if (control) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = typeof this.#config?.label === 'string' ? this.#config.label : 'Go';
      this.shadowRoot.replaceChildren(button);
    } else {
      const notice = document.createElement('p');
      notice.textContent = 'This activity is waiting for usable settings.';
      this.shadowRoot.replaceChildren(notice);
    }
  }
}
