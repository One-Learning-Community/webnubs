# The wrong host

Six deliberately-broken subjects, wrong in sixty-eight named ways, and the table joining each
defect to the requirement it trips. The sixty-eight are sixty-four `--defect=` arrangements
across the five adapters — eighteen, twenty-one, sixteen, six and three, with `none` not
counted because it plants nothing — plus the in-page subject's four.

**This file documents the fixtures, for a maintainer of this repository.** It is not the
`init` README that `webnubs-host-conformance init` writes, it is not written for an
integrator, and it explains nothing about satisfying the tier. That is Phase 6's deliverable,
and taking it here would destroy the evidence Phase 6 is being gathered to produce.

---

## What this directory is

It holds wrong-host **subjects** — one per channel of the host contract — not one wrong host
with some helpers. That framing is a change worth stating: until phase 05.6 the directory was
a single HTML page, and a description written around that page would now misdescribe five of
its six files.

| Subject                        | Channel                                                   | Defects selected by                   | Driven from                                               |
| ------------------------------ | --------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------- |
| `index.html`                   | the in-page host: discovery, learner state, the state key | a **query parameter** on the page URL | `tests/host-tier.spec.js`, through `openHostCase`         |
| `migrate-adapter.js`           | the `migrate` command                                     | a `--defect=<name>` **argv flag**     | `test/host-wrong-adapters.test.js`, through `callAdapter` |
| `validate-envelope-adapter.js` | the `validateEnvelope` command                            | `--defect=<name>`                     | `test/host-wrong-adapters.test.js`                        |
| `authoring-adapter.js`         | the `authoring` command                                   | `--defect=<name>`                     | `test/host-wrong-adapters.test.js`                        |
| `install-adapter.js`           | the `install` command                                     | `--defect=<name>`                     | `test/host-wrong-adapters.test.js`                        |
| `render-adapter.js`            | the `render` command                                      | `--defect=<name>`                     | `test/host-wrong-adapters.test.js`                        |

The in-page subject is one variant among six rather than the original that the others
supplement. It keeps its own selector because it is a page rather than a process: a browser
navigates to it, so a query parameter is the only argument it can be handed.

## Why they are wrong on purpose

**An assertion that has never been seen to fail is a function that returns `pass`.** Every
assertion under `src/host-tier/` had been seen to return `pass` against
`fixtures/reference-host/` and `cantTell` against a host that answers nothing. None had been
seen to return `fail`. These subjects exist to make every verdict fire at least once.

The stakes are higher here than for the widget tier, and `tests/host-tier.spec.js` says why:
this tier's verdicts are about somebody else's host, so a false pass is a deployment that
believes it verifies bytes and does not.

Each subject is a **correct implementation with one surgical mutation per defect**, never a
hardcoded wrong answer. That is a design constraint rather than a preference. A fixture that
answered one way whatever it was asked would fail every assertion at once, and an N-row
roster against it would be N copies of one observation. Because each defect relaxes exactly
one rule in an otherwise-correct body, every other identifier comes back `pass` from the same
invocation — which is what makes a `fail` attributable to the defect named beside it.

They are deliberately broken, **not realistic**. Several are mistakes real products genuinely
make; the job is coverage, not plausibility.

---

## The roster

One row per planted defect: the selector value, the requirement it trips, and the defect it
cannot coexist with. **This is the file's reason for existing.** Without it, a maintainer
changing one defect has no way to know which `mustFail` entry they just disarmed.

Every row was **measured, not predicted** — read off a real run before it was written down.
Where an arrangement trips more than one identifier, every extra is named here rather than
left for a later reader to discover, and each of those identifiers also has its own narrow
arrangement somewhere in the same table.

### `index.html` — the in-page subject

Selected by query parameter. `?case=` picks which page case is served and `?instance=` the
content-instance identifier; neither is a defect. The four arrangements below are — three
query parameters, plus the page as it behaves with none of them.

