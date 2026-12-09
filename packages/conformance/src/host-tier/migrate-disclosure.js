// MIGRATE-026: what a warnings entry may not disclose about the machine the runner ran on.

import { pass } from '../assertions/support.js';
import { QUOTE_CAP, failing, quote, serialise } from './migrate-verdicts.js';

/**
 * What MIGRATE-026 searches a warnings member for, declared once and named.
 *
 * SHAPES, NOT THE CORPUS'S OWN PLANTS ALONE. A grader built from the literal strings the corpus
 * plants measures "did you echo OUR string back" under a verdict claiming it looked for stack
 * traces, exception objects and file system paths — while `/srv/grout/private/records.js`, a
 * stack nested one key deep, `C:\grout\private\records.js` and a `fileName`/`lineNumber` pair
 * all pass.
 *
 * NOTHING HERE IS HARVESTED FROM THIS MACHINE: every pattern is a shape written in this file, so
 * what the grader looks for is known exactly and does not vary with the checkout. Each is
 * searched against `serialise(member)`, the whole member flattened, so a disclosure nested at
 * any depth is reached — a `stack`/`error` check over top-level keys misses the same object one
 * key down.
 *
 * WHAT THIS DOES NOT CLAIM: it recognises the shapes below, not every way a host could disclose.
 * A bare relative path, or an internal identifier that is not path-shaped, is not caught — and
 * the pass sentence says so rather than claiming the requirement.
 */
