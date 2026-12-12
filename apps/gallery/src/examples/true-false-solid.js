// True or false, built with Solid: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/true-false-solid/examples/`.
// They are copies of true-false's, so the two entries differ only in the framework under the
// widget; its saved records are the Lit widget's.
import { fromFile } from '../example-files.js';

export default {
  module: 'true-false-solid',
  title: 'True or false, built with Solid',
  purpose:
    'A single statement the learner judges true or false, with feedback for each answer. The same widget as True or false, written with Solid.',
  readme: 'widgets/true-false-solid/README.md',
  // The editor previews through source files that need the Lit toolchain; a Solid widget
  // opens in it once the gallery builds Solid.
  editable: false,
  examples: ['true-false-solid/fresh', 'true-false-solid/answered-wrong'].map(fromFile),
};
