// The text a learner can bring to this widget, and the closed set of markup sinks.
//
// TWO HALVES OF ONE CLAIM. Half one is behavioural: a learner chooses among authored answers, so
// the only text that travels from a choice to the payload, the stored record and the page is an
// answer's own text, and it stays characters over a corpus of the constructs a Markdown parser
// would change. A stored record carries only bank indices; one that carries a string is discarded.
// Half two is structural: it reads the module's own source and shows that there is no path from a
// learner value to a markup sink AT ALL, so a construct nobody put in the corpus is covered by
// the same argument.
//
// THE CLOSED SET. Authored Markdown is the only text this widget turns into DOM nodes, and it
// does so at exactly two places in `renderActivity`, each written inline and each fed from the
// AUTHOR's configuration: the instructions, and each pair's prompt. The sink is
// `@webnubs/markdown-dom`'s `inline`, memoised by `this.memo`. What a learner controls (the
// chosen entries, the stored record they left behind, every event the page raises) never reaches
// it, and no route exists by which it could: no helper takes text as a parameter, no computed
// member access, no assignment to the element's host inputs, and one import line.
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
import PAIRS_SOURCE from '../../src/pairs.js?raw';
import ELEMENT_SOURCE from '../../src/index.js?raw';
import STATE_SOURCE from '../../src/state.js?raw';
import { encodeState } from '../../src/state.js';
import {
  DISCARD_EVENT,
  TWO,
  check,
  entryOf,
  mount,
  one,
  pick,
  recordingHost,
  slots,
  teardown,
} from './fixture.js';

/** The source with its comments removed, so a scan matches code and never the argument for it. */
const stripComments = (source) =>
  source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');

const ELEMENT_CODE = stripComments(ELEMENT_SOURCE);

/**
 * The corpus: constructs the Markdown tier exists to transform, each used as an answer's text.
 *
 * @type {ReadonlyArray<{what: string, answer: string}>}
 */
const CORPUS = Object.freeze([
  { what: 'angle brackets and an ampersand', answer: '5 < 7 & <b>bold</b> & <img src="x">' },
  { what: 'an asterisk pair', answer: 'It is *lower*, not **higher**.' },
  { what: 'a Markdown link', answer: 'See [the table](https://example.invalid/t) for it.' },
  { what: 'backtick fences', answer: 'Use `pressure` — or ```pressure``` if you prefer.' },
  { what: 'a heading and a list marker', answer: '# Answer - because the pressure is lower' },
  { what: 'an entity reference', answer: 'Pressure &lt; 1 atm &amp; the boiling point drops' },
  { what: 'characters outside ASCII', answer: 'À 100 °C — 水は沸騰する 🌡' },
]);

/** The text nodes directly under a node, joined: what is shown there as characters. */
const ownText = (node) =>
  [...node.childNodes]
    .filter((child) => child.nodeType === Node.TEXT_NODE)
    .map((child) => child.textContent)
    .join('')
    .trim();

const MARKUP_TAGS = ['b', 'img', 'a', 'code', 'pre', 'h1', 'li', 'ul', 'em', 'strong'];

