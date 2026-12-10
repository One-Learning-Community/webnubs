const config = {
  cards: [
    {
      id: 'url',
      front: 'What are the parts of `https://example.org/about`?',
      back: [
        '- `https` is the **scheme**: how to talk to the server.',
        '- `example.org` is the **host**: which server.',
        '- `/about` is the **path**: which page on it.',
      ].join('\n'),
    },
    {
      id: 'journey',
      front: 'Where does a request go after it leaves your browser?',
      back: 'First to a DNS resolver for the address, then across the internet to the *server* itself.',
      image: 'media/request-journey.svg',
      alt:
        'A diagram: a browser on the left asks a DNS resolver for an address, then sends its ' +
        'request along an arrow to a server on the right, which sends the page back.',
    },
    {
      id: 'status',
      front: 'What does status code `404` mean?',
      back: 'The server is working, but it has no page at that address.',
    },
    {
      id: 'render',
      front: 'What does the browser do with the HTML it receives?',
      back: 'It reads it, fetches what it refers to (styles, scripts, images) and draws the page.',
    },
  ],
};

export default {
  module: 'flashcard',
  title: 'Flashcards',
  purpose: 'A deck of cards to flip and step through, with Markdown and images on the cards.',
  readme: 'widgets/flashcard/README.md',
  examples: [
    {
      id: 'flashcard/fresh',
      label: 'Fresh',
      config,
      expect: { text: { '[part~="position"]': 'Card 1 of 4' } },
    },
    {
      id: 'flashcard/part-way',
      label: 'Part way through',
      config,
      seed: { v: 1, i: 2 },
      expect: { text: { '[part~="position"]': 'Card 3 of 4' } },
    },
  ],
};
