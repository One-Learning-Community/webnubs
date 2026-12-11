// The host-supply contract as published, pinned by tier and by load-bearing phrase.
//
// WHAT THIS FILE PROTECTS. Phase 05.2 factored a two-sided contract across a mechanism
// pair (`MODULE-022` widget / `MODULE-023` host) plus one membership requirement per
// member, added registration and a generalised copy count (`MODULE-027`–`MODULE-029`),
// narrowed `MODULE-008`, and moved five rich-text obligations from the widget tier to the
// host tier. A requirement's `target` is the whole of who is bound by it. A `Target: host`
// line silently reverting to `widget` would leave the prose reading identically and would
// change who has to do the work — and it would change it in the direction that makes the
// specification look implemented, because this repository ships widgets and no host.
//
// NOTHING ELSE IN THIS REPOSITORY WOULD FAIL IF THAT HAPPENED, AND THE READER'S FIRST
// INSTINCT WILL BE THAT SOMETHING ALREADY DOES. It does not, for two independent reasons:
//
//   1. `pnpm gate:stability` SKIPS here. It diffs the published identifiers against the
//      last release tag, and this repository has no release tag, so the gate that exists
//      to catch identifier and record drift reports nothing at all.
//
//   2. `compareRecords` in `../src/extract.js` DOES NOT COMPARE `target`. It orders by
//      `section` then `ordinal` and reports added, removed and changed-text identifiers.
//      A record whose only change is its tier is, to that function, unchanged. So even
//      once a release tag exists, the stability gate would pass a silent tier change.
//
// `spec/coverage.json` would not catch it either: the join reads `target` only to bucket
// the summary line's counts, so a moved requirement moves a number and resolves exactly as
// it did before. That is a known protection gap, and
// this file is the compensating control for it.
//
// THE PHRASES ARE MATCHED AS SUBSTRINGS OF THE NORMATIVE TEXT, NEVER AS THE WHOLE OF IT.
// A whole-text expectation fails on a comma, and a test that fails on a comma gets its
// expectation re-pasted from the actual value rather than read — which converts a pin into
// a transcript. Each expectation below names one obligation the requirement has to keep
// carrying, chosen from the amended prose: a rewording that keeps the obligation is
// expected to keep the noun, and a rewording that drops the noun has dropped the
// obligation.
//
// WHY IT LIVES IN THE TOOLING PACKAGE. Its subject is `spec/requirements.json`, which is
// the artifact this package produces, and `published-content-language.test.js` and
// `coverage.test.js` already read it here. Nothing else in the repository may read `spec/`
// without opening an import edge that does not otherwise exist.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RFC2119 } from '../src/extract.js';

const REPO_ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** The published record set — the artifact `pnpm gate:requirements` regenerates. */
const published = JSON.parse(
  readFileSync(path.join(REPO_ROOT, 'spec', 'requirements.json'), 'utf8'),
);

const record = (id) => published.find((entry) => entry.id === id);

const TOPOLOGY = 'spec/protocol/03-module-topology.md';
const RICH_TEXT = 'spec/protocol/08-rich-text.md';

/**
 * Every record this revision created, re-targeted, amended, or deliberately left alone.
 *
 * `why` is in each row because it is what a failure has to say. "MODULE-023 target is
 * widget, expected host" tells a reader what moved; it does not tell them that the host
 * half of the supply mechanism has just become an obligation on the party that cannot
 * discharge it.
 */
