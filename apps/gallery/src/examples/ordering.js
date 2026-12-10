const config = {
  itemId: 'page-load-steps',
  prompt: 'Put these steps in the order they happen when you open a web page.',
  items: [
    { id: 'type', label: 'You type an address or follow a link' },
    { id: 'dns', label: 'The browser looks up the server’s IP address' },
    { id: 'connect', label: 'The browser opens a secure connection to the server' },
    { id: 'request', label: 'The browser sends an HTTP request' },
    { id: 'response', label: 'The server sends back the page' },
    { id: 'render', label: 'The browser draws the page on screen' },
  ],
};

export default {
  module: 'ordering',
  title: 'Ordering',
  purpose: 'Items the learner puts in order, by keyboard, buttons or dragging.',
  readme: 'widgets/ordering/README.md',
  examples: [
    {
      id: 'ordering/fresh',
      label: 'Fresh',
      config,
      expect: { text: { '[part~="item-label"]': 'The browser draws the page on screen' } },
    },
    {
      id: 'ordering/rearranged',
      label: 'Rearranged, two out of place',
      config,
      seed: { v: 1, o: ['dns', 'type', 'connect', 'request', 'response', 'render'] },
      expect: { text: { '[part~="item-label"]': 'The browser looks up the server’s IP address' } },
    },
  ],
};
