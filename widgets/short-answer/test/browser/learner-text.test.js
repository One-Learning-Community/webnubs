// The learner's own text, over a corpus of the constructs a Markdown parser would change.
//
// `element.test.js` drives ONE case of this — angle brackets and an ampersand — and asserts
// both halves of it in a single test, because either half alone is satisfiable by a broken
// widget. This file is that case widened into a corpus and then given its structural half.
//
// ── WHY A CORPUS AND NOT ONE STRING ──
//
// "The learner's answer is not parsed" is a claim about something that did NOT happen, and a
// single input can only ever fail to be transformed in one way. Each string below is a
// construct the Markdown tier is built to transform: emphasis markers, a link, inline code
// fences, a heading marker, a list marker, an entity reference. If any of them arrives
// altered — in the payload or on the page — the learner's text is on a path it must not be
// on, and WHICH one arrives altered says which path it got onto. A single angle-bracket case
// would catch an escaper and miss a parser.
//
// ── ONE CONSTRUCT IS ABSENT, AND ITS ABSENCE WAS MEASURED RATHER THAN CHOSEN ──
//
// A multi-line fenced code block cannot be driven through this widget at all, and not because
// of anything this widget does. The control is `<input type="text">`, whose value sanitisation
// strips line breaks: measured in Chromium during this plan, assigning `'a\nb'` and reading
// `.value` back returns `'ab'`. So a newline case would assert the PLATFORM's sanitiser and
// then attribute the result to the widget. The fence characters are driven on one line
// instead, which is the part of the construct that could reach a parser.
//
// ── WHAT THE STRUCTURAL HALF ADDS THAT THE BROWSER HALF CANNOT ──
//
// The cases above are about the strings that were driven. The scan at the foot of this file is
// about the strings that were not: it reads the module's own source and shows there is no path
// from a learner value to a markup sink AT ALL, so a construct nobody thought to put in the
// corpus is covered by the same argument. Both halves are here rather than split across files
// because they are one claim, and a reader who finds only one of them will believe the claim
// is narrower or broader than it is.
//
// The source is read through Vite's `?raw` import rather than through `node:fs`, which is not
// available in a browser project. It is the same bytes: `?raw` is resolved at transform time
// against the file on disk.

import { describe, expect, it } from 'vitest';

import ELEMENT_SOURCE from '../../src/index.js?raw';
import STATE_SOURCE from '../../src/state.js?raw';
import STYLES_SOURCE from '../../src/styles.js?raw';
import { all, answer, mount, one, questionConfig, recordingHost } from './fixture.js';

/** The source with its comments removed, so a scan matches code and never the argument for it. */
const stripComments = (source) =>
  source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');

/**
 * The module's code, comments removed.
 *
 * THIS SCAN CANNOT RUN ON RAW TEXT, and on this module in particular. `src/index.js` explains
 * at length why the learner's answer never goes through the Markdown tier — naming every sink
 * it must not reach, in prose, repeatedly. A scan of the raw source would match the
 * EXPLANATION and report the module as violating the rule it documents.
 */
const ELEMENT_CODE = stripComments(ELEMENT_SOURCE);

/** The markup paths a learner's string must never reach. */
const MARKUP_SINKS = [
  'parseBlock',
  'parseInline',
  'renderMarkdown',
  'block',
  'inline',
  'unsafeHTML',
];

/**
 * Expressions that hold, or produce, the learner's own string.
 *
 * `this.recorded` is the submitted answer as the template reads it, and `.value` is how it is
 * read off the live control. Both spellings are listed because the value is copied once at
 * submission and a violation could be written against either end of that copy.
 */
const LEARNER_VALUE_TOKENS = ['this.recorded', '.value', 'recordResponse'];

/**
 * Every markup-sink call in a module, with the text of its arguments.
 *
 * Reads forward from each call and balances parentheses rather than matching to the next `)`,
 * because the one real call site in this module is `renderMarkdown(parseBlock(source), …)` —
 * a nested call, which a lazy pattern would truncate at the inner closing bracket and then
 * report as taking no arguments at all.
 *
 * @param {string} code Comment-stripped source.
 * @returns {Array<{sink: string, args: string}>}
 */