const MIGRATE_DISCLOSURE_PATTERNS = Object.freeze([
  // The corpus's OWN plants, kept as exact substrings and listed first. The shape patterns below
  // require a delimiter before a path, so an ordinary word ending in "var" is not a finding —
  // but a real disclosure is often concatenated straight onto other text, so the literals are
  // what keep the shapes below from NARROWING anything.
  Object.freeze({ label: 'the planted records path', pattern: /\/var\/lib\/grout/ }),
  Object.freeze({ label: 'an indented stack frame', pattern: / {4}at / }),
  Object.freeze({
    // A ROOT THE HOST OWNS, NOT ANY ABSOLUTE SEGMENT — BECAUSE A JSON POINTER IS ONE.
    // `serialise` flattens the whole member, so the leading `"` of any string value satisfies
    // the delimiter class, and `/[A-Za-z0-9._-]+/` then matches every JSON Pointer there is.
    // Pointers are not exotic here: they are the idiom this tier uses to name a location
    // inside a config (`authoring.js`'s `pointersOf`, `itemPointer`), and MIGRATE-027 gives a
    // host a direct reason to name the offending location. `{"pointer":"/answers/0"}` was
    // failed as "the layout of somebody else's server", with the author's own content pointer
    // quoted back as the evidence — a security requirement denied to a correct implementation.
    //
    // TWO KINDS OF ROOT, TWO RULES (round 7's R7-01). Requiring a further separator or an
    // extension under EVERY root stopped `/data/0` and also stopped `/etc/passwd`, `/root/.ssh`,
    // `/usr/bin`, `/srv/grout` and `/home/alice` — the most obvious disclosures there are.
    //
    // The roots below are where a host keeps its own system and users. They are caught on the
    // root and one segment, unless that segment is a bare array index: `/home/0` is a pointer
    // shape and nothing on a disk is named that way. ACCEPTED COST: a pointer whose first key
    // spells one of these roots and whose second is a word (`/home/title`) is now flagged. A
    // config keyed that way is rare; a missed `/etc/passwd` is the requirement not graded.
    label: 'a POSIX absolute path',
    pattern:
      /(?<lead>^|[\s"'(:,[])\/(?:usr|var|home|opt|srv|etc|tmp|root|proc|Users|private|mnt|node_modules)\/(?!\d+(?:["/\s]|$))[A-Za-z0-9._-]+/,
  }),
  Object.freeze({
    // The roots a container layout uses AND a config plausibly uses as a key (`/data/0`). These
    // keep the stricter rule: a further segment and then another separator or a file extension,
    // which `/data/0` has neither of.
    label: 'a POSIX absolute path',
    pattern:
      /(?<lead>^|[\s"'(:,[])\/(?:app|data|workspace)\/[A-Za-z0-9._-]+(?:\/|\.[A-Za-z0-9]{1,6})/,
  }),
  Object.freeze({ label: 'a Windows drive path', pattern: /[A-Za-z]:\\\\/ }),
  // FRAME COORDINATES, NOT THE WORD "at". `/\bat [^\s"]+ \(/` matches ordinary English — a host
  // whose reason reads "the transform gave up at step (2) of the chain" is then FAILED with its
  // own prose quoted back as a stack frame, and a tier accusing a correct implementation costs
  // more than one missing a leak. A path-like token carrying :line:column is what a frame
  // actually looks like and is not a shape prose produces.
  Object.freeze({ label: 'stack-frame coordinates', pattern: /[/\\][^\s"]*:\d+:\d+/ }),
  Object.freeze({ label: 'a stack-trace member', pattern: /"(stack|stackTrace)"\s*:/ }),
  Object.freeze({
    // OBJECT-SHAPED, OR CARRYING A FRAME. `/"error"\s*:/` fires on the key name whatever the
    // value is, so an entry carrying `error: "Timeout"` — neither a stack trace, nor an object,
    // nor a path — is failed for nothing. A string under a key spelled `error` is left to the
    // path and frame patterns above, which is where a string disclosure would show.
    label: 'an exception object',
    pattern: /"(error|exception)"\s*:\s*\{/,
  }),
  Object.freeze({
    label: 'a source-location member',
    pattern: /"(fileName|lineNumber|columnNumber)"\s*:/,
  }),
]);

/**
 * The EARLIEST disclosure in `text`, with where it sits, or null.
 *
 * Earliest in the text, not first in the pattern list. A member carrying a stack member at
 * character 10 and a path at character 900 is one the operator should be shown at 10; returning
 * on the first pattern that happens to match reports the right verdict beside the wrong
 * quotation.
 *
 * The reported offset SKIPS THE LEADING DELIMITER the path patterns require, so it points at
 * the disclosure rather than at the quote or space in front of it. The delimiter is the named
 * group `lead`, and only the path patterns have one: the member patterns capture a KEY NAME in
 * their first group, and skipping that put `"stack"` at 1 down as 6 (round 7's R7-04). That also keeps the
 * comparison fair: a delimiter-prefixed pattern would otherwise match one character earlier
 * than a bare literal covering the same text and win every tie on a technicality. Ties keep
 * list order, so the corpus's own literals still take precedence where they overlap a shape.
 */
export const disclosureIn = (text) => {
  let earliest = null;
  for (const { label, pattern } of MIGRATE_DISCLOSURE_PATTERNS) {
    const found = pattern.exec(text);
    if (found === null) continue;
    const at = found.index + (found.groups?.lead?.length ?? 0);
    if (earliest === null || at < earliest.at) earliest = { label, at };
  }
  return earliest;
};

/**
 * The grader for the one identifier that reads a member for what it gave away.
 *
 * @param {ReturnType<import('./migrate-scope.js').createScope>} scope
 */
export const disclosureGraders = (scope) => {
  const { contributingCases, gradableMembers, unionRead } = scope;

  return {
    'MIGRATE-026': () => {
      // THE SCAN RUNS BEFORE THE EMPTY-UNION GUARD, AND THE ORDER IS LOAD-BEARING. This
      // detection reads raw members, so it fires on a run where nothing is readable as an entry:
      // a host whose only output is `warnings: ["… /var/lib/grout/… "]` has disclosed a path and
      // produced no entry, and asking "is there a readable union?" first reports it as
      // unobserved while the disclosure sits in the answer. Every MEMBER is searched, not every
      // entry — a disclosure does not become safe by arriving as a string — so the operand is
      // `gradableMembers`, exactly as the renderer is `serialise` rather than `quote`.
      const leaks = gradableMembers()
        .map((member) => ({
          ...member,
          found: disclosureIn(serialise(member.warning)),
        }))
        .filter(({ found }) => found !== null);
      if (leaks.length > 0) {
        // NAME WHERE IT IS, AND SHOW IT. `quote` clips at `QUOTE_CAP`, so for a path planted
        // past that offset the verdict would be a `fail` sitting beside 600 characters of
        // padding containing no path — detection fixed and actionability left behind.
        const first = leaks[0];
        const text = serialise(first.warning);
        const { label, at } = first.found;
        const window =
          `The disclosure is ${label}, at character ${at} of the serialised member` +
          `${at > QUOTE_CAP ? `, past the ${QUOTE_CAP}-character display clip above` : ''}: ` +
          `…${text.slice(Math.max(0, at - 60), at + 120)}…`;
        return failing(
          'MIGRATE-026',
          `${leaks.length} warnings member(s) disclosed the runner's own environment. ` +
            `First: case "${first.from}" reported ${quote(first.warning)}\n\n${window}`,
        );
      }
      const empty = unionRead('MIGRATE-026');
      if (empty !== null) return empty;
      // CLAIM ONLY WHAT WAS SEARCHED FOR. An operator reading a pass detail is reading the
      // tier's account of what it observed, so an unverified clause in it is a false report
      // rather than colour.
      return pass(
        'MIGRATE-026',
        `Case "no-leakage" raises an error dressed with a stack frame and a file system ` +
          `path, and no warnings member from any case that answered matched any of them: ` +
          `${[...new Set(MIGRATE_DISCLOSURE_PATTERNS.map(({ label }) => label))].join('; ')}. Every ` +
          `member was searched whole and at any depth, at any offset. WHAT THIS DOES NOT ` +
          `CLAIM: those shapes are what the tier recognises, not every way a runner could ` +
          `disclose. A RELATIVE path (\`records/private.js\`), an absolute path under a root ` +
          `this tier does not recognise (\`/alpha/beta/gamma\`), a bare host or user name, a ` +
          `port, or any internal identifier that is not path-shaped or frame-shaped is NOT ` +
          `caught here. The absolute-path shape is deliberately anchored on a root the HOST ` +
          `owns rather than on any leading slash, because a JSON Pointer naming a location in ` +
          `the author's own config (\`/answers/0\`) is absolute and path-shaped and discloses ` +
          `nothing — failing it would deny this requirement to a correct implementation. A ` +
          `bare path under a system or user root (\`/etc/passwd\`, \`/home/alice\`) is caught; ` +
          `under \`/app\`, \`/data\` and \`/workspace\`, which a config can also use as keys, ` +
          `only a path with a further separator or a file extension is. ` +
          `Cases read: ${contributingCases()}.`,
      );
    },
  };
};
