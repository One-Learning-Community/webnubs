# grout-host: host conformance tier results

The first grade of a host outside the reference implementation. grout-host (`apps/php-host`,
served by Herd at `https://grout-host.test`) was graded by the conformance suite's host tier
(`packages/conformance/bin/host-cli.js`) in Chromium, Firefox and WebKit on 2026-09-28, from the
committed descriptor `conformance/grout-host.json`.

A cantTell ("not determined") is not a pass. It means the tier could not observe the behaviour.

## How to reproduce

Every command in the descriptor is relative to the **repository root**. The tier spawns adapter
commands in its own working directory and does not resolve them against the descriptor's path,
so the run must be made from there.

```sh
# From apps/php-host, once: the probe, installed as any widget is, then verified from the manifest.
php artisan migrate
php artisan grout:install conformance --trust-on-first-install --module=grout-host-probe.js
php artisan grout:install conformance --manifest=conformance/manifest.json   # prints "verified"

# From apps/php-host, before every run: the four probe instances, and a reset of their learner rows.
php artisan db:seed --class=ConformanceContentSeeder

# From the repository root:
node packages/conformance/bin/host-cli.js run apps/php-host/conformance/grout-host.json \
  --engine chromium --engine firefox --engine webkit --json <out.json>
```

Conformance content and the `grout:conformance:*` commands exist only where
`grout.conformance.enabled` is strictly `true` (by default, `APP_ENV=local`).

Environment of the final run: the tree committed as the STATE-018 fix (`fix(quick-260928-e7v):
surface browser-refused state writes to the operator (STATE-018)`), PHP 8.4.23 (Herd), node
v24.19.0, Playwright 1.62.1 (Chromium 151.0.7922.34, Firefox 153.0, WebKit 26.5).

## Headlines

Two different measurements, and they are not the same thing:

- **The suite's coverage of host requirements** (how much of the specification this tier can
  grade at all, measured by `node packages/spec-tools/src/cli.js coverage "spec/protocol/*.md"
  --register spec/coverage.json`): `host=77a+138r/215`. This is a property of the suite, not of
  grout-host.
- **grout-host's grade** (what the tier observed of this host, out of its 72 results per engine):

| Run | Engines | pass | fail | cantTell |
| --- | --- | --- | --- | --- |
| Run 1 (before triage) | chromium, firefox, webkit | 38 each | 12 each | 22 each |
| After fix 1 | chromium, firefox, webkit | 30 each | 1 each | 41 each |
| Final (after fix 2) | chromium, firefox, webkit | **31 each** | **0 each** | **41 each** |

`grout-host = 31p + 0f + 41c / 72` in every engine. The three engines agree requirement by
requirement. STATE-018's pass in Firefox and WebKit was corroborated by a single-engine run of
each after the reset seeder, so no earlier engine's incident satisfied it.

**Why the pass count went down after run 1.** Run 1 passed eight identifiers (MIGRATE-013, -014, -019,
-020, -026, -027, -028, -031) off a server-side runner that answered for a migrations entry the
author page itself refuses to open. Those passes were unearned. The fix (below) makes the server
refuse what the page refuses, so all twenty identifiers that depend on the corpus's records
modules are now cantTell, blocked by F-52. A DIAGNOSTIC run, outside the headline, shows what
they would be.

The webnubs-estimate widget, graded by the widget tier on the same day, beside it:

| webnubs-estimate run | Seed | pass | fail | cantTell | 2026-09-25 |
| --- | --- | --- | --- | --- | --- |
| Plain | generated: 3107885632 | 12 | 0 | 32 | 12 / 0 / 32 |
| `--hostile --isolated` | 260925 | 14 | 0 | 30 | 14 / 0 / 30 |
| `grade-configured.mjs`, A11Y-020 per engine | 260925 | 3 | 0 | 0 | 3 / 0 / 0 |

Identical to 2026-09-25, requirement by requirement. See `nubs/webnubs-estimate/README.md` for the
reasons behind each cantTell.

## The adapters, and the service each one calls

Each adapter is an Artisan command under `app/Console/Commands/Conformance/`, a
stdin-JSON/stdout-JSON translator over the service the real route or command uses. None
re-implements a check.

