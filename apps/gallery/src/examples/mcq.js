const singleAnswer = {
  stem: 'Before your browser can contact a website, what does a **DNS lookup** give it?',
  multipleAnswer: false,
  options: [
    { id: 'ip', label: 'The IP address of the server that hosts the site', correct: true },
    { id: 'html', label: 'The HTML of the page', correct: false },
    { id: 'password', label: 'A password for the site', correct: false },
    { id: 'speed', label: 'The speed of your connection', correct: false },
  ],
  passThreshold: 1,
  feedbackBands: [
    { from: 0, feedback: 'Not quite. DNS works like a phone book: it turns a name into a number.' },
    {
      from: 0.5,
      feedback: 'Right. A name like `example.org` becomes an address the network can route to.',
    },
  ],
  maxAttempts: 2,
  scorePolicy: 'highest',
};

const multipleAnswer = {
  stem: 'Which of these happen **every time** your browser loads a page over HTTP? Choose all that apply.',
  multipleAnswer: true,
  options: [
    { id: 'request', label: 'The browser sends a request for the page', correct: true },
    { id: 'response', label: 'The server sends back a response with a status code', correct: true },
    { id: 'render', label: 'The browser downloads a new copy of itself', correct: false },
    { id: 'restart', label: 'The server restarts', correct: false },
  ],
  passThreshold: 0.5,
  feedbackBands: [
    {
      from: 0,
      feedback: 'Not yet. Think about the two messages that pass between browser and server.',
    },
    { from: 0.5, feedback: 'Part way there. One message is right; check the others again.' },
    { from: 0.75, feedback: 'Exactly: one request out, one response back.' },
  ],
  maxAttempts: 3,
  scorePolicy: 'highest',
};

export default {
  module: 'mcq',
  title: 'Multiple choice',
  purpose:
    'A question with one or several right answers, feedback by score, and a set number of tries.',
  readme: 'widgets/mcq/README.md',
  examples: [
    {
      id: 'mcq/fresh',
      label: 'Fresh',
      config: singleAnswer,
      expect: { present: ['[part~="submit"]'], absent: ['[part~="verdict"]'] },
    },
    {
      id: 'mcq/answered-right',
      label: 'Answered: right',
      config: singleAnswer,
      seed: { v: 1, s: ['ip'], a: 1, d: 1, h: 1 },
      expect: {
        text: { '[part~="verdict"]': 'Passed' },
        present: ['[part~="verdict"]', '[part~="feedback"]'],
        absent: ['[part~="submit"]'],
      },
    },
    {
      id: 'mcq/multiple-part-right',
      label: 'Several answers: part right',
      config: multipleAnswer,
      seed: { v: 1, s: ['request', 'render'], a: 1, d: 1, h: 0.5 },
      expect: {
        present: ['[part~="verdict"]', '[part~="feedback"]'],
        absent: ['[part~="submit"]'],
      },
    },
  ],
};
