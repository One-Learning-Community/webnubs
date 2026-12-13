# webnubs-matching — Match the items

A widget generated from `@webnubs/nub-kit`, that replaces H5P's "Drag and Drop" used as
matching. The learner matches each item in one list (the prompts) to one in another (the
answers). The kit's conventions, and what its checks enforce, are in
[`packages/nub-kit/README.md`](../../packages/nub-kit/README.md).

## Config

`form-schema.json` is the authoring contract (JSON Schema 2020-12, `configVersion` 1).

| Field | Type | Required | Notes |
|---|---|---|---|
| `pairs` | array of `{prompt, answer}`, at least 2 | yes | Each item and its one correct answer |
| `pairs[].prompt` | string, `minLength: 1` | yes | Inline Markdown (emphasis, code, https links) |
| `pairs[].answer` | string, `minLength: 1` | yes | Plain text: it is shown inside a native `<option>`, which cannot hold markup |
| `instructions` | string | no | Inline Markdown above the answers. It names the activity group; without it the group is named "Match each item" |
| `distractors` | array of `{text}`, `text` with `minLength: 1` | no | Wrong answers added to the bank, so the last match is not simply the leftover |
| `maxAttempts` | integer ≥ 1 | no | If absent, attempts are unlimited |
| `showAnswers` | boolean | no | Default `false`. When no attempts remain, shows the right answer beside each wrong row |

Every repeat's items are objects, not strings, because the studio's repeat field can only edit
item objects (F-75). Every rule is in the schema, so a config the nub cannot use fails schema
validation, and the nub shows its "could not be loaded" notice (LIFECYCLE-010).

**Matching is one-to-one.** Each answer is right for exactly one prompt. Two pairs may share an
answer text ("Paris" twice): the bank then holds it twice, and either copy is right for either
prompt.

**Images are not supported yet.** The long-term route is the studio's asset picker through its
`pickAsset` seam, with a host that writes `metadata.assets` attribution entries (FORM-024/025);
grout-host has no asset handling today.

## Behaviour

- **The bank** lists every pair's answer plus the distractors. They are shuffled with a seed
  taken from the answers and distractors (`seededShuffle` from `@webnubs/widget-base/slots`),
  so the order is the same on every load and in every engine. Prompts are not part of the seed,
  so editing a prompt's prose neither reshuffles the bank nor discards a learner's work. A
  placed answer is dashed and reads "(used)", so its state is never shown by colour alone.
- **Each prompt** is a row of an ordered list. The row holds the prompt, then its slot: a
  native `<select>` styled as a slot. It is named "Match for item *n* of *m*" and described by
  its prompt. Its options are "Choose an answer", then every answer in bank order.
- **Choosing an answer already used in another row moves it:** the other row empties.
  `announce` says "Paris placed in item 2." or "Paris moved from item 1 to item 3."
- **Check** judges every pair. An empty slot counts as wrong. Then:
  - each row gets a mark, ✓ "Correct" or ✗ "Incorrect". The icon is CSS content with empty
    alternative text;
  - the summary "*k* of *m* correct" is focused and sent through `announce`;
  - the selects are disabled.

  There is no `aria-live` of the nub's own (A11Y-005).
- **Try again** keeps the right rows, clears the wrong ones and focuses the first cleared
  slot. It is offered while attempts remain and not every row is right.
- **`showAnswers`** adds "Answer: Paris" to each wrong row once no attempts are left.

### Drag and drop

A second interface over the same selects, from `@webnubs/widget-base/drag`. It works with
mouse, touch and pen. A learner can drag:
- a bank answer onto a slot;
- a placed answer to another slot, by its grip (⠿);
- a placed answer back to the bank, which empties its slot.

**A drop sets the select's value and fires its change,** so content, stored state and telemetry
are exactly what the keyboard produces. A drag starts after 4 px, so a click does nothing, and
Escape cancels it.

**Drags from a slot start on its grip, never on the select,** because a pointerdown on a select
opens its native picker.

"Dragging Paris.", "Paris returned." and "Paris removed from item 2." go through `announce`.
Under the pushed `reducedMotion`, a cancelled drag does not animate its return.

## Keyboard

Every slot is a native select, so its own keys choose, and Tab moves between slots, Check and
Try again. This is the complete path for the keyboard and for assistive technology. The grip is
hidden and not focusable, and bank answers are not controls.

## Telemetry

- `attempt.started` with `{}`, on the first choice of an attempt.
- On Check, one `item.responded` per pair:
  `{itemId: 'pair-<n>', itemKind: 'matching', response: <the chosen answer, or ''>, judgement}`.
- Then `result.scored` with `{score, complete}`, where `score` is the best share right so far
  and `complete` means all right or no attempts left. Every response is an author's string.

## State

A record is `{stateVersion: 1, payload: {responses, attempts, checked, best, key}}`.
`responses` holds one bank-entry index, or `null`, per pair. `key` names the pairs' answers and
the bank's order.

A record is discarded and reported through the `webnubs-state-discarded` event (F-10) when:
- its key, response count or index range doesn't match the content now configured;
- its shape is wrong.

The nub then starts clean. The payload rules are `@webnubs/widget-base/attempts'`, and the
envelope, the bounded calls (widget-owned deadline, CHANNEL-014) and the discard report are
`@webnubs/widget-base/state`'s.

## Commands

Run from the repository root.

```sh
pnpm --filter @webnubs/widget-matching test            # build, browser tests, unit tests, distribution checks and conformance
NUB_ENGINES=chromium pnpm --filter @webnubs/widget-matching test   # the same, one engine: the fast loop
pnpm --filter @webnubs/widget-matching webnubs:install   # build, then install into grout-host and verify the reinstall
```

`webnubs:install` needs `php` and the grout-host checkout at `apps/php-host`. The verified reinstall
proves the bytes are unchanged since the host recorded them; it does not prove where they came
from (F-03).