| Descriptor field | Command | Service |
| --- | --- | --- |
| `install` | `grout:conformance:install` | `ModuleInstaller` (as `grout:install`), in scratch roots, rolled back |
| `operatorLog` | `grout:conformance:operator-log` | `StateStore::attemptSummary` (as the operator page) |
| `migrate` | `grout:conformance:migrate` | `MigrationRunner`: the author page's `resolveBundle` and `openEntry`, in node |
| `authoring` | `grout:conformance:authoring` | `MigrationRunner`, `ContentCheck`, `EntryPublisher` (as `AuthorController::update`) |
| `render` | `grout:conformance:render` | `ViewerConfiguration::for` (as the content page), `FormSchemaGate` for the installed revision |
| `validateEnvelope` | not declared | grout-host has no envelope validation to call (F-56) |

`operatorLog` returns both the refusals this server observed and the ones the viewer in the
learner's browser refused and reported (source `client-reported`, see fix 2), each as a
`state-write-failed` record whose detail says which.

The translations, stated so a reader can check each is a translation and not a decision:

- `install` writes each `data:` module under a generated name, maps `role: migration-records` to
  the widget entry's `migrations` file (MIGRATE-010's hash requirement), drops `servedFrom` and
  `supplied`, and re-encodes `<name>-<base64>` digests to this host's `<name>-<hex>` (F-54).
- `render` and `authoring` learn the installed revision by asking `FormSchemaGate` about the
  request's form schema, which is how `grout:install` learns it.

## Every non-pass of the final run

Classes: **(a)** host defect, **(b)** adapter defect, **(c)** suite or spec defect, **(d)**
adapter or probe could be improved, **(e)** tier cannot observe. The reason column is the first
sentence of the tier's own detail, trimmed, never reworded.