describe('matching-answer-text-verbatim', () => {
  for (const { what, answer } of CORPUS) {
    it(`carries ${what} from the bank into the payload and onto the page as characters`, async () => {
      const host = recordingHost();
      const element = await mount({
        pairs: [
          { prompt: 'First', answer },
          { prompt: 'Second', answer: 'Rome' },
        ],
      });
      try {
        await pick(element, 0, entryOf(element, answer));
        await pick(element, 1, entryOf(element, 'Rome'));
        await check(element);

        const responded = host.events.filter((event) => event.verb === 'item.responded');
        expect(responded).toHaveLength(2);
        expect(responded[0].payload.response).toBe(answer);
        expect(responded[0].payload.judgement).toBe('correct');
        // The stored record holds the entry's index, never text.
        expect(
          host.stored.payload.responses.every((response) => typeof response === 'number'),
        ).toBe(true);

        // On the page it is the text of the bank item and of the option, and no element came from it.
        const item = element.renderRoot.querySelector(
          `.bank li[data-word="${CSS.escape(answer)}"]`,
        );
        expect(ownText(item)).toBe(answer);
        // Two elements, both ours: the drag grip (widget polish) and the "(used)" note.
        expect(item.childElementCount).toBe(2);
        expect([...item.children].map((child) => child.tagName)).toEqual(['SPAN', 'SPAN']);
        expect(item.firstElementChild.classList.contains('wn-chip__grip')).toBe(true);
        expect(element.renderRoot.querySelectorAll('.bank li')).toHaveLength(2);
        const chosen = slots(element)[0].selectedOptions[0];
        expect(chosen.textContent.trim()).toBe(answer);
        for (const tag of MARKUP_TAGS) {
          expect(
            element.renderRoot.querySelectorAll(
              `.bank li ${tag}, select ${tag}, .mark ${tag}, .summary ${tag}`,
            ),
          ).toHaveLength(0);
        }
      } finally {
        host.detach();
        element.remove();
      }
    });
  }

  it('shows the same Markdown source as elements in a prompt and as characters in an answer', async () => {
    recordingHost();
    const element = await mount({
      instructions: 'Match the **capitals**.',
      pairs: [
        { prompt: '*Paris*', answer: '*Paris*' },
        { prompt: 'Rome', answer: 'Rome' },
      ],
    });
    expect(element.renderRoot.querySelectorAll('.instructions strong')).toHaveLength(1);
    expect(element.renderRoot.querySelectorAll('.prompt em')).toHaveLength(1);
    expect(element.renderRoot.querySelectorAll('.bank em, select em')).toHaveLength(0);
    expect(ownText(one(element, '.bank li[data-word="*Paris*"]'))).toBe('*Paris*');
    teardown();
  });

  it('discards a stored record whose response is text, and renders nothing from it', async () => {
    const host = recordingHost();
    const first = await mount(TWO);
    const key = await (async () => {
      await pick(first, 0, entryOf(first, 'Paris'));
      return host.stored.payload.key;
    })();
    teardown();

    const reported = [];
    const listener = (event) => reported.push(event.detail.reason);
    document.addEventListener(DISCARD_EVENT, listener);
    try {
      recordingHost({
        stored: encodeState({
          responses: ['<b>x</b> *y*', null],
          attempts: 1,
          checked: false,
          best: null,
          key,
        }),
      });
      const element = await mount(TWO);
      expect(reported).toEqual(['uninterpretable']);
      expect(slots(element).map((select) => select.value)).toEqual(['', '']);
      expect(element.renderRoot.querySelectorAll('b, em')).toHaveLength(0);
      expect(element.renderRoot.textContent).not.toContain('<b>');
    } finally {
      document.removeEventListener(DISCARD_EVENT, listener);
    }
  });
});

