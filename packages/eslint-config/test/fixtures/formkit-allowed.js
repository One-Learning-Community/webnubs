// Fixture for ../ban-rules.test.js — the clean control of the @formkit/vue pair.
// NOTHING BELOW IS A VIOLATION, and that is the entire point of the file.
//
// This is the more important of the two fixtures, which is not the obvious reading.
// An `importNames` list with a typo in it — `FormkitIcon`, `defaultconfig` — reports
// nothing against the restricted fixture, and a test that only checked "the restricted
// fixture reports nothing unexpected" would go green. It also reports nothing here.
// Only having both directions makes the difference visible: the restricted fixture
// proves the list matches something, and this one proves it does not match everything.
//
// If this file ever starts reporting, the studio cannot import the one thing it is
// supposed to import, and the layout engine is unreachable.

import { FormKitSchema } from '@formkit/vue';

export function layoutEngine() {
  return FormKitSchema;
}
