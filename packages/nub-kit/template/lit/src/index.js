// __NUB_NAME__: __NUB_TITLE__. A statement and two options. Declare what the widget is, write
// `renderActivity()`; the base class does the rest: the host connection, notices, saving and
// restoring, telemetry, `focus()`. Lit, `@webnubs/widget-base` and `@webnubs/markdown` are
// host-provided: imported, never bundled.
import { html, nothing, unsafeCSS } from 'lit';
import { validate } from '@webnubs/content-validate';
import { httpsOnly, inline } from '@webnubs/markdown-dom';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import { readOwn } from '@webnubs/widget-base/state';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import { CHOICES, state } from './state.js';
import STYLES from './styles.css?inline';

/** The tag name this module suggests to a host. */
export const suggestedTagName = '__NUB_NAME__';

/** The host services this widget calls. */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

class __NUB_CLASS__ extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static schema = formSchema;
  static validate = validate;
  // Rules form-schema.json cannot state: [{pointer: '/statement', key: 'check.…'}] (key in messages).
  static extraChecks = () => [];
  static catalog = en;
  static state = state;
  static focusTarget = '.option';
  static styles = unsafeCSS(STYLES);
  static properties = { choice: { state: true } };

  constructor() {
    super();
    this.choice = null;
  }

  saveState() {
    return { choice: this.choice };
  }

  restoreState(model) {
    this.choice = model.choice;
    this.resumeAttempt();
  }

  /** The learner picked an option: the first pick starts the attempt. */
  pick(choice) {
    if (choice === this.choice) return;
    this.beginAttempt();
    this.choice = choice;
    this.record('item.responded', {
      itemId: 'statement',
      itemKind: 'choice',
      response: choice,
      judgement: 'unjudged',
    });
    this.announce(this.text('status.chosen', { choice: this.text(`option.${choice}`) }));
    this.save();
  }

  renderActivity() {
    const statement = readOwn(this.config, 'statement');
    return html`
      <p class="statement" part="statement">
        ${this.memo('statement', statement, () => inline(statement, { urlPolicy: httpsOnly }))}
      </p>
      <div class="options" part="options">
        ${CHOICES.map(
          (choice) => html`
            <button
              type="button"
              class="option"
              part="option"
              aria-pressed=${this.choice === choice ? 'true' : 'false'}
              @click=${() => this.pick(choice)}
            >
              ${this.text(`option.${choice}`)}
            </button>
          `,
        )}
      </div>
      ${
        this.choice === null
          ? nothing
          : html`<p class="status" part="status">
              ${this.text('status.chosen', { choice: this.text(`option.${this.choice}`) })}
            </p>`
      }
    `;
  }
}

export { __NUB_CLASS__ as WidgetClass };
