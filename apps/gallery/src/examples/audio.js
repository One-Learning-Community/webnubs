import { fromFile } from '../example-files.js';

export default {
  module: 'audio',
  title: 'Audio',
  purpose:
    'One recording a learner plays, with a title and an optional transcript. No question and no score.',
  readme: 'widgets/audio/README.md',
  examples: ['audio/fresh', 'audio/part-listened'].map(fromFile),
};
