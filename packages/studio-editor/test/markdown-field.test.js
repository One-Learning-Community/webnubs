// The Markdown field, and the closed renderer behind it.
//
// WHY A BROWSER. Four of these cases are measurements of a real layout — a placeholder
// colour, a control that stops growing, a document that does not scroll sideways at
// 320 pixels, three elements that stay in the viewport together. An approximated
// document answers all four by returning zero, and zero satisfies every one of them.
//
// THE PREVIEW CASES ARE HERE RATHER THAN UNDER NODE BECAUSE THE CLAIM IS ABOUT WHAT
// REACHES THE DOCUMENT. "No markup string is formed at any point" is best evidenced by
// mounting the result and finding real elements with a text node inside, and by
// finding no navigable address where the caller approved none. A vnode inspected in
// isolation is the renderer describing itself.

import { describe, expect, it, beforeEach } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick } from 'vue';
import { parseBlock } from '@webnubs/markdown';
import { FormRoot, renderMarkdown, NODE_TYPES } from '../src/components.js';
import { firstMessage, validateField } from '../src/validate-field.js';

const WIDE = Object.freeze({ width: 1024, height: 800 });
const REFLOW = Object.freeze({ width: 320, height: 800 });

/** UI-SPEC's muted foreground, as the browser reports it. */
const MUTED = 'rgb(84, 92, 105)';
/** UI-SPEC's destructive colour. */
const DANGER = 'rgb(179, 38, 30)';

/** `20em * 1.5` at the 16px body size — the bound `MarkdownField.vue` sets. */
const MAX_BLOCK_SIZE = 20 * 16 * 1.5;

function markdownSchema() {
  return {
    type: 'object',
    properties: {
      intro: {
        type: 'string',
        'x-grout': { field: 'markdown', label: 'deck.intro.label', order: 10 },
      },
      strapline: {
        type: 'string',
        'x-grout': { field: 'markdown-inline', label: 'deck.strapline.label', order: 20 },
      },
    },
  };
}

/**
 * The real validation seam, wired the way an embedder wires it.
 *
 * THE REAL ONE RATHER THAN A STUB, deliberately: the property under test is that a
 * disallowed link scheme reaches the author as error chrome, and a stub asserting
 * that a function returning a string produces a string is a test of the wrapper.
 * This goes through `validate-field.js`, `@webnubs/content-validate`'s Markdown
 * constraint, and the decoded-scheme allowlist.
 */
function seam(schema) {
  return (pointer, value) => firstMessage(validateField(subschemaAt(schema, pointer), value));
}

const subschemaAt = (schema, pointer) => schema.properties[pointer.slice(1)];

function mount(props) {
  const schema = props.formSchema;
  const Harness = defineComponent({
    name: 'MarkdownHarness',
    setup: () => () => h(FormRoot, { validateField: seam(schema), ready: true, ...props }),
  });
  return render(Harness);
}

const fieldOf = (type) => document.querySelector(`[data-wn-field="${type}"]`);
const controlOf = (type) => fieldOf(type).querySelector('.wn-control--markdown');

/** Type into a control and let the size and the report follow. */
async function type(control, text) {
  control.value = text;
  control.dispatchEvent(new Event('input'));
  await nextTick();
  await nextTick();
}

async function blur(control) {
  control.dispatchEvent(new Event('blur'));
  await nextTick();
}

/**
 * Wait for an element's transitions to finish before measuring a colour.
 *
 * NOT A SLEEP, AND NOT OPTIONAL. UI-SPEC A-13 transitions `border-color` over
 * `--wn-motion-duration`, so the rail read immediately after the invalid class is
 * applied is still transparent — which is what this case reported the first time it
 * ran, and it is a real reading of a real intermediate state rather than a bug.
 * Awaiting the animations is exact: under `prefers-reduced-motion` the duration is
 * zero, there are no animations to await, and this resolves at once.
 *
 * @param {Element} node
 */
async function settleMotion(node) {
  await Promise.all(node.getAnimations().map((animation) => animation.finished.catch(() => {})));
}

beforeEach(async () => {
  await page.viewport(WIDE.width, WIDE.height);
});

