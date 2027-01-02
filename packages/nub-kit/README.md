# @webnubs/nub-kit

The nub kit makes a new Grout widget that builds and passes its own tests, conformance
included, before anyone writes its behaviour. It is three starter templates (Lit, Solid, and
Rozie compiled to Solid), a generator that copies one of them, and the distribution checks every generated widget
runs. All three templates are the same small widget: a statement and two options, Agree and Disagree.
Three of this repository's widgets began as kit widgets: `widgets/fill-blanks`,
`widgets/matching` and `widgets/true-false`.

`apps/php-host/nubs/webnubs-estimate` is older than the kit. It has zero imports, ships no form
schema, and is not a workspace member.

## Making a widget

```sh
node packages/nub-kit/bin/new-nub.mjs acme-<name> --title "<Title>"                      # Lit
node packages/nub-kit/bin/new-nub.mjs acme-<name> --title "<Title>" --framework solid    # Solid
node packages/nub-kit/bin/new-nub.mjs acme-<name> --title "<Title>" --framework rozie    # Rozie
pnpm install
pnpm --filter acme-<name> test
```

`--framework` is `lit` (the default), `solid` or `rozie`; anything else is refused, naming all three.

A widget's name is its vendor's prefix and at least one more word (MODULE-012): `acme-` is the
vendor, `<name>` the widget. Use your own prefix; the generator refuses a name with no prefix.

The generator copies `packages/nub-kit/template/shared` and then `template/<framework>` into
`widgets/acme-<name>` (or `--into <dir>`). It replaces the `__NUB_NAME__`, `__NUB_CLASS__` and `__NUB_TITLE__` tokens and drops the `.tmpl`
suffixes, and it refuses a bad name, a bad title or an existing directory while writing nothing.
The title defaults to the name without its prefix: `acme-true-false` becomes "True false".

Generated into this repository's `widgets/`, it also names the new widget in the root
`vitest.config.ts`, in `BROWSER_INCLUDE` and in `projects` after the other kit widgets, and says
so. If that file has lost the kit's two comment anchors, it changes nothing and tells you to add
the two entries by hand. `pnpm-workspace.yaml`, turbo, ESLint and `gate:determinism` find the
widget by glob.

**Make it yours.** Everything that describes the skeleton's Agree/Disagree interaction is
marked `TEMPLATE:`: in the generated README, both `custom-elements.json` descriptions and
`test/browser/behaviour.test.js`. Search for it once your widget does its own thing.

`pnpm install` links the new workspace member and adds an importer to `pnpm-lock.yaml`.

## Two ways to write the same widget

A widget declares what it is, and writes what it does. Everything else (the host connection,
the host-set properties, the empty and error notices, the root wrapper with language, direction
and preferences, saving and restoring, telemetry, `focus()`) is `@webnubs/widget-base`'s, and it
is the same code under both frameworks.

**Lit: declare what it is, write `renderActivity()`.** `src/index.js` is a class that extends
`WebNubsElement` from `@webnubs/widget-base/lit`. Its static fields are the declaration: the tag
name, the services it calls, any rules of its own that `form-schema.json` cannot state, the
runtime text, the saved-state shape, what `focus()` lands on, the styles. It carries no validator:
the host checks the config against `form-schema.json` when it accepts the content (FORM-055).
Its methods are the widget: `saveState()` and `restoreState()` for the learner's work, and
`renderActivity()`, which returns a Lit template and runs only once the config is present and
passes the widget's own rules. The `config` property, `this.text(key)`,
`this.record(verb, payload, extensions?)`, `this.announce(text)`, `this.save()` and `this.memo(key, source,
make)` are the base's. Authored Markdown goes through `@webnubs/markdown-dom`, memoised by its
source text so an unrelated re-render does not rebuild it.

**Solid: declare what it is, write a component.** `src/index.jsx` writes the same declaration as
an object passed to `defineSolidWidget` from `@webnubs/widget-base/solid`, next to an ordinary
Solid component. The component takes one argument, `w`: `w.config()` and the other host inputs as
accessors, `w.text(key)`, `w.record(...)`, `w.announce(...)`, `w.save()`, and `w.state({save,
restore})` to say what is saved. Use `on:click`, not `onClick`: Solid delegates `onClick` to the
document, and a click from inside a shadow root arrives there retargeted to the host element.
Authored Markdown goes through `@webnubs/markdown-dom` in a `createMemo`, which keeps the same
nodes until the source text changes.