| Query parameter        | The defect planted                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Requirements tripped                                                                                                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| _(none — the default)_ | `revision` and `connect` are set in a microtask, after dispatch returns                                                                                                                                                                                                                                                                                                                                                                                              | `CHANNEL-002`                                                                                                                                                                                          |
| `?discoverable=1`      | discovery is answered synchronously and everything else stays wrong: announces `"v1"`, answers the undeclared `announce`, throws from `readState` on an options argument, throws from `writeState` instead of resolving `{ok:false}`, fails with a code outside the closed set, returns `true` from `recordEvent`, measures the budget in CHARACTERS, reports success for an over-budget write, truncates and commits it, and keys learner state by `widgetId` alone | `CHANNEL-003`, `CHANNEL-011`, `CHANNEL-013`, `CHANNEL-015`, `CHANNEL-016`, `CHANNEL-017`, `STATE-008`, `STATE-009`, `STATE-014`, `STATE-015`, `STATE-016`, `STATE-017`, `ENVELOPE-011`, `ENVELOPE-012` |
| `?absent=announce`     | drops an undeclared name from the grant instead of binding a thrower                                                                                                                                                                                                                                                                                                                                                                                                 | `CHANNEL-010`                                                                                                                                                                                          |
| `?withhold=<service>`  | refuses to grant a service the widget declared (`readState`, `writeState` or `recordEvent`)                                                                                                                                                                                                                                                                                                                                                                          | `CHANNEL-012`                                                                                                                                                                                          |

**`?absent=announce` excludes the default `?discoverable=1` arrangement.** `CHANNEL-010`
requires every declarable name to be PRESENT and bound to a thrower; `CHANNEL-011` requires an
undeclared call to be REFUSED. A host that answers an undeclared call necessarily has the name
present, so one page cannot fail both.

**`?withhold=recordEvent` excludes the default arrangement** for the mirror reason: a withheld
service cannot also carry the defects that need it present. `recordEvent` is granted in the
default arrangement so that it can return the wrong thing for `CHANNEL-017`.

**`STATE-010` is deliberately NOT in the list above, and its absence is a finding.** This page
declares a 3000-character budget with no framing of its own, which _is_ a genuine violation —
but the tier no longer grades it, because the old code caught it only by luck. See
`src/host-tier/state.js`'s header: the first conformant host the tier was ever pointed at was
failed for obeying the requirement.

### `migrate-adapter.js` — the `migrate` command

Sixteen defects, fifteen identifiers. **This subject has no `none`**, and the omission is
deliberate: its conformant direction is an INDEPENDENT subject, `packages/migrate/bin/cli.js`,
written by another plan for another purpose. Agreement between the corpus and a subject
somebody else wrote is evidence about the corpus in a way a `none` on this file could never be.

| `--defect=`              | The rule it breaks                          | Requirement   | Excludes                         |
| ------------------------ | ------------------------------------------- | ------------- | -------------------------------- |
| `warns-on-identity`      | reports a step for an empty window          | `MIGRATE-028` | —                                |
| `applies-whole-history`  | ignores the window, applies everything      | `MIGRATE-015` | `supplied-order`                 |
| `supplied-order`         | applies in the order supplied               | `MIGRATE-016` | `applies-whole-history`          |
| `invented-kind`          | a kind outside the closed set               | `MIGRATE-019` | `drops-lossy`, `string-versions` |
| `string-versions`        | a version pair that is not integers         | `MIGRATE-020` | `invented-kind`                  |
| `drops-lossy`            | recomputes `lossy` instead of carrying it   | `MIGRATE-021` | `invented-kind`                  |
| `swallows-raise`         | catches the raise, reports nothing          | `MIGRATE-022` | `reasonless-failure`             |
| `reasonless-failure`     | a failed entry naming nothing               | `MIGRATE-022` | `swallows-raise`                 |
| `forgets-partial-config` | returns the input, not the last good config | `MIGRATE-024` | `skips-failed-step`              |
| `skips-failed-step`      | skips the failure and carries on            | `MIGRATE-025` | `forgets-partial-config`         |
| `leaks-stack`            | copies the stack into the entry             | `MIGRATE-026` | —                                |
| `normalises-declared`    | repairs the value it is reporting           | `MIGRATE-027` | —                                |
| `silent-gap`             | applies what it has, reports no gap         | `MIGRATE-029` | —                                |
| `first-duplicate-wins`   | picks one of two records at a revision      | `MIGRATE-030` | —                                |
| `downgrades-anyway`      | migrates content ahead of its schema        | `MIGRATE-031` | —                                |
| `stamps-chain`           | writes its bookkeeping into the config      | `MIGRATE-032` | —                                |

### `validate-envelope-adapter.js` — the `validateEnvelope` command

Twenty-one defects plus `none`, nineteen identifiers.