describe('both Markdown tiers render in one plain control', () => {
  it('renders a multi-line control per tier', () => {
    // ANTI-VACUITY FIRST. Every absence below — no empty state, no error before blur,
    // no horizontal scroll — is satisfied by a field that rendered nothing.
    mount({ formSchema: markdownSchema() });

    for (const tier of ['markdown', 'markdown-inline']) {
      expect(controlOf(tier).tagName).toBe('TEXTAREA');
    }
  });

  it('draws the block tier four lines tall in the monospace stack', () => {
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown');
    expect(getComputedStyle(control).fontFamily).toContain('ui-monospace');
    expect(control.clientHeight).toBeGreaterThanOrEqual(4 * 16 * 1.5);
  });

  it('draws the inline tier one line tall in the form\'s own font', () => {
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown-inline');
    expect(getComputedStyle(control).fontFamily).not.toContain('ui-monospace');
    // One line box plus the control's padding, nowhere near the block tier's four.
    expect(control.clientHeight).toBeLessThan(2 * 16 * 1.5);
  });
});

describe('an inline control that holds its text without scrolling', () => {
  it('fits one line, and two, without a scrollbar, invalid or not', async () => {
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown-inline');
    for (const text of ['one line', 'a first line\nand a second']) {
      await type(control, text);
      expect(control.scrollHeight).toBeLessThanOrEqual(control.clientHeight);
    }
    // The invalid border is thicker; the control must still hold its line.
    fieldOf('markdown-inline').classList.add('wn-field--invalid');
    await type(control, 'one line again');
    expect(control.scrollHeight).toBeLessThanOrEqual(control.clientHeight);
  });
});

describe('an empty control', () => {
  it('shows its placeholder in the muted foreground and no separate empty state', () => {
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown');

    expect(control.value).toBe('');
    expect(control.getAttribute('placeholder')).not.toBe('');
    expect(control.getAttribute('placeholder')).not.toBeNull();
    expect(getComputedStyle(control, '::placeholder').color).toBe(MUTED);

    // E7: the control IS the empty presentation. A second one would be an empty state
    // for a box the author can already type into.
    expect(fieldOf('markdown').querySelector('.wn-form__empty')).toBeNull();
  });
});

describe('a value whose link scheme is not allowed', () => {
  const hostile = 'See [the demo](javascript:alert(1)) for details.';

  it('shows no error before the first blur', async () => {
    mount({ formSchema: markdownSchema() });
    await type(controlOf('markdown'), hostile);

    // UI-SPEC A-5. An error introduced on a keystroke tells somebody they are wrong
    // before they have finished being right.
    expect(fieldOf('markdown').querySelector('.wn-field__error')).toBeNull();
    expect(controlOf('markdown').getAttribute('aria-invalid')).toBeNull();
  });

  it('shows the error text and the danger rail after blur', async () => {
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown');

    await type(control, hostile);
    await blur(control);

    const error = fieldOf('markdown').querySelector('.wn-field__error');
    expect(error).not.toBeNull();
    // The real verdict, from the real constraint — it names the scheme.
    expect(error.textContent).toContain('javascript');
    expect(control.getAttribute('aria-invalid')).toBe('true');

    // UI-SPEC A-3: the invalid boundary is the rail on the studio's own wrapper.
    const wrapper = fieldOf('markdown');
    expect(wrapper.classList.contains('wn-field--invalid')).toBe(true);
    await settleMotion(wrapper);
    expect(getComputedStyle(wrapper).borderInlineStartColor).toBe(DANGER);
  });
});

describe('the flattening report', () => {
  const blocky = '# A heading\n\n- one\n- two';

  it('renders in the muted foreground, and is neither the error nor a live region', async () => {
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown-inline');

    await type(control, blocky);

    const report = fieldOf('markdown-inline').querySelector('.wn-markdown__report');
    expect(report).not.toBeNull();
    expect(report.textContent).toContain('headings');
    expect(getComputedStyle(report).color).toBe(MUTED);

    // NOT THE ERROR ELEMENT, and not referenced as the field's description either —
    // both would make a non-verdict arrive as one.
    expect(report.classList.contains('wn-field__error')).toBe(false);
    expect(control.getAttribute('aria-describedby')).toBeNull();

    // NOT A LIVE REGION, and not inside the one there is. A report announced as a
    // status message is a verdict by delivery even when it is not one by wording.
    expect(report.closest('[aria-live]')).toBeNull();
    expect(report.matches('[aria-live], [role="status"], [role="alert"], [role="log"]')).toBe(
      false,
    );
  });

  it('does not appear on a block-tier field, which drops nothing', async () => {
    // The complement. Without it the case above is satisfied by a report that renders
    // for every value.
    mount({ formSchema: markdownSchema() });
    await type(controlOf('markdown'), blocky);

    expect(fieldOf('markdown').querySelector('.wn-markdown__report')).toBeNull();
  });

  it('is not accompanied by an error', async () => {
    // FORM-023 in the document: the value flattens AND it is valid, at the same
    // moment, in the same field.
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown-inline');

    await type(control, blocky);
    await blur(control);

    expect(fieldOf('markdown-inline').querySelector('.wn-markdown__report')).not.toBeNull();
    expect(fieldOf('markdown-inline').querySelector('.wn-field__error')).toBeNull();
  });
});

