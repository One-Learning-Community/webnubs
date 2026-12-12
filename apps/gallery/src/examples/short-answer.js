// Short answer: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/short-answer/examples/`.
import { fromFile } from '../example-files.js';

export default {
  module: 'short-answer',
  title: 'Short answer',
  purpose:
    'An open question the learner answers in their own words. It is not marked automatically.',
  readme: 'widgets/short-answer/README.md',
  examples: ['short-answer/fresh', 'short-answer/answered'].map(fromFile),
};
