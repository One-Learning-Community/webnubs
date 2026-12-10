const config = {
  instructions: 'Fill in each blank.',
  passage:
    'When a page can’t be found, the server answers with status code {{404}}. When everything ' +
    'goes well it answers {{200}}, which means {{OK|ok}}.',
  presentation: 'typed',
  maxAttempts: 3,
  showAnswers: true,
};

// The widget keys its saved work by the blanks' answers, so a seed carries that key.
const KEY = `typed:${JSON.stringify([['404'], ['200'], ['OK', 'ok']])}`;

export default {
  module: 'fill-blanks',
  title: 'Fill in the blanks',
  purpose: 'A passage with gaps the learner types into, or fills from a word bank.',
  readme: 'widgets/fill-blanks/README.md',
  examples: [
    {
      id: 'fill-blanks/fresh',
      label: 'Fresh',
      config,
      expect: { value: { '[part~="input"]': '' }, absent: ['[part~="mark"]'] },
    },
    {
      id: 'fill-blanks/part-filled',
      label: 'Part filled',
      config,
      seed: {
        stateVersion: 1,
        payload: {
          responses: ['404', null, null],
          attempts: 1,
          checked: false,
          best: null,
          key: KEY,
        },
      },
      expect: { value: { '[part~="input"]': '404' }, absent: ['[part~="mark"]'] },
    },
    {
      id: 'fill-blanks/checked-one-wrong',
      label: 'Checked: one wrong',
      config,
      seed: {
        stateVersion: 1,
        payload: {
          responses: ['404', '200', 'fine'],
          attempts: 1,
          checked: true,
          best: 2 / 3,
          key: KEY,
        },
      },
      expect: {
        text: { '[part~="summary"]': '2 of 3 correct' },
        present: ['[part~="mark"]', '[part~="summary"]'],
      },
    },
  ],
};
