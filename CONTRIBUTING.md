# Working on this repository

**Grout** is the protocol: a custom-element contract for interactive learning content that
any developer can implement in any toolchain, or in none. Content authored against it is
inert JSON and never a code carrier; a widget is an ES module pinned to an immutable URL and
verified against a hash before it is imported. **WebNubs** is the reference implementation of
that protocol — the viewer, the host-services channel, the shared runtime libraries, the
conformance suite, the reference widget line, and the studio, a Vue authoring environment
driven by widget-supplied schemas. The two names are split deliberately: a conformance badge
attaches to a claim about the specification rather than about anyone's implementation, so the
enforceable mark has to sit on the specification's name.

The protocol is the product and the rest of this repository is the proof it works. That
ordering decides what this file covers: how to run this repository's own tooling — the two
demonstration harnesses, the test suite, the gates, and the conformance runner. Every command
below was executed at `2dcfeea` on Node v24.19.0 before it was written down, and the durations
are measured rather than estimated.

## Node 24 — the version is load-bearing

Read this before installing anything, because it changes what your results **mean**, not just
what you have to type.

`.nvmrc` pins Node 24, `package.json` declares `"engines": {"node": ">=24"}`, and
`scripts/check-toolchain.mjs` fails below major 24 by name. CI installs from `.nvmrc` and both
workflows assert the toolchain first, so CI is safe. **Nothing stops a local shell that never
ran `nvm use`** — and this repository has been bitten twice, in both directions:

- **`pnpm gate:determinism` is a silent no-op on Node 22.** `scripts/gate-determinism.mjs`
  guards its entry point behind `import.meta.main`, which is `undefined` there. The script
  exits 0 having built nothing twice and compared nothing. A green gate that proves the
  opposite of what it looks like it proves.
- **A real defect hid in the other direction.** A channel-deadline bug in
  `packages/widget-base/src/channel.js` was invisible on Node 24 and reproduced 3 times out
  of 3 on Node 22. It survived an entire phase because of that asymmetry.

So:

```sh
nvm use            # reads .nvmrc
pnpm gate:toolchain
```

`gate:toolchain` is the check that says it out loud rather than leaving you to infer it:

```
toolchain OK — node 24.19.0 (>=24), pnpm 11.21.0 (==11.21.0), typescript 6.0.3 (>=6.0.3 <6.1.0),
catalog pins exact (typescript, katex, vue, @vitejs/plugin-vue, vue-tsc)
```

## Install

```sh
corepack enable
pnpm install --frozen-lockfile
```

`corepack enable` matters because the pnpm version is pinned in `package.json` and the lockfile
is only frozen against that version.

**Then install the browser engines separately, before running any tests.** This is not
optional and `pnpm install` does not do it: neither `playwright` nor `playwright-core` declares
an install script, and pnpm does not run dependency build scripts by default in any case. On a
machine with no engine cache, a browser launch fails with
`browserType.launch: Executable doesn't exist at …` — verified by pointing the engine cache at
an empty directory and launching.

```sh
pnpm --filter @webnubs/conformance exec playwright install chromium firefox webkit
```

Seven test projects run in real Chromium, and the conformance suite runs in all three engines.
Neither `pnpm test` nor `pnpm conformance` can pass without this step. It is a no-op once the
engines are cached; a first run downloads three browsers, and how long that takes depends
entirely on your connection.

Finally, build once — the harnesses and several tests resolve built artifacts:

```sh
pnpm build
```

Cold, that took 1.3 seconds across 8 tasks. Warm it is a Turborepo cache hit and finishes in
milliseconds.

## See it running

Two demonstration applications. Neither is a product surface, and both exist so that the parts
working together is something a person can watch rather than something a test file claims.

**Neither harness writes down its own address, and neither does this file.** Vite prints the
URL it actually bound to. On a clean machine that is `http://localhost:5173/`; when the port is
taken Vite says `Port 5173 is in use, trying another one...` and increments, so starting both
harnesses at once puts the second on 5174. Read the address off the terminal.