| Requirement | Outcome | Engine | The tier's reason (trimmed) | Class |
| --- | --- | --- | --- | --- |
| ENVELOPE-002 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-004 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-005 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-006 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-007 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-014 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-016 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-020 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-023 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-025 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-027 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-028 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-029 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-030 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-031 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-032 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-033 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-034 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-035 | cantTell | chromium | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| MIGRATE-015 | cantTell | chromium | The runner did not answer for case "window" (exit), which MIGRATE-015 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-016 | cantTell | chromium | The runner did not answer for case "ascending-order" (exit), which MIGRATE-016 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-019 | cantTell | chromium | The runner did not answer for case "window" (exit), which MIGRATE-019 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-020 | cantTell | chromium | The runner did not answer for case "window" (exit), which MIGRATE-020 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-021 | cantTell | chromium | The runner did not answer for case "window" (exit), which MIGRATE-021 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-022 | cantTell | chromium | The runner did not answer for case "raising-record" (exit), which MIGRATE-022 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-024 | cantTell | chromium | The runner did not answer for case "stop-at-failure" (exit), which MIGRATE-024 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-025 | cantTell | chromium | The runner did not answer for case "stop-at-failure" (exit), which MIGRATE-025 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-026 | cantTell | chromium | The runner did not answer for case "no-leakage" (exit), which MIGRATE-026 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-027 | cantTell | chromium | The runner did not answer for case "non-integer-declared" (exit), which MIGRATE-027 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-028 | cantTell | chromium | The runner did not answer for case "identity" (exit), which MIGRATE-028 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-029 | cantTell | chromium | The runner did not answer for case "gap" (exit), which MIGRATE-029 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-030 | cantTell | chromium | The runner did not answer for case "duplicate-version" (exit), which MIGRATE-030 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-031 | cantTell | chromium | The runner did not answer for case "ahead-of-schema" (exit), which MIGRATE-031 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-032 | cantTell | chromium | The runner did not answer for case "chain-not-written-back" (exit), which MIGRATE-032 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-013 | cantTell | chromium | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-013 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-014 | cantTell | chromium | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-014 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-033 | cantTell | chromium | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-033 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-045 | cantTell | chromium | The authoring path did not answer for case "opens-despite-a-hole" (exit), which MIGRATE-045 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-046 | cantTell | chromium | The authoring path did not answer for case "chain-reported" (exit), which MIGRATE-046 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| STATE-008 | cantTell | chromium | The sweep could not separate the two measurements: both unit is consistent with the boundaries found. | (e) tier cannot observe: the sweep ladder is too coarse at a 65 536-byte capacity (suite, F-55) |
| STATE-009 | cantTell | chromium | The sweep could not separate the two measurements: both unit is consistent with the boundaries found. | (e) tier cannot observe: the sweep ladder is too coarse at a 65 536-byte capacity (suite, F-55) |
| ENVELOPE-002 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-004 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-005 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-006 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-007 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-014 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-016 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-020 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-023 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-025 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-027 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-028 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-029 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-030 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-031 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-032 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-033 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-034 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-035 | cantTell | firefox | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| MIGRATE-015 | cantTell | firefox | The runner did not answer for case "window" (exit), which MIGRATE-015 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-016 | cantTell | firefox | The runner did not answer for case "ascending-order" (exit), which MIGRATE-016 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-019 | cantTell | firefox | The runner did not answer for case "window" (exit), which MIGRATE-019 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-020 | cantTell | firefox | The runner did not answer for case "window" (exit), which MIGRATE-020 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-021 | cantTell | firefox | The runner did not answer for case "window" (exit), which MIGRATE-021 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-022 | cantTell | firefox | The runner did not answer for case "raising-record" (exit), which MIGRATE-022 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-024 | cantTell | firefox | The runner did not answer for case "stop-at-failure" (exit), which MIGRATE-024 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-025 | cantTell | firefox | The runner did not answer for case "stop-at-failure" (exit), which MIGRATE-025 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-026 | cantTell | firefox | The runner did not answer for case "no-leakage" (exit), which MIGRATE-026 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-027 | cantTell | firefox | The runner did not answer for case "non-integer-declared" (exit), which MIGRATE-027 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-028 | cantTell | firefox | The runner did not answer for case "identity" (exit), which MIGRATE-028 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-029 | cantTell | firefox | The runner did not answer for case "gap" (exit), which MIGRATE-029 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-030 | cantTell | firefox | The runner did not answer for case "duplicate-version" (exit), which MIGRATE-030 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-031 | cantTell | firefox | The runner did not answer for case "ahead-of-schema" (exit), which MIGRATE-031 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-032 | cantTell | firefox | The runner did not answer for case "chain-not-written-back" (exit), which MIGRATE-032 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-013 | cantTell | firefox | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-013 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-014 | cantTell | firefox | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-014 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-033 | cantTell | firefox | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-033 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-045 | cantTell | firefox | The authoring path did not answer for case "opens-despite-a-hole" (exit), which MIGRATE-045 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-046 | cantTell | firefox | The authoring path did not answer for case "chain-reported" (exit), which MIGRATE-046 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| STATE-008 | cantTell | firefox | The sweep could not separate the two measurements: both unit is consistent with the boundaries found. | (e) tier cannot observe: the sweep ladder is too coarse at a 65 536-byte capacity (suite, F-55) |
| STATE-009 | cantTell | firefox | The sweep could not separate the two measurements: both unit is consistent with the boundaries found. | (e) tier cannot observe: the sweep ladder is too coarse at a 65 536-byte capacity (suite, F-55) |
| ENVELOPE-002 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-004 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-005 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-006 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-007 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-014 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-016 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-020 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-023 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-025 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-027 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-028 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-029 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-030 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-031 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-032 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-033 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-034 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| ENVELOPE-035 | cantTell | webkit | The host descriptor declares no "validateEnvelope" command. | (e) tier cannot observe: no validateEnvelope command. Blocked by OPEN host defect F-56, itself blocked by spec defect F-53 |
| MIGRATE-015 | cantTell | webkit | The runner did not answer for case "window" (exit), which MIGRATE-015 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-016 | cantTell | webkit | The runner did not answer for case "ascending-order" (exit), which MIGRATE-016 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-019 | cantTell | webkit | The runner did not answer for case "window" (exit), which MIGRATE-019 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-020 | cantTell | webkit | The runner did not answer for case "window" (exit), which MIGRATE-020 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-021 | cantTell | webkit | The runner did not answer for case "window" (exit), which MIGRATE-021 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-022 | cantTell | webkit | The runner did not answer for case "raising-record" (exit), which MIGRATE-022 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-024 | cantTell | webkit | The runner did not answer for case "stop-at-failure" (exit), which MIGRATE-024 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-025 | cantTell | webkit | The runner did not answer for case "stop-at-failure" (exit), which MIGRATE-025 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-026 | cantTell | webkit | The runner did not answer for case "no-leakage" (exit), which MIGRATE-026 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-027 | cantTell | webkit | The runner did not answer for case "non-integer-declared" (exit), which MIGRATE-027 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-028 | cantTell | webkit | The runner did not answer for case "identity" (exit), which MIGRATE-028 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-029 | cantTell | webkit | The runner did not answer for case "gap" (exit), which MIGRATE-029 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-030 | cantTell | webkit | The runner did not answer for case "duplicate-version" (exit), which MIGRATE-030 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-031 | cantTell | webkit | The runner did not answer for case "ahead-of-schema" (exit), which MIGRATE-031 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-032 | cantTell | webkit | The runner did not answer for case "chain-not-written-back" (exit), which MIGRATE-032 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-013 | cantTell | webkit | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-013 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-014 | cantTell | webkit | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-014 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-033 | cantTell | webkit | The authoring path did not answer for case "two-revisions" (exit), which MIGRATE-033 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-045 | cantTell | webkit | The authoring path did not answer for case "opens-despite-a-hole" (exit), which MIGRATE-045 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| MIGRATE-046 | cantTell | webkit | The authoring path did not answer for case "chain-reported" (exit), which MIGRATE-046 is evidence-dependent on. Adapter stderr: "run-migrations: the author page would not open this entry: the records module: its migrations entry point published no records". | (e) tier cannot observe: the corpus binds `records`, this host reads `migrations`, the spec names neither (F-52). DIAGNOSTIC with the binding aliased: pass |
| STATE-008 | cantTell | webkit | The sweep could not separate the two measurements: both unit is consistent with the boundaries found. | (e) tier cannot observe: the sweep ladder is too coarse at a 65 536-byte capacity (suite, F-55) |
| STATE-009 | cantTell | webkit | The sweep could not separate the two measurements: both unit is consistent with the boundaries found. | (e) tier cannot observe: the sweep ladder is too coarse at a 65 536-byte capacity (suite, F-55) |

