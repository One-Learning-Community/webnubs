// The learner's own text, and the closed set of markup sinks.
//
// TWO HALVES OF ONE CLAIM. Half one is behavioural: what a learner types into a blank is what
// the payload carries and what the page shows, as characters, over a corpus of the constructs a
// Markdown parser would change. Half two is structural: it reads the module's own source and
// shows that there is no path from a learner value to a markup sink AT ALL, so a construct nobody
// put in the corpus is covered by the same argument.
//
// THE CLOSED SET. Authored Markdown is the only text this widget turns into DOM nodes, and it
// does so at exactly two places in `renderActivity`, each written inline and each fed from the
// AUTHOR's configuration: the instructions, and each run of passage text between the blanks. The
// sink is `@webnubs/markdown-dom`'s `inline`, memoised by `this.memo`. What a learner controls
// (the typed strings, the placed entries, the stored record they left behind, every event the
// page raises) never reaches it, and no route exists by which it could: no helper takes a
// parameter, no computed member access, no assignment to the element's host inputs, and one
// import line.
//
// HOW THE SCAN IS MADE HARD TO GET AROUND. A pin that names only the sink calls is bypassed by a
// route that never writes the sink's name. So, beyond the exact sink calls and bindings, every
// line of the module that reads learner input, names the config, receives an event, touches the
// DOM or carries a link of the config-to-sink chain must be one of the lines listed below, as a
// set. A new line that does any of those fails whatever it builds: JSON, a clone, a Map, a getter,
// an alias. Changing one of these lists is a deliberate act that a reviewer sees. The reflection
// primitives that read or write an object without naming the property are banned outright.
//
// The source is read through Vite's `?raw` import: `node:fs` is not available in a browser
// project, and `?raw` is the same bytes, resolved against the file on disk.

import { describe, expect, it } from 'vitest';
import BLANKS_SOURCE from '../../src/blanks.js?raw';
import ELEMENT_SOURCE from '../../src/index.js?raw';
import STATE_SOURCE from '../../src/state.js?raw';
import {
  BANK,
  VALID,
  blanks,
  check,
  mount,
  one,
  pick,
  recordingHost,
  entryOf,
  teardown,
  type,
} from './fixture.js';

/** The source with its comments removed, so a scan matches code and never the argument for it. */
const stripComments = (source) =>
  source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');

const ELEMENT_CODE = stripComments(ELEMENT_SOURCE);

/**
 * The corpus: constructs the Markdown tier exists to transform.
 *
 * @type {ReadonlyArray<{what: string, typed: string}>}
 */
const CORPUS = Object.freeze([
  { what: 'angle brackets and an ampersand', typed: '5 < 7 & <b>bold</b> & <img src="x">' },
  { what: 'an asterisk pair', typed: 'It is *lower*, not **higher**.' },
  { what: 'a Markdown link', typed: 'See [the table](https://example.invalid/t) for it.' },
  { what: 'backtick fences', typed: 'Use `pressure` — or ```pressure``` if you prefer.' },
  { what: 'a heading and a list marker', typed: '# Answer - because the pressure is lower' },
  { what: 'an entity reference', typed: 'Pressure &lt; 1 atm &amp; the boiling point drops' },
  { what: 'characters outside ASCII', typed: 'À 100 °C — 水は沸騰する 🌡' },
]);

