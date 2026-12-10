const config = {
  instructions: 'Match each term to what it does.',
  pairs: [
    { prompt: 'DNS', answer: 'Turns a site’s name into an IP address' },
    { prompt: 'HTTP', answer: 'The language browser and server use to ask for and send pages' },
    { prompt: 'TLS', answer: 'Encrypts the connection so others can’t read it' },
    { prompt: 'HTML', answer: 'Describes the structure of the page itself' },
  ],
  maxAttempts: 3,
  showAnswers: true,
};

const ANSWERS = config.pairs.map((pair) => pair.answer);
/** The answer list in the order the widget shuffles it to (seeded by the answers). */
const BANK = [ANSWERS[1], ANSWERS[3], ANSWERS[2], ANSWERS[0]];
const KEY = JSON.stringify([ANSWERS, BANK]);

export default {
  module: 'matching',
  title: 'Matching',
  purpose: 'Pairs to match up: each prompt takes one answer from a shared list.',
  readme: 'widgets/matching/README.md',
  examples: [
    {
      id: 'matching/fresh',
      label: 'Fresh',
      config,
      expect: { absent: ['[part~="mark"]', '[part~="summary"]'] },
    },
    {
      id: 'matching/checked-right',
      label: 'Checked: all right',
      config,
      // `responses` index the answer list as the widget shuffles it; the key is both lists.
      seed: {
        stateVersion: 1,
        payload: { responses: [3, 0, 2, 1], attempts: 1, checked: true, best: 1, key: KEY },
      },
      expect: {
        text: { '[part~="summary"]': '4 of 4 correct' },
        present: ['[part~="mark"]', '[part~="summary"]'],
      },
    },
  ],
};
