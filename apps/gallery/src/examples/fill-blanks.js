// Fill in the blanks: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/fill-blanks/examples/`.
import { fromFile } from '../example-files.js';

export default {
  module: 'fill-blanks',
  title: 'Fill in the blanks',
  purpose: 'A passage with gaps the learner types into, or fills from a word bank.',
  readme: 'widgets/fill-blanks/README.md',
  examples: ['fill-blanks/fresh', 'fill-blanks/part-filled', 'fill-blanks/checked-one-wrong'].map(
    fromFile,
  ),
};