function sinkCalls(code) {
  const calls = [];
  for (const sink of MARKUP_SINKS) {
    const opening = new RegExp(`\\b${sink}\\s*\\(`, 'g');
    let match = opening.exec(code);
    while (match !== null) {
      let depth = 1;
      let at = match.index + match[0].length;
      const from = at;
      while (at < code.length && depth > 0) {
        if (code[at] === '(') depth += 1;
        if (code[at] === ')') depth -= 1;
        at += 1;
      }
      calls.push({ sink, args: code.slice(from, at - 1) });
      match = opening.exec(code);
    }
  }
  return calls;
}

/**
 * Markup-sink calls whose arguments mention a learner value.
 *
 * A DIRECT-FLOW CHECK, AND ITS REACH IS STATED RATHER THAN OVERSOLD. It sees a learner value
 * handed to a sink; it would not see one first assigned to a local and then handed over. That
 * is not the whole guarantee and is not meant to be — the closed-set case below is, and this
 * one is the cheap check that fails first and most legibly when somebody writes the obvious
 * violation.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]} One description per violation.
 */
function directLearnerTextIntoMarkup(code) {
  return sinkCalls(code)
    .filter(({ args }) => LEARNER_VALUE_TOKENS.some((token) => args.includes(token)))
    .map(({ sink, args }) => `${sink}(${args.trim()})`);
}

/**
 * The corpus: constructs the Markdown tier exists to transform.
 *
 * @type {ReadonlyArray<{what: string, typed: string}>}
 */
const CORPUS = Object.freeze([
  { what: 'angle brackets and an ampersand', typed: '5 < 7 & <b>bold</b> & <img src="x">' },
  { what: 'an asterisk pair', typed: 'It is *lower*, not **higher**.' },
  { what: 'a Markdown link', typed: 'See [the table](https://example.invalid/boiling) for it.' },
  { what: 'backtick fences', typed: 'Use `pressure` — or ```pressure``` if you prefer.' },
  { what: 'a heading and a list marker', typed: '# Answer - because the pressure is lower' },
  { what: 'an entity reference', typed: 'Pressure &lt; 1 atm &amp; the boiling point drops' },
  { what: 'characters outside ASCII', typed: 'À 100 °C — 水は沸騰する 🌡' },
]);

describe('short-answer-learner-text-verbatim', () => {
  // HALF ONE OF THE PROPERTY: what the learner typed is what the payload carries. A widget that
  // escaped the string on the way in would render it safely and report something the learner
  // did not type — a report of an answer nobody gave, which no downstream system could detect.

  for (const { what, typed } of CORPUS) {
    it(`short-answer-learner-text-verbatim carries ${what} into the payload byte for byte`, async () => {
      const host = recordingHost();
      const element = await mount(questionConfig());

      await answer(element, typed);

      const responded = host.events.filter((event) => event.verb === 'item.responded');
      expect(responded).toHaveLength(1);
      expect(responded[0].payload.response).toBe(typed);

      // Asserted as a length as well as an equality, because the failure this most guards
      // against — an escaper — produces a LONGER string that a sloppy comparison against a
      // normalised form could still accept.
      expect(responded[0].payload.response).toHaveLength(typed.length);

      host.detach();
      element.remove();
    });
  }

  it('short-answer-learner-text-verbatim would notice a payload that had been altered', async () => {
    // ANTI-VACUITY. Every case above has the form "the payload equals the string", which would
    // also hold if the corpus were all inert. This asserts that the comparison discriminates:
    // the SAME assertion against a deliberately escaped form of a corpus string must fail.
    const host = recordingHost();
    const element = await mount(questionConfig());
    const typed = '5 < 7 & <b>bold</b> & <img src="x">';

    await answer(element, typed);

    const [recorded] = host.events.filter((event) => event.verb === 'item.responded');
    const escaped = typed.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    expect(escaped).not.toBe(typed);
    expect(recorded.payload.response).not.toBe(escaped);

    host.detach();
    element.remove();
  });
});