**Rozie: write one `.rozie` file, never Solid.** `src/Activity.rozie` is the whole activity, in
Rozie's Vue-like single-file format, compiled to Solid. `src/index.js` is about 15 lines of glue
nobody needs to edit: the declaration, passed to `defineRozieWidget` from
`@webnubs/widget-base/rozie`. The bridge hands the view `config`, `text`, a two-way `state`,
`reducedMotion` and `contrast`, and turns the view's events into the protocol. Writing
`$model.state = next` saves and begins the attempt; `$emit('record', { verb, payload })` and
`$emit('announce', message)` report, and `finish`, `focus` and `act` cover the rest. Rozie checks
the view as it compiles: writing to a prop, a misspelt event or a missing loop key is caught
before anything runs. Authored Markdown goes through the shared `Markdown.rozie` from
`@webnubs/markdown-dom`, reached through an `@/markdown-dom` alias in `vite.config.js`, because
Rozie reads a package path in `<components>` as a separately published compiled package. Don't
bind `@keynav-commit` beside `@click` in an `r-keynav` group: Rozie commits on a pointer press,
so a mouse click would act twice. A loop keyed by its own value (`:key="name"`) compiles to an import
of `@solid-primitives/keyed`, so the template depends on it, pinned to its Solid 1 line (1.5.3);
Rozie still warns (ROZ301) for a value or index key, and a list that reorders wants a stable id.
The view sets `inherit-attrs="false" inherit-listeners="false"`: the bridge is its only caller,
and a handler for an event the view doesn't declare must not land on its root.

The three skeletons are each under 100 lines, and they do the same thing, so the behaviour tests
are one file that does not know which of them it is testing.

## Layout

```
template/
  shared/                 copied for every framework
    form-schema.json      the authoring contract: 2020-12, configVersion, x-grout annotations
    authoring/en.json     the field catalog: what an author sees in the form (FORM-028)
    src/messages/en.json  the runtime catalog: what a learner sees
    src/state.js          the saved record's payload, framework-free
    src/styles.css        the stylesheet, imported with `?inline` by both frameworks
    tokens.json           the custom properties the stylesheet reads, for hosts and authors to theme
    examples/default.json the demo config the configured grade mounts; add more examples beside it,
                          by hand or with `pnpm workbench` (apps/workbench)
    test/browser/behaviour.test.js   the behaviour tests, importing `widget-under-test`
    test/distribution.test.mjs       the kit's checks and conformance, through node:test
    README.md             the widget's own README
  lit/                    copied over shared/ for --framework lit
    src/index.js, package.json, vite.config.js.tmpl, vitest.config.ts, custom-elements.json
  solid/                  copied over shared/ for --framework solid
    src/index.jsx, package.json, vite.config.js.tmpl (adds vite-plugin-solid),
    vitest.config.ts (Solid pre-bundled, `environment: 'node'`), custom-elements.json
  rozie/                  copied over shared/ for --framework rozie
    src/Activity.rozie (the activity), src/index.js (glue), package.json (adds Rozie),
    vite.config.js.tmpl (Rozie's options and the `@/markdown-dom` alias), vitest.config.ts
    (Solid and Rozie's runtime pre-bundled), custom-elements.json
```

A generated widget is the two merged:

```
widgets/acme-<name>/
  package.json            scripts: build, test, webnubs:install; the framework is a peer
  vite.config.js          @webnubs/build-config's createWidgetBuildConfig (plus Solid's plugin)
  vitest.config.ts        the nub's own browser project; `widget-under-test` is its entry
  form-schema.json, custom-elements.json, authoring/en.json
  src/index.js | .jsx     the widget; plumbing imported from widget-base
  src/state.js, src/styles.css, src/messages/en.json
  test/browser/behaviour.test.js
  test/distribution.test.mjs
  README.md
  dist/                   build output, gitignored
```

- `authoring/` is what an author sees in the form.
- `src/messages/` is what a learner sees.
- Styles live in `src/styles.css`. A `url()` in it is inlined by the build as a `data:` URI, which a
  host's strict `img-src` CSP may block.

