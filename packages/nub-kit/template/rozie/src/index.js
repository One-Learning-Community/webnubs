// __NUB_NAME__: __NUB_TITLE__. This file is glue: what the widget is, and the one call that makes
// it an element. Everything the learner sees and does is in Activity.rozie. Change that file; this
// one only changes when the widget's schema, catalog, state or capabilities do.
//
// `defineRozieWidget` passes the view `config`, `text`, a two-way `state`, `reducedMotion` and
// `contrast`, and turns the view's events (`record`, `announce`, `finish`, `focus`, `act`) into
// the protocol: the host connection, notices, saving and restoring, attempts, telemetry, `focus()`.
// Solid, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided: imported, never bundled.
import { defineRozieWidget } from '@webnubs/widget-base/rozie';
import { readOwn } from '@webnubs/widget-base/state';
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
