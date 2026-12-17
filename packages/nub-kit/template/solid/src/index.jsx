// __NUB_NAME__: __NUB_TITLE__. A statement and two options, as an ordinary Solid component.
// Declare what the widget is, write the component; `defineSolidWidget` does the rest: the host
// connection, notices, saving and restoring, telemetry, `focus()`. Solid, `@webnubs/widget-base`
// and `@webnubs/markdown` are host-provided: imported, never bundled.
//
// Events are `on:click`: Solid delegates `onClick` to the document, where a click from inside a
// shadow root arrives retargeted to the host element.
import { createMemo, createSignal, For, Show } from 'solid-js';
import { httpsOnly, inline } from '@webnubs/markdown-dom';
import { defineSolidWidget } from '@webnubs/widget-base/solid';
import { readOwn } from '@webnubs/widget-base/state';
import en from './messages/en.json' with { type: 'json' };
import { CHOICES, state } from './state.js';
import STYLES from './styles.css?inline';

/** The tag name this module suggests to a host, and the services it calls. */
export const suggestedTagName = '__NUB_NAME__';
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

function Activity(w) {
  const [choice, setChoice] = createSignal(null);
  const label = (name) => w.text(`option.${name}`);
  const chosen = () => w.text('status.chosen', { choice: label(choice()) });
  // Parsed once per statement string: a config write that leaves the text alone keeps the nodes.
  const source = createMemo(() => readOwn(w.config(), 'statement'));
  const statement = createMemo(() => inline(source(), { urlPolicy: httpsOnly }));

  w.state({
    save: () => ({ choice: choice() }),
    restore: (model) => {
      setChoice(model.choice);
      w.resumeAttempt();
    },
  });

  /** The learner picked an option: the first pick starts the attempt. */
  function pick(next) {
    if (next === choice()) return;
    w.beginAttempt();
    setChoice(next);
    w.record('item.responded', {
      itemId: 'statement',
      itemKind: 'choice',
      response: next,
      judgement: 'unjudged',
    });
    w.announce(chosen());
    w.save();
  }

  return (
    <>
      <p class="statement" part="statement">
        {statement()}
      </p>
      <div class="options" part="options">
        <For each={CHOICES}>
          {(name) => (
            <button
              type="button"
              class="option"
              part="option"
              aria-pressed={choice() === name ? 'true' : 'false'}
              on:click={() => pick(name)}
            >
              {label(name)}
            </button>
          )}
        </For>
      </div>
      <Show when={choice() !== null}>
        <p class="status" part="status">
          {chosen()}
        </p>
      </Show>
    </>
  );
}

const __NUB_CLASS__ = defineSolidWidget(
  {
    name: suggestedTagName,
    capabilities,
    // The host checks form-schema.json on accepting content (FORM-055). Rules left are the
    // widget's own, each [{pointer, key: 'check.…'}] (key in src/messages): here, a statement.
    extraChecks: (config) => {
      const statement = readOwn(config, 'statement');
      if (typeof statement === 'string' && statement.trim() !== '') return [];
      return [{ pointer: '/statement', key: 'check.statement' }];
    },
    catalog: en,
    state,
    focusTarget: '.option',
  },
  Activity,
  { styles: [STYLES] },
);

export { __NUB_CLASS__ as WidgetClass };