### The viewer harness

Boots the reference viewer against a real origins table, a real install record and the real
SCORM 1.2 adapter, and renders two instances of the reference MCQ beside a deck of the
reference Flashcard.

```sh
pnpm --filter @webnubs/viewer-harness dev
```

Both `dev` and `build` run `prepare-artifacts` first, which copies the built widget modules and
the host-provided runtime modules into `apps/viewer-harness/public`. **That whole directory is
generated and is not in git.** If a widget has not been built, the script refuses by name
rather than serving a page that half-works:

```
Error: there is no built widget module at …/widgets/mcq/dist/webnubs-widget-mcq.js.
Run `pnpm --filter @webnubs/widget-mcq build` first, or run this through `pnpm build`, whose
task graph builds a package's dependencies before the package.
```

The page logs two `[scorm12]` errors to the console — no pass threshold declared, and no
platform API found. Both are the adapter correctly reporting that it is on a bare page with no
LMS around it. They are not a broken harness.

### The studio harness

Loads a widget bundle, renders its editor, round-trips content JSON, and carries one publish
control that refuses — so that the re-publish gate is something a person can watch happen.

```sh
pnpm --filter @webnubs/studio-harness dev
```

It opens on a bundle called `prompt-card`, which is a fixture demonstrating a migration: the
page reports that content was updated from version 1 to version 4 and that changes were applied
automatically on open. Append `?bundle=flashcard` to the printed URL to load the reference
Flashcard's editor instead. The closed set of bundles is written in
`apps/studio-harness/src/bundle-set.js`.

**Two unrelated things are both called "preview" and the collision is worth stating once.**

- The **`preview` script** in both harnesses is `vite preview`, Vite's static server for an
  already-built `dist/`. It serves what `build` emitted and nothing else, on port 4173 by
  default. Both harnesses use that same default, so only one can run at a time.
- The studio's **preview panel** is a feature of the running application: a live widget mounted
  beside the editor, shown when a bundle record declares `preview: true`. The `flashcard`
  bundle declares one and shows a `Preview` heading with a mounted widget; `prompt-card`
  declares `preview: false` as a deliberate control case and shows neither.

Running `pnpm preview` does not show you the second thing.

To exercise the built output rather than the dev server:

```sh
pnpm --filter @webnubs/viewer-harness build && pnpm --filter @webnubs/viewer-harness preview
pnpm --filter @webnubs/studio-harness build && pnpm --filter @webnubs/studio-harness preview
```

Both paths were confirmed to render the same widgets as their dev counterparts, not merely to
answer on the port.

## Checking the repository

### Tests

```sh
pnpm lint        # 3s
pnpm typecheck   # 1s, incremental
pnpm test        # 9s — 160 files, 2706 tests
```

Most tests are plain data transformation and run in Node. Seven projects run in real Chromium
because the property under test is a property of a live document — shadow DOM fidelity, colour
contrast, event delivery — and an approximated DOM would satisfy them by construction. That is
why the engine install above is a prerequisite for `pnpm test` and not only for the conformance
suite.

Two tests are known to time out intermittently at 5000ms on a dynamic import, in
`apps/studio-harness/test` and `packages/studio-editor/test`. Re-run before investigating.

### Gates

Thirteen scripts that each refuse one specific thing. Each carries its full reasoning in its own
header; the table gives the name, what it refuses, and which of the two workflows under
`.github/workflows/` runs it.

