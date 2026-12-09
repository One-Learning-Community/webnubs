# @webnubs/nub-kit

The nub kit makes a new Grout widget that builds and passes its own tests, conformance
included, before anyone writes its behaviour. It is a template directory, a generator that
copies it, and the distribution checks every generated widget runs. Three of this repository's
widgets were made with it: `widgets/fill-blanks`, `widgets/matching` and `widgets/true-false`.

`apps/php-host/nubs/webnubs-estimate` is older than the kit. It has zero imports, ships no form
schema, and is not a workspace member.

## Making a widget

```sh
node packages/nub-kit/bin/new-nub.mjs acme-<name> --title "<Title>"
pnpm install --offline
pnpm --filter acme-<name> test
```

A widget's name is its vendor's prefix and at least one more word (MODULE-012): `acme-` is the
vendor, `<name>` the widget. Use your own prefix; the generator refuses a name with no prefix.

The generator copies `packages/nub-kit/template` into `widgets/acme-<name>` (or `--into <dir>`).
It replaces the `__NUB_NAME__`, `__NUB_CLASS__` and `__NUB_TITLE__` tokens and drops the `.tmpl`
suffixes, and it refuses a bad name, a bad title or an existing directory while writing nothing.
The title defaults to the name without its prefix: `acme-true-false` becomes "True false".

Inside this repository, name the new widget in the root `vitest.config.ts` too, in
`BROWSER_INCLUDE` and in `projects`, the way the three kit widgets are. `pnpm-workspace.yaml`,
turbo, ESLint and `gate:determinism` find it by glob.

`pnpm install --offline` links the new workspace member. It adds an importer to `pnpm-lock.yaml`
and downloads nothing. If the metadata cache lacks an entry, `--prefer-offline` is the fallback.

## Layout

```
widgets/acme-<name>/
  package.json            scripts: build, test, grout:install; Lit and widget-base are peers
  vite.config.js          @webnubs/build-config's createWidgetBuildConfig, nothing else
  vitest.config.ts        the nub's own browser project, rooted at the nub
  form-schema.json        the authoring contract: 2020-12, configVersion, x-grout annotations
  custom-elements.json    the element manifest (AUTHORING-004)
  i18n/en.json            the field catalog: form labels and descriptions (FORM-028)
  src/index.js            the element and its interaction; plumbing imported from widget-base
  src/i18n/en.json        the runtime catalog: what the learner reads
  test/browser/*.test.js  behaviour tests, in Chromium through Vitest browser mode
  test/distribution.test.mjs  the kit's checks and conformance, through node:test
  README.md               the nub's config, behaviour, telemetry, state and keyboard
  dist/                   build output, gitignored
```

## Tests

- **Behaviour** lives in `test/browser/*.test.js` and runs under Vitest browser mode in
  Chromium. The root `pnpm test` runs it too, as the project named after the nub.
- **Distribution and conformance** live in `test/*.test.mjs` and run under `node:test`, from the
  nub's own `test` script, after `vite build`. The root `pnpm test` does not run them.
- A stray node-side `test/*.test.js` (outside `test/browser/`) still runs, under the root
  `pnpm test`'s node project.

`pnpm --filter acme-<name> test` runs all three steps: build, browser tests, then distribution.
`NUB_ENGINES=chromium` narrows conformance to one engine while you iterate; the full run is
Chromium, Firefox and WebKit, and takes about 45 seconds. `NUB_SEED` sets the hostile run's seed
(default `260928`).

## What the checks enforce

`test/distribution.test.mjs` is one call, `describeNubDistribution({dir, demoConfig})`, from
`@webnubs/nub-kit/checks`. `demoConfig` must be valid against the form schema, and it should
exercise what the nub renders, because the configured grade mounts exactly that.

- **The form schema** passes `@webnubs/form-schema`'s `verifyFormSchema` (FORM-001 to FORM-041:
  no `pattern`, no `$dynamicRef`, no out-of-set `format`) and carries `configVersion` ≥ 1.
- **F-49.** Every required string carries `minLength: 1`, so an empty required field cannot
  publish. The check walks `properties` and `items` and names the pointer.
- **The catalogs.** No `//` comment keys shipped as entries (F-39), string values only, and
  every `x-grout` label and description key resolves in `i18n/en.json`.
- **The element manifest** declares a custom element class and the exports `WidgetClass`,
  `suggestedTagName` and `capabilities`. `dist/custom-elements.json` says the same as the
  source, compared parsed, because the build re-emits it with sorted keys.