const TIERS = [
  // The mechanism pair. Two blocks, one per side, stating one rule — so the pair only
  // means anything while the two targets differ.
  {
    id: 'MODULE-022',
    target: 'widget',
    file: TOPOLOGY,
    why: 'the widget half of the host-supply mechanism',
  },
  {
    id: 'MODULE-023',
    target: 'host',
    file: TOPOLOGY,
    why: 'the host half of the host-supply mechanism',
  },
  // Membership, admission, and version agreement. `MODULE-024` and `MODULE-025` bind this
  // specification and its editors rather than either running party, which is why they are
  // `specification` and why a drift to `host` would invent an obligation nobody can meet.
  {
    id: 'MODULE-024',
    target: 'specification',
    file: TOPOLOGY,
    why: 'the Markdown parser is a member of the set',
  },
  {
    id: 'MODULE-025',
    target: 'specification',
    file: TOPOLOGY,
    why: 'the four-bar admission test for joining the set',
  },
  {
    id: 'MODULE-026',
    target: 'host',
    file: TOPOLOGY,
    why: 'version agreement between a supplied module and the targeted specification',
  },
  // Registration and the generalised copy count.
  {
    id: 'MODULE-027',
    target: 'host',
    file: TOPOLOGY,
    why: 'a supplied module announces its own version to the page',
  },
  {
    id: 'MODULE-028',
    target: 'host',
    file: TOPOLOGY,
    why: 'one copy of every member per page, the general form of MODULE-006',
  },
  {
    id: 'MODULE-029',
    target: 'specification',
    file: TOPOLOGY,
    why: 'a conformance assertion counts each member, the general form of MODULE-007',
  },
  // The narrowed prohibition. It stayed `host` through the narrowing, which is the part
  // that is easy to lose: a requirement rewritten around what a scheme can resolve reads
  // like a statement about modules rather than about the party loading them.
  {
    id: 'MODULE-008',
    target: 'host',
    file: TOPOLOGY,
    why: 'the narrowed scheme-and-bytes prohibition',
  },
  // The generalised originals. Neither moved, and both are cited by
  // `EMITTABLE_REQUIREMENTS`, by `spec/coverage.json` and by conformance results that
  // already exist, so a tier change here would invalidate published verdicts.
  {
    id: 'MODULE-001',
    target: 'widget',
    file: TOPOLOGY,
    why: 'the substrate is a member, widget side',
  },
  {
    id: 'MODULE-005',
    target: 'host',
    file: TOPOLOGY,
    why: 'the substrate is a member, host side',
  },
  {
    id: 'MODULE-006',
    target: 'host',
    file: TOPOLOGY,
    why: 'one substrate copy per page, the instance MODULE-028 generalises',
  },
  {
    id: 'MODULE-007',
    target: 'specification',
    file: TOPOLOGY,
    why: 'the substrate copy count, the instance MODULE-029 generalises',
  },
  // The five that moved widget -> host. Each is an obligation on whoever supplies the
  // parser, and after an earlier change that is the host; leaving any of them on the widget tier
  // would oblige a widget to configure a tokenizer it no longer bundles.
  {
    id: 'TEXT-001',
    target: 'host',
    file: RICH_TEXT,
    why: 'raw markup is disabled in the tokenizer, not removed after parsing',
  },
  {
    id: 'TEXT-002',
    target: 'host',
    file: RICH_TEXT,
    why: 'the sanitiser route to TEXT-001 is closed',
  },
  {
    id: 'TEXT-004',
    target: 'host',
    file: RICH_TEXT,
    why: 'the supplied parser recognises no autolinks and no footnotes',
  },
  {
    id: 'TEXT-006',
    target: 'host',
    file: RICH_TEXT,
    why: 'no block-level node for an inline field',
  },
  {
    id: 'TEXT-007',
    target: 'host',
    file: RICH_TEXT,
    why: 'one tokenizer, two disabled sets, one shared vocabulary',
  },
  // The three that did not move, asserted deliberately. Staying put is a decision here
  // rather than an omission: TEXT-013 and TEXT-016 are the compensating control TEXT-001's
  // rationale names, and a control that followed the guarantee to the host would stop
  // being a control, because it is the widget-side renderer that makes a mis-supplied
  // parser fail loudly instead of leaking.
  {
    id: 'TEXT-008',
    target: 'widget',
    file: RICH_TEXT,
    why: 'the renderer half of the old TEXT-008, after the split',
  },
  {
    id: 'TEXT-013',
    target: 'widget',
    file: RICH_TEXT,
    why: 'the renderer dispatch is exhaustive over a closed vocabulary',
  },
  {
    id: 'TEXT-016',
    target: 'widget',
    file: RICH_TEXT,
    why: 'no markup string is constructed anywhere in the rendering path',
  },
  // The widened one, which also did not move.
  {
    id: 'TEXT-015',
    target: 'widget',
    file: RICH_TEXT,
    why: 'the unknown-node behaviour, widened to three and still never markup',
  },
];

