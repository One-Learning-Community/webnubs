// The bare-specifier half of `conformance-suite-must-not-import-markdown`, watched to fire.
//
// WHY THIS FILE EXISTS, AND WHY THE DEPCRUISE PROBE IS NOT ENOUGH.
//
// `.dependency-cruiser.cjs` carries the rule this file backs up. That rule matches
// `to: { path: '^packages/markdown/' }` against a RESOLVED module — and dependency-cruiser
// reports `couldNotResolve: true` for `import '@webnubs/markdown'`. So the rule fires on
// the relative form, which crosses three directory levels and which nobody writes, and
// cruises clean on the bare form, which is the form that actually resolves at runtime:
// `packages/conformance/package.json` declares both specifiers `workspace:*` and pnpm has
// linked them under the package's own `node_modules/@webnubs/`.
//
// `scripts/gate-boundary-selftest.mjs` used to justify its relative-only probes by saying
// `packages/conformance` had no `package.json`. That justification was true when written
// and is false now. The two controls are complementary rather than redundant: depcruise
// covers the relative form and is the rule the published argument cites; the ESLint block
// in the repo-root `eslint.config.js` covers the form depcruise structurally cannot see.
//
// A rule nobody watches fail is indistinguishable from a rule that cannot fail. Every case
// below is a manufactured violation checked against the REAL repo-root config — not a
// hand-built one — so that a change to that config which narrows the ban breaks this test.
//
// THE NEGATIVE CASES ARE LOAD-BEARING, NOT DECORATION. A ban scoped one directory too wide
// would forbid the widget fixture that imports the parser on purpose — the Markdown-using
// twin whose whole job is to be graded against the Markdown-free one. Only one of them can
// exist under a package-wide ban, so `fixtures/` staying clean is what proves the scope is
// right rather than merely strict.

import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Lint one source string as if it lived at `relPath`, under the real repo-root config. */
async function lintAs(relPath, source) {
  const eslint = new ESLint({ cwd: REPO_ROOT });
  const [result] = await eslint.lintText(source, { filePath: join(REPO_ROOT, relPath) });
  return result;
}

/** Only the import ban — never a stray unused-var or parse complaint. */
function restrictedImportMessages(result) {
  return result.messages.filter((m) => m.ruleId === 'no-restricted-imports');
}

