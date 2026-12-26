import mcq from './mcq.js';
import rating from './rating.js';
import trueFalse from './true-false.js';

const config = (examples, id) => examples.examples.find((example) => example.id === id).config;

/** The stepper's own settings: one step per slot, in order (config revision 2, ENVELOPE-048). */
const steps = { steps: [{ slot: 'step-lookup' }, { slot: 'step-connection' }, { slot: 'step-confidence' }] };

/** The three steps, in order. The container shows one at a time, starting from the first. */
const children = (firstSeed) => [
  {
    widgetId: 'step-lookup',
    module: 'mcq',
    label: 'The lookup',
    config: config(mcq, 'mcq/fresh'),
    ...(firstSeed === undefined ? {} : { seed: firstSeed }),
  },
  {
    widgetId: 'step-connection',
    module: 'true-false',
    label: 'The connection',
    config: config(trueFalse, 'true-false/fresh'),
  },
  {
    widgetId: 'step-confidence',
    module: 'rating',
    label: 'How sure are you?',
    config: config(rating, 'rating/fresh'),
  },
];

export default {
  module: 'container',
  title: 'Container',
  purpose:
    'A stepper that holds other widgets, one step at a time, and shows a running score it ' +
    'gets from the page rather than working out itself.',
  readme: 'widgets/container/README.md',
  examples: [
    {
      id: 'container/fresh',
      label: 'Fresh',
      config: steps,
      children: children(),
      expect: { present: ['[part~="step-heading"]'], absent: ['[part~="verdict"]'] },
    },
    {
      id: 'container/first-step-answered',
      label: 'First step answered',
      config: steps,
      // The container keeps no state of its own and always opens on its first step, so the
      // answered step goes first to be seen on load.
      children: children({ stateVersion: 1, payload: { s: ['ip'], a: 1, d: 1, h: 1 } }),
      expect: {
        text: { '[part~="verdict"]': 'Passed' },
        present: ['[part~="step-heading"]', '[part~="verdict"]'],
      },
    },
  ],
};