describe('short-answer-no-markdown-path', () => {
  // HALF TWO OF THE PROPERTY: what the learner typed comes back onto the page as CHARACTERS.
  // A widget that carried the string faithfully into the payload and then parsed it on the way
  // back would report correctly and put an element on the page — which is the actual attack,
  // and it passes every assertion in the block above.

  for (const { what, typed } of CORPUS) {
    it(`short-answer-no-markdown-path renders ${what} as text and creates no element from it`, async () => {
      const host = recordingHost();
      const element = await mount(questionConfig());

      await answer(element, typed);

      const rendered = one(element, '.recorded-answer');

      // POSITIVE: the exact characters are present, as text.
      expect(rendered.textContent).toBe(typed);
      const text = [...rendered.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.data)
        .join('');
      expect(text).toBe(typed);

      // NEGATIVE, OVER NODE TYPES RATHER THAN A NODE COUNT. Lit delimits a binding with a
      // COMMENT marker, so the child list of a text binding is `[#comment, #text]` — two
      // nodes. `toHaveLength(1)` looks tighter and is simply wrong about what a text binding
      // IS in the DOM, and the only way to satisfy it would be to delete the binding. The
      // claim the property needs is that NO ELEMENT NODE exists here: a markup path produces
      // an element, whatever else surrounds it.
      const nodeTypes = [...rendered.childNodes].map((node) => node.nodeType);
      expect(nodeTypes).not.toContain(Node.ELEMENT_NODE);
      expect(nodeTypes).toContain(Node.TEXT_NODE);
      expect(rendered.children).toHaveLength(0);

      host.detach();
      element.remove();
    });
  }

  it('short-answer-no-markdown-path creates none of the elements the corpus would parse into', async () => {
    // Asserted over the WHOLE shadow root rather than inside the confirmation region alone,
    // because the failure guarded against is a markup path ANYWHERE on the learner's string —
    // an attribute interpolation, a diagnostic, a "preview" that makes the answer look nicer.
    // The author's prompt contains `**lower**`, so `strong` is legitimately present and is
    // excluded from this list; none of the tags below appears in the prompt.
    const host = recordingHost();
    const element = await mount(questionConfig());

    for (const { typed } of CORPUS) await answer(element, typed);

    for (const tag of ['b', 'img', 'a', 'code', 'pre', 'h1', 'li', 'ul', 'em']) {
      expect(all(element, tag)).toHaveLength(0);
    }

    // The control: the AUTHOR's Markdown did parse, in the same shadow root, in the same run.
    // Without this the block above would pass just as well against a widget that had no
    // Markdown tier at all, and the claim being made is that one path parses and the other
    // does not.
    expect(all(element, 'strong').length).toBeGreaterThan(0);

    host.detach();
    element.remove();
  });

  it('short-answer-no-markdown-path hands no learner value to a markup sink, directly', async () => {
    // THE STRUCTURAL HALF, FIRST CHECK. Covers the shapes a violation is actually written in.
    expect(directLearnerTextIntoMarkup(ELEMENT_CODE)).toEqual([]);
  });

  it('short-answer-no-markdown-path reports a manufactured violation, so the scan is not vacuous', () => {
    // THE SCAN SCANNING SOMETHING WRONG. Without this, a `sinkCalls` that returned nothing —
    // a mistyped sink name, a regex that stopped matching after a refactor — would report a
    // clean module forever, which is exactly the silent pass this repository converts into a
    // failure everywhere else it appears.
    //
    // Three shapes, because they fail differently: the nested call that the parenthesis
    // balancing exists for, a bare directive, and the read off the live control.
    const nested = 'renderPrompt() { return renderMarkdown(parseBlock(this.recorded), {}); }';
    const directive = 'render() { return html`<p>${unsafeHTML(this.recorded)}</p>`; }';
    const fromControl = 'render() { return renderMarkdown(parseInline(field.value)); }';

    // Sorted on both sides. The scan walks the SINK LIST and not the source, so its output
    // order is `MARKUP_SINKS`' order rather than the order the calls appear in — an ordered
    // expectation here would be asserting the order of a constant, and would fail for a reason
    // that has nothing to do with what was detected.
    expect(directLearnerTextIntoMarkup(nested).sort()).toEqual(
      ['renderMarkdown(parseBlock(this.recorded), {})', 'parseBlock(this.recorded)'].sort(),
    );
    expect(directLearnerTextIntoMarkup(directive)).toEqual(['unsafeHTML(this.recorded)']);
    expect(directLearnerTextIntoMarkup(fromControl)).toHaveLength(2);

    // And it does NOT report the real shape, which is what makes a clean result meaningful
    // rather than merely empty.
    expect(
      directLearnerTextIntoMarkup("renderMarkdown(parseBlock(source), { urlPolicy: p })"),
    ).toEqual([]);
  });

  it('short-answer-no-markdown-path keeps the markup path a closed set of one author-fed call', () => {
    // THE STRUCTURAL HALF, SECOND CHECK — AND THIS IS THE ONE THAT CARRIES THE GUARANTEE. The
    // direct-flow check above cannot see a learner value assigned to a local first. This one
    // does not need to: it shows that every markup sink in the module is reached from ONE
    // expression, that the expression takes a local named `source`, and that `source` is
    // derived only from the AUTHOR's configured prompt. No local aliasing anywhere else in the
    // module can reach a sink, because there is no other sink to reach. (The sink is
    // `@webnubs/markdown-dom`'s `block`, memoised by `this.memo`; it replaced the
    // `parseBlock` + `renderMarkdown` pair of the Lit renderer.)
    const calls = sinkCalls(ELEMENT_CODE);
    expect(calls.map(({ sink }) => sink)).toEqual(['block']);

    // It takes the parameter, not a learner value.
    expect(calls[0].args.trim().startsWith('source,')).toBe(true);
    expect(LEARNER_VALUE_TOKENS.some((token) => calls[0].args.includes(token))).toBe(false);

    // The whole chain from the author's configuration to the sink is pinned, not just its end.
    // (a) `prompt` is bound once, to the configured prompt and nothing else;
    expect(ELEMENT_CODE.match(/const prompt = [^;]*;/g)).toEqual([
      "const prompt = readOwn(this.config, 'prompt');",
    ]);
    // (b) `source` is bound once, to that and nothing else;
    expect(ELEMENT_CODE.match(/const source = [^;]*;/g)).toEqual([
      "const source = typeof prompt === 'string' ? prompt : '';",
    ]);
    // (c) NO OTHER BINDING OF EITHER NAME, IN ANY SYNTAX, IS PINNED BY COUNTING TOKENS rather than
    // by listing binding forms: any new binding (destructuring, a destructured or defaulted
    // parameter, a loop variable, a rename) adds a token and fails here.
    // `source` appears exactly 3 times: its declaration, the `this.memo` argument, and the
    // `block` argument.
    expect(ELEMENT_CODE.match(/\bsource\b/g)).toHaveLength(3);
    // `prompt` appears exactly 7 times: `const prompt`, the `'prompt'` key read from the
    // configuration, the two uses in the `source` line (`typeof prompt`, `? prompt`), the
    // template's `class="prompt"` and `part="prompt"`, and the `this.memo('prompt', ...)` key.
    expect(ELEMENT_CODE.match(/\bprompt\b/g)).toHaveLength(7);
    // The sink cannot be aliased: it is imported by this exact line and never renamed.
    expect(ELEMENT_CODE.match(/^import .*@webnubs\/markdown-dom.*$/gm)).toEqual([
      "import { block } from '@webnubs/markdown-dom';",
    ]);
    expect(ELEMENT_CODE).not.toMatch(/\b(?:block|inline)\s+as\b/);
    // (d) THE RENDERER ITSELF IS PINNED BY COUNTING TOKENS, so it cannot be reached by a route that
    // never writes `block(` or a one-line import (a namespace import with a computed member, a
    // dynamic `import()`, a re-export through another file, a computed key).
    // `block` appears exactly 2 times in index.js: the import specifier and the one call.
    expect(ELEMENT_CODE.match(/\bblock\b/g)).toHaveLength(2);
    // `markdown` appears exactly once: in the `@webnubs/markdown-dom` import specifier.
    expect(ELEMENT_CODE.match(/markdown/g)).toHaveLength(1);
    // `import` appears exactly 10 times: the ten import lines at the top (lit, content-validate,
    // markdown-dom, widget-base, widget-base/lit, widget-base/state, form-schema.json, en.json,
    // state.js, styles.js). A dynamic `import(` or an eleventh import adds one.
    expect(ELEMENT_CODE.match(/\bimport\b/g)).toHaveLength(10);
    // The two files this module imports carry no route to the renderer: neither names Markdown,
    // and styles.js re-exports nothing.
    expect(stripComments(STYLES_SOURCE)).not.toContain('markdown');
    expect(stripComments(STATE_SOURCE)).not.toContain('markdown');
    expect(stripComments(STYLES_SOURCE)).not.toMatch(/\bexport\b[^;]*\bfrom\b/);
  });
});