describe('the published tier of every record this revision created or moved', () => {
  it('has a published record for every identifier it pins', () => {
    // ANTI-VACUITY, AND FIRST FOR THE REASON THE ANALOG STATES. Every expectation below
    // reads a field of a record found by identifier, so a record renumbered away would
    // make all of them throw on `undefined` — a stack trace where a sentence naming the
    // broken guarantee belongs. Named rather than counted: `expected 22 to be 23` sends
    // the reader back to compute which one.
    const missing = TIERS.filter((row) => record(row.id) === undefined).map((row) => row.id);

    expect(missing).toEqual([]);
  });

  it.each(TIERS)('$id is a normative $target obligation — $why', ({ id, target, file }) => {
    const pinned = record(id);

    expect(pinned).toBeDefined();
    expect(pinned.target).toBe(target);
    expect(pinned.normative).toBe(true);
    expect(pinned.source.file).toBe(file);
  });

  it('carries exactly one RFC 2119 keyword in each new record, and it is the recorded one', () => {
    // THE EXTRACTION TRAP, ASSERTED RATHER THAN REMEMBERED, over the eight identifiers
    // this phase minted. `extract` records the FIRST bolded RFC 2119 keyword in a
    // blockquote and silently ignores every later one, while the later one's SENTENCE
    // still flows into `text` — measured while building this gate, where a second bolded `MAY`
    // left `keyword` at `MUST` and every gate green. A second obligation arriving that
    // way is invisible to anything that branches on `keyword`, so the count has to be
    // taken over `text`.
    const minted = [
      'MODULE-022',
      'MODULE-023',
      'MODULE-024',
      'MODULE-025',
      'MODULE-026',
      'MODULE-027',
      'MODULE-028',
      'MODULE-029',
    ];

    const doubled = minted
      .map((id) => {
        const pinned = record(id);
        expect(pinned).toBeDefined();
        // `MUST NOT` contains `MUST`, so a text carrying only `MUST NOT` matches both.
        // The longest match wins, which is the same precedence `extract` applies.
        const appearing = RFC2119.filter(
          (word) =>
            pinned.text.includes(word) &&
            !RFC2119.some(
              (longer) => longer !== word && longer.includes(word) && pinned.text.includes(longer),
            ),
        );
        return { id, keyword: pinned.keyword, appearing };
      })
      .filter(({ keyword, appearing }) => appearing.length !== 1 || appearing[0] !== keyword);

    expect(doubled).toEqual([]);
  });
});

describe('TEXT-017 was never minted, and the ceiling arithmetic depends on that', () => {
  it('does not exist, because the parser half of TEXT-008 folded into TEXT-007', () => {
    // The change that minted the TEXT-0xx identifiers was permitted to mint `TEXT-017` only if folding the parser half of
    // `TEXT-008` into an existing host-targeted block would have forced a second bolded
    // RFC 2119 keyword into one blockquote. It did not: the clause attaches to
    // `TEXT-007`'s existing `MUST`. So `TEXT` totals sixteen and this phase's
    // `notYetAssertedCeiling` rose by eight rather than nine. A later edit that mints
    // `TEXT-017` owes the register an entry and the ceiling a line; this is where that
    // debt is announced rather than discovered by `gate:coverage` in somebody else's
    // branch.
    expect(record('TEXT-017')).toBeUndefined();

    const textIds = published.filter((entry) => entry.section === 'TEXT').map((entry) => entry.id);
    expect(textIds).toHaveLength(16);
  });
});