| Script | Refuses | Workflow |
| --- | --- | --- |
| `gate:toolchain` | a Node, pnpm or TypeScript version outside the pins, or a catalog entry that is not an exact pin | both |
| `gate:spec` | a requirement block whose structure breaks the specification's own rules | `ci.yml` |
| `gate:ids` | a duplicated or malformed requirement identifier | `ci.yml` |
| `gate:sections` | a declared specification section with nothing in it | `ci.yml` |
| `gate:requirements` | a `spec/requirements.json` that has drifted from the prose it was extracted from | `ci.yml` |
| `gate:stability` | a requirement identifier that changed meaning since the last release tag — identifiers are the permanent join key between prose, JSON, assertions and third-party reports | `ci.yml` |
| `gate:coverage` | a normative identifier that resolves to neither an assertion nor a register entry in `spec/coverage.json` | `ci.yml` |
| `gate:boundary-depcruise` | an implementation import inside the conformance package, read from source | `ci.yml` |
| `gate:boundary-selftest` | a boundary rule that has stopped being able to fire — a passing rule and a rule matching nothing look identical otherwise | `ci.yml` |
| `gate:boundary-why` | an implementation dependency declared in the conformance package's manifest that no source file imports yet | `ci.yml` |
| `gate:boundary-tarball` | the same leak found in the packed tarball, which is the artifact a third party actually receives | `ci.yml` |
| `gate:determinism` | two builds of one tree that do not emit byte-identical files. 6s; last run compared 81 emitted files | `determinism.yml` |
| `gate:test-selectors` | a test-name filter that selects zero tests and reports success. **70s — the slowest gate, and it is invoked by no workflow at all** | none |

`ci.yml` runs eleven of the thirteen. Its full step order is: `gate:toolchain`, lint,
typecheck, build, test, `gate:spec`, `gate:ids`, `gate:sections`, `gate:requirements`,
`gate:stability`, `gate:coverage`, `gate:boundary-depcruise`, `gate:boundary-selftest`,
`gate:boundary-why`, `gate:boundary-tarball`, the browser-engine install, and then the
conformance suite. `determinism.yml` is a separate workflow running `gate:toolchain` then
`gate:determinism` — split out on its own because it builds everything twice.

**The gate list is not the whole of the mechanical enforcement here.** Rules also live in
`.dependency-cruiser.cjs` and in the test suite — the specification's implementation-neutrality
check, for one, is `packages/spec-tools/src/neutrality.js`, exercised by
`packages/spec-tools/test/spec-neutrality.test.js` under `pnpm test` rather than by any gate.

### The conformance suite

```sh
pnpm conformance   # 33s across Chromium, Firefox and WebKit
```

**`pnpm conformance` is not a bare invocation of the suite and should not be read as one.** It
sets three environment variables first —
`WEBNUBS_REQUIRE_STUDIO_APP=1 WEBNUBS_REQUIRE_MCQ_WIDGET=1 WEBNUBS_REQUIRE_FLASHCARD_WIDGET=1`
— which turn "this repository's own artifacts are absent" from a skipped test into a failure.
It is the first-party invocation, and it is the right one to run here precisely because a
missing artifact should be loud in the repository that owns it.

Against some other widget, the suite is a command-line tool taking one positional widget module
plus options — `--compare`, `--sidecar`, `--json`, `--earl`, `--engine`, `--first-party`,
`--timeout`, `--hostile`, `--isolated`, `--seed`. It exits 0 when no requirement failed, 1 when
one did, 2 on misuse or a missing or malformed widget file, 3 when the environment is not ready
(usually the engines are not installed), and 4 when the run ended before it could produce a
verdict. There is deliberately no flag for supplying a host.

The full option prose is in the tool itself and is written to be read:

```sh
node packages/conformance/bin/cli.js --help
```

`--help` exits 0 and writes to stdout; running it with no arguments writes the same text to
stderr and exits 2. Inside this repository that path is `node packages/conformance/bin/cli.js`:
the `webnubs-conformance` name is the bin a third party gets from the published package, and
pnpm does not link a package's own bin for the package itself, so there is no `pnpm exec` route
to it from here.

## The docs site

`docs/` is the documentation site, in VitePress, with the gallery beneath it.