describe('matching-no-markdown-path', () => {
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

  /** Every word that names a value the learner controls, the record they left, or what is derived from them. */
  const LEARNER_WORDS =
    /\b(responses|response|responseText|event|model|value|entry|target|dataset|currentTarget|checked|attempts|best|answer|judged|correct|total)\b/;
  /** The links of the chain from the config to the prompt sink. */
  const CHAIN_WORDS =
    /\bthis\.activity\b|get activity|\bactivityOf\b|\bactivityFor\b|\bderived\b|\bpairs\b|\bpair\b|\breadPairs\b/;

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
    [
      'node construction and parsing',
      /DOMParser|createContextualFragment|createElement|createRange|importNode|cloneNode|appendChild|replaceChildren|\.append\(|\.prepend\(|\.before\(|\.after\(|insertBefore|srcdoc|\btemplate\b/g,
    ],
    ['JSON', /\bJSON\b/g],
    ['push', /\.push\(/g],
  ];

  const LEARNER_LINES = [
    "} from '@webnubs/widget-base/attempts';",
    'const answers = pairs.map((pair) => pair.answer);',
    'write: (model) => encodeState(model),',
    'read: (value, config) => decodeState(value, stateContextOf(config)),',
    'responses: { state: true },',
    'attempts: { state: true },',
    'checked: { state: true },',
    'best: { state: true },',
    'this.responses = [];',
    'this.attempts = 1;',
    'this.checked = false;',
    'this.best = null;',
    'return attemptsRemain(this.attempts, this.maxAttempts);',
    'this.responses = this.pairs.map(() => null);',
    'choose(index, entry) {',
    'if (this.checked || !this.isValidConfig()) return;',
    'const { responses, from } = placeEntry(this.responses, index, entry);',
    'this.responses = responses;',
    'if (entry === null) return;',
    'const answer = this.bank[entry];',
    "? this.text('moved', { answer, from: from + 1, to: index + 1 })",
    ": this.text('placed', { answer, n: index + 1 }),",
    'responseText(index) {',
    'const response = this.responses[index];',
    "return typeof response === 'number' ? (this.bank[response] ?? '') : '';",
    'return this.responses[index] !== null && isMatch(this.responseText(index), this.answers[index]);',
    'const judged = this.pairs.map((_, index) => this.isCorrect(index));',
    'const { correct, total, best } = scoreAttempt(judged, this.best);',
    'this.best = best;',
    'this.checked = true;',
    'judged.forEach((right, index) => {',
    'response: this.responseText(index),',
    "judgement: right ? 'correct' : 'incorrect',",
    'score: this.best,',
    'complete: correct === total || !this.attemptsRemain,',
    "this.announce(this.text('summary', { correct, total }));",
    'if (!this.checked || !this.attemptsRemain) return;',
    'const { responses, firstCleared } = retryResponses(this.responses, judged);',
    'this.attempts += 1;',
    "sources: '.bank li[data-entry]',",
    'onAnnounce: (event) => this.announceDrag(event),',
    'this.announce(this.text(`drag.${type}`, { answer: label, n: (slot ?? 0) + 1 }));',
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
    '${this.bank.map((answer, entry) => {',
    'const used = this.responses.includes(entry);',
    'data-word=${answer}',
    'data-entry=${entry}',
    ">${answer}${used ? html` <span>${this.text('bank.used')}</span>` : nothing}",
    'response !== null && !this.checked',
    "aria-label=${this.text('slot.label', { n: index + 1, total: this.pairs.length })}",
    'aria-describedby=${this.checked ? `prompt-${index} mark-${index}` : `prompt-${index}`}',
    '?disabled=${this.checked}',
    '@change=${(event) =>',
    "this.choose(index, event.target.value === '' ? null : Number(event.target.value))}",
    '<option value="" ?selected=${response === null}>${this.text(\'slot.choose\')}</option>',
    '(answer, entry) =>',
    'html`<option value=${entry} ?selected=${response === entry}>${answer}</option>`,',
    '>${this.checked ? this.renderMark(index) : nothing}</span',
    ">${icon(right ? 'circle-check' : 'circle-x')}${this.text(right ? 'mark.correct' : 'mark.incorrect')}${",
    "reveal ? html`. ${this.text('answer', { answer: this.answers[index] })}` : nothing",
    'const total = this.pairs.length;',
    'const correct = this.pairs.filter((_, index) => this.isCorrect(index)).length;',
    "${this.text('summary', { correct, total })}",
    'this.attemptsRemain && correct < total',
    "syncSlotSelects(this.renderRoot, 'select[data-slot]', this.responses);",
    // The widget polish (2026-12-14): a slot's shared state class, from the response and the
    // checked flag into a class attribute, never into markup.
    '><span class=${`slot wn-slot ${this.slotClass(index, response === null)}`}',
    ">${this.checked ? nothing : icon('chevron-down')}</span",
    "if (this.checked) return this.isCorrect(index) ? 'is-correct' : 'is-incorrect';",
  ];
  const CHAIN_LINES = [
    "import { buildAnswerBank, isMatch, readDistractors, readPairs, stateKeyFor } from './pairs.js';",
    // The one shape the widget insists on itself, which names the list (FORM-055).
    "Array.isArray(readOwn(config, 'pairs')) ? [] : [{ pointer: '/pairs', key: 'check.invalid' }];",
    'function activityOf(config) {',
    'const pairs = readPairs(config);',
    'const answers = pairs.map((pair) => pair.answer);',
    'return { pairs, answers, bank, key: stateKeyFor(answers, bank) };',
    'const { pairs, bank, key } = activityOf(config);',
    'return { pairCount: pairs.length, bankSize: bank.length, key };',
    'this.activityFor = undefined;',
    'this.derived = undefined;',
    'get activity() {',
    'if (this.activityFor !== this.config) {',
    'this.activityFor = this.config;',
    'this.derived = activityOf(this.config);',
    'return this.derived;',
    'get pairs() {',
    'return this.activity.pairs;',
    'return this.activity.answers;',
    'return this.activity.bank;',
    "if (changed.has('config') && this.isValidConfig() && this.activity.key !== this.activityKey) {",
    'this.activityKey = this.activity.key;',
    'this.responses = this.pairs.map(() => null);',
    'const judged = this.pairs.map((_, index) => this.isCorrect(index));',
    'itemId: `pair-${index + 1}`,',
    "slots: '.pair',",
    'key: this.activity.key,',
    '<ol class="pairs" part="pairs">',
    '${this.pairs.map((pair, index) =>',
    'this.memo(`prompt:${index}`, pair.prompt, () => inline(pair.prompt, LINKS)),',
    'return html`<li class="pair" part="pair">',
    "aria-label=${this.text('slot.label', { n: index + 1, total: this.pairs.length })}",
    'const total = this.pairs.length;',
    'const correct = this.pairs.filter((_, index) => this.isCorrect(index)).length;',
  ];
  const CONFIG_LINES = [
    // The one shape the widget insists on itself, read and never written (FORM-055).
    'static extraChecks = (config) =>',
    "Array.isArray(readOwn(config, 'pairs')) ? [] : [{ pointer: '/pairs', key: 'check.invalid' }];",
    'function activityOf(config) {',
    'const pairs = readPairs(config);',
    'const bank = buildAnswerBank(answers, readDistractors(config));',
    'function stateContextOf(config) {',
    'const { pairs, bank, key } = activityOf(config);',
    'read: (value, config) => decodeState(value, stateContextOf(config)),',
    'if (this.activityFor !== this.config) {',
    'this.activityFor = this.config;',
    'this.derived = activityOf(this.config);',
    'return attemptLimit(this.config);',
    "if (changed.has('config') && this.isValidConfig() && this.activity.key !== this.activityKey) {",
    "const instructions = readOwn(this.config, 'instructions');",
    "const reveal = !right && !this.attemptsRemain && readOwn(this.config, 'showAnswers') === true;",
  ];
  const EVENT_LINES = [
    'onAnnounce: (event) => this.announceDrag(event),',
    '@change=${(event) =>',
    '@click=${() => this.check()}',
    '@click=${() => this.retry()}',
  ];
  const DOM_LINES = [
    "root.querySelector('[data-slot]:not(:disabled)') ??",
    "root.querySelector('.action') ??",
    "root.querySelector('.summary');",
    'this.detachDrag = attachSlotDrag(this.renderRoot, {',
    "syncSlotSelects(this.renderRoot, 'select[data-slot]', this.responses);",
  ];
  const GETTER_LINES = [
    'get activity() {',
    'get pairs() {',
    'get answers() {',
    'get bank() {',
    'get maxAttempts() {',
    'get attemptsRemain() {',
  ];
  const JSON_LINES = [];

  const HELPERS = [
    ['pairs.js', PAIRS_SOURCE],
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
      'this.memo(`prompt:${index}`, pair.prompt, () => inline(pair.prompt, LINKS))',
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
      'pairs binding',
      bindings('pairs').join() === 'const pairs = readPairs(config);' &&
        count(flat, /return \{ pairs, answers, bank, key: stateKeyFor\(answers, bank\) \};/g) === 1,
    );
    expect_(
      'pair binding',
      count(flat, /\$\{this\.pairs\.map\(\(pair, index\) => this\.renderPair\(/g) === 1 &&
        count(activity, /\.map\(/g) === 1 &&
        count(code, /\bthis\.renderPair\(/g) === 1 &&
        count(code, /renderPair\(index, prompt\) \{/g) === 1,
    );
    // (c) No other binding of the names, in any syntax, pinned by counting tokens: a new binding
    // (destructuring, a parameter, a loop variable, a rename) adds a token and fails.
    // `instructionSource`: declaration, the empty test, the memo input and the `inline` argument.
    expect_('instructionSource tokens', count(code, /\binstructionSource\b/g) === 4);
    // `instructions`: `const instructions`, the `'instructions'` key, `typeof instructions`,
    // `? instructions`, the memo key, `class="instructions"` and `part="instructions"`.
    expect_('instructions tokens', count(code, /\binstructions\b/g) === 7);
    // `pair`: the map's parameter and `pair.answer` in `activityOf` (two), the render map's
    // parameter, the memo input and the `inline` argument (`pair.prompt` twice), `class="pair"`,
    // `part="pair"`, the `pair-${index + 1}` item id and the `'.pair'` drop target.
    expect_('pair tokens', count(code, /\bpair\b/g) === 9);
    // `prompt`: the memo key, the memo input and the `inline` argument, `renderPair`'s parameter
    // and its interpolation, `class="prompt"`, and the three ids `prompt-${index}`.
    expect_('prompt tokens', count(code, /\bprompt\b/g) === 9);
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
    // widget-base/drag, widget-base/slots, en.json, pairs.js, state.js, styles.css?inline).
    expect_('import tokens', count(code, /\bimport\b/g) === 13);

    // (e) NO CALLABLE ROUTE: no helper that takes the text as a parameter, and no computed member
    // access (`this['render' + 'Pair'](...)` is how a method is reached without its name).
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
      'this.memo(`prompt:${index}`, pair.prompt, () => inline(pair.prompt, LINKS))',
    );
  });

  // Each manufactured violation is the shipped code with one edit, so a pass here means the pin
  // discriminates, not that the scan reads nothing.
  const damage = (from, to) => {
    expect(ELEMENT_CODE, `mutant anchor: ${from}`).toContain(from);
    return ELEMENT_CODE.replace(from, to);
  };
  const PAIR_MAP = '${this.pairs.map((pair, index) =>';
  const INSTRUCTION_CALL = 'inline(instructionSource, LINKS)';
  const PROMPT_CALL = 'inline(pair.prompt, LINKS)';

  it('catches a chosen entry or a score reaching a sink', () => {
    expect(
      closedSetViolations(damage(INSTRUCTION_CALL, 'inline(this.responses.join(" "), LINKS)')),
    ).toContain('learner-input lines');
    expect(
      closedSetViolations(damage(PROMPT_CALL, 'inline(this.bank[this.responses[0]], LINKS)')),
    ).toContain('learner-input lines');
    expect(closedSetViolations(damage(PROMPT_CALL, 'inline(`${this.best}`, LINKS)'))).toContain(
      'learner-input lines',
    );
  });

  it('catches the sink fed from the wrong place', () => {
    const rebound = damage(
      "const instructionSource = typeof instructions === 'string' ? instructions : '';",
      "const instructionSource = typeof instructions === 'string' ? this.note : '';",
    );
    expect(closedSetViolations(rebound)).toContain('instructionSource binding');
  });

  it('catches a pair object built from learner input, in the callback or as a source', () => {
    const shadowed = damage(
      PAIR_MAP,
      "${[{ prompt: this.responses.join('') }].map((pair, index) =>",
    );
    const violations = closedSetViolations(shadowed);
    expect(violations).toContain('pair binding');
    expect(violations).toContain('learner-input lines');
    const viaPairs = damage(
      'get pairs() {',
      'get pairs() {\n    this.derived.pairs[0].prompt = this.responses[0];',
    );
    expect(closedSetViolations(viaPairs)).toContain('chain lines');
  });

  it('catches a computed call, and a helper that takes the text', () => {
    const computed = damage(
      PAIR_MAP,
      `\${this['render' + 'Pair'](0, this.responses[0])}\n${PAIR_MAP}`,
    );
    expect(closedSetViolations(computed)).toContain('no computed this[');
    const optional = damage(PAIR_MAP, `\${this?.['render' + 'Pair'](0)}\n${PAIR_MAP}`);
    expect(closedSetViolations(optional)).toContain('no computed this[');
    const helper = damage(
      'renderBank() {',
      'renderPrompt(text) { return inline(text, LINKS); }\n  renderBank() {',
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
      'this.config = { pairs: this.responses };',
      'Object.assign(this, { config: {} });',
      'Reflect.set(this, "config", {});',
    ]) {
      expect(
        closedSetViolations(damage('check() {', `check() {\n    ${line}`)).length,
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
      'a plain config write': 'this.config.instructions = this.responses[0];',
      'a reflected write': "Reflect.set(this.config, 'instructions', this.responses[0]);",
      'a defined getter':
        "Object.defineProperty(this.config, 'instructions', { get: () => this.responses[0] });",
      'an entries copy into the config':
        'Object.entries(this.responses).forEach(([k, v]) => { readOwn(this.config, "x")[k] = v; });',
      'a renamed value written through the pairs':
        'const r = this.responses; this.pairs[0].prompt = r[0];',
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
      '@change=${(event) =>',
      '@change=${(e) => { sink = e.target.value; }} @input=${(event) =>',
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
      "check() {\n    this.note = this.renderRoot.querySelector('select').value;",
    );
    expect(closedSetViolations(route)).toContain('dom lines');
  });

  it('catches a helper module that reaches the renderer', () => {
    const helpers = [
      ['pairs.js', "import { httpsOnly, inline } from '@webnubs/markdown-dom';"],
      ['state.js', "export { inline } from '@webnubs/markdown-dom';"],
    ];
    const violations = closedSetViolations(ELEMENT_CODE, helpers);
    expect(violations).toContain('pairs.js names markdown');
    expect(violations).toContain('state.js re-exports');
  });

  it('catches an exported sink from this very module', () => {
    expect(
      closedSetViolations(
        damage(
          'export { WebnubsMatching as WidgetClass };',
          'export { inline };\nexport { WebnubsMatching as WidgetClass };',
        ),
      ),
    ).toContain('inline tokens');
  });
});