## Passes

The same 31 in every engine:

- **Install (5):** INTEGRITY-001, INTEGRITY-002, INTEGRITY-003, MIGRATE-010, ENVELOPE-017.
- **Authoring (7):** MIGRATE-038, MIGRATE-039, MIGRATE-040, MIGRATE-041, MIGRATE-042,
  MIGRATE-043, MIGRATE-044 (both the refused and the clean publish).
- **Render (1):** MIGRATE-035, in both directions, with the agreeing case rendered.
- **Channel (9):** CHANNEL-002, CHANNEL-003, CHANNEL-010, CHANNEL-011, CHANNEL-012,
  CHANNEL-013, CHANNEL-015, CHANNEL-016, CHANNEL-017.
- **State (7):** STATE-010, STATE-011, STATE-014, STATE-015, STATE-016, STATE-017, STATE-018.
- **Keying (2):** ENVELOPE-011, ENVELOPE-012: two content instances, one widgetId, no bleed.

## Fixed during triage

Two fixes, each followed by a re-run, then the final run. The loop bound was three rounds.

- **The server-side open path skipped the author page's bundle check (class b).** Run 1 failed
  eleven MIGRATE identifiers with a `gap`. The corpus's records modules export `records`, and
  the author page reads `migrations`. `scripts/run-migrations.mjs` handed the missing binding
  straight to `openEntry`, which reports a gap. The page never does that: `AuthorPage.vue` opens
  through the reference studio's `resolveBundle`, which refuses a migrations entry that exports
  no array before any chain runs. The runner now takes the same step and refuses (non-zero,
  naming the reason). This is a defect in this task's runner, not in the host's page.
  - Tests, red first: `MigrateAdapterTest::a_records_module_with_no_migrations_array_is_refused_as_the_author_page_refuses_it`,
    and `studio.test.mjs` "the server-side runner opens through resolveBundle, as the page does,
    before openEntry".
  - Commit: `7444ec1`.
  - This corrects the plan's premise (discovery item 7), which said grout-host passes a missing
    binding to the runner unchecked. It does not: `AuthorPage.vue:126`.

