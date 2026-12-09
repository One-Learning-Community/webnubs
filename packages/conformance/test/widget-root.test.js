// The served root is decided here, so it is tested here.
//
// `commonAncestor` picks the directory the harness publishes over an unauthenticated
// HTTP listener for the life of a run. Every other containment check in the package —
// `safeJoin` in `src/server.js`, the "widget module is inside the served root" guard in
// `startServer` — is stated relative to that directory. If this function can return a
// directory nobody named, those checks are arithmetically true and practically vacuous,
// which a code review of this function flagged.
//
// A REFUSAL IS `null`, NOT A THROW. The caller's job is to print something the operator
// can act on: which of their paths disagreed, and what shape works instead. A thrown
// error from a path computation would have to be caught and re-described at the single
// call site that exists, which buys nothing over a sentinel and costs a `try` around a
// pure function.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the Playwright
// directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`.

import { dirname, join, resolve, sep } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { describe, expect, it } from 'vitest';

import { startServer } from '@webnubs/conformance/server';

import { MAX_LEVELS_ABOVE_WIDGET, commonAncestor } from '../src/widget-root.js';

/** Resolved from this file, so the spec does not care where vitest was invoked from. */
const PACKAGE_ROOT = join(import.meta.dirname, '..');
const TRIVIAL_WIDGET = join(PACKAGE_ROOT, 'fixtures', 'trivial-widget');
const CLI_PATH = join(PACKAGE_ROOT, 'bin', 'cli.js');

/** The documented exit code for "the command was used wrongly". */
const EXIT_USAGE = 2;

/** The first segment below the filesystem root, e.g. `Users` in `/Users/x/y.js`. */
const firstRealSegment = (path) => dirname(path).split(sep)[1];

