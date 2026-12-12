// Matching: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/matching/examples/`.
import { fromFile } from '../example-files.js';

export default {
  module: 'matching',
  title: 'Matching',
  purpose: 'Pairs to match up: each prompt takes one answer from a shared list.',
  readme: 'widgets/matching/README.md',
  examples: ['matching/fresh', 'matching/checked-right'].map(fromFile),
};