- **Host-provided externals only** (MODULE-001, MODULE-022). The built module may import `lit`,
  `@webnubs/markdown`, and exactly the specifiers `@webnubs/widget-base` exports, which
  `@webnubs/nub-kit/checks` reads from widget-base's own `package.json` rather than from a list.
  `lit/*` is refused, because grout-host's import map maps named specifiers only, and so is a
  widget-base path the package does not export, such as `@webnubs/widget-base/src/state.js`.
  There is no computed dynamic import.
- **A11Y-012.** The built module never calls `matchMedia(` and never names
  `prefers-reduced-motion` or `prefers-contrast`. Preferences arrive as pushed properties.
- **The widget tier.** `packages/conformance/bin/cli.js` against `dist/<name>.js`, plain and
  `--hostile --isolated --seed <n>`, in Chromium, Firefox and WebKit: 0 fail in each.
- **The configured A11Y-020 grade.** The conformance CLI mounts a leaf with no config (F-14). A
  nub that obeys LIFECYCLE-010 then shows only a notice, so the CLI grades the notice and never
  the interaction. `gradeConfigured` mounts the nub with `demoConfig`, through the suite's
  published `./server` and `./assertions` exports, and runs the automated accessibility check in
  each engine. It must pass.

The inherited behaviour tests hold the behaviours every nub keeps: no answer before config
(LIFECYCLE-010), telemetry only on a learner action, `announce` and no live region (A11Y-005),
bounded state with a widget-owned deadline (CHANNEL-014), and discard reporting (F-10). The
behaviours stay the nub's to keep and to test; the code behind the deadline, the record envelope
and the discard report is now `@webnubs/widget-base/state`.

## What a nub imports and what it keeps

The protocol plumbing is not copied into each nub. A generated nub imports it from three
host-provided `@webnubs/widget-base` subpaths, so a fix lands once:

- `./state`: the bounded state calls and their default deadline, the `{stateVersion, payload}`
  envelope, the discard report, the config gate, the `attempt.started` guard, and own-property
  reads of untrusted data;
- `./text`: catalog text by the pushed content language, and writing direction;
- `./keys-single`: the single-answer keyboard, for a nub with a radio-style choice.

The widget-base README ([`packages/widget-base/README.md`](../widget-base/README.md))
documents each export. What stays in the nub, and why, is what differs between nubs or must stay
inside its own hash-covered bytes: its interaction, notices, styles and `focus()`; its payload
decoder; the link policy and the Markdown glue (`isPermittedUrl`, `renderInline`), which stay
widget-bundled; which notice it shows and in what order it checks its config; its telemetry
payloads; and `wrap` and `preferences`, which shape its own root. The kit's generator test checks
that a freshly generated nub defines none of the functions `./state` and `./text` export.

## Installing into grout-host

One command per nub, from the repository root:

```sh
pnpm --filter acme-<name> grout:install
```

It builds the nub, then runs grout-host's own commands:

1. `grout:install <nub> --trust-on-first-install` with the module, element manifest, form schema
   and catalogs;
2. `grout:manifest widgets/acme-<name>.js`, written to
   `apps/php-host/storage/app/grout/manifests/acme-<name>.json`;
3. `grout:install <nub> --manifest=…`, the verified reinstall.

It succeeds only if the reinstall prints at least four `verified` rows and no `recorded` row. It
needs `php` and the grout-host checkout at `apps/php-host`. It is re-runnable: installs are
content-addressed (ENVELOPE-015), so new bytes install beside the old ones.

**The honest limit.** The verified reinstall proves the bytes are unchanged since the host
recorded them. It does not prove where they came from. Trust on first install records whatever
is there, and the manifest's shape is this host's own, not a Grout publisher manifest (F-03).

## Determinism

`pnpm gate:determinism` builds twice and compares the digest of every file under every `dist/`.
Each pass runs every workspace member's `build` script, then every `vite.config.js` (or
`vite.config.<name>.js`) it finds by walking the tree. A nub has both, so the gate builds it with
no edit. The template's build config is stored as `vite.config.js.tmpl`, which the walk does not
match, so the gate never tries to build the template itself.

## Validation messages

An author who enters an invalid value reads the validator's own text: an empty required string
reads "String is too short (0 < 1).". A nub cannot change that. Its field catalog supplies only
the `{label}` in the studio's one catalogued sentence, `{label} is required.`, which is used for
an absent required value. Every present value's message is the raw `@webnubs/content-validate`
message (F-51).
