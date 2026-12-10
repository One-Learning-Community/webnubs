# @webnubs/conformance

Run the WebNubs protocol conformance suite against your widget:

```sh
npx -p @webnubs/conformance webnubs-conformance ./dist/my-widget.js
```

That is the whole command. Point it at your widget's built ES module and it
reports, per requirement identifier, what passed and what did not.

## Before your first run: browser binaries are a separate download

The suite drives real browsers, because a protocol whose support claim is
Chromium, Firefox, and WebKit cannot be verified in a simulated DOM. Those
browser binaries are **not** included in this npm package. Install them once:

```sh
npx -p @webnubs/conformance playwright install chromium firefox webkit
```

This downloads several hundred megabytes and takes a few minutes on a first run.
It is a one-time cost per machine, shared with any other Playwright project you
have. We are telling you now rather than letting `npx` surprise you with it.

If you only want to check one engine while iterating, install and run just that
one — but a conformance claim is made against all three:

```sh
npx -p @webnubs/conformance playwright install chromium
npx -p @webnubs/conformance webnubs-conformance ./dist/my-widget.js --engine chromium
```

## What you need on your side

Nothing else. Specifically, you do **not** need:

- a web server — the suite starts its own and serves your widget file from disk
- a bundler — your widget is loaded as a real ES module over HTTP, unbundled,
  exactly as a host would load it
- a configuration file — there is nothing to configure, and that includes the
  accessibility tier: no rule list, no opt-out, no per-widget threshold
- anything from the WebNubs repository — if the suite needed a file of ours in
  your project, the boundary it exists to test would have already leaked

The widget substrate is supplied to the page by an import map that the suite
generates, from the substrate version this package was published against. Your
widget imports the bare specifier; the suite resolves it. That is the same
arrangement a real host uses, which is the point.

## What the suite gives you

Output is per requirement identifier, machine-readable, and boring on purpose:

```json
{ "requirementId": "MODULE-010", "outcome": "fail", "detail": "..." }
```

`outcome` is one of `pass`, `fail`, or `cantTell`. A failure names the
requirement so you can look it up in the specification rather than guessing what
the suite meant.

`detail` is a string for most requirements and an **object** where a sentence
could not carry the finding. The accessibility tier is the case that matters:
every rule the analysis engine reports lands on the one requirement `A11Y-020`,
so the detail is where the rule identifiers, the nodes they fired on, how much
of the document was inspected, and which states of the widget were reached all
live.

```json
{
  "requirementId": "A11Y-020",
  "outcome": "fail",
  "detail": {
    "passedNodes": 108,
    "statesReached": [
      "initial render",
      "after activating \"Check answer\" at [\"webnubs-mcq\",\"button.submit\"]"
    ],
    "violations": [
      {
        "id": "color-contrast",
        "selectors": [[["webnubs-mcq", ".feedback"]]],
        "states": ["after activating \"Check answer\" at [\"webnubs-mcq\",\"button.submit\"]"]
      }
    ]
  }
}
```

A selector is a **nested array**, not a string, and it is carried exactly as the
engine reported it. Each segment is one hop of a path that crosses a shadow
boundary — joining them produces a selector that matches nothing.

## Where your widget is mounted

The suite mounts your widget inside an open shadow root that your widget does not own,
because a host may do that and the reference viewer does (MODULE-030). A widget that finds
itself through `document` (`document.querySelector`, `document.activeElement`,
`document.elementFromPoint`) works in a page's light tree and fails there. Use the element
itself and its own root. One check also mounts the widget in an ordinary light-tree
container and compares the two.

## Giving the widget content

The suite invents no content. A widget run with no configuration is graded as it
renders with none, and a widget that shows nothing interactive until it has
content (which `LIFECYCLE-010` allows) is graded on that empty state only: its
controls, its telemetry and most of its accessibility go unseen and report
`cantTell`. Hand it content with `--config`:

```sh
npx -p @webnubs/conformance webnubs-conformance ./dist/my-widget.js --config ./examples/one-item.json
```

