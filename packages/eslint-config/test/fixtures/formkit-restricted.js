// Fixture for ../ban-rules.test.js — the restricted half of the @formkit/vue pair.
// EVERY IMPORTED NAME BELOW IS A DELIBERATE VIOLATION.
//
// Excluded from the repository's own lint run by an `ignores` entry in the root
// eslint.config.js. The test lints it through the ESLint Node API, which does not
// consult that ignore list.
//
// All four restricted names arrive in ONE import statement, and each is referenced
// below. Both details are deliberate: one statement is the shape a contributor would
// actually write, and referencing every binding keeps `no-unused-vars` from reporting
// first and muddying a count the test asserts exactly.

import { plugin, defaultConfig, FormKit, FormKitIcon } from '@formkit/vue';

export function installEverythingBanned(app) {
  // The installation pair. This call is what wires the library's input, theme, rule and
  // validation packages into the render path — the thing D-16 requires to be absent.
  app.use(plugin, defaultConfig());

  // The wrapper component, and the icon component whose render assigns a markup string.
  return [FormKit, FormKitIcon];
}
