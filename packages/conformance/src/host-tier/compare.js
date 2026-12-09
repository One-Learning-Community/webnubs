// The one comparison the host tier grades a host's answer with — structural, not textual.
//
// This module exists because the tier used to compare two JSON documents by their
// serialised TEXT, at six sites across `migrate.js` and `authoring.js`, each of the form
// `quote(got) !== quote(want)`. JSON object key order is not semantically significant.
// A host that round-trips a config through a map returns the same document with its keys
// in a different order — Go's `encoding/json` sorts map keys, and several serialisers
// reorder — and the tier reported that as the host having returned the WRONG config.
//
// The measurement, reproduced against subjects that were the REFERENCE implementations
// wrapped in a re-ordering serialiser and nothing else:
//
//   packages/migrate/bin/cli.js + reversed keys   -> fail MIGRATE-024, MIGRATE-032  (13/15)
//   apps/studio-harness/bin/cli.js + sorted keys  -> fail MIGRATE-033, MIGRATE-044  (10/12)
//
// Four fails against four correct hosts. That is the project's own thesis — any developer,
// any toolchain — falsified inside the artifact that exists to defend it. And the sharper
// half of the finding: a sorted-key host passed all fifteen migration verdicts only by
// luck, because every `expect.config` in `MIGRATE_RUNNER_CASES` happens to be alphabetical.
// One new case with a non-alphabetical expected config would have turned that into a
// failing verdict for every Go host, with no warning.
//
// ── THE ASYMMETRY IS THE WHOLE DESIGN ──
//
// OBJECT KEY ORDER IS INSIGNIFICANT. ARRAY ORDER IS SIGNIFICANT. That is a property of JSON
// itself, not a citation: `{"a":1,"b":2}` and `{"b":2,"a":1}` are the same document, and
// `["a","b"]` and `["b","a"]` are two documents. A config carrying an answer list is the
// everyday case — reordering it changes what the content says — so a comparison that sorted
// arrays would be an order-insensitive comparison of an order-sensitive observable, which is
// the same class of defect in the other direction.
//
// WHAT THIS COMPARATOR DOES NOT DECIDE is whether any PARTICULAR array's order is normative.
// An earlier version of this paragraph claimed `13-migrations.md` §17 gave the `warnings`
// array a meaningful order; it does not. §17 is MIGRATE-046 — "make the applied chain
// available … including each applied step's changelog and its lossy flag" — and it is silent
// on ordering, as is every other normative line in that document. The only ordering prose is
// §6's rationale, marked non-normative. So a grader that wants to compare two warnings arrays
// as SETS must do that itself, on top of this; `migrate-chain.js` does, and states why at the
// site. Reading order-sensitivity out of this module and into a requirement is how a
// conformant host that lists its latest step first gets failed.
//
// ── WHAT `quote()` IS FOR AFTER THIS CHANGE ──
//
// The second measurement: `quote()` clips at `QUOTE_CAP` (600 characters), and was then
// used on BOTH SIDES of an equality test. Two values differing only past character 600
// rendered identically, so `quote(a) === quote(b)` awarded a PASS the tier had never
// observed — a forged verdict inside the grader. `quote()` survives, and its job is now
// exactly one thing: DETAIL TEXT A PERSON READS, so an operator can see which two
// documents differed. It must never appear on both sides of a comparison again.
//
// ── NO DEPENDENCY, DELIBERATELY ──
//
// This is a dozen lines of `Object.is`, `Array.isArray`, `Object.keys` and `Object.hasOwn`.
// A package for it would enter the published tarball of a suite whose whole pitch is that a
// third party can run it with one command. The module imports nothing, and a test asserts
// that it imports nothing.
//
// ── EVERY VALUE HERE CAME OFF A WIRE ──
//
// `callAdapter` guarantees only a non-array object with a recognised `outcome`; every other
// member of a host's answer is untrusted in type, depth and size. Two consequences are in
// the code below rather than in a comment:
//
//   - ONLY OWN ENUMERABLE KEYS ARE READ, via `Object.keys` and `Object.hasOwn`. A
//     prototype-polluted answer cannot manufacture equality through an inherited member.
//   - THE RECURSION IS BOUNDED. A host answer is a value a subprocess printed as JSON, so
//     a cycle cannot arrive over the wire — but a guard costing one comparison is cheaper
//     than a stack overflow that ends the run with no verdict for ANY requirement. Past the
//     limit the answer is `false`: unequal, never "equal because we stopped looking".

/**
 * How deep the comparison will walk before giving up and reporting unequal.
 *
 * A depth limit rather than a seen-set: the values compared here are configs and warnings
 * entries a few levels deep, so any depth past this is either a cycle or an answer no
 * expected value could match anyway. 64 is far past anything `cases.js` expects and far
 * short of the stack.
 */
const MAX_DEPTH = 64;

/**
 * Are two host-supplied values the same value, structurally?
 *
 * Object key order is insignificant; array order is significant. Scalars compare by
 * `Object.is`, so `NaN` equals `NaN` and `0` does not equal `-0` — stating the scalar rule
 * by naming the function removes the ambiguity rather than leaving it to `===`.
 *
 * @param {unknown} a one value
 * @param {unknown} b the other
 * @param {number} [depth] internal — how deep this call already is
 * @returns {boolean} true only if the two are structurally the same value
 */
export const sameValue = (a, b, depth = 0) => {
  if (Object.is(a, b)) return true;
  if (depth >= MAX_DEPTH) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    // An array never equals an object with matching numeric keys: `[1]` is not `{0:1}`.
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    return a.every((item, index) => sameValue(item, b[index], depth + 1));
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key], depth + 1));
};
