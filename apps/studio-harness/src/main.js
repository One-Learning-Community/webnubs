// The application's one entry point: pick a bundle, declare that a host is expected, mount.
//
// IT HOLDS NO VALUE ANY TEST WOULD WANT TO ASSERT, AND THAT IS THE POINT. This file
// statically imports a single-file component, so nothing without a document can load it —
// which means anything living here is unreachable from the fast test project no matter how
// much it deserves a case. The bundle set and its two loaders moved to `./bundle-set.js`
// when the preview arrived for exactly that reason, on the argument `./select-bundle.js`
// was already carrying: a fact worth asserting is a fact nothing in a file that mounts an
// application can be. What is left below is the wiring, and it is short enough to read.
//
// THE MARKER IS PLANTED BEFORE THE MOUNT AND FROM HERE (V-9). `./preview.js` carries the
// argument for both halves — why a page with a widget on it says so at all, and why the
// application says it rather than `@webnubs/studio-editor`, which would be a published
// package writing to its embedder's `<html>`.

import { createApp, h } from 'vue';
import Harness from './Harness.vue';
import { BUNDLES, DEFAULT_BUNDLE } from './bundle-set.js';
import { plantHostExpected } from './preview.js';
import { selectBundle } from './select-bundle.js';

const bundle = selectBundle(globalThis.location?.search ?? '', BUNDLES, DEFAULT_BUNDLE);

plantHostExpected(globalThis.document, bundle.preview);

createApp({
  name: 'WnStudioHarnessRoot',
  render: () =>
    h(Harness, {
      envelope: bundle.envelope,
      widgetId: bundle.widgetId,
      load: bundle.load,
      artifact: bundle.artifact,
      fieldCatalog: bundle.fieldCatalog,
      title: bundle.title,
      preview: bundle.preview,
    }),
}).mount('#app');