describe('the conformance suite may serve a host-provided module and may never import it', () => {
  // If ESLint ever declines to look at these paths — a config error, an `ignores` entry
  // that grows to cover `packages/conformance/src/` — every expectation below would pass
  // vacuously on an empty message list. Assert it actually linted before trusting a zero.
  it('is actually linting the scoped directories, so a zero means clean and not skipped', async () => {
    const result = await lintAs(
      'packages/conformance/src/assertions/probe.js',
      'const unused = 1;\n',
    );
    expect(result.messages.length).toBeGreaterThan(0);
    expect(result.messages.some((m) => m.fatal)).toBe(false);
  });

  // `host-tier code` is the entry whose ABSENCE was the defect. The ESLint block was
  // scoped to `src/host/**` and `src/assertions/**`, and `src/host-tier/` — the whole of
  // the 05.6 host tier — matched neither, because `host-tier` does not match `host/`. A
  // planted `import "@webnubs/markdown"` there passed depcruise across 675 modules and
  // passed eslint silently. The block was then widened to `packages/conformance/src/**`
  // and added this label in the same commit, so all four cases below now run against the
  // directory that was uncovered rather than only against the two that always were.
  for (const [label, relPath] of [
    ['assertion code', 'packages/conformance/src/assertions/probe.js'],
    ['host code', 'packages/conformance/src/host/probe.js'],
    ['host-tier code', 'packages/conformance/src/host-tier/probe.js'],
  ]) {
    it(`refuses a BARE import of @webnubs/markdown from ${label}`, async () => {
      const result = await lintAs(relPath, 'import "@webnubs/markdown";\n');
      const messages = restrictedImportMessages(result);
      expect(messages).toHaveLength(1);
      expect(messages[0].message).toContain('SERVES this module and must never import it');
    });

    it(`refuses a BARE import of @webnubs/widget-base from ${label}`, async () => {
      const result = await lintAs(relPath, 'import "@webnubs/widget-base";\n');
      expect(restrictedImportMessages(result)).toHaveLength(1);
    });

    // A `paths` entry matches an exact specifier only. `@webnubs/markdown/tiers` and
    // `@webnubs/markdown/math` are real export keys, so without the pattern branch the ban
    // is one character from being bypassed. This is the case that catches that.
    it(`refuses a SUB-PATH import from ${label}`, async () => {
      for (const specifier of [
        '@webnubs/markdown/tiers',
        '@webnubs/markdown/math',
        '@webnubs/widget-base/lit',
      ]) {
        const result = await lintAs(relPath, `import ${JSON.stringify(specifier)};\n`);
        expect(
          restrictedImportMessages(result),
          `${specifier} was not refused from ${label}`,
        ).toHaveLength(1);
      }
    });

    // Extending the published rule must never REPLACE it. A later flat-config block
    // overwrites a rule entry wholesale, so a future edit that restates only the two
    // conformance specifiers would silently drop the unsafeHTML ban inside exactly the
    // directories that grade whether other people's code is safe. This is that tripwire.
    it(`still refuses the unsafeHTML directive from ${label}`, async () => {
      const result = await lintAs(
        relPath,
        'import { unsafeHTML } from "lit/directives/unsafe-html.js";\nexport { unsafeHTML };\n',
      );
      const messages = restrictedImportMessages(result);
      expect(messages).toHaveLength(1);
      expect(messages[0].message).toContain('unsafeHTML directive is banned');
    });
  }

  it('permits a FIXTURE to import the parser — the scope is right, not merely strict', async () => {
    const result = await lintAs(
      'packages/conformance/fixtures/markdown-using-twin.js',
      'import "@webnubs/markdown";\n',
    );
    expect(restrictedImportMessages(result)).toHaveLength(0);
  });

  // WHAT THIS CASE USED TO ASSERT AND WHY IT CHANGED, recorded here rather than left as a
  // silent rewrite in a diff. It read `permits src/server.js to reference the parser it
  // serves over HTTP` and asserted that a literal `import "@webnubs/markdown"` written at
  // that path produced zero messages, because the ESLint block was scoped to `src/host/**`
  // and `src/assertions/**` and `src/server.js` was outside it. That scope had a hole —
  // `src/host-tier/` matched neither glob — so it was widened to
  // `packages/conformance/src/**`, which puts `src/server.js` INSIDE the ban and makes the
  // old assertion false. The case is rewritten rather than deleted because the property it
  // was reaching for is still true and still worth watching.
  //
  // WHAT IS STILL GUARANTEED: the harness may serve what it must never import. It serves by
  // holding the specifier as DATA — `HOST_SUPPLIED_SPECIFIERS` in `src/server.js` is a
  // frozen array of strings the harness resolves, hashes and emits into every generated
  // page's import map — and `no-restricted-imports` matches import statements, not string
  // literals. The two halves below assert that real property instead of the old scope: the
  // specifier-as-data form is untouched, and an actual import is now refused from
  // `src/server.js` exactly as it is from every other directory under `src/`. The first
  // half alone would pass just as well under a ban that had stopped working, which is why
  // the second half is here.
  it('permits src/server.js to hold the served specifiers as DATA — serving is not importing', async () => {
    const result = await lintAs(
      'packages/conformance/src/server.js',
      'const HOST_SUPPLIED_SPECIFIERS = Object.freeze([\n' +
        "  { specifier: '@webnubs/markdown' },\n" +
        "  { specifier: '@webnubs/widget-base' },\n" +
        ']);\nexport { HOST_SUPPLIED_SPECIFIERS };\n',
    );
    expect(restrictedImportMessages(result)).toHaveLength(0);
  });

  it('refuses an ACTUAL import from src/server.js, now that all of src/ is in scope', async () => {
    const result = await lintAs(
      'packages/conformance/src/server.js',
      'import "@webnubs/markdown";\n',
    );
    const messages = restrictedImportMessages(result);
    expect(messages).toHaveLength(1);
    expect(messages[0].message).toContain('SERVES this module and must never import it');
  });
});
