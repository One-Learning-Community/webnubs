// acme-word-pick: Pick the words. The learner picks every word in a passage that fits a prompt
// ("Pick every verb"), then checks. Everything it does is in WordPick.rozie; this file is glue:
// what the widget is, and the one call that makes it an element.
import { validate } from '@webnubs/content-validate';
import { defineRozieWidget } from '@webnubs/widget-base/rozie';
import { readOwn } from '@webnubs/widget-base/state';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import { parsePassage } from './passage.js';
import { state } from './state.js';
import STYLES from './styles.css?inline';
import WordPick from './WordPick.rozie';

/** The tag name this module suggests to a host, and the services it calls. */
export const suggestedTagName = 'acme-word-pick';
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

export const WidgetClass = defineRozieWidget(
  {
    name: suggestedTagName,
    capabilities,
    schema: formSchema,
    validate,
    // A passage with no [target] has nothing to find.
    extraChecks: (config) =>
      parsePassage(readOwn(config, 'passage') ?? '').words.some((x) => x.target)
        ? []
        : [{ pointer: '/passage', key: 'check.noTargets' }],
    catalog: en,
    state,
    focusTarget: '.word[tabindex="0"]',
    // A checked attempt is over: a reload shows the result and starts nothing new.
    finished: (model) => model.checked,
  },
  WordPick,
  { styles: [STYLES] },
);