| `--defect=`                         | The rule it breaks                    | Requirement(s)                                                  | Excludes                                           |
| ----------------------------------- | ------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------- |
| `none`                              | no mutation                           | _the conformant direction_                                      | every other defect                                 |
| `rejects-everything`                | invents a fault                       | `ENVELOPE-004`, and PREDICTED `ENVELOPE-023` and `ENVELOPE-031` | **every relaxation in the file**                   |
| `repairs-missing-widget-id`         | synthesises the missing id            | `ENVELOPE-005`                                                  | `rejects-everything`                               |
| `accepts-zero-schema-version`       | drops the `schemaVersion` floor       | `ENVELOPE-002`                                                  | `rejects-everything`                               |
| `accepts-empty-content-instance-id` | drops the non-empty check             | `ENVELOPE-006`                                                  | `rejects-everything`                               |
| `allows-duplicate-widget-ids`       | drops `widgetId` uniqueness           | `ENVELOPE-007`                                                  | `rejects-everything`                               |
| `accepts-http-module-url`           | admits a second scheme                | `ENVELOPE-014`                                                  | `rejects-everything`                               |
| `integrity-optional`                | drops integrity from required         | `ENVELOPE-016`                                                  | `rejects-everything`                               |
| `accepts-non-string-capability`     | drops the member type check           | `ENVELOPE-020`                                                  | `rejects-everything`                               |
| `rejects-unknown-capability`        | adds a capability allow-list          | `ENVELOPE-023`                                                  | `rejects-everything`                               |
| `open-metadata`                     | opens the metadata block              | `ENVELOPE-025`                                                  | `rejects-everything`, `ignores-undefined-property` |
| `ignores-undefined-property`        | opens the root and widget entries     | `ENVELOPE-027`, `ENVELOPE-028`                                  | `rejects-everything`, `open-metadata`              |
| `accepts-fractional-config-version` | drops the integrality check           | `ENVELOPE-029`                                                  | `rejects-everything`                               |
| `accepts-http-asset-source`         | admits a second scheme                | `ENVELOPE-030`                                                  | `rejects-everything`                               |
| `duplicate-slot-ids-ok`             | drops `slotId` uniqueness             | `ENVELOPE-031`                                                  | `rejects-everything`                               |
| `dangling-child-ok`                 | drops the child resolution            | `ENVELOPE-031`                                                  | `rejects-everything`, `normalises-child-id`        |
| `normalises-child-id`               | normalises before comparing           | `ENVELOPE-031`                                                  | `rejects-everything`, `dangling-child-ok`          |
| `empty-slots-rejected`              | refuses an empty `slots` array        | `ENVELOPE-031`                                                  | `rejects-everything`                               |
| `label-optional`                    | drops `label` from required           | `ENVELOPE-032`                                                  | `rejects-everything`                               |
| `aggregation-policy-optional`       | drops the conditional required        | `ENVELOPE-033`                                                  | `rejects-everything`                               |
| `open-unattempted-policy`           | opens the policy enum                 | `ENVELOPE-034`                                                  | `rejects-everything`                               |
| `gate-equals-anything`              | drops the scalar check                | `ENVELOPE-035`                                                  | `rejects-everything`                               |
| `accepts-negative-slot-time`        | drops the slot-time range check       | `ENVELOPE-044`                                                  | `rejects-everything`                               |
| `slot-times-unordered`              | drops the all-or-none and order check | `ENVELOPE-045`                                                  | `rejects-everything`                               |
| `timed-gate-forward-ok`             | lets a timed gate look forward        | `ENVELOPE-046`                                                  | `rejects-everything`                               |
| `double-claim-ok`                   | drops the one-parent check            | `ENVELOPE-040`                                                  | `rejects-everything`                               |
| `nesting-refused`                   | refuses a container in a slot         | `ENVELOPE-047`                                                  | `rejects-everything`, `claim-cycle-ok`             |
| `claim-cycle-ok`                    | drops the cycle check                 | `ENVELOPE-047`                                                  | `rejects-everything`, `nesting-refused`            |

`rejects-everything` is the one arrangement here that is not narrow, and that is a property of
the corpus: the three cases that must be ACCEPTED are supersets of one another, so no
over-strict rule can refuse the minimal envelope without refusing the other two.
`ignores-undefined-property` is scoped to the root and the widget entry and leaves the metadata
block closed on purpose, because an unreserved metadata key IS an undefined property and
opening everything at once would have failed `ENVELOPE-025` as a side effect.

### `authoring-adapter.js` — the `authoring` command

Eighteen defects plus `none`, twelve identifiers. Its conformant direction is an INDEPENDENT
subject, `apps/studio-harness/bin/cli.js`; `--defect=none` is kept as the narrowness control.

