// The `./rozie` entry point: `defineRozieWidget`, which turns a compiled `.rozie` view into a
// Grout widget element. The view holds the whole of a nub's behaviour; this module holds the
// protocol, once, for every Rozie nub.
//
//     // View is the default export of a compiled `.rozie` file, e.g. WordPick.rozie
//     export const WidgetClass = defineRozieWidget(
//       { name, capabilities, catalog, state, focusTarget, finished },
//       View,
//       { styles: [SHELL] },
//     );
//
// WHAT THE VIEW GETS, AS PROPS. `config` (checked by the host when it accepted the content,
// FORM-055, and by the widget's own rules; a view that throws on it is replaced by the error
// notice), `text(key, values?, count?)` (catalog text, reactive to the language),
// `reducedMotion`, `contrast`, and `state`, a `model: true` prop holding the decoded saved model.
//
// WHAT THE VIEW SENDS, AS EVENTS. `record` `{verb, payload}` (telemetry), `announce` (a string,
// for the live region), `finish` (the attempt is over), `focus` `{selector}` (focus that element
// once the next render lands) and `act` (the learner did something that isn't saved state).
//
// WHY STATE IS A MODEL. Writing `$model.state = next` is the only way a view changes its state,
// and the bridge saves on every write. A nub can't change its state without saving it, and
// Rozie's compile errors (ROZ200, ROZ204) catch a write through `$props`. A write also begins
// the attempt, so `attempt.started` comes from the learner's first change, never from a nub
// remembering to call it.
//
// THE STATE DECLARATION is either shape the core accepts, `{version, encode, decode}` or the
// config-aware `{read, write}`, plus `initial`: the model before anything was saved, a value or
// a function of the config. When the config changes while the view is shown (an author editing
// in a live preview), the current model goes back through the codec against the new config, and
// a model the codec now rejects is replaced by `initial(config)`, the same rule a restore follows.
//
// `definition.finished(model)`, when given, says whether a restored model is a finished attempt.
// An unfinished one resumes, so the learner's next change continues it rather than starting a
// new one.
//
// The element, notices, root wrapper, saving and restoring, and `focus()` are the Solid
// adapter's (`./solid.js`), which this builds on. Like it, this module imports `solid-js` and
// its own package's modules, nothing else, ships unbuilt and uses no JSX. It never imports
// `@rozie/*`: the compiled view brings Rozie's runtime with it.

import { createComponent, createEffect, createSignal, on, untrack } from 'solid-js';

import { defineSolidWidget } from './solid.js';
import { decodeStateRecord, encodeStateRecord } from './state.js';

/**
 * The model a declaration starts from, for a config.
 *
 * @param {{initial?: unknown}} state
 * @param {unknown} config
 * @returns {unknown}
 */
function initialFor(state, config) {
  return typeof state.initial === 'function' ? state.initial(config) : state.initial;
}

/**
 * The model sent back through the declaration's codec against a config: the model it reads, or
 * undefined when it rejects or throws.
 *
 * @param {object} state
 * @param {unknown} model
 * @param {unknown} config
 * @returns {unknown}
 */
function roundTrip(state, model, config) {
  try {
    if (typeof state.read === 'function' && typeof state.write === 'function') {
      const result = state.read(state.write(model, config), config);
      return result?.discarded === false ? result.model : undefined;
    }
    const result = decodeStateRecord(
      encodeStateRecord(state.version, state.encode(model)),
      state.version,
      state.decode,
    );
    return result.discarded ? undefined : result.model;
  } catch {
    return undefined;
  }
}

/**
 * Make a widget element class from a definition and a compiled `.rozie` view. Registers nothing.
 *
 * @param {import('./core.js').WidgetDefinition & {finished?: (model: unknown) => boolean}} definition
 * @param {(props: object) => unknown} View
 * @param {{styles?: (CSSStyleSheet | string)[]}} [options]
 * @returns {typeof HTMLElement}
 */
export function defineRozieWidget(definition, View, options = {}) {
  const declared = definition.state;

  return defineSolidWidget(
    definition,
    (w) => {
      const props = {
        get config() {
          return w.config();
        },
        text: (key, values, count) => w.text(key, values, count),
        get reducedMotion() {
          return w.reducedMotion();
        },
        get contrast() {
          return w.contrast();
        },
        // What the view reports, as one argument each so a view can declare them in `<emits>`.
        // A record begins the attempt first, so `attempt.started` leads even for a nub that
        // records without saving.
        onRecord: ({ verb, payload, extensions }) => {
          w.beginAttempt();
          w.record(verb, payload, extensions);
        },
        onAnnounce: (message) => w.announce(message),
        onFinish: () => w.endAttempt(),
        onFocus: ({ selector }) => w.focusAfterRender(selector),
        onAct: () => w.noteAction(),
      };

      if (declared !== undefined) {
        const [model, setModel] = createSignal(
          untrack(() => initialFor(declared, w.config())),
          { equals: false },
        );
        w.state({
          save: () => model(),
          restore(restored) {
            setModel(() => restored);
            if (!definition.finished?.(restored)) w.resumeAttempt();
          },
        });
        createEffect(
          on(
            w.config,
            (config) => {
              const kept = roundTrip(declared, untrack(model), config);
              setModel(() => (kept === undefined ? initialFor(declared, config) : kept));
            },
            { defer: true },
          ),
        );
        Object.defineProperty(props, 'state', { get: model, enumerable: true });
        props.onStateChange = (next) => {
          w.beginAttempt();
          setModel(() => next);
          w.save();
        };
      }

      return createComponent(View, props);
    },
    options,
  );
}