/** A literal path, made safe to embed in a `RegExp`. */
const escapeForRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('the served root is a directory the operator named', () => {
  it('resolves two sibling version directories to their shared parent', () => {
    // The legitimate `--compare` shape, and the regression control for the fix: two
    // pinned builds of one widget live at two immutable URLs, which in practice means
    // two sibling version directories. Built from real paths in this repository so the
    // case cannot drift from the shape the suite actually supports.
    const oneZero = join(TRIVIAL_WIDGET, '1.0.0', 'index.js');
    const oneOne = join(TRIVIAL_WIDGET, '1.1.0', 'index.js');

    expect(commonAncestor([oneZero, oneOne])).toBe(TRIVIAL_WIDGET);
  });

  it('resolves a single path to its own directory', () => {
    const only = join(TRIVIAL_WIDGET, '1.0.0', 'index.js');

    expect(commonAncestor([only])).toBe(join(TRIVIAL_WIDGET, '1.0.0'));
  });

  it('refuses two paths in different trees', () => {
    // The operating system's temporary directory rather than a hard-coded path, so the
    // case is not pinned to one machine's layout.
    const inRepo = join(TRIVIAL_WIDGET, '1.0.0', 'index.js');
    const inTemp = join(tmpdir(), 'webnubs-conformance-compare', 'index.js');

    // Anti-vacuity: a disjoint-case test that quietly stops being disjoint is a test
    // that passes for the wrong reason. Checked independently of the function under
    // test — if the first segment below the root differs, the two share nothing else.
    expect(
      firstRealSegment(inTemp),
      `This case needs two paths in different trees, but ${inTemp} and ${inRepo} both sit ` +
        'under the same top-level directory, so it is no longer testing the collapse it ' +
        'exists to test.',
    ).not.toBe(firstRealSegment(inRepo));

    expect(commonAncestor([inRepo, inTemp])).toBeNull();
  });

  it('refuses paths that share only the filesystem root', () => {
    const left = resolve(sep, 'webnubs-left', 'index.js');
    const right = resolve(sep, 'webnubs-right', 'index.js');

    expect(commonAncestor([left, right])).toBeNull();
  });

  it('refuses a single path that sits at the filesystem root', () => {
    // Not covered by a bare segment-count rule: the directory of `/index.js` is `/`,
    // which splits to one leading empty segment plus one more empty segment, so it
    // satisfies a count of two while still naming the root.
    const atRoot = resolve(sep, 'index.js');

    expect(commonAncestor([atRoot])).toBeNull();
  });

  it('refuses two paths under different users home directories', () => {
    // The 2026-08-14 verification's first live reproduction, verbatim. Before the
    // distance bound this returned `/Users` — a real, non-empty, non-root directory,
    // so both of the refusals above were satisfied and the harness would have
    // published every account on the machine over an unauthenticated listener.
    //
    // Literal absolute paths on purpose: the case must not depend on two accounts
    // existing on the machine it runs on. `commonAncestor` is a pure path
    // computation and touches no filesystem, so nothing here needs to exist.
    const alice = '/Users/alice/w/index.js';
    const bob = '/Users/bob/v2/index.js';

    expect(commonAncestor([alice, bob])).toBeNull();
  });

  it('refuses two paths in different top-level subdirectories of one home directory', () => {
    // The verification's second live reproduction. Before the bound this returned the
    // caller's own home directory: two ordinary-looking `--compare` arguments, and
    // every file the operator can read is on the wire for the life of the run.
    //
    // Built from the running user's real home directory rather than from a literal,
    // so the case tests the machine it runs on.
    const home = homedir();
    const widget = join(home, 'work', 'w', 'index.js');
    const compare = join(home, 'Downloads', 'v2', 'index.js');

    // Anti-vacuity: a reproduction that silently stops reproducing is a test that
    // passes for the wrong reason. Asserted independently of the function under test —
    // both paths must sit under `home`, and neither directly in it, or this stops
    // being the widening it exists to pin.
    expect(
      dirname(widget).startsWith(home + sep) && dirname(compare).startsWith(home + sep),
      `This case needs ${widget} and ${compare} to sit below ${home}.`,
    ).toBe(true);
    expect(
      dirname(widget).split(sep)[home.split(sep).length],
      `This case needs the two paths in *different* top-level subdirectories of ${home}; ` +
        'if they ever share one, the shared directory is no longer the home directory ' +
        'and the case is testing something else.',
    ).not.toBe(dirname(compare).split(sep)[home.split(sep).length]);

    expect(commonAncestor([widget, compare])).toBeNull();
  });

  it('refuses an empty list of paths rather than throwing', () => {
    // Review finding WR-08's first half: `commonAncestor([])` destructured `undefined`
    // and threw a TypeError out of a pure path computation, which the CLI's abort path
    // is not shaped to describe. A refusal is `null` here as it is everywhere else.
    expect(commonAncestor([])).toBeNull();
  });

  it('resolves a sidecar beside the widget to the widget own directory', () => {
    // The other legitimate shape, and the second regression control for the bound: a
    // registration sidecar that ships in the same directory as the module it registers.
    const widget = join(TRIVIAL_WIDGET, '1.0.0', 'index.js');
    const sidecar = join(TRIVIAL_WIDGET, '1.0.0', 'register.js');

    expect(commonAncestor([widget, sidecar])).toBe(join(TRIVIAL_WIDGET, '1.0.0'));
  });

  it('stops the command line before a listener is opened', () => {
    // The unit cases prove the computation refuses. This proves the binary acts on the
    // refusal, which is the property that actually keeps files off the wire.
    //
    // It is cheap, and deliberately so: the refusal happens while arguments are being
    // handled, before any browser is launched and before any listener is opened, so
    // this case costs one process start rather than a suite run.
    const widget = join(TRIVIAL_WIDGET, '1.0.0', 'index.js');
    const scratch = mkdtempSync(join(tmpdir(), 'webnubs-conformance-'));
    const compare = join(scratch, 'index.js');

    try {
      writeFileSync(compare, 'export const suggestedTagName = null;\n');

      // Same anti-vacuity guard as the unit case: if the temporary directory ever sits
      // under the repository's own tree, the invocation stops being a refusal case.
      expect(
        firstRealSegment(compare),
        `This case needs ${compare} to be in a different tree from ${widget}.`,
      ).not.toBe(firstRealSegment(widget));

      const run = spawnSync(process.execPath, [CLI_PATH, widget, '--compare', compare], {
        encoding: 'utf8',
      });

      expect(run.signal, 'The refusal is an exit, not a crash or a kill.').toBeNull();
      expect(run.status, `stderr was:\n${run.stderr}`).toBe(EXIT_USAGE);

      // Named in the operator's own terms: their two paths, and the shape that works.
      expect(run.stderr).toContain(widget);
      expect(run.stderr).toContain(compare);
      expect(run.stderr).toContain('share no common directory');
      expect(run.stderr).toContain('one parent directory');

      // A usage mistake is reported as a usage mistake. A stack trace here would send
      // the reader into this package's internals for a problem in their command line.
      expect(run.stderr).not.toContain('TypeError');
      expect(run.stderr).not.toMatch(/^\s+at .+:\d+:\d+/m);

      // Nothing was served: no listener means no URL was ever printed.
      expect(run.stdout).not.toMatch(/http:\/\//);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('stops the command line when the shared directory is real but too wide', () => {
    // The case above is the *disjoint* one: two paths in different trees. This is the
    // one the 2026-08-14 verification found still open — two paths that genuinely do
    // share a directory, so every refusal written so far is satisfied, and the shared
    // directory is still two levels above the widget and therefore a directory nobody
    // named. A home directory has exactly this shape.
    //
    // Cheap for the same reason as the case above: the refusal happens while arguments
    // are being handled, before any browser is launched and before any listener exists.
    const scratch = mkdtempSync(join(tmpdir(), 'webnubs-conformance-wide-'));
    const widgetDir = join(scratch, 'work', 'w');
    const compareDir = join(scratch, 'Downloads', 'v2');

    try {
      mkdirSync(widgetDir, { recursive: true });
      mkdirSync(compareDir, { recursive: true });
      const widget = join(widgetDir, 'index.js');
      const compare = join(compareDir, 'index.js');
      writeFileSync(widget, 'export const suggestedTagName = null;\n');
      writeFileSync(compare, 'export const suggestedTagName = null;\n');

      // Anti-vacuity: this case is only the widening case while the two paths really do
      // share a directory. If they ever stop sharing one it collapses into the disjoint
      // case above and stops testing the bound.
      expect(
        firstRealSegment(widget),
        `This case needs ${widget} and ${compare} to share a directory; a disjoint pair is ` +
          'the case above, and would pass here for the wrong reason.',
      ).toBe(firstRealSegment(compare));
      // Review finding WR-09. This line used to be a bare `expect()` with a message and
      // no matcher — it evaluated the computation and discarded the answer, inside the
      // guards whose whole job is to certify that the case below is not vacuous. Its
      // message described the value the function returned BEFORE round 5's bound
      // existed. A guard that asserts nothing is worse than an absent one, because it
      // is counted as coverage.
      //
      // Measured rather than reasoned: for this pair the function returns `null`.
      expect(
        commonAncestor([widget, compare]),
        `${widget} and ${compare} share ${scratch}, which is two levels above ` +
          `${widgetDir} — one more than MAX_LEVELS_ABOVE_WIDGET, which is ` +
          `${MAX_LEVELS_ABOVE_WIDGET}. So the bound refuses and there is no shared ` +
          'directory to return. If this ever returns the scratch root again, the bound ' +
          'has regressed and the spawn below has stopped testing it.',
      ).toBeNull();

      const run = spawnSync(process.execPath, [CLI_PATH, widget, '--compare', compare], {
        encoding: 'utf8',
      });

      expect(run.signal, 'The refusal is an exit, not a crash or a kill.').toBeNull();
      expect(run.status, `stderr was:\n${run.stderr}`).toBe(EXIT_USAGE);

      // Their own paths, and the directory the harness measures the bound from.
      expect(run.stderr).toContain(widget);
      expect(run.stderr).toContain(compare);
      expect(run.stderr).toContain(widgetDir);
      expect(run.stderr).toContain('one parent directory');

      expect(run.stderr).not.toContain('TypeError');
      expect(run.stderr).not.toMatch(/^\s+at .+:\d+:\d+/m);

      // Nothing was served.
      expect(run.stdout).not.toMatch(/http:\/\//);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('names the directory that would have been published when the root is reached through a link', () => {
    // Review finding WR-01, and its scope is narrower than the headline suggests.
    //
    // Both refusals bounding the served root read lexical, unresolved paths, while
    // `safeJoin` — which decides what is actually readable — resolves both sides. So
    // the set the listener publishes is the RESOLVED root, and no check was applied to
    // that value. This case pins the consequence that is directly provable: a root
    // reached through an ordinary directory symlink, genuinely too far above the
    // widget, is refused with a message naming the link's own path and naming the
    // directory that would have been published nowhere at all.
    //
    // It is deliberately a *message* case rather than a containment case. Once both
    // sides are resolved the reviewer's own reproduction is in bound and correctly so,
    // and writing this as a containment breach is the failure a later review recorded.
    const scratch = mkdtempSync(join(tmpdir(), 'webnubs-conformance-linked-'));

    try {
      const realTop = join(scratch, 'real');
      const widgetDir = join(realTop, 'a', 'b');
      const compareDir = join(realTop, 'c');
      mkdirSync(widgetDir, { recursive: true });
      mkdirSync(compareDir, { recursive: true });
      writeFileSync(join(widgetDir, 'index.js'), 'export const suggestedTagName = null;\n');
      writeFileSync(join(compareDir, 'index.js'), 'export const suggestedTagName = null;\n');
      symlinkSync(realTop, join(scratch, 'link'));

      const widget = join(scratch, 'link', 'a', 'b', 'index.js');
      const compare = join(scratch, 'link', 'c', 'index.js');
      const resolvedWidgetDir = realpathSync(dirname(widget));

      // Anti-vacuity, and it is checked independently of the code under test: this
      // case only says anything while the supplied path and its real path are two
      // different strings. If the link ever stopped being a link — or a platform
      // stopped having them — the two assertions below would both be satisfied by the
      // same substring and the case would pass for the wrong reason.
      expect(
        resolvedWidgetDir,
        `This case needs ${dirname(widget)} to resolve somewhere else; it resolved to ` +
          'itself, so there is no published-versus-named distinction left to assert.',
      ).not.toBe(dirname(widget));

      const run = spawnSync(process.execPath, [CLI_PATH, widget, '--compare', compare], {
        encoding: 'utf8',
      });

      expect(run.signal, 'The refusal is an exit, not a crash or a kill.').toBeNull();
      expect(run.status, `stderr was:\n${run.stderr}`).toBe(EXIT_USAGE);

      // The operator's own path, unchanged. Dropping it would leave a message about a
      // directory they never typed, which they cannot act on.
      expect(run.stderr).toContain(widget);
      expect(run.stderr).toContain(compare);

      // The directory the bound is actually about. This is the assertion that fails
      // against the unmodified code, which names only the link's path.
      expect(
        run.stderr,
        'The refusal must name the directory that would have been published, not only ' +
          'the path the operator typed.',
      ).toContain(resolvedWidgetDir);

      expect(run.stderr).not.toContain('TypeError');
      expect(run.stderr).not.toMatch(/^\s+at .+:\d+:\d+/m);
      expect(run.stdout).not.toMatch(/http:\/\//);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('names the resolved directory when startServer refuses a linked root above the bound', () => {
    // The same finding by the programmatic route. `@webnubs/conformance/server` is a
    // public entry point, so the precondition has its own caller and its own message.
    const scratch = mkdtempSync(join(tmpdir(), 'webnubs-conformance-linked-server-'));

    try {
      const realTop = join(scratch, 'real');
      const widgetDir = join(realTop, 'a', 'b');
      mkdirSync(widgetDir, { recursive: true });
      writeFileSync(join(widgetDir, 'index.js'), 'export const suggestedTagName = null;\n');
      const link = join(scratch, 'link');
      symlinkSync(realTop, link);

      const widget = join(link, 'a', 'b', 'index.js');
      const publishedRoot = realpathSync(link);

      expect(publishedRoot, `This case needs ${link} to resolve somewhere else.`).not.toBe(link);

      expect(() => startServer({ port: 0, widget, widgetRoot: link })).toThrow(
        new RegExp(escapeForRegExp(publishedRoot)),
      );
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('starts a server when the supplied root merely resolves elsewhere', async () => {
    // THE ADJACENCY CONTROL, and it is the one that keeps the fix from becoming a
    // refusal-on-any-difference. `safeJoin`'s own comment warns about exactly this:
    // on macOS the operating system's temporary directory is itself reached through a
    // platform link (`/var` → `/private/var`), so a fix that treated a resolution
    // difference as suspicious would refuse every run under a temporary directory
    // rather than failing visibly in one case.
    //
    // Two starts, because the first is only evidence on a platform whose temporary
    // directory resolves elsewhere. The second builds the difference explicitly with a
    // link of its own, so the control still says something everywhere.
    const scratch = mkdtempSync(join(tmpdir(), 'webnubs-conformance-adjacent-'));

    try {
      const dist = join(scratch, 'dist');
      mkdirSync(dist, { recursive: true });
      writeFileSync(join(dist, 'index.js'), 'export const suggestedTagName = null;\n');
      symlinkSync(dist, join(scratch, 'dist-link'));

      const plain = await startServer({ port: 0, widget: join(dist, 'index.js') });
      expect(plain.url).toMatch(/^http:\/\//);
      await plain.close();

      const throughLink = await startServer({
        port: 0,
        widget: join(scratch, 'dist-link', 'index.js'),
      });
      expect(throughLink.url).toMatch(/^http:\/\//);
      await throughLink.close();
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('refuses a widget root that cannot be resolved rather than throwing out of the precondition', () => {
    // A path that does not exist has no real path, and asking for one throws. Inside a
    // precondition block that is an exception escaping a check, which the caller's
    // abort path is not shaped to describe — the same shape as review finding WR-08's
    // first half, one level up. `safeJoin` already treats an unresolvable path as a
    // refusal inside the request handler; the preconditions now agree with it.
    const scratch = mkdtempSync(join(tmpdir(), 'webnubs-conformance-unresolvable-'));

    try {
      const dist = join(scratch, 'dist');
      mkdirSync(dist, { recursive: true });
      writeFileSync(join(dist, 'index.js'), 'export const suggestedTagName = null;\n');
      const missing = join(scratch, 'no-such-directory');

      expect(() =>
        startServer({ port: 0, widget: join(dist, 'index.js'), widgetRoot: missing }),
      ).toThrow(new RegExp(`${escapeForRegExp(missing)}[\\s\\S]*could not be resolved`));
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('refuses a widget root above the bound in startServer, whoever the caller is', () => {
    // The command line is not the only route to a served root: `@webnubs/conformance/server`
    // is a public entry point, so an embedder reaches `safeJoin` without passing through
    // `bin/cli.js` at all. Imported through the package's own specifier rather than by
    // relative path, because that is the route a programmatic caller takes.
    const widget = join(TRIVIAL_WIDGET, '1.0.0', 'index.js');
    const tooWide = dirname(dirname(dirname(widget))); // fixtures/, two above 1.0.0/

    expect(() => startServer({ port: 0, widget, widgetRoot: tooWide })).toThrow(
      new RegExp(`${escapeForRegExp(tooWide)}[\\s\\S]*${escapeForRegExp(dirname(widget))}`),
    );
  });
});