describe('the load-bearing phrases of the host-supply mechanism', () => {
  it('MODULE-022 bans the bundled copy AND the bundled fallback under one keyword', () => {
    const pinned = record('MODULE-022');
    expect(pinned).toBeDefined();

    // The fallback ban is the half that would be lost first, because a bundle that ships a
    // fallback passes every eye test: it imports the bare specifier, and the second copy
    // only appears on a page whose host forgot the import map. Folded into the single
    // `MUST NOT` rather than minted as a second block, so it has to be pinned inside this
    // text or it is pinned nowhere.
    expect(pinned.text).toContain(
      'or as a fallback for the case where the bare specifier does not resolve',
    );
    expect(pinned.text).toContain('imports it by bare specifier');
    expect(pinned.keyword).toBe('MUST NOT');
  });

  it('MODULE-023 requires an import map to a pinned immutable URL, not merely a supply', () => {
    const pinned = record('MODULE-023');
    expect(pinned).toBeDefined();

    // "A host must supply the module" would be satisfied by a bundler, a script tag, or a
    // mutable CDN alias. The mechanism is the whole requirement: an import map, a bare
    // specifier, and a URL that cannot change under the content that pinned it.
    expect(pinned.text).toContain('through an import map');
    expect(pinned.text).toContain('bare specifier to a pinned immutable URL');
  });

  it('MODULE-025 keeps all four admission bars, and keeps them conjunctive', () => {
    const pinned = record('MODULE-025');
    expect(pinned).toBeDefined();

    // Four bars, and the conjunction. A rewrite that dropped "all four of the following
    // hold" would leave four criteria a proposer could satisfy any one of, which is not
    // an admission test — it is a menu, and every widely-used library clears at least one
    // of these bars.
    expect(pinned.text).toContain('unless all four of the following hold');
    expect(pinned.text).toContain('it carries protocol semantics');
    expect(pinned.text).toContain('the duplication it would otherwise cause is material');
    expect(pinned.text).toContain('a plurality of widgets need it');
    expect(pinned.text).toContain('its interface can be frozen');
  });

  it('MODULE-027 names the registry the reference build actually publishes', () => {
    const pinned = record('MODULE-027');
    expect(pinned).toBeDefined();

    // The concrete name is in the specification on purpose (D-15): a derivation rule alone
    // would leave the spec and `packages/markdown/dist/parse.js` agreeing by convention,
    // and a convention is what drifts. `packages/markdown/test/registry-in-built-bytes.test.js`
    // pins the other end of the same string against the built bytes.
    expect(pinned.text).toContain('groutMarkdownVersions');
    // Appending, never replacing. A module that assigns reports one copy for any number of
    // copies and reports it as a pass, which is the failure mode the whole count exists to
    // detect.
    expect(pinned.text).toContain(
      'creating that array if it is absent and never replacing an array that already exists',
    );
  });

  it('MODULE-028 and MODULE-029 range over every member, not over the substrate', () => {
    const one = record('MODULE-028');
    const count = record('MODULE-029');
    expect(one).toBeDefined();
    expect(count).toBeDefined();

    // The generalisation is the entire content of both requirements — `MODULE-006` and
    // `MODULE-007` already say this about the substrate. A rewrite that narrowed either
    // back to the substrate would leave two identifiers restating two others and would
    // silently withdraw the parser from the copy count.
    expect(one.text).toContain('exactly one copy of each host-provided runtime module per page');
    expect(count.text).toContain('for each host-provided runtime module');
    // After instantiation, not after load: a member imported lazily on first render has
    // not arrived at any earlier point, so a count taken at load reports a zero that is
    // indistinguishable from a page that never used it.
    expect(count.text).toContain('after every widget on the page has been instantiated');
  });

  it('MODULE-003 to MODULE-007 say each widget substrate, not the substrate', () => {
    // A page can carry widgets on two substrates (Lit and Solid). The singular wording
    // made a host with two substrates conform by publishing, supplying and counting one.
    // Each requirement is pinned on the phrase that carries "each"; a rewrite back to the
    // singular drops the phrase, and with it the second substrate.
    const expected = {
      'MODULE-003': 'for each widget substrate its widgets declare',
      'MODULE-004': 'for each widget substrate its widgets declare',
      'MODULE-005': 'each widget substrate its widgets declare',
      'MODULE-006': "each widget substrate the page's widgets declare",
      'MODULE-007': "the copies of each widget substrate the page's widgets declare",
    };
    for (const [id, phrase] of Object.entries(expected)) {
      const pinned = record(id);
      expect(pinned, id).toBeDefined();
      expect(pinned.text, id).toContain(phrase);
    }
    // MODULE-004's obligation is the two ends, per substrate.
    expect(record('MODULE-004').text).toContain('at both ends');
  });

  it('MODULE-008 no longer forbids a scheme for failing to resolve a bare specifier', () => {
    const pinned = record('MODULE-008');
    expect(pinned).toBeDefined();

    // THE NARROWING, PINNED FROM BOTH SIDES. The requirement used to forbid blob and data
    // URLs on the ground that a module so served "cannot resolve the bare specifier that
    // clause 1 requires". That premise was measured false in the viewer harness spike: bare-specifier
    // resolution consults the importing DOCUMENT's import map, so a bare specifier
    // resolves from a blob and a RELATIVE one does not. The requirement now turns on
    // relative sub-imports, and the reference viewer's fetch-digest-blob-import path is
    // permitted rather than contradicted.
    expect(pinned.text).not.toContain('bare specifier');
    expect(pinned.text).toContain("that module's own relative sub-imports cannot resolve");

    // And the narrowing did not carry the verification away with it. Both branches sit
    // under one bolded keyword, so the bytes obligation has to be pinned inside this same
    // text; "whatever the URL scheme" is the clause that stops a future narrowing from
    // scoping verification to the schemes the first clause happens to name.
    expect(pinned.text).toContain(
      'whose bytes it has not verified against the manifest before they are evaluated',
    );
    expect(pinned.text).toContain('whatever the URL scheme');
  });
});