describe('fill-blanks-learner-text-verbatim', () => {
  for (const { what, typed } of CORPUS) {
    it(`carries ${what} into the payload and back onto the page byte for byte`, async () => {
      const host = recordingHost();
      const element = await mount(VALID);
      try {
        await type(element, 0, typed);
        await type(element, 1, 'Seine');
        await check(element);

        const responded = host.events.filter((event) => event.verb === 'item.responded');
        expect(responded).toHaveLength(2);
        expect(responded[0].payload.response).toBe(typed);
        expect(responded[0].payload.response).toHaveLength(typed.length);
        expect(host.stored.payload.responses[0]).toBe(typed);

        // On the page it is the input's `.value` and nothing else: no element came from it.
        expect(blanks(element)[0].value).toBe(typed);
        for (const tag of ['b', 'img', 'a', 'code', 'pre', 'h1', 'li', 'ul', 'em', 'strong']) {
          expect(
            element.renderRoot.querySelectorAll(`.passage ${tag}, .summary ${tag}`),
          ).toHaveLength(0);
        }
        expect(element.renderRoot.querySelector('.passage').textContent).not.toContain(typed);
      } finally {
        host.detach();
        element.remove();
      }
    });
  }

  it('would notice a payload that had been altered', async () => {
    // ANTI-VACUITY. The same assertion against a deliberately escaped form must fail.
    const host = recordingHost();
    const element = await mount(VALID);
    const typed = '5 < 7 & <b>bold</b>';
    await type(element, 0, typed);
    await check(element);
    const [recorded] = host.events.filter((event) => event.verb === 'item.responded');
    const escaped = typed.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    expect(escaped).not.toBe(typed);
    expect(recorded.payload.response).not.toBe(escaped);
    host.detach();
    element.remove();
  });

  it('keeps a placed bank word as the bank text, and the typed Markdown of a record as a string', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    await pick(element, 0, entryOf(element, 'Paris'));
    await check(element);
    const [first] = host.events.filter((event) => event.verb === 'item.responded');
    expect(first.payload.response).toBe('Paris');
    host.detach();
    element.remove();
  });

  it("parses the AUTHOR's Markdown in the same run, so the absence above means something", async () => {
    recordingHost();
    const element = await mount({
      instructions: 'Fill in the **missing** words.',
      passage: 'The *capital* of France is {{Paris}}.',
    });
    await type(element, 0, '*Paris*');
    expect(element.renderRoot.querySelectorAll('.instructions strong')).toHaveLength(1);
    expect(element.renderRoot.querySelectorAll('.passage em')).toHaveLength(1);
    expect(one(element, '.passage').querySelectorAll('em')).toHaveLength(1);
    teardown();
  });
});

