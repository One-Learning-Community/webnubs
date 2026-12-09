// WR-03: the citation checker is a gate that RUNS, and stays one.
//
// `scripts/check-citation-lines.mjs` spent the interval between Phase 05.1's verification
// (`323 checked, 0 mismatch(es)`) and 2026-09-15 going red without anybody hearing about
// it, and the reason was not subtle: nothing invoked it. It was not in `package.json`, it
// was not in `ci.yml`, and a script that nothing runs is prose with a shebang. Fifty-seven
// citations rotted in that silence.
//
// This file is the part of the repair that cannot be undone by accident. The checker
// itself is proven capable by `scripts/gate-citations-selftest.mjs`, which manufactures
// each failure from fixtures; capability is not the same claim as being wired, and the
// defect that actually happened here was the second one. Deleting the manifest entry or
// the workflow step is a one-line edit that makes an inconvenient red go away and leaves
// every other file in the repository looking exactly as it does now — so it is asserted,
// by identifier and by position, rather than trusted.
//
// The precedent is the pair at the end of `coverage.test.js`'s published-register block,
// which asserts `gate:coverage` the same way and for the same reason. Reused rather than
// reinvented: two shapes for one claim would drift, and the reader who checks one would
// have no way of knowing the other existed.
//
// POSITION IS ASSERTED, NOT JUST PRESENCE, and the ordering carries an argument each way.
// Both gates read JSON and source and need no browser, so neither must wait behind a
// several-hundred-megabyte engine download to report a one-line mistake in a citation.
// And both must run after `gate:requirements`, because the requirements file is the right
// half of the comparison: a malformed or renumbered requirement block would otherwise
// surface here as a confusing citation failure rather than as the structural fault it is.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.join(import.meta.dirname, '..', '..', '..');

const manifest = () =>
  JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).scripts;

const workflow = () => readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

describe('the citation-line checker is wired to something that runs it', () => {
  it('is gated by a root script that invokes the checker', () => {
    const script = manifest()['gate:citations'];

    expect(script).toBeDefined();
    expect(script).toContain('scripts/check-citation-lines.mjs');
  });

  it('carries no `--fix` in the gate script, because a gate that repairs cannot fail', () => {
    // `--fix` exits 1 whenever it wrote, so this would not literally manufacture a green.
    // It would do something worse: turn the gate into the thing that silently rewrites the
    // published register on every CI run, so a citation that moved because a requirement
    // was renumbered under somebody would be repaired before any human saw the question.
    expect(manifest()['gate:citations']).not.toContain('--fix');
  });

  it('is gated by a root script that invokes the self-test', () => {
    // The second half of the claim, and the one whose absence is invisible: a wired
    // checker that has never been seen to fail reports success forever, which is exactly
    // the state `scripts/gate-boundary-selftest.mjs` exists to rule out for the boundary
    // rules. Wiring the checker without wiring its self-test buys a gate whose green is
    // untested.
    const script = manifest()['gate:citations-selftest'];

    expect(script).toBeDefined();
    expect(script).toContain('scripts/gate-citations-selftest.mjs');
  });

  it('runs in CI with the specification gates, after the generated requirements and before the browsers', () => {
    const ci = workflow();

    // `pnpm gate:citations\n` rather than `pnpm gate:citations`, because the latter is a
    // prefix of `pnpm gate:citations-selftest` and would be satisfied by the self-test
    // step alone — leaving the gate this file is named for unasserted while the test
    // stayed green.
    expect(ci).toContain('pnpm gate:citations\n');
    expect(ci.indexOf('gate:requirements')).toBeLessThan(ci.indexOf('pnpm gate:citations\n'));
    expect(ci.indexOf('pnpm gate:citations\n')).toBeLessThan(ci.indexOf('playwright install'));
  });

  it('runs the self-test in CI in the same window', () => {
    const ci = workflow();

    expect(ci).toContain('pnpm gate:citations-selftest');
    expect(ci.indexOf('gate:requirements')).toBeLessThan(
      ci.indexOf('pnpm gate:citations-selftest'),
    );
    expect(ci.indexOf('pnpm gate:citations-selftest')).toBeLessThan(
      ci.indexOf('playwright install'),
    );
  });
});
