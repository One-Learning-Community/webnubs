# webnubs-fill-blanks — Fill in the blanks

A widget generated from `@webnubs/nub-kit`, that replaces H5P's "Fill in the Blanks" and
"Drag the Words" with one content type. The kit's conventions, and what its checks enforce, are
in [`packages/nub-kit/README.md`](../../packages/nub-kit/README.md).

## Config

`form-schema.json` is the authoring contract (JSON Schema 2020-12, `configVersion` 1).

| Field | Type | Required | Notes |
|---|---|---|---|
| `passage` | string, `minLength: 1` | yes | Inline Markdown with blank markers (below) |
| `instructions` | string | no | Inline Markdown above the passage. It names the activity group; without it the group is named "Fill in the blanks" |
| `presentation` | `typed` \| `word-bank` | no | Default `typed` |
| `caseSensitive` | boolean | no | Default `false`. Typed only |
| `distractors` | array of `{word}`, `word` with `minLength: 1` | no | Extra words for the bank. Word bank only. Objects, not strings: the studio's repeat field can only edit item objects |
| `maxAttempts` | integer ≥ 1 | no | If absent, attempts are unlimited |
| `showAnswers` | boolean | no | Default `false`. When no attempts remain, shows the first answer beside each wrong blank |

### Blank markers

- `{{Paris}}` is a blank. `{{Paris|paris|Lutetia}}` accepts any of the three.
- **The first alternative is the canonical answer.** It is the only one that goes into the word
  bank, and the one `showAnswers` reveals. More alternatives mean little in a word bank, but
  they are allowed on purpose: **one passage is valid in both presentations**, so an author can
  switch `presentation` without editing a marker.
- `\{{` writes a literal `{{`.
- **Limits:**
  - Marker text is plain (no Markdown).
  - `|` always separates alternatives and cannot be escaped.
  - Emphasis, links and code cannot span a blank, because the passage is split at the markers
    before Markdown.
- **An unusable passage shows the nub's "could not be loaded" notice, never a partial
  activity (LIFECYCLE-010):** a passage with no blank, an unclosed `{{`, or an empty blank.
  **JSON Schema without `pattern` cannot see markers, so publishing does not catch these; the
  studio preview does.**

## Behaviour

- **Typed.** Each blank is an `<input>` named "Blank *n* of *m*", sized from its longest answer
  plus 2. That hints at the answer's length, as H5P does.
  - Matching applies NFC to both sides, trims, collapses inner whitespace, and folds case
    unless `caseSensitive` is on.
  - Accents always count.
  - An answer that is only whitespace is empty, and wrong.
  - The learner's text reaches the page only as its input's `.value`.
- **Word bank.** The bank shows each blank's first answer plus the distractors, in an order
  fixed by the passage, as a list. Placed words are marked "(used)" with a dashed border, never
  by colour alone.
  - Each blank is a **native `<select>` styled as a word slot**: a real select to the keyboard,
    to assistive technology and to a click.
  - Blanks hold bank-entry indices, so a word that answers two blanks is two entries, and the
    two can be swapped.
  - Choosing a word already in another blank moves it there, and the move is announced.
- **Drag and drop** is a second interface that writes the same selects, from
  `@webnubs/widget-base/drag`. Drag a bank word onto a blank, a placed word to another blank
  by its grip (⠿), or a placed word back to the bank to empty its blank. A drop sets the
  select's value and fires its change, so content, stored state and telemetry are exactly the
  keyboard's. The selects stay the keyboard and assistive-technology way to do it: the grip is
  hidden and not focusable, and bank words are not controls. A drag starts after 4 px, so a
  click does nothing; Escape cancels it. Pickup, cancel and "removed from blank n" go through
  `announce`.
- **Check** judges every blank:
  - An empty blank counts as wrong.
  - Each blank is marked ✓ "Correct" or ✗ "Incorrect". The icon is CSS content with empty
    alternative text; the word is the text, and it describes the blank.
  - "*k* of *m* correct" is shown, and announced once through `announce`.
  - Blanks are read-only until **Try again**, which keeps the right blanks, clears the wrong
    ones and focuses the first cleared blank.
- **No custom keyboard code:** every control is native.

## Telemetry

- `attempt.started`: once per attempt, on the first change.
- `item.responded`: one per blank on Check.
  - `itemId`: `blank-n`.
  - `itemKind`: `text-entry` (typed) or `matching` (word bank).
  - `response`: the typed text or the placed word.
  - `judgement`: `correct` or `incorrect`.
- `result.scored`:
  - `score` is the best share correct so far, in [0, 1].
  - `complete` is set when every blank is right or no attempts remain.
- **Typed responses carry learner-typed text:** the same TELEMETRY-022 note as the short-answer
  widget. Word-bank responses are author words only.

## State

`{stateVersion: 1, payload: {responses, attempts, checked, best}}`, through
`@webnubs/widget-base/state`, with a widget-owned deadline on every read and write.
- A record is discarded and reported (`webnubs-state-discarded`) when:
  - its response count differs from the passage's blanks (the passage was edited);
  - its responses are the wrong kind for the presentation;
  - it places an entry outside the bank.

## Commands

```sh
pnpm --filter @webnubs/widget-fill-blanks test            # build, browser tests, unit tests, distribution (3 engines)
NUB_ENGINES=chromium pnpm --filter @webnubs/widget-fill-blanks test   # while iterating
pnpm --filter @webnubs/widget-fill-blanks webnubs:install   # install into grout-host, verified on re-run
```

The configured A11Y-020 grade runs once per presentation. The demo configs in
`test/distribution.test.mjs` are grout-host's `fill-blanks-demo` and `word-bank-demo`.
