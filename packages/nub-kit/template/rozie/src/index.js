// __NUB_NAME__: __NUB_TITLE__. This file is glue: what the widget is, and the one call that makes
// it an element. Everything the learner sees and does is in Activity.rozie. Change that file; this
// one only changes when the widget's schema, catalog, state or capabilities do.
//
// `defineRozieWidget` passes the view `config`, `text`, a two-way `state`, `reducedMotion` and
// `contrast`, and turns the view's events (`record`, `announce`, `finish`, `focus`, `act`) into
// the protocol: the host connection, notices, saving and restoring, attempts, telemetry, `focus()`.
// Solid, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided: imported, never bundled.
import { validate } from '@webnubs/content-validate';
import { defineRozieWidget } from '@webnubs/widget-base/rozie';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import { state } from './state.js';
import STYLES from './styles.css?inline';
import Activity from './Activity.rozie';

/** The tag name this module suggests to a host, and the services it calls. */
export const suggestedTagName = '__NUB_NAME__';
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

const __NUB_CLASS__ = defineRozieWidget(
  {
    name: suggestedTagName,
    capabilities,
    schema: formSchema,
    validate,
    // Rules form-schema.json cannot state: [{pointer, key: 'check.…'}], key in src/messages.
    extraChecks: () => [],
    catalog: en,
    state,
    focusTarget: '.option',
  },
  Activity,
  { styles: [STYLES] },
);

export { __NUB_CLASS__ as WidgetClass };