The file holds the value a host sets as the element's `config` property
(`LIFECYCLE-008`): one entry's `config` from a content envelope. The suite sets it
before the widget is connected, and the telemetry and accessibility checks then
grade the widget with it.

## Grading the widget more than once

Two of the specification's requirements are properties over a whole run rather
than checks you can make inside one, so a plain run reports them as
`cantTell` — not as a pass. They are the two most expensive defects to find in
production and the two cheapest to find here.

```sh
npx -p @webnubs/conformance webnubs-conformance ./dist/my-widget.js --hostile --isolated --seed 12345
```

- `--hostile` grades the widget a second time under a host that delays,
  refuses, and sometimes never answers. A widget whose render path assumed the
  answer had already arrived passes everything under a fast host and breaks for
  the first learner on a slow connection. That is `CHANNEL-021`.
- `--isolated` grades it a second time with its host services carried across a
  real message port instead of called directly. A value that crosses a function
  call and not a port — a DOM node, a class instance, a function — works
  perfectly until someone embeds the widget in a frame. That is `CHANNEL-020`.
- `--seed` is the number the uncooperative host draws from. **Every run prints
  it, whether or not you asked for a comparison.** Pass it back to reproduce a
  failure exactly, on the engine you name. A seed that is printed but not
  accepted is a number nobody can act on, and one accepted but not printed is a
  reproducibility nobody can reach.

Each requirement's outcomes are merged across the runs by the rule published in
the specification (`CHANNEL-022`). The rule is worth knowing before you read a
merged report, because the interesting row is not the obvious one:

| First run  | Second run | Merged     |
| ---------- | ---------- | ---------- |
| `pass`     | `pass`     | `pass`     |
| `pass`     | `fail`     | `fail`     |
| `fail`     | anything   | `fail`     |
| `pass`     | `cantTell` | `cantTell` |
| `cantTell` | `cantTell` | `cantTell` |

A `pass` beside a `cantTell` merges to `cantTell` and not to `pass`. The second
run did not disagree — it could not look, which is what an uncooperative host
legitimately causes. Reporting a pass there would exonerate the widget precisely
to the extent the host prevented looking.

Under `--isolated` the suite proves its own message port round-trips in every
engine before it grades anything, and refuses the run with exit code 3 if it
does not. A port that never delivers and a host that never answers produce the
identical signature, so without that check the two runs would agree — because
the suite was broken in the way your widget was being tested for.

## The accessibility tier, and what it does not claim

The analysis engine runs on every run, on all three engines, with nothing to
turn it on and nothing to turn it off. It analyses the page empty, mounts your
widget, analyses it, then activates each of its focusable controls in turn and
analyses again after each — because a widget's second state is one no fresh
mount reaches, and grading only the initial render leaves everything behind a
button ungraded.

How to read what it reports:

- **Three outcomes, and `cantTell` is never rounded up to a pass.** A widget
  that could not be mounted, an analysis that could not complete, a page the
  engine said it could not decide about — none of those is a violation, and none
  of them is a clean bill of health either.
- **Every violation lands on one requirement, `A11Y-020`.** The rule
  identifiers, the selectors and the states are in that requirement's `detail`.
  A tier that minted a requirement identifier per engine rule would publish a
  requirement set that changed whenever a dependency did.
- **Per-rule granularity lives in the EARL documents**, not in the results file.
  That is what `--earl` is for, and it is the only reason the flag exists.
- **There is nothing to configure.** No rule list, no opt-out, no per-widget
  node threshold, no impact filter. Every one of those is the same move spelled
  differently — it narrows what can fail while leaving the report's wording
  untouched, and it produces a gate greener than the widget it grades. The one
  number the tier uses is measured in your own run, from an analysis of the page
  with nothing mounted on it, so it is a fact about what your widget
  contributed rather than a number calibrated against somebody else's.

And what no output of this command is:

