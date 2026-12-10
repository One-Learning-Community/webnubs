const config = {
  itemId: 'confidence',
  prompt: 'How confident are you that you could explain how a web page reaches you?',
  points: [
    { id: 'not', label: 'Not at all' },
    { id: 'slightly', label: 'Slightly' },
    { id: 'somewhat', label: 'Somewhat' },
    { id: 'mostly', label: 'Mostly' },
    { id: 'very', label: 'Very' },
  ],
};

export default {
  module: 'rating',
  title: 'Rating',
  purpose: 'A labelled scale for opinions or confidence. There is no right answer.',
  readme: 'widgets/rating/README.md',
  examples: [
    {
      id: 'rating/fresh',
      label: 'Fresh',
      config,
      expect: { absent: ['[part~="point"] input:checked'] },
    },
    {
      id: 'rating/rated',
      label: 'Rated',
      config,
      seed: { v: 1, p: 'mostly' },
      expect: { present: ['[part~="point"] input:checked'] },
    },
  ],
};