describe('an unbroken long token', () => {
  it('breaks rather than forcing horizontal scrolling at a 320 pixel viewport', async () => {
    mount({ formSchema: markdownSchema() });
    await page.viewport(REFLOW.width, REFLOW.height);

    const control = controlOf('markdown');
    await type(control, `https://example.com/${'a'.repeat(400)}`);

    // MEASURED SCROLLING WIDTH AGAINST CLIENT WIDTH, at the control and at the
    // document. A token that did not break widens the column and the page with it.
    expect(control.clientWidth).toBeGreaterThan(0);
    expect(control.scrollWidth).toBeLessThanOrEqual(control.clientWidth);

    const root = document.documentElement;
    expect(root.clientWidth).toBeLessThanOrEqual(REFLOW.width);
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  });
});

describe('a long pasted document', () => {
  // THE `03-UI-SPEC.md` E7 OVERFLOW BACKSTOP.
  //
  // WHAT THIS ESTABLISHES: that one synthetic document of roughly 200 lines, at one
  // viewport, grows the control to a bounded block size and no further, that the
  // control then scrolls within itself, and that the label, the error text and the
  // flattening report are all still within the viewport at that point.
  //
  // WHAT IT DOES NOT ESTABLISH, stated so nobody reads more into a green run than is
  // there: real paste behaviour is unverified. This sets the control's value and
  // dispatches an input event, which is not what a paste from a word processor does —
  // a real paste carries HTML on the clipboard, may arrive as several events, and may
  // be intercepted by the platform. One document, one shape, one viewport, one
  // engine. The held-out visual test the UI contract asks for is still owed.

  const document200 = Array.from(
    { length: 200 },
    (_, index) => `Line ${index} of a pasted document with enough words in it to wrap.`,
  ).join('\n');

  const pasted = `# A heading\n\n- a list item\n\n${document200}\n\nSee [the demo](javascript:alert(1)).`;

  it('grows to a bounded block size and then scrolls within itself', async () => {
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown-inline');

    // Short first, so the growth is observed rather than assumed.
    await type(control, 'one line');
    const small = control.clientHeight;
    expect(small).toBeGreaterThan(0);

    await type(control, pasted);

    expect(control.clientHeight).toBeGreaterThan(small);
    expect(control.clientHeight).toBeLessThanOrEqual(MAX_BLOCK_SIZE + 1);
    // Bounded AND scrolling: a control that had simply stopped growing without
    // scrolling would clip the document silently.
    expect(control.scrollHeight).toBeGreaterThan(control.clientHeight);
  });

  it('keeps the label, the error text and the flattening report in view', async () => {
    mount({ formSchema: markdownSchema() });
    const control = controlOf('markdown-inline');

    await type(control, pasted);
    await blur(control);

    const field = fieldOf('markdown-inline');
    const parts = {
      label: field.querySelector('.wn-field__label'),
      error: field.querySelector('.wn-field__error'),
      report: field.querySelector('.wn-markdown__report'),
    };

    // Present FIRST. An element that is not rendered is trivially not out of view.
    const missing = Object.entries(parts)
      .filter(([, node]) => node === null)
      .map(([name]) => name);
    expect(missing).toEqual([]);

    const outOfView = Object.entries(parts)
      .map(([name, node]) => [name, node.getBoundingClientRect()])
      .filter(([, box]) => box.top < 0 || box.bottom > window.innerHeight)
      .map(([name, box]) => `${name} ${Math.round(box.top)}..${Math.round(box.bottom)}`);
    expect(outOfView).toEqual([]);
  });
});