**A green run is not a claim of accessibility and not a claim of a conformance
level.** No output of this command is either of those. Automated rules reach
roughly a third of what
matters. The manual tier — keyboard walkthroughs, screen-reader passes,
judgement about whether a page satisfies a rule or is merely built to pass it —
**is not run by this command at all**, and a page can be built to satisfy a rule
rather than to be usable. `A11Y-021` requires any claim to say which tier it is
claiming; `00-conformance.md` §7.1 argues the point at length. A green
`A11Y-020` means the automated tier found nothing, on the states it reached, in
the browsers it ran. It does not mean more than that, and this command will
never print a sentence saying it does.

### `--earl <dir>`: the per-rule record

```sh
npx -p @webnubs/conformance webnubs-conformance ./dist/my-widget.js --earl ./conformance-earl
```

Writes one document per engine — `chromium.earl.json`, `firefox.earl.json`,
`webkit.earl.json` — in EARL, the W3C's own evaluation-and-report vocabulary,
emitted by the axe project's own reporter rather than by anything hand-rolled
here. Each document carries the `@context` that makes it interpretable without
reading this repository, the identity and version of the tool that made each
assertion, and one assertion per rule outcome including the ones that did not
apply.

One document per engine rather than one merged document, because EARL's subject
is a single web page and a merged document would have to either drop the engine
or invent a term for it that no consumer would understand. Merging outcomes
across engines is a conformance judgement — worst-first, since the support claim
is all three — and it belongs in the results file.

Without the flag, the run is identical and the documents are simply not written:
the per-rule detail exists only in memory for the length of the run, and a
registry reading the results file gets the requirement's verdict with no way to
see which rules produced it.

### The full run matrix, when you are changing the suite itself

`WEBNUBS_CONFORMANCE_FULL_MATRIX=1` widens this repository's own run-mode matrix
to both reference widgets in all three modes. Without it, the matrix grades the
Lit twin in all three modes and the hand-rolled twin under isolation — four whole
suite runs rather than six. The gate exists because the six exceed a five-minute
test timeout when the rest of the suite is competing for the same cores, and a
check that fails under load teaches people to re-run until green. The variable is
for people working on this package, not for people using it.

## Ports

Each engine runs against its own server on its own port, so the three run
concurrently rather than queueing behind one another:

| Engine   | Port |
| -------- | ---- |
| chromium | 4173 |
| firefox  | 4174 |
| webkit   | 4175 |

`npm run serve` starts a single server on 4173 for debugging. Open
<http://127.0.0.1:4173/harness.html> and you are looking at exactly the page the
suite drives.

## The application route (`--app-root`)

`src/server.js --app-root <dir>` publishes a built application under `/app/`,
with `Content-Security-Policy: script-src 'self'; object-src 'none'` on every
response from it. There is no default, and if you do not pass the flag the route
refuses.

This exists because two of this repository's own gates — `tests/studio-csp.spec.js`
and `tests/studio-a11y.spec.js` — grade the studio's demonstration application,
which the suite is forbidden to import. Serving it by path is what lets those gates
exist while the boundary rule holds. Both specs **skip** when the application is
not built, which is the ordinary case for anyone running this suite against their
own widget: they grade our studio and not yours.

The directory is published wholesale for the life of the run, exactly as a widget
root is, so the same refusals apply — a filesystem root is rejected, and a root
with no `index.html` is rejected before the listener starts rather than serving a
blank page a gate would read as a pass.

## Grading a container

A container holds other widgets, and it does nothing at all without them. The
suite supplies its own: three plain leaf children, one that takes focus, one
that declines it, and one that reports a score. You supply one thing, because it
is the one thing the suite cannot know.

```sh
WEBNUBS_CONFORMANCE_CONTAINER=./container-setup.json npx -p @webnubs/conformance webnubs-conformance ./container.js
```

`container-setup.json` holds the properties a host sets on your container before
it renders — its slot list among them:

```json
{
  "slots": [
    { "slotId": "one", "label": "First question" },
    { "slotId": "two", "label": "Second question" }
  ]
}
```