A nub made before this layout (`i18n/`, `src/i18n/`) is told by the checks and by `install-nub`
that `i18n/` is now `authoring/` and `src/i18n/` is now `src/messages/`. An old `src/styles.js`
keeps building; nothing refuses it.

The element manifest is per framework, because the class, its superclass and the file differ.

## Tests

- **The starter test** (`test/browser/behaviour.test.js`) keeps the skeleton's facts in one
  block at the top: the sample config, the option keys, what a pick saves, sends and announces,
  and the records the state must discard. Changing the interaction means editing that block,
  then the `render` and `pick` groups; the `config`, `state`, `deadline` and `a11y` groups read
  the facts. Its first test, `config › sample config passes checkConfig`, asks the widget's own
  `checkConfig` about the sample config, so a schema change fails once there, with the reason,
  before anything else does.
- **Your widget's own rules.** Rules `form-schema.json` cannot state go in `extraChecks`, which
  returns `[{pointer, key}]`, each `key` a `check.…` entry in `src/messages/en.json`. The base
  shows the error notice for them and reports them through `checkConfig`, the method a host asks
  before publishing (LIFECYCLE-027..031).
- **Behaviour** lives in `test/browser/*.test.js` and runs under Vitest browser mode in
  Chromium. It imports the widget as `widget-under-test`, which each `vitest.config.ts` aliases
  to its own entry, so the one file serves a Lit and a Solid widget; it reaches the widget only
  through its shadow root. The root `pnpm test` runs it too, as the project named after the nub.
- **Distribution and conformance** live in `test/*.test.mjs` and run under `node:test`, from the
  nub's own `test` script, after `vite build`. The root `pnpm test` does not run them.
- A stray node-side `test/*.test.js` (outside `test/browser/`) still runs, under the root
  `pnpm test`'s node project.

`pnpm --filter acme-<name> test` runs all three steps: build, browser tests, then distribution.
`NUB_ENGINES=chromium` narrows conformance to one engine while you iterate; the full run is
Chromium, Firefox and WebKit, and takes about 45 seconds. `NUB_SEED` sets the hostile run's seed
(default `260928`).

## What the checks enforce

`test/distribution.test.mjs` is one call, `describeNubDistribution({dir})`, from
`@webnubs/nub-kit/checks`. The configured grade mounts the config in `examples/default.json`, so
make it exercise what the nub renders.

- **The examples.** Each file in `examples/` is one variation of the widget, written by hand or
  by the workbench: `{"label", "config", "savedState"?, "expect"?, "credits"?}`. Every one must be
  well formed and its config must validate against the form schema; `examples/default.json`
  must exist. A nub that still passes `demoConfig` is told to move it to `examples/default.json`.
  `@webnubs/nub-kit/examples` reads and checks them (`readExamples`, `readExample`,
  `checkExample`). An example may carry `tokens`, the theme values an author would set; each
  must be a token `tokens.json` declares, with a value of its type.

- **The tokens.** `tokens.json` declares every custom property the stylesheets under `src/`
  read: `{"--name": {"type", "description", "default", "on"?}}`. `type` is `color`, `length`,
  `time` or `number`; `default` is what the CSS falls back to (a value of the type, or a
  CSS-wide keyword such as `inherit`), and every `var(--name, fallback)` must fall back to it;
  `on`, for a colour, names the colour it is drawn on, so a contrast warning knows the pair.
  Every declared token must be read. A property starting `--_` is the widget's own working
  value and is not a token. The build copies the file into `custom-elements.json` as
  `cssProperties`, which is how a host learns what it and an author may theme.

- **The form schema** passes `@webnubs/form-schema`'s `verifyFormSchema` (FORM-001 to FORM-041:
  no `pattern`, no `$dynamicRef`, no out-of-set `format`) and carries `configVersion` ≥ 1.
- **Defaults (FORM-068).** An editor writes a required field's `default` into a new widget, and into older
  content that lacks the field. An optional field's `default` is a note: the field stays unset,
  and your widget has to treat a missing value as that default. So name a default on a required
  field only if it is a fair starting choice, and never as a guess at an answer key.
- **F-49.** Every required string carries `minLength: 1`, so an empty required field cannot
  publish. The check walks `properties` and `items` and names the pointer.
