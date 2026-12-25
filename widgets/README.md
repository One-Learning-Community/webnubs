# `widgets/` — the widget tier

Workspace member glob `widgets/*` (see `pnpm-workspace.yaml`). Every package here builds an ES
module that is loaded into a page the project does not control — in the deployment this protocol is
written for, a CSP-constrained LMS iframe.

## Why the boundary gate must keep scanning this directory

`gate:boundary-depcruise` scans `packages spec widgets`, and
`browser-tier-must-not-import-code-generating-validator` in `.dependency-cruiser.cjs` names
`^widgets/` in its `from`. **A rule whose `from` names a directory the validator is not pointed at
cannot fire.** Measured 2026-08-17 against dependency-cruiser 18.2.0: a scanned root that does not
exist makes the run print `ERROR: Can't open 'widgets' for reading` and **exit 1** — it does not
skip the root quietly, but the way to make that error go away under time pressure is to drop
`widgets` from the script, and then the rule matches nothing and reports success forever. That is
the exact failure `.dependency-cruiser.cjs`'s header exists to prevent.

That is why the directory was committed before it held a package. It now holds twelve widgets. Do
not narrow the gate's scan to tidy up. Deleting it breaks the gate loudly, which is the good outcome; the bad
outcome is the follow-up edit that quiets the gate by narrowing what it looks at.

## What a package here must not do

`import 'ajv'`, transitively or directly. Ajv builds validator functions from strings and therefore
needs `script-src 'unsafe-eval'`, which is precisely what an LMS embedding does not grant.
`@cfworker/json-schema` is the render-time validator and evaluates nothing. The boundary rule is
enforcement, not documentation, and `scripts/gate-boundary-selftest.mjs` carries a probe that
manufactures this violation from a file under `widgets/` on every run.
