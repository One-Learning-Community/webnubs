// Ordering: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/ordering/examples/`.
import { fromFile } from '../example-files.js';

export default {
  module: 'ordering',
  title: 'Ordering',
  purpose: 'Items the learner puts in order, with buttons or from the keyboard.',
  readme: 'widgets/ordering/README.md',
  examples: ['ordering/fresh', 'ordering/rearranged'].map(fromFile),
};
