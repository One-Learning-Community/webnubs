import mcq from './mcq.js';
import trueFalse from './true-false.js';

const example = (examples, id) => examples.examples.find((candidate) => candidate.id === id);
const config = (examples, id) => example(examples, id).config;

export default {
  module: 'video',
  title: 'Video with intermissions',
  purpose:
    'A YouTube video that pauses at set times to show another widget, then carries on. ' +
    'The video is NASA eClips: Our World, Plants in Space.',
  readme: 'widgets/video/README.md',
  // Its content is a video and the widgets placed in it, which the gallery's editor doesn't author.
  editable: false,
  examples: [
    {
      id: 'video/fresh',
      label: 'Fresh',
      config: {
        provider: 'youtube',
        videoId: 's8ycVQ5jWMo',
        title: 'NASA eClips: Our World, Plants in Space',
        // When each widget below is shown: its slot and its time, in the video's own settings.
        intermissions: [
          { at: 30, slot: 'intermission-check' },
          { at: 90, slot: 'intermission-question' },
        ],
      },
      children: [
        {
          widgetId: 'intermission-check',
          module: 'true-false',
          label: 'A quick check',
          config: config(trueFalse, 'true-false/fresh'),
        },
        {
          widgetId: 'intermission-question',
          module: 'mcq',
          label: 'One question',
          config: config(mcq, 'mcq/fresh'),
        },
      ],
      expect: {
        present: ['[part~="play"]', '[part~="intermissions"]'],
        absent: ['[part~="notice"]'],
      },
    },
    {
      id: 'video/first-check-answered',
      label: 'First check answered',
      config: {
        provider: 'youtube',
        videoId: 's8ycVQ5jWMo',
        title: 'NASA eClips: Our World, Plants in Space',
        // When each widget below is shown: its slot and its time, in the video's own settings.
        intermissions: [
          { at: 30, slot: 'intermission-check' },
          { at: 90, slot: 'intermission-question' },
        ],
      },
      // Open the first intermission from the list to see the answered check.
      children: [
        {
          widgetId: 'intermission-check',
          module: 'true-false',
          label: 'A quick check',
          config: config(trueFalse, 'true-false/answered-wrong'),
          seed: example(trueFalse, 'true-false/answered-wrong').seed,
        },
        {
          widgetId: 'intermission-question',
          module: 'mcq',
          label: 'One question',
          config: config(mcq, 'mcq/fresh'),
        },
      ],
      expect: { present: ['[part~="play"]', '[part~="intermissions"]'] },
    },
  ],
};
