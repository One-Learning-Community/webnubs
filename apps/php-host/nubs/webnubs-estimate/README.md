# webnubs-estimate

One Learning Community's numeric-estimate widget for the Grout interactive content protocol. It
shows a plain-text prompt, takes one number, and checks it against `answer ± tolerance`. "Check
answer" judges the number, and "Try again" starts a new attempt.

It is one file of hand-written ES2022 on plain `HTMLElement` (MODULE-002). It loads nothing: no
framework, no package, no sibling file. There is no build step, so the file on disk is the file
that ships.

## Files

| File                         | What it is                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `webnubs-estimate.js`            | The widget module. Exports `suggestedTagName`, `capabilities` and `WidgetClass`. Registers nothing.               |
| `grout.json`                 | The descriptor: the widget's name, title and module file, for `webnubs:install --trust-on-first-install`.        |
| `manifest.json`              | The publisher manifest, a listed manifest. Pins `webnubs-estimate.js` by sha256 for `webnubs:install --manifest`. Re-pinned on every edit. |
| `standalone/register.js`     | The registration sidecar for a bare page. The only `customElements.define` call (STANDALONE-008/009).             |
| `test/webnubs-estimate.test.mjs` | Behaviour tests in Chromium, Firefox and WebKit.                                                                  |
| `test/grade-configured.mjs`  | Runs the suite's automated accessibility tier over the configured widget.                                         |

The sidecar and tests sit in subdirectories because `grout.json` and `manifest.json` name only
`webnubs-estimate.js`. Installing this directory installs that file and nothing else, whether on
trust or verified.

## Config

```json
{
    "prompt": "Estimate the distance around the Earth at the equator.",
    "answer": 40075,
    "tolerance": 2000,
    "unit": "km"
}
```

- `prompt`: a string with at least one non-space character. It is rendered as text, never as
  markup.
- `answer`: a finite number.
- `tolerance`: a finite number, zero or more. The range is inclusive, so 40075 ± 2000 accepts 42075.
- `unit`: optional. A string shown after the input. An empty string means no unit.

No other key is allowed. A missing config shows "This estimation activity has no content yet."
An invalid one shows "…cannot be shown because its settings are not valid." Neither shows a
control.

The widget reads config from the `config` property. No document in the protocol specification
names that property: LIFECYCLE-008 says only "a property". This widget uses `config` because the
reference viewer sets `config` (finding F-09).

Learner input is read with the separators of the host-supplied `contentLanguage`, taken from
`Intl.NumberFormat(contentLanguage).formatToParts(12345.6)`. An empty or unrecognised tag falls
back to English. The tag always comes from the property; the runtime's default locale is never
consulted.

| `contentLanguage` | Accepted                                             |
| ----------------- | ---------------------------------------------------- |
| `en` or `''`      | `40075`, `40,075`, `40075.5`, `1,234,567`, `1,000.5` |
| `de`              | `40.075` (40075), `40,5` (40.5)                      |
| `fr`              | `40 075,5` with a narrow no-break space (40075.5)    |

Surrounding spaces are ignored. An ordinary, no-break or narrow no-break space is accepted as a
group separator in every language. Grouping must be well formed or the input is refused rather
than guessed at: one separator character throughout, a first group of one to three digits,
middle groups of two or three, and a last group of exactly three. So in English `4 2` and `12,34`
are refused, not read as 42 and 1234. Exponents and a second decimal separator are refused too.
A refused input shows "Enter a number, for example 42 or 3.5." with the example written in the
content language (`3,5` in German), marks the input `aria-invalid`, and records no response or
score.

## Capabilities and externals

`capabilities` is `Object.freeze(['readState', 'writeState', 'recordEvent', 'announce'])`.

Declared externals (MODULE-009): none. This distribution expects the host to resolve no
specifiers.

## Telemetry

Every call to `recordEvent` passes one argument, the whole event `{verb, payload}`, and is never
awaited. Nothing is sent on connect or while disconnected.

| When                                                   | Event                                                                                               |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| First input or check of an attempt, and at "Try again" | `{verb: 'attempt.started', payload: {}}`, once per attempt                                          |
| A valid check                                          | `{verb: 'item.responded', payload: {itemId: 'estimate', itemKind: 'numeric', response, judgement}}` |
| Straight after it                                      | `{verb: 'result.scored', payload: {score: 1 or 0, complete: true}}`                                 |