describe('fill-blanks-no-markdown-path', () => {
  const norm = (code) => code.replace(/\s+/g, ' ').replace(/,\s*\)/g, ')');
  const count = (code, pattern) => (code.match(pattern) ?? []).length;
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** The body of one method: from its signature to the next method at the same indent. */
  function methodBody(code, signature) {
    const at = code.indexOf(`  ${signature}`);
    if (at === -1) return '';
    const rest = code.slice(at + signature.length);
    const end = rest.search(/\n {2}[A-Za-z]\w*\(.*\) \{\n/);
    return end === -1 ? code.slice(at) : code.slice(at, at + signature.length + end);
  }

  const trimmedLines = (code) => code.split('\n').map((line) => line.trim());
  const lineMatches = (code, pattern) => trimmedLines(code).filter((line) => pattern.test(line));
  /** Equal as sets of distinct lines: order and repeats of an allowed line do not matter. */
  const sameSet = (found, allowed) =>
    JSON.stringify([...new Set(found)].sort()) === JSON.stringify([...new Set(allowed)].sort());

  /** Every word that names a value the learner controls or the record they left. */
  const LEARNER_WORDS =
    /\b(responses|response|responseText|event|model|value|entry|target|dataset|currentTarget|checked|attempts|best)\b/;
  /** The links of the chain from the config to the passage sink. */
  const CHAIN_WORDS =
    /\bthis\.activity\b|get activity|\bactivityOf\b|\bactivityFor\b|\bderived\b|\bparsedOf\b|\bparsed\b|\bsegments?\b/;

  /** Primitives that read or write an object without naming the property, or that escape `this`. */
  const REFLECTION_BANS = [
    ['Reflect', /\bReflect\b/g],
    ['Proxy', /\bProxy\b/g],
    ['Object.define*', /Object\.defineP\w+/g],
    ['Object.values/entries/keys', /Object\.(?:values|entries|keys|fromEntries)\b/g],
    ['Object.getOwnProperty*', /Object\.getOwnProperty\w+/g],
    ['Object.assign', /Object\.assign\b/g],
    ['Object.setPrototypeOf, create', /Object\.(?:setPrototypeOf|create|getPrototypeOf)\b/g],
    ['spread of this', /\.\.\.this(?![\w.$])/g],
    ['constructor, prototype, __proto__', /\.constructor\b|\bprototype\b|__proto__/g],
    ['global objects', /\b(?:globalThis|window|document|self|top|parent)\b/g],
    ['Symbol, WeakMap, WeakRef, Map stores', /\b(?:Symbol|WeakMap|WeakRef|Map)\b/g],
    ['setters', /\bset\s+\w+\s*\(/g],
    ['clone, eval', /structuredClone|\beval\b|new Function/g],
    ['markup directives', /unsafeHTML|innerHTML|outerHTML|insertAdjacentHTML/g],
    ['push', /\.push\(/g],
  ];

  const LEARNER_LINES = [
    "} from '@webnubs/widget-base/attempts';",
    'write: (model, config) => encodeState({ ...model, key: activityOf(config).key }),',
    'read: (value, config) => decodeState(value, stateContextOf(config)),',
    'responses: { state: true },',
    'attempts: { state: true },',
    'checked: { state: true },',
    'best: { state: true },',
    'this.responses = [];',
    'this.attempts = 1;',
    'this.checked = false;',
    'this.best = null;',
    "sources: '.bank li[data-entry]',",
    'onAnnounce: (event) => this.announceDrag(event),',
    'return attemptsRemain(this.attempts, this.maxAttempts);',
    'this.responses = this.blankAnswers.map(() => null);',
    'respond(index, value) {',
    'if (this.checked || !this.isValidConfig()) return;',
    'const responses = [...this.responses];',
    'responses[index] = value;',
    'this.responses = responses;',
    'place(index, entry) {',
    'const { responses, from } = placeEntry(this.responses, index, entry);',
    'this.respond(index, entry);',
    'if (entry === null) return;',
    'const word = this.bank[entry];',
    'responseText(index) {',
    'const response = this.responses[index];',
    "if (typeof response === 'string') return response;",
    "if (typeof response === 'number') return this.bank[response] ?? '';",
    'this.responses[index] !== null &&',
    'matches(this.responseText(index), answers, { caseSensitive: true })',
    'return matches(this.responseText(index), answers, { caseSensitive: this.caseSensitive });',
    'const { correct, total, best } = scoreAttempt(judged, this.best);',
    'this.best = best;',
    'this.checked = true;',
    "itemKind: this.presentation === 'word-bank' ? 'matching' : 'text-entry',",
    'response: this.responseText(index),',
    'score: this.best,',
    'if (!this.checked || !this.attemptsRemain) return;',
    'const { responses, firstCleared } = retryResponses(this.responses, judged);',
    'this.attempts += 1;',
    'responses: this.responses,',
    'attempts: this.attempts,',
    'checked: this.checked,',
    'best: this.best,',
    'restoreState(model) {',
    'this.responses = model.responses;',
    'this.attempts = model.attempts;',
    'this.checked = model.checked;',
    'this.best = model.best;',
    'if (model.checked || model.responses.some((response) => response !== null)) {',
    ': html`<p class="attempts">',
    "${this.text('attempt.counter', { n: this.attempts, max })}",
    '${this.checked ? this.renderResult() : this.renderCheck()}',
    '${this.bank.map((word, entry) => {',
    'const used = this.responses.includes(entry);',
    'data-entry=${entry}',
    'aria-describedby=${this.checked ? `mark-${index}` : nothing}',
    '?readonly=${this.checked}',
    ".value=${typeof response === 'string' ? response : ''}",
    '@input=${(event) => this.respond(index, event.target.value)}',
    '/>${this.checked ? this.renderMark(index) : nothing}</span',
    'response !== null && !this.checked',
    '?disabled=${this.checked}',
    '@change=${(event) =>',
    "this.place(index, event.target.value === '' ? null : Number(event.target.value))}",
    '<option value="" ?selected=${response === null}>${this.text(\'blank.choose\')}</option>',
    '(word, entry) =>',
    'html`<option value=${entry} ?selected=${response === entry}>${word}</option>`,',
    '>${this.checked ? this.renderMark(index) : nothing}</span',
    "syncSlotSelects(this.renderRoot, 'select[data-blank]', this.responses);",
    // The widget polish (2026-12-14): a blank's shared state class, read from the response and
    // the checked flag into a class attribute, never into markup.
    "class=${this.blankClass(index, typeof response !== 'string' || response === '')}",
    '><span class=${`slot wn-slot ${this.blankClass(index, response === null, true)}`}',
    ">${this.checked ? nothing : icon('chevron-down')}</span",
    "if (this.checked) return `${box}${this.isCorrect(index) ? 'is-correct' : 'is-incorrect'}`;",
  ];
  const CHAIN_LINES = [
    'function parsedOf(config) {',
    'function activityOf(config) {',
    'const parsed = parsedOf(config);',
    "presentation === 'word-bank' && parsed.ok",
    'parsed.blanks,',
    'const answers = parsed.ok ? parsed.blanks : [];',
    'return { parsed, presentation, bank, answers, key };',
    'const { answers, presentation, bank, key } = activityOf(config);',
    'const parsed = parsedOf(config);',
    "return parsed.ok ? [] : [{ pointer: '/passage', key: `check.passage.${parsed.reason}` }];",
    'write: (model, config) => encodeState({ ...model, key: activityOf(config).key }),',
    'this.activityFor = undefined;',
    'this.derived = undefined;',
    'get activity() {',
    'if (this.activityFor !== this.config) {',
    'this.activityFor = this.config;',
    'this.derived = activityOf(this.config);',
    'return this.derived;',
    'get parsed() {',
    'return this.activity.parsed;',
    'return this.activity.presentation;',
    'return this.activity.bank;',
    'return this.activity.answers;',
    "if (changed.has('config') && this.isValidConfig() && this.activity.key !== this.activityKey) {",
    'this.activityKey = this.activity.key;',
    '${this.parsed.segments.map((segment, position) => {',
    "if (segment.kind !== 'text') return this.renderBlank(segment.index);",
    "const lead = /^\\s/u.test(segment.text) ? ' ' : '';",
    "const trail = /\\s$/u.test(segment.text) ? ' ' : '';",
    'return html`<span class="segment"',
    '>${lead}${this.memo(`segment:${position}`, segment.text, () =>',
    'inline(segment.text, LINKS),',
  ];
  const CONFIG_LINES = [
    'function parsedOf(config) {',
    "const passage = readOwn(config, 'passage');",
    'function activityOf(config) {',
    'const parsed = parsedOf(config);',
    "const presentation = readOwn(config, 'presentation') === 'word-bank' ? 'word-bank' : 'typed';",
    "const distractors = readOwn(config, 'distractors');",
    ".map((item) => readOwn(item, 'word'))",
    "readOwn(config, 'passage'),",
    'function stateContextOf(config) {',
    'const { answers, presentation, bank, key } = activityOf(config);',
    'static extraChecks = (config) => {',
    'const parsed = parsedOf(config);',
    'write: (model, config) => encodeState({ ...model, key: activityOf(config).key }),',
    'read: (value, config) => decodeState(value, stateContextOf(config)),',
    'if (this.activityFor !== this.config) {',
    'this.activityFor = this.config;',
    'this.derived = activityOf(this.config);',
    "return readOwn(this.config, 'caseSensitive') === true;",
    'return attemptLimit(this.config);',
    "if (changed.has('config') && this.isValidConfig() && this.activity.key !== this.activityKey) {",
    "const instructions = readOwn(this.config, 'instructions');",
    "const reveal = !right && !this.attemptsRemain && readOwn(this.config, 'showAnswers') === true;",
  ];
  const EVENT_LINES = [
    'onAnnounce: (event) => this.announceDrag(event),',
    '@input=${(event) => this.respond(index, event.target.value)}',
    '@change=${(event) =>',
    '@click=${() => this.check()}',
    '@click=${() => this.retry()}',
  ];
  const DOM_LINES = [
    "root.querySelector('[data-blank]:not(:disabled)') ??",
    "root.querySelector('.action') ??",
    "root.querySelector('.summary');",
    'this.detachDrag = attachSlotDrag(this.renderRoot, {',
    "syncSlotSelects(this.renderRoot, 'select[data-blank]', this.responses);",
  ];
  const GETTER_LINES = [
    'get activity() {',
    'get parsed() {',
    'get presentation() {',
    'get bank() {',
    'get blankAnswers() {',
    'get caseSensitive() {',
    'get maxAttempts() {',
    'get attemptsRemain() {',
  ];
  const JSON_LINES = [
    '? `word-bank:${JSON.stringify(bank)}`',
    ': `typed:${JSON.stringify(answers)}`;',
  ];

  const HELPERS = [
    ['blanks.js', BLANKS_SOURCE],
    ['state.js', STATE_SOURCE],
  ];
  const helperCode = () => HELPERS.map(([name, source]) => [name, stripComments(source)]);

  /**
   * Every way the closed set can be broken, as a list of the pins that fail. Empty is clean. The
   * checks run on the code it is given, so the same function proves the real module clean and
   * every manufactured violation dirty.
   *
   * @param {string} source Comment-stripped source of `index.js`.
   * @param {Array<[string, string]>} [helpers] Comment-stripped helper modules.
   * @returns {string[]}
   */
  function closedSetViolations(source, helpers = helperCode()) {
    const failed = [];
    const expect_ = (name, ok) => {
      if (!ok) failed.push(name);
    };
    const templates = count(source, /css`/g);
    const code = source;
    const flat = norm(code);
    const activity = methodBody(code, 'renderActivity() {');

    // (a) The sink calls are exactly these two expressions, each memoised under its own key.
    const sinks = [...flat.matchAll(/\b(block|inline)\(/g)].map((match) => match[1]);
    expect_('two sink calls', sinks.join() === 'inline,inline');
    for (const call of [
      "this.memo('instructions', instructionSource, () => inline(instructionSource, LINKS))",
      'this.memo(`segment:${position}`, segment.text, () => inline(segment.text, LINKS))',
    ]) {
      expect_(`exact call ${call}`, count(flat, new RegExp(escape(call), 'g')) === 1);
    }
    expect_('memo calls', count(code, /\bthis\.memo\(/g) === 2);
    // The stylesheet is a plain CSS file: no `css` template survives in the module, and the one
    // `unsafeCSS` call takes the `?inline` import of the widget's own file.
    expect_(
      'no css template; the stylesheet is the inlined file',
      templates === 0 && count(code, /\bunsafeCSS\(STYLES\)/g) === 1,
    );

    // (b) Each source is bound once, to the author's configured text and nothing else.
    const bindings = (name) => flat.match(new RegExp(`const ${name} = [^;]*;`, 'g')) ?? [];
    expect_(
      'instructions binding',
      bindings('instructions').join() ===
        "const instructions = readOwn(this.config, 'instructions');",
    );
    expect_(
      'instructionSource binding',
      bindings('instructionSource').join() ===
        "const instructionSource = typeof instructions === 'string' ? instructions : '';",
    );
    expect_(
      'passage binding',
      bindings('passage').join() === "const passage = readOwn(config, 'passage');" &&
        count(flat, /return parsePassage\(typeof passage === 'string' \? passage : ''\);/g) === 1,
    );
    expect_(
      'segment binding',
      count(flat, /\$\{this\.parsed\.segments\.map\(\(segment, position\) => \{/g) === 1 &&
        count(activity, /\.map\(/g) === 1 &&
        count(code, /\bsegments\b/g) === 1,
    );
    // (c) No other binding of the names, in any syntax, pinned by counting tokens: a new binding
    // (destructuring, a parameter, a loop variable, a rename) adds a token and fails.
    // `instructionSource`: declaration, the empty test, the memo input and the `inline` argument.
    expect_('instructionSource tokens', count(code, /\binstructionSource\b/g) === 4);
    // `instructions`: `const instructions`, the `'instructions'` key, `typeof instructions`,
    // `? instructions`, the memo key, `class="instructions"` and `part="instructions"`.
    expect_('instructions tokens', count(code, /\binstructions\b/g) === 7);
    // `segment`: the callback parameter, `segment.kind`, `segment.index`, `segment.text` four times
    // (the two space tests and the memo's input and `inline` argument), the `segment:` memo key
    // and `class="segment"`.
    expect_('segment tokens', count(code, /\bsegment\b/g) === 9);
    expect_('position tokens', count(code, /\bposition\b/g) === 2);
    // Plus two in the config check: its `/passage` pointer and its `check.passage.` key.
    expect_('passage tokens', count(code, /\bpassage\b/g) === 9);
    expect_('LINKS tokens', count(code, /\bLINKS\b/g) === 3);

    // (h) THE CLASS-LEVEL GUARDS. Learner input, the config and the chain from the config to the
    // sink are each read on an allowlist of lines.
    expect_('learner-input lines', sameSet(lineMatches(code, LEARNER_WORDS), LEARNER_LINES));
    expect_('chain lines', sameSet(lineMatches(code, CHAIN_WORDS), CHAIN_LINES));
    expect_('config-side lines', sameSet(lineMatches(code, /\bconfig\b|readOwn\(/), CONFIG_LINES));
    expect_(
      'event entry lines',
      sameSet(lineMatches(code, /@\w+=|addEventListener|\bon[A-Z]\w*\s*[:(=]/), EVENT_LINES),
    );
    expect_('dom lines', sameSet(lineMatches(code, /querySelector|renderRoot/), DOM_LINES));
    expect_(
      'getter lines',
      sameSet(lineMatches(code, /^(?:static )?(?:get|set) \w+\s*\(/), GETTER_LINES),
    );
    expect_('JSON lines', sameSet(lineMatches(code, /\bJSON\b/), JSON_LINES));
    for (const [name, pattern] of REFLECTION_BANS) {
      expect_(`no ${name}`, count(code, pattern) === 0);
    }
    expect_('saveState only at its definition', count(code, /\bsaveState\b/g) === 1);

    // (d) THE RENDERER ITSELF IS PINNED BY COUNTING TOKENS, so it cannot be reached by a route that
    // never writes `inline(` (a namespace import with a computed member, a dynamic `import()`, a
    // re-export, a computed key, an alias).
    expect_(
      'exact import',
      (code.match(/^import .*@webnubs\/markdown-dom.*$/gm) ?? []).join() ===
        "import { httpsOnly, inline } from '@webnubs/markdown-dom';",
    );
    expect_('no renamed sink', !/\b(?:block|inline)\s+as\b/.test(code));
    // `inline`: the import specifier and its two calls, plus the `?inline` query on the stylesheet import.
    // `block`: none.
    expect_('inline tokens', count(code, /\binline\b/g) === 4);
    expect_('block tokens', count(code, /\bblock\b/g) === 0);
    // `markdown` appears once: in the `@webnubs/markdown-dom` import specifier.
    expect_('markdown tokens', count(code, /markdown/g) === 1);
    // `import` appears 13 times: the thirteen import lines at the top (lit, markdown-dom,
    // widget-base, widget-base/lit, widget-base/ui, widget-base/state, widget-base/attempts,
    // widget-base/drag, widget-base/slots, blanks.js, en.json, state.js, styles.css?inline).
    expect_('import tokens', count(code, /\bimport\b/g) === 13);

    // (e) NO CALLABLE ROUTE: no helper that takes the text as a parameter, and no computed member
    // access (`this['render' + 'Blank'](...)` is how a method is reached without its name).
    expect_(
      'no markup helper',
      !/renderRichText|renderPrompt|renderInline|renderSegment|renderMarkdown|parseInline|parseBlock/.test(
        code,
      ),
    );
    expect_('no computed this[', count(code, /\bthis\s*\??\.?\s*\[/g) === 0);
    expect_('no computed call', count(code, /\)\s*\[\s*['"`]/g) === 0);

    // (f) THE WIDGET NEVER ASSIGNS ITS OWN HOST-SET INPUTS.
    expect_('no this.config assignment', count(code, /\bthis\.config\s*=(?!=)/g) === 0);
    expect_('no Object.assign(this', count(code, /Object\.assign\(\s*this\b/g) === 0);
    expect_('no Reflect.set(this', count(code, /Reflect\.set\(\s*this\b/g) === 0);

    // (g) The files this module imports carry no route to the renderer.
    for (const [name, text] of helpers) {
      expect_(`${name} names markdown`, !text.includes('markdown'));
      expect_(
        `${name} re-exports`,
        !/\bexport\s*(?:\*|\{[^}]*\})\s*(?:as\s+\w+\s*)?from\b/.test(text),
      );
    }
    return failed;
  }

  it('is clean on the shipped module', () => {
    expect(closedSetViolations(ELEMENT_CODE)).toEqual([]);
  });

  it('feeds each sink only the value its own memo key names', () => {
    const flat = norm(ELEMENT_CODE);
    expect(flat).toContain(
      "this.memo('instructions', instructionSource, () => inline(instructionSource, LINKS))",
    );
    expect(flat).toContain(
      'this.memo(`segment:${position}`, segment.text, () => inline(segment.text, LINKS))',
    );
  });

  // Each manufactured violation is the shipped code with one edit, so a pass here means the pin
  // discriminates, not that the scan reads nothing.
  const damage = (from, to) => {
    expect(ELEMENT_CODE, `mutant anchor: ${from}`).toContain(from);
    return ELEMENT_CODE.replace(from, to);
  };
  const SEGMENT_MAP = '${this.parsed.segments.map((segment, position) => {';
  const INSTRUCTION_CALL = 'inline(instructionSource, LINKS)';
  const SEGMENT_CALL = 'inline(segment.text, LINKS)';

  it('catches the learner’s typed text reaching a sink', () => {
    expect(
      closedSetViolations(damage(INSTRUCTION_CALL, 'inline(this.responses.join(" "), LINKS)')),
    ).toContain('learner-input lines');
    expect(closedSetViolations(damage(SEGMENT_CALL, 'inline(this.responses[0], LINKS)'))).toContain(
      'learner-input lines',
    );
  });

  it('catches the sink fed from the wrong place', () => {
    const rebound = damage(
      "const instructionSource = typeof instructions === 'string' ? instructions : '';",
      "const instructionSource = typeof instructions === 'string' ? this.note : '';",
    );
    expect(closedSetViolations(rebound)).toContain('instructionSource binding');
    expect(closedSetViolations(damage(SEGMENT_CALL, 'inline(`${this.best}`, LINKS)'))).toContain(
      'learner-input lines',
    );
  });

  it('catches a segment object built from learner input, in the callback or as a source', () => {
    const shadowed = damage(
      SEGMENT_MAP,
      "${[{ kind: 'text', text: this.responses.join('') }].map((segment, position) => {",
    );
    const violations = closedSetViolations(shadowed);
    expect(violations).toContain('segment binding');
    expect(violations).toContain('learner-input lines');
    const viaParsed = damage(
      'get parsed() {',
      'get parsed() {\n    this.derived.parsed.segments[0].text = this.responses[0];',
    );
    expect(closedSetViolations(viaParsed)).toContain('chain lines');
  });

  it('catches a computed call, and a helper that takes the text', () => {
    const computed = damage(
      SEGMENT_MAP,
      `\${this['render' + 'Blank'](this.responses[0])}\n${SEGMENT_MAP}`,
    );
    expect(closedSetViolations(computed)).toContain('no computed this[');
    const optional = damage(SEGMENT_MAP, `\${this?.['render' + 'Blank'](0)}\n${SEGMENT_MAP}`);
    expect(closedSetViolations(optional)).toContain('no computed this[');
    const helper = damage(
      'renderBank() {',
      'renderSegment(text) { return inline(text, LINKS); }\n  renderBank() {',
    );
    const violations = closedSetViolations(helper);
    expect(violations).toContain('no markup helper');
    expect(violations).toContain('two sink calls');
  });

  it('catches the sink aliased, re-imported, imported dynamically or by namespace', () => {
    const imported = "import { httpsOnly, inline } from '@webnubs/markdown-dom';";
    for (const replacement of [
      "import { httpsOnly, inline as render } from '@webnubs/markdown-dom';",
      `${imported}\nimport { block } from '@webnubs/markdown-dom';`,
      "import * as dom from '@webnubs/markdown-dom';",
      `${imported}\nconst late = await import('@webnubs/markdown-dom');`,
    ]) {
      expect(closedSetViolations(damage(imported, replacement)).length).toBeGreaterThan(0);
    }
  });

  it('catches an assignment to the widget’s own host inputs', () => {
    for (const line of [
      'this.config = { passage: this.responses[0] };',
      'Object.assign(this, { config: {} });',
      'Reflect.set(this, "config", {});',
    ]) {
      expect(
        closedSetViolations(
          damage('respond(index, value) {', `respond(index, value) {\n    ${line}`),
        ).length,
      ).toBeGreaterThan(0);
    }
  });

  it('catches a new line that reads learner input, whatever it builds', () => {
    for (const line of [
      'const copy = this.responses.map((response) => response);',
      'this.echo = JSON.parse(JSON.stringify(this.responses));',
      'const bag = new Map([[0, this.responses[0]]]);',
      'const clone = structuredClone(this.responses);',
      'const alias = this.responses;',
      'this.note = event.target.value;',
    ]) {
      const violations = closedSetViolations(damage('check() {', `check() {\n    ${line}`));
      expect(violations.length, line).toBeGreaterThan(0);
    }
    const getter = damage(
      'get activity() {',
      'get echo() {\n    return this.responses[0];\n  }\n\n  get activity() {',
    );
    expect(closedSetViolations(getter)).toContain('learner-input lines');
    expect(closedSetViolations(getter)).toContain('getter lines');
  });

  it('catches a renamed learner value written into or through the configuration', () => {
    const routes = {
      'a plain config write': 'this.config.passage = this.responses[0];',
      'a reflected write': "Reflect.set(this.config, 'passage', this.responses[0]);",
      'a defined getter':
        "Object.defineProperty(this.config, 'passage', { get: () => this.responses[0] });",
      'an entries copy into the config':
        'Object.entries(this.responses).forEach(([k, v]) => { readOwn(this.config, "x")[k] = v; });',
      'a renamed value written through the parsed passage':
        'const r = this.responses; this.parsed.segments[0].text = r[0];',
    };
    for (const [name, line] of Object.entries(routes)) {
      expect(
        closedSetViolations(damage('check() {', `check() {\n    ${line}`)).length,
        name,
      ).toBeGreaterThan(0);
    }
  });

  it('catches an event handler that renames the event before using it', () => {
    const handler = damage(
      '@input=${(event) => this.respond(index, event.target.value)}',
      '@input=${(e) => { sink = e.target.value; this.respond(index, e.target.value); }}',
    );
    const violations = closedSetViolations(handler);
    expect(violations).toContain('event entry lines');
    expect(violations).toContain('learner-input lines');
    const moduleSink = closedSetViolations(
      damage('const LINKS =', 'let sink = "";\nconst LINKS =').replace(
        'inline(instructionSource, LINKS)',
        'inline(sink, LINKS)',
      ),
    );
    expect(moduleSink.length).toBeGreaterThan(0);
  });

  it('catches DOM text read back into the module', () => {
    const route = damage(
      'check() {',
      "check() {\n    this.note = this.renderRoot.querySelector('input').value;",
    );
    expect(closedSetViolations(route)).toContain('dom lines');
  });

  it('catches a helper module that reaches the renderer', () => {
    const helpers = [
      ['blanks.js', "import { httpsOnly, inline } from '@webnubs/markdown-dom';"],
      ['state.js', "export { inline } from '@webnubs/markdown-dom';"],
    ];
    const violations = closedSetViolations(ELEMENT_CODE, helpers);
    expect(violations).toContain('blanks.js names markdown');
    expect(violations).toContain('state.js re-exports');
  });

  it('would catch an exported sink from this very module', () => {
    expect(
      closedSetViolations(
        damage(
          'export { WebnubsFillBlanks as WidgetClass };',
          'export { inline };\nexport { WebnubsFillBlanks as WidgetClass };',
        ),
      ),
    ).toContain('inline tokens');
  });
});