- **Fix 2, F-57: a write the viewer refused never reached the operator (class a, STATE-018).**
  The viewer's allocator refuses an over-budget write in the browser, before the adapter, so
  the server never saw it and `state_incidents` held nothing: STATE-018 failed in every engine
  after fix 1. The viewer reports the refusal on its documented operator channel,
  `createViewer({logger})`, as `logger.error(message, allocator.report(decision))`.
  - `boot.js` now passes a logger (`createOperatorLogger` in `adapter.js`) that forwards every
    call to the console unchanged and, when the second argument has the shape of an allocator
    report of a refused write (`rejectedWrite.shortfallBytes` above 0; never the message text),
    posts one `write_refused` incident per widget per page load through the incidents path,
    fire and forget with `keepalive`. A shortfall of 0 is the store's own refusal, which the
    server already records, so it is not posted twice.
  - `POST /grout/incidents` accepts exactly one new shape: `kind: write_refused` with
    `code: budget`, for the session learner and a widget in the envelope, whose `detail` is the
    report's six numeric fields, each an integer from 0 to 2 147 483 647. It is recorded with
    `source = client-reported` (a new column). Every other kind, code and member stays
    refused, as does choosing the learner. This deliberately narrows `DiscardApiTest`'s old
    invariant, and its docblock says so.
  - The operator page shows each incident's source, so an operator can tell a browser's report
    from a refusal the server observed. The server's own budget refusal is unchanged.
  - Tests, red first: `adapter.test.mjs` (shape detection, other `logger.error` calls ignored,
    once per widget, never throws, the POST) and `DiscardApiTest` (the narrowed acceptance, the
    rejection matrix, the operator page's source).
  - Re-run: STATE-018 passes in all three engines, and in single-engine Firefox and WebKit runs
    after a reset.

## Open host defects

- **F-56: no ENVELOPE-004 validation, and ENVELOPE-005 repair by dropping.** Nothing in
  grout-host or the reference viewer validates an envelope against the content-envelope schema,
  and `ViewerConfiguration::entry` emits a fixed key set, dropping any unknown stored member.
  Blocked by F-53: the published schema admits only `module: {url, integrity}`, while this host
  and the reference viewer render `module: {origin, path, integrity}`, so a render-path check
  would refuse every page this host serves.

## Candidate findings

Surfaced by Claude as builder (quick 260928-e7v). Each is written out in that task's SUMMARY, in
the thread's finding format.

- **F-52** (spec, suite): no document names the export a migrations entry binds its records to.
  The suite's corpus uses `records`; the reference studio, `@webnubs/migrate`'s own fixture and
  grout-host use `migrations`. Twenty identifiers are ungradable on any host built like the
  reference studio.
- **F-53** (spec): the content-envelope schema's `moduleReference` rejects the
  `{origin, path, integrity}` form the reference viewer requires. Extends F-25.
- **F-54** (spec): the digest encoding is unstated. ENVELOPE-016 says "hash-algorithm-prefixed
  digest"; the schema's pattern and comment say base64; the reference viewer and grout-host use
  hex, and a hex digest passes the base64 pattern while decoding to different bytes.
- **F-55** (suite): the probe's size ladder skips 32 768 characters, so at a 65 536-byte capacity
  (grout-host's default) both units are consistent and STATE-008 and STATE-009 can never be
  graded.
- **F-56**: the open host defect above. **F-57** was a host defect and is fixed (fix 2).

## DIAGNOSTIC: the records binding aliased (outside the headline)

Measured once, chromium, with a scratch wrapper (never committed, not the committed descriptor)
that re-exports the corpus's `records` as `migrations` before calling the real
`grout:conformance:migrate` and `grout:conformance:authoring`. All 27 migrate and authoring
identifiers passed, so nothing beyond the binding would fail.

## Confinement

The HARD RULE held. After the final run, `php artisan grout:manifest | shasum`
(`ff8c96ab…`), a digest of every non-conformance `content_instances` row read with
`withoutGlobalScopes()` (`20df9636…`), the served-widgets and authoring trees, and the learner,
event and incident rows of real content were all identical to the baseline captured after the
probe install. No scratch install directory was left behind. (Fix 2 added a `source` column to
`state_incidents`; the real-content incident rows are compared on their original columns, and
their `source` is null.)

## Not graded by this tier

Thirteen identifiers are deliberately outside the host tier's result map, each argued at its site
in `packages/conformance/src/host-tier/`:

- ENVELOPE-003, ENVELOPE-008, ENVELOPE-009, ENVELOPE-010, ENVELOPE-018 (`envelope.js`)
- ENVELOPE-013 (`keying.js`)
- MIGRATE-011, MIGRATE-034 (`render.js`)
- MIGRATE-017, MIGRATE-018 (`migrate.js`, premise two)
- MIGRATE-036, MIGRATE-037 (`migrate.js`, premise one)
- STATE-007 (`keying.js`, above `OPERATOR_REQUIREMENTS`)