```sh
pnpm turbo run build --filter=@webnubs/gallery...   # the live examples are the gallery's
pnpm --filter @webnubs/docs site:dev
```

To check the site as it is published:

```sh
pnpm --filter @webnubs/docs site:build
pnpm --filter @webnubs/docs site:assemble   # puts the gallery beneath the docs
pnpm --filter @webnubs/docs site:test       # in a real browser
```

Each widget's settings table is read from its `form-schema.json` and `authoring/en.json`, so a new
setting needs no change here. A new widget needs a page in `docs/widgets/`, and a test says so.

**Get started is also a test.** This makes a new Laravel app, follows the page's own commands and
files, and checks in a browser that an answer survives a reload. It needs PHP 8.5, Composer and port
8000 free, and takes under a minute once its downloads are cached:

```sh
pnpm --filter @webnubs/docs walkthrough --from local       # this checkout
pnpm --filter @webnubs/docs walkthrough --from published   # what npm and Packagist serve today
```

Run the first before a release that touches the Laravel package, the runtime, the player or true or
false, and the second after it. No workflow runs either. Add `--keep` to look at the app afterwards.

`.github/workflows/site.yml` publishes the site. It runs only when someone starts it.

## Repository layout

`pnpm-workspace.yaml` globs `packages/*`, `apps/*` and `widgets/*`, and names `docs`.

| Tree | What it holds |
| --- | --- |
| `spec/` | the Grout specification: fourteen numbered documents under `spec/protocol/`, the machine-readable extract `spec/requirements.json`, and the coverage register `spec/coverage.json`. Not a workspace member, and separately licensed |
| `packages/` | the viewer, the runtime and the player a host serves, the widget substrate, the Markdown parser and its renderers, the form schema and content checks, the installer, migrations, telemetry, the editor, the kit that generates widgets, the conformance suite, and shared configuration |
| `widgets/` | the reference widgets, one folder each. `widgets/README.md` explains why the directory was committed before it had a package in it, which is a load-bearing reason rather than an anecdote |
| `php/laravel` | the Laravel package, published to Packagist as `webnubs/laravel` |
| `apps/` | the two harnesses above, the widget gallery and the workbench, plus `apps/php-host`, a Laravel Grout host that is deliberately not a workspace member — see `apps/php-host/README.md` |
| `docs/` | the documentation site (see above), and the design contracts in `docs/design/`, which are not published with it |
| `scripts/`, `tools/` | the gate implementations, and the local registry `publish:local` publishes into |

Most members carry a `README.md`; four do not — `packages/build-config`,
`packages/eslint-config`, `packages/markdown` and `packages/spec-tools`.

Two release scripts exist and are not documented further here: `publish:local` publishes the
workspace to a local registry under `tools/verdaccio`, and `changeset` drives versioning.

If a root `ls` shows `dist-a` and `dist-b`, those are `gate:determinism` scratch output. They
are gitignored, along with `dist`, `node_modules`, `.turbo`, `test-results`, `playwright-report`,
`.vitest-attachments` and `__screenshots__`. None of them is structure.

## Where to read next

- [The specification's own front matter](spec/README.md), then [`spec/protocol/`](spec/protocol) —
  the contract itself, as numbered RFC-2119 requirements.
- [`packages/viewer/README.md`](packages/viewer/README.md) — the integrity claim, stated the way
  the specification requires it to be stated: where it is enforced, and what happens when the
  mechanism is absent.
- [`packages/conformance/README.md`](packages/conformance/README.md) — the suite as a shippable
  artifact rather than as an internal test run.
- [`apps/viewer-harness/README.md`](apps/viewer-harness/README.md) and
  [`apps/studio-harness/README.md`](apps/studio-harness/README.md) — what each demonstration is
  for, and what it deliberately does not do.

The specification is licensed separately from the implementation: see [`spec/LICENSE`](spec/LICENSE)
and [`LICENSE`](LICENSE).
