# __NUB_NAME__ — __NUB_TITLE__

A widget generated from `@webnubs/nub-kit`. The kit's conventions, and what its checks
enforce, are in the kit's README (`@webnubs/nub-kit`, `packages/nub-kit/README.md` in the
WebNubs repository).

**This README starts as the kit's.** The nub still carries the kit's skeleton interaction: the
learner reads a prompt and presses "Mark as done". Replace the sections marked *to write* when
the nub's own behaviour replaces the skeleton's.

## Config

`form-schema.json` is the authoring contract (JSON Schema 2020-12, `configVersion` 1). Every
field's label and description are keys in `i18n/en.json`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `prompt` | string, `minLength: 1` | yes | Inline Markdown (emphasis, code, https links). The kit's placeholder field |

*To write:* the nub's own fields. Every required string carries `minLength: 1` (F-49), and every
`x-grout` label and description key resolves in `i18n/en.json`. The distribution checks fail,
naming the pointer, if either is missing.

## Behaviour

*To write.* The skeleton renders the prompt and a "Mark as done" button. With no config it shows
a notice and no control (LIFECYCLE-010); with a config that fails its schema it shows an error
notice and no control.

## Telemetry

The skeleton emits, on a learner action only:

- `attempt.started` with `{}`;
- `item.responded` with `{itemId: 'prompt', itemKind: 'other', response: true, judgement: 'unjudged'}`.

It emits no `result.scored`. *To write:* the nub's own verbs and payload shapes.

## State

A record is `{stateVersion: 1, payload: …}`, exactly those two keys. The skeleton's payload is
`{done: true}`. Any other record is discarded, reported through the `webnubs-state-discarded`
event (F-10), and the nub starts clean. Every read and write has a widget-owned deadline of
`stateDeadlineMs` (5 000 ms by default, CHANNEL-014), and nothing waits on a write.

The envelope, the bounded calls and the discard report are imported from
`@webnubs/widget-base/state`, and catalog text and direction from `@webnubs/widget-base/text`; the
nub keeps only its payload decoder, `decodePayload`. A nub imports `lit`, `@webnubs/markdown` and
the `@webnubs/widget-base` exports, and nothing else host-provided (see
the kit's README).

*To write:* the nub's own payload, and the combinations `decodePayload` refuses.

## Keyboard

*To write.* The skeleton's one control is a native button.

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