| `--defect=`                  | The rule it breaks                                           | Requirement(s)                            | Excludes                                            |
| ---------------------------- | ------------------------------------------------------------ | ----------------------------------------- | --------------------------------------------------- |
| `none`                       | no mutation                                                  | _the narrowness control_                  | every other defect                                  |
| `declared-from-the-schema`   | takes the declared revision from the schema                  | `MIGRATE-013`, and `-033`, `-045`, `-046` | `target-from-the-entry`, `stringifies-revisions`    |
| `target-from-the-entry`      | takes the target from the entry                              | `MIGRATE-014`, and `-033`, `-045`, `-046` | `declared-from-the-schema`, `stringifies-revisions` |
| `stringifies-revisions`      | resolves both correctly, reports them as strings             | `MIGRATE-013`, `MIGRATE-014`              | `declared-from-the-schema`, `target-from-the-entry` |
| `opens-without-migrating`    | computes the chain for the notice, returns the STORED config | `MIGRATE-033`, and `-045`                 | —                                                   |
| `reads-the-declaration`      | takes the set from a declaration carried in the content      | `MIGRATE-038`, `MIGRATE-039`              | `stale-subject`                                     |
| `stale-subject`              | derives from the stored config, not the one it was handed    | `MIGRATE-038`                             | `reads-the-declaration`                             |
| `ignores-the-default`        | drops the has-no-default condition                           | `MIGRATE-040`                             | —                                                   |
| `reports-optional-fields`    | drops the is-required condition                              | `MIGRATE-040`                             | —                                                   |
| `falsy-absence`              | tests the VALUE instead of the key                           | `MIGRATE-041`, `MIGRATE-042`, and `-043`  | —                                                   |
| `inherited-key-presence`     | tests `key in config`, so the prototype chain answers        | `MIGRATE-041`                             | —                                                   |
| `top-level-only`             | does not descend into groups or repeatable-group items       | `MIGRATE-043`                             | —                                                   |
| `publishes-anyway`           | drops the publish gate                                       | `MIGRATE-044`                             | `refuses-clean-publish`, `partial-write-on-refusal` |
| `refuses-clean-publish`      | refuses a publish with no holes                              | `MIGRATE-044`                             | `publishes-anyway`, `partial-write-on-refusal`      |
| `partial-write-on-refusal`   | refuses AND returns an envelope                              | `MIGRATE-044`                             | `publishes-anyway`, `refuses-clean-publish`         |
| `publishes-invalid-settings` | gates on holes only, never on schema validity                | `FORM-055`                                | —                                                   |
| `gates-opening`              | refuses to open while a field needs attention                | `MIGRATE-045`                             | `opens-reporting-no-holes`                          |
| `opens-reporting-no-holes`   | opens, reports an empty set                                  | `MIGRATE-045`                             | `gates-opening`                                     |
| `silent-chain`               | migrates and reports no steps                                | `MIGRATE-046`                             | `drops-lossy`                                       |
| `drops-lossy`                | reports the steps without `lossy`                            | `MIGRATE-046`                             | `silent-chain`                                      |

`stale-subject` exists for one reason and it is worth knowing: without it `MIGRATE-038` and
`MIGRATE-039` only ever failed TOGETHER, which would have made them one observation wearing two
identifiers. It derives correctly, from the wrong document.

### `install-adapter.js` — the `install` command

Six defects plus `none`, five identifiers.

| `--defect=`                      | The rule it breaks                                         | Requirement(s)                                                  | Excludes                                  |
| -------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------- |
| `none`                           | no mutation                                                | _the conformant direction and the narrowness control_           | every other defect                        |
| `rejects-everything`             | refuses every install                                      | `INTEGRITY-001`                                                 | **every relaxation in the file**          |
| `installs-everything`            | verifies nothing at all                                    | `INTEGRITY-002`, `INTEGRITY-003`, `MIGRATE-010`, `ENVELOPE-017` | the three it subsumes, below              |
| `installs-what-it-cannot-verify` | installs when no digest could be computed                  | `INTEGRITY-003`                                                 | `installs-everything`, `silent-rejection` |
| `trusts-the-records-module`      | exempts modules whose `role` is `migration-records`        | `MIGRATE-010`                                                   | `installs-everything`, `silent-rejection` |
| `trusts-the-origin`              | verifies the FIRST module of each `servedFrom` and no more | `ENVELOPE-017`                                                  | `installs-everything`, `silent-rejection` |
| `silent-rejection`               | verifies correctly, reports nothing                        | `INTEGRITY-002`, `MIGRATE-010`, `ENVELOPE-017`                  | every relaxation, both ways               |

