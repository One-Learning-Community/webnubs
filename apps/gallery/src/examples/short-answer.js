const config = {
  itemId: 'explain-lookup',
  prompt:
    'In a sentence or two, explain what your browser does **before** it can ask a server for a page.',
};

export default {
  module: 'short-answer',
  title: 'Short answer',
  purpose:
    'An open question the learner answers in their own words. It is not marked automatically.',
  readme: 'widgets/short-answer/README.md',
  examples: [
    {
      id: 'short-answer/fresh',
      label: 'Fresh',
      config,
      expect: { value: { '[part~="field"]': '' } },
    },
    {
      id: 'short-answer/answered',
      label: 'Answered',
      config,
      seed: {
        v: 1,
        a: 'It looks up the site’s name with DNS to get the server’s IP address, then opens a connection to that server.',
      },
      expect: {
        value: {
          '[part~="field"]':
            'It looks up the site’s name with DNS to get the server’s IP address, then opens a connection to that server.',
        },
      },
    },
  ],
};
