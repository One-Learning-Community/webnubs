# webnubs-true-false-solid — True or false, on Solid

The same widget as [`webnubs-true-false`](../true-false/README.md), written as an ordinary Solid
component with `defineSolidWidget` from `@webnubs/widget-base/solid`. It is the proof that the
widget core is framework-free: the protocol wiring (host connection, host-set properties,
notices, saving and restoring, the call lifetime, `focus()`) is the core's, and what this
package holds is the question.

## One widget, two builds

- **Same config.** `form-schema.json` and `authoring/en.json` are byte copies of true-false's,
  asserted by `test/shared-files.test.mjs`. An author edits one config for either build.
- **Same saved work.** The stored record is true-false's
  (`{stateVersion: 1, payload: {attempt, response, checked, best}}`, from
  `@webnubs/widget-true-false/state`). A record saved by one build restores the same visible
  state in the other: `test/browser/interchange.test.js`.
- **Same markup.** Classes, parts, roles and ARIA match, and one config renders the same tree
  in both builds (also `interchange.test.js`).
- **Same behaviour tests.** true-false's browser tests run here unchanged: `vitest.config.ts`
  aliases their `widget-under-test` import to this module.
- **Same strings.** The runtime catalog is true-false's, keys and all (`catalogPrefix:
'webnubs-true-false.'`), so a host's translation of one serves both.

The behaviour, config and telemetry are documented in true-false's README.

## What a host provides

`solid-js` (and `solid-js/web`), `@webnubs/widget-base` and `@webnubs/markdown`, through its
import map, as it provides Lit to the Lit build (MODULE-001). The built module bundles only this
widget, `@webnubs/markdown-dom` and `@webnubs/content-validate`.

## Development

```sh
pnpm --filter @webnubs/widget-true-false-solid test
```

Builds, runs the browser tests (this package's and true-false's), then the kit's distribution
checks with three-engine conformance and the configured A11Y-020 grade.
