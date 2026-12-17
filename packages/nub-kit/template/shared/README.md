# __NUB_NAME__ — __NUB_TITLE__

A widget generated from `@webnubs/nub-kit`. The kit's conventions, and what its checks
enforce, are in the kit's README (`@webnubs/nub-kit`, `packages/nub-kit/README.md` in the
WebNubs repository).

**This README starts as the kit's.** The nub still carries the kit's skeleton interaction: the
learner reads a statement and picks Agree or Disagree. Everything that describes that interaction
is marked `TEMPLATE:`, here, in both `custom-elements.json` files' descriptions and in
`test/browser/behaviour.test.js`. Search for it when the nub's own behaviour replaces the
skeleton's, and rewrite or delete each one.

## Config

`form-schema.json` is the authoring contract (JSON Schema 2020-12, `configVersion` 1). Every
field's label and description are keys in `authoring/en.json`, and so is the widget's own name:
the root's `x-grout.name` points at `__NUB_NAME__.name`, which a host shows wherever it lists the
widget (FORM-042).

| Field       | Type                   | Required | Notes                                                                      |
| ----------- | ---------------------- | -------- | -------------------------------------------------------------------------- |
| `statement` | string, `minLength: 1` | yes      | TEMPLATE: inline Markdown (emphasis, code, https links). The kit's placeholder |

TEMPLATE: the nub's own fields. Every required string carries `minLength: 1` (F-49), and every
`x-grout` label and description key, and the root's name, resolves in `authoring/en.json`. The distribution checks fail,
naming the pointer, if either is missing.

## Behaviour

TEMPLATE: the skeleton renders the statement and two buttons, Agree and Disagree. Picking one
marks it pressed and says which was chosen; picking the other changes the answer. With no config
it shows a notice and no control (LIFECYCLE-010); with a config that fails its schema it shows
an error notice and no control.

## Telemetry

TEMPLATE: the skeleton emits, on a learner action only:

- `attempt.started` with `{}`, on the first pick;
- `item.responded` with `{itemId: 'statement', itemKind: 'choice', response: 'agree' | 'disagree', judgement: 'unjudged'}`,
  on each pick that changes the answer.

It emits no `result.scored`. Replace this list with the nub's own verbs and payload shapes.

## State

A record is `{stateVersion: 1, payload: …}`, exactly those two keys. TEMPLATE: the skeleton's
payload is `{choice: 'agree' | 'disagree'}`. Any other record is discarded, reported through the
`webnubs-state-discarded` event (F-10), and the nub starts clean. Every read and write has a
widget-owned deadline of `stateDeadlineMs` (5 000 ms by default, CHANNEL-014), and nothing waits
on a write.

The envelope, the bounded calls and the discard report belong to the widget base; the nub keeps
only its payload, in `src/state.js` (`encode` and `decode`, and `initial`, the state a Rozie
nub starts from). A nub imports its framework,
`@webnubs/markdown` and the `@webnubs/widget-base` exports, and nothing else host-provided (see
the kit's README).

TEMPLATE: the nub's own payload, and the combinations `decode` refuses. Changing the payload's
shape is a new `version`.

## Keyboard

TEMPLATE: the skeleton's two controls are native buttons, in the page's tab order.

## Commands

Run from the repository root.

```sh
pnpm --filter __NUB_NAME__ test            # build, browser tests, distribution checks and conformance
NUB_ENGINES=chromium pnpm --filter __NUB_NAME__ test   # the same, one engine: the fast loop
pnpm --filter __NUB_NAME__ webnubs:install   # build, then install into grout-host and verify the reinstall
```

`webnubs:install` needs `php` and the grout-host checkout at `apps/php-host`. The verified reinstall
proves the bytes are unchanged since the host recorded them; it does not prove where they came
from (F-03).
