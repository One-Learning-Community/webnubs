import { fromFile } from '../example-files.js';

export default {
  module: 'image-hotspots',
  title: 'Image hotspots',
  purpose: 'An image with regions a learner opens to read about them. No question and no score.',
  readme: 'widgets/image-hotspots/README.md',
  examples: ['image-hotspots/fresh', 'image-hotspots/part-viewed', 'image-hotspots/spotlight'].map(
    fromFile,
  ),
};
