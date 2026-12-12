// True or false: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/true-false/examples/`.
import { fromFile } from '../example-files.js';

export default {
  module: 'true-false',
  title: 'True or false',
  purpose: 'A single statement the learner judges true or false, with feedback for each answer.',
  readme: 'widgets/true-false/README.md',
  examples: ['true-false/fresh', 'true-false/answered-wrong'].map(fromFile),
};