- **The catalogs.** No `//` comment keys shipped as entries (F-39), string values only, and
  every `x-grout` label and description key, every rule's own sentence (`messages`, FORM-065), and
  the root's `x-grout.name` (the widget's name, FORM-042), resolves in `authoring/en.json`.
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
  the interaction. `gradeConfigured` mounts the nub with `examples/default.json`'s config, through the suite's
  published `./server` and `./assertions` exports, and runs the automated accessibility check in
  each engine. It must pass.

The inherited behaviour tests (one file, for either framework) hold the behaviours every nub keeps: no answer before config
(LIFECYCLE-010), telemetry only on a learner action, `announce` and no live region (A11Y-005),
bounded state with a widget-owned deadline (CHANNEL-014), and discard reporting (F-10). The
behaviours stay the nub's to keep and to test; the code behind the deadline, the record envelope
and the discard report is now `@webnubs/widget-base/state`.

## What a nub imports and what it keeps

The protocol plumbing is not copied into each nub. A generated nub imports its base
(`@webnubs/widget-base/lit` or `/solid`) and, for its saved record, `./state`'s own-property
reads, so a fix lands once. The base owns what used to be copied: the bounded state calls and
their deadline, the `{stateVersion, payload}` envelope, the discard report, the config gate, the
`attempt.started` guard, catalog text by the pushed language, and writing direction. More
subpaths are there for a widget that needs them: `./keys-single`, `./keys-multiple` and
`./keys-reorder`, the three keyboard patterns, `./attempts`, scoring and attempt limits, and
`./media`, the controls and player for a recording.

The widget-base README ([`packages/widget-base/README.md`](../widget-base/README.md))
documents each export. What stays in the nub, and why, is what differs between nubs or must stay
inside its own hash-covered bytes: its interaction, styles and `focus()` target; its payload
decoder; the link policy handed to `@webnubs/markdown-dom` (`httpsOnly`); what it shows before a
config, and when a config gives nothing to do; and its telemetry payloads. The kit's generator test checks
that a freshly generated nub, of either kind, defines none of the functions `./state` and
`./text` export.

## Installing into grout-host

One command per nub, from the repository root:

```sh
pnpm --filter acme-<name> webnubs:install
```

It builds the nub, then runs the host's `webnubs:` commands (webnubs/laravel's):

1. `webnubs:install <nub> --trust-on-first-install`, which reads the nub's `grout.json` for the
   module, element manifest, form schema and catalogs;
2. `webnubs:manifest widgets/acme-<name>.js`, written to
   `apps/php-host/storage/app/grout/manifests/acme-<name>.json`;
3. `webnubs:install <nub> --manifest=…`, the verified reinstall.

It succeeds only if the reinstall prints at least four `verified` rows and no `recorded` row. It
needs `php` and the grout-host checkout at `apps/php-host`. It is re-runnable: installs are
content-addressed (ENVELOPE-015), so new bytes install beside the old ones.

**Then put it on a page.** Installing makes the widget available; grout-host's README,
"Composing content" (`apps/php-host/README.md`), covers creating content, adding the widget,
configuring it on the author page and publishing.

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

An author whose value breaks a rule reads one plain sentence, in the editor and from the server:
"This is required.", "Use 80 characters or fewer.", "Add at least 2 items." You write nothing for those.

Write your own sentence when only your widget knows what the rule means. A host can see that exactly one
option has to match a shape. It can't know that matching means "correct". Put a catalog key beside the
rule, under the rule's name:

```json
"options": {
  "type": "array",
  "contains": { "properties": { "correct": { "const": true } }, "required": ["correct"] },
  "minContains": 1,
  "maxContains": 1,
  "x-grout": {
    "label": "quiz.options.label",
    "field": "repeat",
    "messages": { "contains": "quiz.options.oneCorrect" }
  }
}
```

and the sentence in `authoring/en.json`:

```json
"quiz.options.oneCorrect": "Mark exactly one option as correct."
```

- Say what to do. The field's name is already shown beside it.
- `contains` covers `minContains` and `maxContains`. FORM-065 lists the rules you can name.
- A rule inside `allOf` or `if`/`then` can have a sentence too. There, `x-grout` holds only `messages`.
- An install refuses a sentence for a rule that isn't there (FORM-066), and the kit's checks tell you when
  the key is missing from the catalog.

A rule the schema can't express belongs in `extraChecks`, which has sentences of its own.
