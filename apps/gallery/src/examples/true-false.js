const config = {
  statement:
    'Your browser talks to the website using the same `https://` connection for every site you visit.',
  answer: false,
  trueFeedback: 'Not quite. The browser opens a separate connection to each server it talks to.',
  falseFeedback:
    'Right. Each server gets its own connection, set up when the browser first contacts it.',
  maxAttempts: 2,
};

export default {
  module: 'true-false',
  title: 'True or false',
  purpose: 'A single statement the learner judges true or false, with feedback for each answer.',
  readme: 'widgets/true-false/README.md',
  examples: [
    {
      id: 'true-false/fresh',
      label: 'Fresh',
      config,
      expect: { present: ['[part~="check"]'], absent: ['[part~="verdict"]'] },
    },
    {
      id: 'true-false/answered-wrong',
      label: 'Answered: wrong',
      config,
      seed: { stateVersion: 1, payload: { attempt: 1, response: true, checked: true, best: 0 } },
      expect: {
        text: { '[part~="verdict"]': 'Not quite. The statement is false.' },
        present: ['[part~="verdict"]', '[part~="feedback"]'],
      },
    },
  ],
};