`response` is the parsed number, never the typed text. `judgement` is `'correct'` or
`'incorrect'`.

## State

The widget stores `{stateVersion: 1, payload: {response, judgement}}`. `response` is the trimmed
text the learner checked, and `judgement` is `'correct'` or `'incorrect'` (both `null` in a clean
record). It writes after every valid check and reads once after it connects. The stored text
keeps the separators of the language it was typed in, so restore checks its shape (a sign,
digits, separators and spaces, and no letters) rather than re-parsing it.

- Every read and write carries an `AbortSignal` that combines a 5 s deadline owned by the widget
  with the element's lifetime (CHANNEL-014). A host that never answers cannot hold the widget.
  The UI never waits on a read.
- A record with any other `stateVersion`, or a payload the widget cannot interpret, is discarded
  whole and never repaired (STATE-003/004/005). A record that arrives after the learner has
  started typing is discarded as `superseded`.
- A discard is reported as a bubbling, composed `webnubs-state-discarded` event with
  `detail.reason`, plus one `console.warn` line. STATE-006 requires a report to the host, and the
  service surface has no member to carry one (finding F-10). The event name matches the
  reference MCQ, so whatever later listens for one hears both.
- If a write fails, "This answer was not saved." appears under the feedback. It is not announced
  and is not a live region. Nothing in the widget ever says an answer was saved.

## Accessibility

- An open shadow root. The input has a real `<label>`. `aria-describedby` points at the prompt,
  the unit and the feedback, and every IDREF resolves inside the widget's own shadow root.
- No `aria-live`, no live role, and no `<output>`. Feedback is shown as plain text and also sent
  through the host's `announce`.
- The widget never reads media queries or any `lang` attribute. The host pushes
  `contentLanguage` (default `''`), `reducedMotion` (default `false`) and `contrast` (default
  `'no-preference'`; unrecognised values count as `'no-preference'`). The language goes on the
  prompt and unit only, and sets the number separators. `contrast: 'more'` thickens borders and focus outlines. Nothing animates.
- `focus()` takes no arguments and returns whether focus moved into the widget. It returns false
  with no config or when disconnected. Focus moves only when the learner acts: Check moves it to
  "Try again", and "Try again" moves it to the input. Config, preferences and restore never
  move it.
- Styles come from one constructable stylesheet, so a page whose CSP forbids inline styles
  still styles the widget. Colours are inherited from the page.

## Known limits

- The chrome (labels, buttons and messages) is English only.
- Restore shows the stored judgement as it was. If the author has since changed the answer, the
  restored feedback is not re-graded.
- On a bare page with no host, the widget keeps its default preferences rather than observing
  the learner's. It never reads its environment, and without a host nothing pushes them.

## Install and use

Into the Laravel host, run from `apps/php-host`:

```sh
php artisan webnubs:install nubs/webnubs-estimate --manifest=nubs/webnubs-estimate/manifest.json
```

This verifies on the first install, because the nub ships its own manifest: the host hashes
`webnubs-estimate.js` and refuses the install unless the digest matches the pinned one.

Content refers to the installed module path, `widgets/webnubs-estimate.js`. The seeded
`estimation-demo` page puts it beside the MCQ.

On a bare page, load `standalone/register.js` as a module and use `<webnubs-estimate>`. Content must
always reference `webnubs-estimate.js`, never the sidecar (STANDALONE-010).

### Re-pinning

On every edit to `webnubs-estimate.js`:

1. Recompute the integrity, run from `apps/php-host`:
   `php -r 'echo "sha256-", hash_file("sha256", "nubs/webnubs-estimate/webnubs-estimate.js"), PHP_EOL;'`
2. Replace `module.integrity` in `manifest.json` with what it prints.
3. Run `php artisan test --filter=WebnubsEstimateManifestTest`. It stays red until step 2 is done.

## Grading

Run from the repository root. Anything that launches a browser needs the Playwright browsers
installed on the machine.