**The property names are yours, not ours.** The specification puts child
instantiation and slot assignment on the host and requires each slot to carry a
stable identifier from the content envelope, and it does not say how that list
reaches your container's own code. A suite that guessed a property name would
have specified that mechanism by accident, for everybody, inside a grader. So
you write the file and the suite applies it verbatim, reads back whatever named
slots your container then renders, fills them, and grades. A container that
needs nothing set on it takes `{}`. A key beginning `//` is a comment.

It is an environment variable rather than a flag for the same reason there is no
`--host` flag: a flag is something people copy out of a README, and grading a
container is something you do on purpose.

Without it — and for every leaf widget — the eight container requirements are
reported as **not determined**, with the reason. That is not the same claim as
passing them.

## Fixtures

`fixtures/trivial-widget/` holds two independently pinned builds of one
deliberately boring widget. Its job is to prove the harness plumbing works end to
end — that a real module loads over HTTP, that lifecycle checks run, and that
results report per requirement identifier. It is not a demonstration of what a
widget can do, and it should not grow into one.

Two builds exist rather than one because the case that matters is two pinned
versions of the same widget coexisting on a page. That is untestable with a
single build.

Each build ships a `register.js` sidecar. The main module exports a class and a
suggested tag name and registers nothing; the sidecar is the only file that calls
`customElements.define()`. That separation is what keeps the no-self-registration
rule testable rather than merely stated.

`fixtures/container-children/` holds the three leaf children the suite slots into
a container under test. They are **the suite's own** and are never imported from
this project's widget catalogue: a grader that reached into the catalogue would
stop being independent of the thing it grades.

`fixtures/container-controls/` holds nine containers — one conformant, and eight
each wrong about exactly one of the eight container requirements. They are what
make the container tier's assertions evidence: an assertion nobody has seen fail
is an assertion nobody has seen, and each of the eight is demonstrated failing
against the container built to violate it and passing against the one that is
not.

## Package surface

This package's manifest declares its complete surface up front so that exactly
one plan owns the manifest and later work adds source files without editing it.
One declared target does not exist yet. A manifest validation run before it
lands is reporting an expected gap, not a defect:

| Declared                          | Status                                                                 |
| --------------------------------- | ---------------------------------------------------------------------- |
| `bin/cli.js`                      | present — the command-line entry point                                 |
| `src/index.js`                    | present — the package's default export                                 |
| `src/assertions/`                 | present — the per-requirement assertions                               |
| `src/assertions/accessibility.js` | present — the automated accessibility tier                             |
| `src/drive.js`                    | present — the blind, seeded state walker                               |
| `src/earl.js`                     | present — EARL documents, from the same analysis the verdict came from |
| `src/reporter.js`                 | present — JSON + terminal summary                                      |
| `src/server.js`                   | present — the harness server                                           |
| `tests/`                          | present — the Playwright specs                                         |
| `playwright.config.js`            | present                                                                |
| `fixtures/trivial-widget/`        | present                                                                |
| `fixtures/container-children/`    | present — the leaf children the suite slots into a container           |
| `fixtures/container-controls/`    | present — nine containers, one right and eight wrong in one way each   |
| `scripts/build-fixtures.mjs`      | not yet written — feeds the determinism gate                           |

The Status column is a machine-checked contract rather than prose: a cell begins
with `present` or `not yet written` and nothing else, and
`test/readme-cli-contract.test.js` fails the build if a row disagrees with what
is on disk.

The accessibility tier runs as part of every suite run. Its verdict lives in
`src/assertions/accessibility.js`, its state walk in `src/drive.js`, and its
standards-vocabulary output in `src/earl.js`; this repository's own additional
specs are `tests/mcq-a11y.spec.js` and `tests/studio-a11y.spec.js`. The
`axe-core` trio — the engine, the Playwright adapter and the EARL reporter — is
version-locked because the adapters track the engine exactly.

What that tier does **not** settle is the accessibility question. See
[The accessibility tier, and what it does not claim](#the-accessibility-tier-and-what-it-does-not-claim)
above; the short form is that a green run is not a claim of accessibility and
not a claim of a conformance level, and `A11Y-021` is the requirement that makes
saying so an obligation rather than a courtesy.

## Licence

Apache-2.0.
