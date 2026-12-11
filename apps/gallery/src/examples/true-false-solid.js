import trueFalse from './true-false.js';

// The same widget built on Solid, shown with the Lit widget's own examples: the same
// configs and the same saved states, so the two entries differ only in the framework under
// the widget. Its saved records are the Lit widget's, so they decode through one `state.js`.
export default {
  module: 'true-false-solid',
  title: 'True or false, built with Solid',
  purpose: `${trueFalse.purpose} The same widget as True or false, written with Solid.`,
  readme: 'widgets/true-false-solid/README.md',
  // The editor previews through source files that need the Lit toolchain; a Solid widget
  // opens in it once the gallery builds Solid.
  editable: false,
  examples: trueFalse.examples.map((example) => ({
    ...example,
    id: example.id.replace(/^true-false\//, 'true-false-solid/'),
  })),
};