describe('the load-bearing phrases of the re-targeted rich-text records', () => {
  it('TEXT-001 still names the tokenizer configuration and the absent node', () => {
    const pinned = record('TEXT-001');
    expect(pinned).toBeDefined();

    // The two halves of the project's central security claim, and the distinction between
    // them is the claim. "The tree contains no raw markup" is satisfiable by a sanitiser.
    // "No node representing raw markup CAN appear, because the constructs are disabled in
    // the tokenizer" is a property of the parser's configuration and is provable rather
    // than patched. A re-target moved who owes it; nothing was permitted to soften it.
    expect(pinned.text).toContain("disabled in the tokenizer's configuration");
    expect(pinned.text).toContain('no node representing raw markup can appear in the parsed tree');
  });

  it('TEXT-002 still closes the post-parse route to satisfying TEXT-001', () => {
    const pinned = record('TEXT-002');
    expect(pinned).toBeDefined();

    // Named by an earlier change as the exact operative substring the re-target had to leave
    // untouched. Without it, TEXT-001 is satisfiable by the denylist model this project
    // rejects everywhere else.
    expect(pinned.text).toContain(
      'satisfy TEXT-001 by removing, rewriting, or escaping raw-markup nodes after parsing',
    );
  });

  it('TEXT-006 binds a supplied parser rather than a field', () => {
    const pinned = record('TEXT-006');
    expect(pinned).toBeDefined();

    // The subject was rewritten with the target, not just the `Target:` line. A field
    // cannot be the bearer of a host obligation, so "a `markdown-inline` field MUST NOT
    // produce..." over `Target: host` would have named nobody at all.
    expect(pinned.text).toContain('A host-supplied parser');
    expect(pinned.text).toContain('block-level node');
  });

  it('TEXT-007 carries the parser half that the TEXT-008 split folded into it', () => {
    const pinned = record('TEXT-007');
    expect(pinned).toBeDefined();

    // The clause that made minting `TEXT-017` unnecessary. It attaches to TEXT-007's
    // existing `MUST`; if it were ever lifted back out, the empty-input obligation would
    // belong to nobody and `TEXT-008` would be back to straddling the parser/renderer
    // boundary under one `Target:` line.
    expect(pinned.text).toContain('one tokenizer configured with two different sets');
    expect(pinned.text).toContain(
      'yielding a tree with no content nodes for input that is empty or contains only whitespace',
    );
  });

  it('TEXT-015 admits the loud refusal and still forbids markup', () => {
    const pinned = record('TEXT-015');
    expect(pinned).toBeDefined();

    // WIDENED, NOT LOOSENED, AND THE TEST IS THAT BOTH HALVES ARE HERE. The refusal was
    // admitted because the Markdown renderer (`packages/markdown-dom/src/render.js`) already raises — the
    // requirement moved to the code rather than the code to the requirement. The invariant
    // that makes the widening safe is the closing clause: three permitted behaviours, and
    // markup is not one of them.
    expect(pinned.text).toContain('render nothing');
    expect(pinned.text).toContain("render the node's text content as escaped literal text");
    expect(pinned.text).toContain('refuse to render by raising an error the host reports');
    expect(pinned.text).toContain('never markup');
  });
});