```sh
N=apps/php-host/nubs/webnubs-estimate
node packages/conformance/bin/cli.js $N/webnubs-estimate.js --sidecar $N/standalone/register.js --json <out.json>
node packages/conformance/bin/cli.js $N/webnubs-estimate.js --sidecar $N/standalone/register.js \
  --hostile --isolated --seed 260925 --json <out.json>
node $N/test/grade-configured.mjs
node --test $N/test/webnubs-estimate.test.mjs
```

The last two reach the conformance package by path in this repository. `NUB_ENGINES=chromium`
limits either to one engine.

## Results, 2026-09-25

Both CLI runs covered Chromium, Firefox and WebKit, and the suite merges the engines into one
outcome per requirement. The plain run was made twice, each with a generated seed, and gave
identical outcomes both times. The widget was graded as third-party work, without
`--first-party`.

After the separator fix the widget was graded again. The plain run (generated seed 1422535001),
the `--hostile --isolated --seed 260925` run and `grade-configured.mjs` gave exactly the outcomes
below, requirement by requirement.

| Run                                         | Seed                                   | pass | fail | cantTell |
| ------------------------------------------- | -------------------------------------- | ---- | ---- | -------- |
| Plain                                       | generated: 2972325574, then 1487505091 | 12   | 0    | 32       |
| `--hostile --isolated`                      | 260925                                 | 14   | 0    | 30       |
| `grade-configured.mjs`, A11Y-020 per engine | 260925                                 | 3    | 0    | 0        |

Passed in both runs: MODULE-010, MODULE-011, MODULE-020, FOCUS-001, FOCUS-002, STANDALONE-008,
STANDALONE-009, CHANNEL-001, CHANNEL-004, CHANNEL-007, CHANNEL-009 and CHANNEL-018. The hostile
and isolated run also passed CHANNEL-020 and CHANNEL-021.

Every `cantTell`, with the suite's stated reason:

- **CHANNEL-020, CHANNEL-021** (plain run only). They compare two whole runs, and the plain run
  was not asked for the comparison. Both pass under `--hostile --isolated`.
- **A11Y-020** (both CLI runs). The CLI mounts a leaf widget with no config, so it graded only the
  "no content yet" notice. That state had 20 inspected nodes against a derived floor of 21, and
  the suite reports an analysis of almost nothing as unmade. `grade-configured.mjs` hands the
  same tier the seeded config, and it **passes in all three engines**. It reached three states
  (initial render, the input activated, and Check activated with the field empty) with 50 passed
  nodes each. The walker never types, so it cannot reach a judged answer. The behaviour test
  (X1) runs axe through the suite's own `analyseRaw`, with no rule configuration, over the
  configured initial state, the validation note, and the states the walker cannot reach: a
  correct answer with the not-saved note, "Try again" then an incorrect answer, and
  `contrast: 'more'`. There were zero violations in every engine.
- **MODULE-012, MODULE-013, MODULE-014, MODULE-018, FOCUS-005, CHANNEL-005, CHANNEL-006,
  CHANNEL-008** (both runs). "Not separately evaluated". The assertion that owns each one
  reported under another identifier it also owns. MODULE-012, -013 and -014 are checked inside
  the MODULE-011 assertion, which passed; the suite reports only MODULE-011 when all four hold.
- **MODULE-006**. There is no widget-substrate version registry on the page. This widget uses no
  substrate, which the suite says satisfies the requirement vacuously, but it cannot tell that
  from outside.
- **MODULE-028**. There is no host-provided runtime module registry on the page. It is vacuously
  satisfied for a widget that loads none of the set.
- **MODULE-017**. Only one pinned build was supplied, so coexistence was not exercised.
- **TELEMETRY-036, TELEMETRY-037**. No `result.unscored` event was emitted. This widget always
  derives a score.
- **TELEMETRY-038**. No result of record was reported on the run. The suite's pre-config mount
  exposes no control, so no interaction path was exercised.
- **A11Y-023 to A11Y-029** (A11Y-023, -024, -025, -026, -027, -028, -029). There is no
  learner-arranged list in this widget, so nothing reorders.
- **CONTAINER-001, -005, -010, -017, -022, -024, -026, -027**. The run did not ask for the
  container arrangement. This widget is a leaf.

A green run is not a claim of accessibility or of a conformance level. It says only that the
automated checks found nothing in the states they reached. The manual accessibility tier
(A11Y-021) was not run.
