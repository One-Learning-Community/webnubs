# __NUB_NAME__ — __NUB_TITLE__

A widget generated from `@webnubs/nub-kit`. The kit's conventions, and what its checks
enforce, are in the kit's README (`@webnubs/nub-kit`, `packages/nub-kit/README.md` in the
WebNubs repository).

**This README starts as the kit's.** The nub still carries the kit's skeleton interaction: the
learner reads a statement and picks Agree or Disagree. Replace the sections marked _to write_
when the nub's own behaviour replaces the skeleton's.

## Config

`form-schema.json` is the authoring contract (JSON Schema 2020-12, `configVersion` 1). Every
field's label and description are keys in `authoring/en.json`.

| Field       | Type                   | Required | Notes                                                                      |
| ----------- | ---------------------- | -------- | -------------------------------------------------------------------------- |
| `statement` | string, `minLength: 1` | yes      | Inline Markdown (emphasis, code, https links). The kit's placeholder field |

_To write:_ the nub's own fields. Every required string carries `minLength: 1` (F-49), and every
`x-grout` label and description key resolves in `authoring/en.json`. The distribution checks fail,
naming the pointer, if either is missing.

## Behaviour

_To write._ The skeleton renders the statement and two buttons, Agree and Disagree. Picking one
marks it pressed and says which was chosen; picking the other changes the answer. With no config
it shows a notice and no control (LIFECYCLE-010); with a config that fails its schema it shows
an error notice and no control.

## Telemetry

The skeleton emits, on a learner action only:

- `attempt.started` with `{}`, on the first pick;
- `item.responded` with `{itemId: 'statement', itemKind: 'choice', response: 'agree' | 'disagree', judgement: 'unjudged'}`,
  on each pick that changes the answer.

It emits no `result.scored`. _To write:_ the nub's own verbs and payload shapes.

## State

A record is `{stateVersion: 1, payload: …}`, exactly those two keys. The skeleton's payload is
`{choice: 'agree' | 'disagree'}`. Any other record is discarded, reported through the
`webnubs-state-discarded` event (F-10), and the nub starts clean. Every read and write has a
widget-owned deadline of `stateDeadlineMs` (5 000 ms by default, CHANNEL-014), and nothing waits
on a write.

The envelope, the bounded calls and the discard report belong to the widget base; the nub keeps
only its payload, in `src/state.js` (`encode` and `decode`). A nub imports its framework,
`@webnubs/markdown` and the `@webnubs/widget-base` exports, and nothing else host-provided (see
the kit's README).

_To write:_ the nub's own payload, and the combinations `decode` refuses. Changing the payload's
shape is a new `version`.

## Keyboard

_To write._ The skeleton's two controls are native buttons, in the page's tab order.

## Commands

Run from the repository root.

```sh
pnpm --filter __NUB_NAME__ test            # build, browser tests, distribution checks and conformance
NUB_ENGINES=chromium pnpm --filter __NUB_NAME__ test   # the same, one engine: the fast loop
pnpm --filter __NUB_NAME__ grout:install   # build, then install into grout-host and verify the reinstall
```

`grout:install` needs `php` and the grout-host checkout at `apps/php-host`. The verified reinstall
proves the bytes are unchanged since the host recorded them; it does not prove where they came
from (F-03).
