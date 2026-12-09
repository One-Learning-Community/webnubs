// What the harness is allowed to serve, computed from what the operator typed.
//
// This lives in `src/` rather than in `bin/cli.js` for one reason: `bin/cli.js` ends
// with a bare top-level `await main()`, so importing it runs a conformance run. A
// function whose return value decides which directory an unauthenticated HTTP
// listener publishes is a security boundary, and a security boundary has to be
// reachable by a test.
//
// THE BOUND IS MEASURED FROM THE WIDGET, NOT FROM THE DISK. An earlier version of
// this file refused only a shared directory that was the filesystem root, which
// bounds the widening by distance from the root rather than by distance from the
// thing the operator actually pointed at. Under that rule
// `commonAncestor(['/Users/alice/w/index.js', '/Users/bob/v2/index.js'])` returned
// `/Users`, and two paths in different top-level subdirectories of one home
// directory returned that home directory — both real, both non-empty, both
// non-root, and both a directory nobody named. The 2026-08-14 verification
// reproduced exactly those two values against this code. A distance from the root
// says nothing about how much of a machine a directory contains; a distance from
// the widget does.
//
// THIS FILE IS LEXICAL BY DESIGN AND TOUCHES NO FILESYSTEM, AND THAT IS A CALLER
// OBLIGATION RATHER THAN AN OMISSION. The reason is the same one that put the function
// here in the first place: a boundary that decides what an unauthenticated listener
// publishes has to be reachable by a test, and a computation that resolved its own
// arguments could only be tested against directories that exist on the machine running
// the test. The two live reproductions above are literal paths for exactly that reason.
//
// The consequence is that the directory this function names is only the directory the
// listener publishes if the caller resolved the paths first — the harness serves what
// `safeJoin` in `src/server.js` resolves, and that function resolves both of its sides.
// A caller passing unresolved paths gets a bound measured on one directory while
// another is served, which is review finding WR-01. `bin/cli.js` discharges the
// obligation before it builds the array; `startServer` discharges it again for its own
// preconditions, because it has its own callers.

import { dirname, sep } from 'node:path';

/**
 * How far above the widget module's own directory a served root may sit.
 *
 * One, and the number is argued rather than asserted. One level is exactly the shape
 * the command line documents and the coexistence check needs: two *pinned* builds of
 * one widget live at two immutable URLs, which in practice means two sibling version
 * directories under one parent, so a run comparing them needs that parent and nothing
 * wider. A sidecar ships beside the module it registers, which needs no widening at
 * all. Everything past one level is a directory the operator did not name, and the two
 * cases the verification reproduced — a top-level user directory and a home directory
 * — look entirely ordinary from a command line while containing everything the running
 * user can read.
 *
 * There is deliberately no flag to widen it. A flag to publish more of your disk is a
 * flag somebody copies out of a README, which is the same argument this package already
 * makes for the non-loopback bind being an environment variable rather than a flag.
 */
export const MAX_LEVELS_ABOVE_WIDGET = 1;

/**
 * The deepest directory containing all the given files, or `null` to refuse.
 *
 * THE FIRST ELEMENT IS THE WIDGET MODULE. Every other element is a file the operator
 * additionally named — a `--compare` build, a `--sidecar`. The bound is measured from
 * the first element's own directory, so a caller who passes them in another order gets
 * a bound measured from the wrong file and no error saying so. `bin/cli.js` already
 * builds the array in that order; this comment is what keeps it that way.
 *
 * A refusal is not an error condition in the paths — it is the answer that no directory
 * containing all of them is one the operator can be said to have named. Serving such a
 * directory publishes files nobody asked for, so the honest return value is "there is no
 * such directory" rather than the widest one that happens to exist.
 *
 * Three refusals, and none subsumes the others:
 *
 *   1. The paths share nothing. `/a/x.js` and `/b/y.js` agree only on the leading empty
 *      segment, which is the root spelled as a prefix.
 *   2. The shared directory is a filesystem root. The directory of `/index.js` is `/`,
 *      which splits to two segments — both empty. That satisfies a segment count, and
 *      it also satisfies any *distance* bound, because a module sitting at the root has
 *      a directory zero levels above itself. Still the root, still refused.
 *   3. The shared directory is further above the widget module's own directory than
 *      `MAX_LEVELS_ABOVE_WIDGET` allows. This is the condition the first two miss: a
 *      home directory is real, non-empty, and not a root.
 *
 * On Windows the first two hold for the same reason they do elsewhere: paths on two
 * different drives share no leading segment at all, and a module at `C:\` has a
 * directory of one drive segment and one empty one. Both refuse, both because the
 * answer would otherwise be a drive root.
 *
 * THE PATHS MUST ALREADY BE RESOLVED. This function compares text and never asks the
 * filesystem anything, so two names for one directory are two directories to it. The
 * value it returns is handed to a listener that reads through links, which makes
 * resolution the caller's job — and a pure function whose correctness depends on a
 * caller obligation has to say so, or the next caller will not know there is one.
 *
 * @param {string[]} paths Absolute, already-resolved file paths. The first is the
 *   widget module.
 * @returns {string|null} The shared directory, or `null` if there is not one.
 */
export function commonAncestor(paths) {
  // No paths, no directory. Destructuring an empty array used to throw a TypeError out
  // of a pure path computation, which the single call site's abort path is not shaped to
  // describe (review finding WR-08).
  if (!Array.isArray(paths) || paths.length === 0) return null;

  const segmented = paths.map((path) => dirname(path).split(sep));
  const [first, ...rest] = segmented;
  let shared = first.length;
  for (const other of rest) {
    let index = 0;
    while (index < shared && index < other.length && first[index] === other[index]) index += 1;
    shared = index;
  }

  // Refusal 1: the count catches paths that share nothing.
  const MIN_SEGMENTS = 2; // the leading empty segment, plus at least one real directory
  if (shared < MIN_SEGMENTS) return null;

  // Refusal 2: the emptiness check catches what a count cannot see — the widget module
  // itself sitting at a filesystem root. Not subsumed by refusal 3: such a module's
  // directory is zero levels above itself, so every distance bound is satisfied while
  // the answer is still the root.
  if (typeof first[1] !== 'string' || first[1] === '') return null;

  // Refusal 3: the distance from the widget module's own directory, which is what the
  // other two do not measure.
  if (first.length - shared > MAX_LEVELS_ABOVE_WIDGET) return null;

  return first.slice(0, shared).join(sep);
}
