# webnubs-true-false — True or false

A widget built from the nub kit: the learner reads one authored statement and judges it True or False. It is the
first nub built from `@webnubs/nub-kit`, and the tracer for the kit. The kit's conventions, and
what its checks enforce, are in [`packages/nub-kit/README.md`](../../packages/nub-kit/README.md).

## Why this is not a configured MCQ

A two-option single-answer MCQ looks like true/false. Configured that way, it falls short:

- it has no boolean answer key: the author marks one of two options correct;
- it has no localised True and False: the author types them as option labels, per content
  instance and per language;
- it has no feedback per choice;
- it emits one `item.responded` per option rather than one judgement of the statement;
- it carries F-18 (the MCQ's state calls have no deadline) and F-49 (the MCQ accepts an empty
  stem).

So webnubs-true-false is a statement-judgement nub: a statement, a true/false answer key, and a
True/False radiogroup whose labels are the nub's own chrome.

## Config

`form-schema.json`, `configVersion` 1, `additionalProperties: false`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `statement` | string, `minLength: 1` | yes | Inline Markdown (emphasis, code, https links). A claim, not a question |
| `answer` | `"true"` or `"false"`, no default | yes | Whether the statement is true. It is a choice and not a boolean, with no default on purpose: a default would publish a guess as the answer key, and a boolean with no default cannot be drawn honestly (FORM-060). Revision 1 stored a boolean; the version 2 migration converts it |
| `trueFeedback` | string | no | Inline Markdown, shown after a checked answer of True, right or wrong |
| `falseFeedback` | string | no | Inline Markdown, shown after a checked answer of False, right or wrong |
| `maxAttempts` | integer, `minimum: 1` | no | Absent means unlimited. The best result is kept |

In grout-host's `/author`, a newly added webnubs-true-false needs attention on `statement` and
`answer` (MIGRATE-044), and it publishes once both are set. An empty statement is refused.

## Behaviour

- With no config, a notice and no control (LIFECYCLE-010). With a config that fails the schema,
  an error notice and no control.
- The statement renders through the host-provided `@webnubs/markdown`, never as raw HTML.
- Choosing an option records nothing. **Check answer** judges it:
  - "Correct.", or "Not quite. The statement is true." / "Not quite. The statement is false.";
  - the chosen option's feedback, if the author wrote one;
  - **Try again**, while attempts remain, which starts a new attempt.
- Check with nothing chosen shows and announces "Choose True or False before you check your
  answer." and records nothing.
- Focus moves to the feedback after Check, and back to the options after Try again. Both
  moves follow the learner's own action.
- The attempt counter reads "Attempt {n} of {max}" when `maxAttempts` is set.
- The verdict is announced through the host's `announce` service, once per Check. The nub has no
  live region of its own (A11Y-005).
- `contentLanguage`, `reducedMotion` and `contrast` are host-pushed properties. No media feature
  is queried (A11Y-012).

## Telemetry

On learner actions only, never on connection or restore:

- `attempt.started` with `{}`, once per attempt, on the first choice or Check;
- `item.responded` with `{itemId: 'statement', itemKind: 'choice', response: true | false,
  judgement: 'correct' | 'incorrect'}`, once per Check;
- `result.scored` with `{score: 0 | 1, complete: true}`, once per Check. The score is the best
  so far.

No free text and nothing about the learner (TELEMETRY-022).

## State

`{stateVersion: 1, payload: {attempt, response, checked, best}}`, exactly those keys:

- `attempt`: a safe integer, at least 1;
- `response`: `true`, `false` or `null`;
- `checked`: a boolean;
- `best`: `0`, `1` or `null`.

A checked record must carry a response and a best. Anything else is discarded as
`unknown-version` or `uninterpretable`, reported through the `webnubs-state-discarded` event
(F-10), and the nub starts clean. Every read and write has a widget-owned deadline of
`stateDeadlineMs` (5 000 ms, CHANNEL-014). The nub is interactive before the read settles, and a
record that arrives after the learner has acted is decoded and checked but not applied.

## Keyboard

The options are a `role="radiogroup"` with single-answer radio semantics (A11Y-013 to A11Y-017),
using the MCQ's own keyboard module, `@webnubs/widget-base/keys-single`:

- one tab stop, on the chosen option or on True;
- the arrow keys move between options and wrap; Home and End go to the first and last;
- moving does not choose: Space chooses the focused option.

## Commands

From the repository root:

```sh
pnpm --filter @webnubs/widget-true-false test            # build, 54 browser tests, distribution checks, conformance
NUB_ENGINES=chromium pnpm --filter @webnubs/widget-true-false test   # one engine
pnpm --filter @webnubs/widget-true-false webnubs:install   # install into grout-host, then verify the reinstall
```

grout-host seeds it as `true-false-demo`: `php artisan db:seed --class=TrueFalseDemoSeeder`,
from `apps/php-host`. The seeded config is `demoConfig` in `test/distribution.test.mjs`.

## Grades

Measured on 2026-09-28 (plan 03 of quick task 260928-r3a), hostile seed 260928:

| Engine | Widget tier, plain | Widget tier, hostile/isolated | Configured A11Y-020 |
|---|---|---|---|
| Chromium | pass 13, fail 0, cantTell 31 | pass 15, fail 0, cantTell 29 | pass, passedNodes 79 |
| Firefox | pass 13, fail 0, cantTell 31 | pass 15, fail 0, cantTell 29 | pass, passedNodes 79 |
| WebKit | pass 13, fail 0, cantTell 31 | pass 15, fail 0, cantTell 29 | pass, passedNodes 79 |

The widget tier's `cantTell` count is high because the CLI mounts the nub with no config, so it
grades a notice (F-14). The configured grade mounts `demoConfig` and sees the radiogroup, the
options and the Check control. The kit's skeleton graded 35 passed nodes there; this nub grades
79.