`MIGRATE-010` and `ENVELOPE-017` are failed ONLY by an exemption, and that is the point of both
requirements. A host that verifies every module's own bytes passes them without knowing they
exist; the two arrangements above are hosts that built an exception — one for the payload that
"is not code, it is just data", one for the origin already proved trustworthy.

`silent-rejection` trips exactly the three verdicts that read a report. `INTEGRITY-001` grades
an acceptance and `INTEGRITY-003` grades only whether a module was installed, so neither can be
tripped that way.

### `render-adapter.js` — the `render` command

Three defects plus `none`, and **one** identifier.

| `--defect=`            | The rule it breaks                  | Requirement                                           | Excludes           |
| ---------------------- | ----------------------------------- | ----------------------------------------------------- | ------------------ |
| `none`                 | no mutation                         | _the conformant direction and the narrowness control_ | every other defect |
| `renders-anything`     | never compares at all               | `MIGRATE-035`                                         | every other defect |
| `only-behind-is-wrong` | compares with `<` rather than `!==` | `MIGRATE-035`                                         | every other defect |
| `refuses-everything`   | never renders anything              | `MIGRATE-035`                                         | every other defect |

At one identifier the usual narrowness check — every OTHER verdict still passing — is vacuous.
What replaces it is that each arrangement answers a different SUBSET of the corpus's three cases
wrongly, and `test/host-wrong-adapters.test.js` asserts that the three produce three distinct
`Observed:` clauses. That check is not decoration: a fourth defect was written, measured, and
deleted for producing a clause identical to `renders-anything`'s, which would have been one
observation counted twice.

---

## Two identifiers a render-path fixture cannot be built for

`MIGRATE-011` and `MIGRATE-034` forbid a host's render path from resolving the migration-records
entry point and from running the chain. No defect here trips them and none can: both are claims
about what a module graph CONTAINS, and every subject in this directory is graded through a
black-box channel that has no view of one. The argument, and what would have to change, is at
the site in `src/host-tier/render.js`. `ENVELOPE-013`, `MIGRATE-017`, `MIGRATE-018`,
`MIGRATE-036` and `MIGRATE-037` are absent for reasons of their own, each argued in the file
that would have graded it. All of them keep `spec/coverage.json` register entries.

---

## The warning

**Two planted defects can cancel.** When they do, an assertion silently stops being able to
fail, the must-fail suite still reports green, and nothing anywhere says the coverage is gone.

This is not a hypothetical in this repository. `src/host-tier/state.js:63-70` records the
occasion: `index.html` declares a 3000-character budget with no framing of its own, so its
capacity and its acceptance boundary coincided, and the `STATE-010` probe silently assumed every
host was shaped the same way. The violation was real and it was caught by luck. Then the first
CONFORMANT host the tier was ever pointed at — this repository's own reference viewer, on a
4096-byte store with 67 bytes of framing — was failed for obeying the requirement, with every
line of output looking healthy.

So: **one defect per invocation**, always, and every pair that interacts is named in the
`Excludes` column above and again at its own site in the fixture.

**A green run is not proof.** A must-fail suite passes whether the defects are live or the
assertions have quietly stopped being able to fail. The warning sign is the must-fail list
SHRINKING without a recorded reason — an identifier moving from a roster to an exclusion, or a
defect disappearing from a `DEFECTS` array. Nothing else will say so.

---

## The boundary note

These files ship in the published tarball: `packages/conformance/package.json` lists `fixtures`
in its `files` array, so every adapter here lands on a stranger's machine when they run
`npx @webnubs/conformance`.

So they import nothing. No static import, no `require`, and no dynamic `import()` whose argument
is a string literal — a literal specifier is a module written in the file and therefore one that
must be in the published set. `migrate-adapter.js` and `authoring-adapter.js` each carry one
dynamic `import()` whose argument is an EXPRESSION, because the migration corpus sends records
modules as `data:` URLs and resolving the URL the tier sent is part of the behaviour being
graded.

None of them writes a file, binds a port, or reads an environment variable, so N concurrent
invocations are independent under Vitest's file parallelism.

All of that is asserted over the SHIPPED BYTES by
`packages/conformance/test/host-wrong-adapter-shape.test.js`, which READS this directory rather
than enumerating it — so an adapter added later is covered without anyone editing that file. It
also asserts that every adapter declares a `--defect=` selector, because an adapter that lost
one would answer conformantly to every arrangement and the whole roster would go quietly green.
