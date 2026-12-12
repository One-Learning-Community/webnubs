// Rating: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/rating/examples/`.
import { fromFile } from '../example-files.js';

export default {
  module: 'rating',
  title: 'Rating',
  purpose: 'A labelled scale for opinions or confidence. There is no right answer.',
  readme: 'widgets/rating/README.md',
  examples: ['rating/fresh', 'rating/rated'].map(fromFile),
};
