// Flashcards: what the gallery says about the widget, and which of its
// example files it shows, in order. The examples are in `widgets/flashcard/examples/`.
import { fromFile } from '../example-files.js';

export default {
  module: 'flashcard',
  title: 'Flashcards',
  purpose:
    'A deck of cards to flip and step through, with Markdown, images and short recordings on the cards.',
  readme: 'widgets/flashcard/README.md',
  examples: ['flashcard/fresh', 'flashcard/part-way', 'flashcard/with-recordings'].map(fromFile),
};
