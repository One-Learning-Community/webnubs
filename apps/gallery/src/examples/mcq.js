// Multiple choice: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/mcq/examples/`.
import { fromFile } from '../example-files.js';

export default {
  module: 'mcq',
  title: 'Multiple choice',
  purpose:
    'A question with one or several right answers, feedback by score, and a set number of tries.',
  readme: 'widgets/mcq/README.md',
  examples: ['mcq/fresh', 'mcq/answered-right', 'mcq/multiple-part-right'].map(fromFile),
};
