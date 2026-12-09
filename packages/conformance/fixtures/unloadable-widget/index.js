// A widget module that will not load.
//
// The subject of the `exported.error` branch in bin/cli.js: the module was served,
// the browser fetched it, and evaluating it failed. From the command line's point of
// view this is the case where the operator's file is broken rather than the case where
// the harness could not ask about it — a distinction that decides whether they are
// sent to debug their widget or to re-run the suite.
//
// IT THROWS AT MODULE SCOPE RATHER THAN CARRYING A SYNTAX ERROR, AND THAT IS
// DELIBERATE. DO NOT "FIX" IT INTO A PARSE ERROR. Both reach `bin/cli.js` through the
// identical branch — the page-side `await import()` rejects, `describeExportsOnPage`
// reports `{error}`, and no other field is set — so the control loses nothing. What a
// parse error would cost is `pnpm lint`: this directory is not in eslint.config.js's
// ignore list, and a file ESLint cannot parse is a fatal error that fails the repo's
// own lint gate. Buying a fixture at the price of a broken gate is not a trade this
// package makes.

throw new Error('this widget module fails during evaluation and exports nothing');