describe('the closed-set preview', () => {
  /** Mount a rendered tree so the assertions are about what reached the document. */
  function preview(source, options) {
    const Host = defineComponent({
      name: 'PreviewHost',
      setup: () => () => h('div', { id: 'preview' }, [renderMarkdown(parseBlock(source), options)]),
    });
    render(Host);
    return document.querySelector('#preview');
  }

  it('builds real elements with real text rather than assigning markup', () => {
    const root = preview('# Title\n\nSome **bold** text and `code`.');

    expect(root.querySelector('h1').textContent).toBe('Title');
    expect(root.querySelector('strong').textContent).toBe('bold');
    expect(root.querySelector('code').textContent).toBe('code');
    // The platform vouching for the node, not the test describing it.
    expect(root.querySelector('h1')).toBeInstanceOf(globalThis.window.HTMLHeadingElement);
  });

  it('renders a script-bearing value as characters on the screen', () => {
    // Raw markup cannot exist in the tree — the tokenizer never produced it — so what
    // an author typed comes out as the words they typed.
    const root = preview('A `<script>alert(1)</script>` snippet.');

    expect(root.querySelector('script')).toBeNull();
    expect(root.textContent).toContain('<script>alert(1)</script>');
  });

  it('emits no address when the caller approved none', () => {
    const root = preview('See [the demo](https://example.com).');

    expect(root.querySelector('a')).toBeNull();
    // The words survive, so the author can see the link is not live.
    expect(root.textContent).toContain('the demo');
    expect(root.querySelector('.wn-md__link--refused')).not.toBeNull();
  });

  it('emits an address the caller approved', () => {
    // The complement, so the case above is known to distinguish rather than to refuse
    // everything.
    const root = preview('See [the demo](https://example.com).', {
      isAllowedUrl: (url) => url.startsWith('https://'),
    });

    expect(root.querySelector('a').getAttribute('href')).toBe('https://example.com');
  });

  it('puts a link reference definition’s address through the same check', () => {
    // THE EARLIER CHANGE'S MEASURED BYPASS, in the renderer. The `linkReference` carries no
    // url; the `definition` carries the decoded one. A renderer that resolved the
    // reference without re-checking would emit `javascript:alert(1)` having never
    // tested anything.
    const root = preview('[x][ref]\n\n[ref]: &#106;avascript:alert(1)', {
      isAllowedUrl: (url) => url.startsWith('https://'),
    });

    const anchors = [...root.querySelectorAll('a')].map((node) => node.getAttribute('href'));
    expect(anchors).toEqual([]);

    /*
     * AND THE ADDRESS IS IN NO ATTRIBUTE ANYWHERE IN THE SUBTREE, which is the
     * stronger statement: an anchor is the obvious carrier and not the only one.
     *
     * The sweep reads attributes rather than the subtree's markup, and the scheme is
     * ASSEMBLED rather than written out. Both are constraints this repository puts on
     * itself: `@webnubs/eslint-config` bans reading a markup sink and bans a
     * `javascript:` string literal, and those bans are two of the guarantees this
     * package advertises. A test is not a reason to make an exception to either — the
     * repository has no `eslint-disable` in it and this is not going to be the first.
     */
    const scriptScheme = `${'java'}${'script:'}`;
    const attributes = [...root.querySelectorAll('*')].flatMap((node) =>
      [...node.attributes].map((attribute) => attribute.value),
    );
    expect(attributes.length).toBeGreaterThan(0);
    expect(attributes.filter((value) => value.toLowerCase().includes(scriptScheme))).toEqual([]);

    // And the reference's own text is still rendered, so nothing vanished silently.
    expect(root.textContent).toContain('x');
  });

  /*
   * IN-03. When one link-reference identifier is declared twice, CommonMark says the
   * FIRST declaration wins. The preview collected definitions with a `pop()` walk and
   * an unconditional `set`, so the surviving URL was a property of the traversal order
   * rather than of the document — and a preview that resolves a reference to a
   * different target from the one the viewer resolves, on a document that is perfectly
   * legal Markdown, shows an author a link they are not publishing.
   *
   * The URLs are named here so the assertions and the fixture cannot drift, and they
   * are asserted to differ from each other before anything else runs: a fixture that
   * accidentally used one URL twice would satisfy a first-wins assertion and a
   * last-wins one at the same time.
   */
  const FIRST_URL = 'https://first.test/a';
  const SECOND_URL = 'https://second.test/b';
  const THIRD_URL = 'https://third.test/c';
  const allowHttps = { isAllowedUrl: (url) => url.startsWith('https://') };

  const hrefs = (root) => [...root.querySelectorAll('a')].map((node) => node.getAttribute('href'));

  it('uses three distinct URLs, so no first-wins case can pass by coincidence', () => {
    expect(new Set([FIRST_URL, SECOND_URL, THIRD_URL]).size).toBe(3);
  });

  it('resolves a reference with a single definition, so the walk works at all', () => {
    // ANTI-VACUITY. A `collectDefinitions` that collected nothing would satisfy every
    // "the second URL is absent" assertion below.
    const root = preview(`[x][ref]\n\n[ref]: ${FIRST_URL}`, allowHttps);

    expect(hrefs(root)).toEqual([FIRST_URL]);
  });

  it('resolves a duplicate identifier to the FIRST definition (IN-03)', () => {
    const root = preview(`[x][ref]\n\n[ref]: ${FIRST_URL}\n\n[ref]: ${SECOND_URL}`, allowHttps);

    expect(hrefs(root)).toEqual([FIRST_URL]);
    expect(hrefs(root)).not.toContain(SECOND_URL);
  });

  it('resolves a THREE-times declared identifier to the first, not the middle one', () => {
    /*
     * The case that distinguishes the two halves of the fix from each other. With
     * document order but an unconditional `set` the third wins; with a conditional
     * write over the original reversed walk the third wins as well, because it is
     * visited first. Only both together give the first.
     */
    const root = preview(
      `[x][ref]\n\n[ref]: ${FIRST_URL}\n\n[ref]: ${SECOND_URL}\n\n[ref]: ${THIRD_URL}`,
      allowHttps,
    );

    expect(hrefs(root)).toEqual([FIRST_URL]);
  });

  it('resolves each identifier independently when two are declared twice', () => {
    // First-wins is per identifier, not per document: a walk that stopped at the first
    // definition of ANY identifier would fail here.
    const root = preview(
      [
        '[x][a] and [y][b]',
        '',
        `[a]: ${FIRST_URL}`,
        `[b]: ${SECOND_URL}`,
        `[a]: ${THIRD_URL}`,
        `[b]: ${THIRD_URL}`,
      ].join('\n'),
      allowHttps,
    );

    expect(hrefs(root)).toEqual([FIRST_URL, SECOND_URL]);
  });

  it('fails loudly on a node type it has no branch for', () => {
    // FED A SYNTHETIC UNKNOWN TYPE, so the exhaustiveness is proven without breaking
    // the file it guards — the discipline `assertTotalOverVocabulary` established.
    expect(() =>
      renderMarkdown({ type: 'root', children: [{ type: 'html', value: '<img onerror=x>' }] }),
    ).toThrowError(/no branch for the node type "html"/);
  });

  it('covers every node type the two tiers can produce', () => {
    // The other direction: a branch that exists for a type the parser never emits is
    // harmless, but a type the parser emits with no branch is the loud failure above
    // arriving in front of an author. Parsing a document that exercises the subset is
    // what proves the set is wide enough.
    const everything = [
      '# Heading',
      '',
      'A paragraph with *emphasis*, **strong**, ~~struck~~, `code`, a [link](https://a.test),',
      'an ![image](https://a.test/i.png), a [ref][r] and an ![imgref][r], and a hard  ',
      'break.',
      '',
      '> A quote',
      '',
      '- item',
      '- [x] done',
      '',
      '1. first',
      '',
      '```',
      'fenced',
      '```',
      '',
      '| a | b |',
      '| - | - |',
      '| 1 | 2 |',
      '',
      '---',
      '',
      '[r]: https://a.test',
    ].join('\n');

    const seen = new Set();
    const walk = (node) => {
      if (node === null || typeof node !== 'object') return;
      if (typeof node.type === 'string') seen.add(node.type);
      if (Array.isArray(node.children)) node.children.forEach(walk);
    };
    walk(parseBlock(everything));

    // Anti-vacuity: the fixture really did exercise most of the vocabulary.
    expect(seen.size).toBeGreaterThanOrEqual(18);

    const unrenderable = [...seen].filter((type) => !NODE_TYPES.includes(type));
    expect(unrenderable).toEqual([]);
    // And it renders without throwing, which is the same claim from the other side.
    expect(() => preview(everything, { isAllowedUrl: () => true })).not.toThrow();
  });
});
