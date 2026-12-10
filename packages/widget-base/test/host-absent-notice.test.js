// The Surface 2 banner: what it renders, and the four things it must never do.
//
// TWO KINDS OF ASSERTION, AND THE SPLIT IS DELIBERATE. The structural half runs the real
// function against a recording stand-in for a root, which is what proves the nodes are
// built rather than parsed, that the banner lands FIRST, and that a second call produces
// nothing. The prohibition half reads the source as text, because the prohibitions are
// about constructs that must not exist anywhere in the file — and a behavioural test can
// only ever show that a construct did not run on the one path it exercised.
//
// WHAT THE STAND-IN CANNOT ESTABLISH, stated so nobody reads more into a green run than
// is there: it is not a browser. It cannot show that the styles compute, that the rail
// meets 1.4.11 against the tint, that a screen reader reaches the banner before the
// activity, or that Lit's re-render leaves it alone. Those are properties of a live
// document and they belong to the conformance suite, which runs against three real
// engines. What is checkable here is the shape of what was built and the absence of what
// must not be there, and both are checkable on every run at no cost.
//
// A stand-in rather than JSDOM for the reason the root `vitest.config.ts` gives: JSDOM
// approximates shadow DOM and cannot do colour contrast at all, so it would answer the
// questions above wrongly rather than declining to answer them. Declining is better.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HOST_ABSENT_PART,
  HOST_ABSENT_STRINGS,
  renderHostAbsentNotice,
} from '../src/host-absent-notice.js';
import { HOST_EXPECTED_ATTRIBUTE } from '../src/codes.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = readFileSync(resolve(HERE, '../src/host-absent-notice.js'), 'utf8');

/**
 * One node in the stand-in tree.
 *
 * `focus` is present and records rather than absent, which is the point of including it:
 * a stand-in with no `focus` would make a focus call throw, and a throw reads as a broken
 * test rather than as the requirement violation it actually is.
 *
 * @param {string} tagName
 * @param {object} ownerDocument
 * @returns {object}
 */
function node(tagName, ownerDocument) {
  return {
    tagName: tagName.toUpperCase(),
    ownerDocument,
    attributes: /** @type {Record<string, string>} */ ({}),
    className: '',
    textContent: '',
    children: /** @type {object[]} */ ([]),
    focusCalls: 0,

    get firstChild() {
      return this.children[0] ?? null;
    },

    setAttribute(/** @type {string} */ name, /** @type {string} */ value) {
      this.attributes[name] = String(value);
    },

    appendChild(/** @type {object} */ child) {
      this.children.push(child);
      return child;
    },

    insertBefore(/** @type {object} */ child, /** @type {object|null} */ reference) {
      const at = reference === null ? this.children.length : this.children.indexOf(reference);
      this.children.splice(at === -1 ? this.children.length : at, 0, child);
      return child;
    },

    focus() {
      this.focusCalls += 1;
    },
  };
}

/**
 * A widget root with one pre-existing content node in it.
 *
 * The content node is what makes "above its content, first in reading order" an assertion
 * rather than a description — into an empty root, every insertion is first.
 *
 * @param {string} [localName]
 * @returns {{root: object, content: object, ownerDocument: object}}
 */
function widgetRoot(localName = 'demo-widget') {
  /** @type {any} */
  const ownerDocument = {};
  ownerDocument.createElement = (/** @type {string} */ tagName) => node(tagName, ownerDocument);

  const root = node('#shadow-root', ownerDocument);
  root.host = { localName };

  const content = node('div', ownerDocument);
  content.textContent = 'the activity itself';
  root.appendChild(content);

  return { root, content, ownerDocument };
}

/** Every node in a tree, the root included. @param {object} from @returns {object[]} */
function everyNode(from) {
  return [from, ...from.children.flatMap((child) => everyNode(child))];
}

describe('the banner renders inside the widget own root, above its content', () => {
  it('lands first in reading order, ahead of what was already there', () => {
    const { root, content } = widgetRoot();

    renderHostAbsentNotice(root);

    // Position IS the mechanism here. Nothing announces this notice and nothing may, so
    // being ahead of the activity in the reading order is the entire means by which a
    // learner using a screen reader meets it before the thing it is about.
    expect(root.children).toHaveLength(2);
    expect(root.children[0].attributes.part).toBe(HOST_ABSENT_PART);
    expect(root.children[1]).toBe(content);
  });

  it('leaves the widget own content untouched', () => {
    const { root, content } = widgetRoot();

    renderHostAbsentNotice(root);

    // The widget is not the broken thing and must stay fully usable. A banner that
    // replaced, hid, or emptied the activity would take a working activity away from a
    // learner on top of failing to record it.
    expect(content.textContent).toBe('the activity itself');
    expect(content.children).toEqual([]);
  });

  it('carries the copy the contract specifies, with nothing interpolated', () => {
    const { root } = widgetRoot();

    renderHostAbsentNotice(root);
    const [heading, body] = root.children[0].children.filter((n) => n.tagName === 'P');

    expect(heading.textContent).toBe(HOST_ABSENT_STRINGS.heading);
    expect(body.textContent).toBe(HOST_ABSENT_STRINGS.body);

    // C-2: the consequence in plain terms before the cause, and no number anywhere near
    // the person who cannot act on one. Fixed chrome with no interpolation is also why
    // this surface has no long-text overflow path at all (UI-SPEC E7).
    expect(body.textContent).not.toMatch(/\{|\}|\d/);
  });

  it('accepts a catalog rather than hardcoding one', () => {
    const { root } = widgetRoot();

    renderHostAbsentNotice(root, { heading: 'überschrift', body: 'körper' });
    const [heading, body] = root.children[0].children.filter((n) => n.tagName === 'P');

    // Phase 3's I-3 applies unchanged: a display string is a catalog entry, and a widget
    // bundle with a real catalog passes its own in. The default is the source of record
    // for what those strings have to say, not a licence to bake English into the surface.
    expect(heading.textContent).toBe('überschrift');
    expect(body.textContent).toBe('körper');
  });

  it('builds every node rather than parsing any markup', () => {
    const { root, ownerDocument } = widgetRoot();
    const created = [];
    const create = ownerDocument.createElement;
    ownerDocument.createElement = (tagName) => {
      created.push(tagName);
      return create(tagName);
    };

    renderHostAbsentNotice(root);

    // The locked rich-text constraint, applied to the substrate's own chrome. Every node
    // came from a create call and every string landed in `textContent`; nothing was ever
    // handed to a parser. The style element is the one apparent exception and is not one
    // — a stylesheet is not markup and a style element's text is not parsed as any.
    // No style element: a page under `style-src 'self'` would refuse one.
    expect(created).toEqual(['div', 'p', 'p']);
  });
});

describe('the banner styles arrive as an adopted sheet, never a style element', () => {
  /** A stand-in for a window's `CSSStyleSheet`: records what it was given. */
  class FakeSheet {
    cssText = '';
    replaceSync(/** @type {string} */ text) {
      this.cssText = text;
    }
  }

  /**
   * A widget root that can adopt sheets, in a document with a window.
   *
   * @param {object} [ownerDocument] Shared, to put two widgets on one page.
   */
  function adoptingRoot(ownerDocument) {
    const made = widgetRoot();
    if (ownerDocument) {
      made.root.ownerDocument = ownerDocument;
    } else {
      made.ownerDocument.defaultView = { CSSStyleSheet: FakeSheet };
    }
    made.root.adoptedStyleSheets = [];
    made.root.getRootNode = () => made.root;
    return made;
  }

  it('adopts a sheet scoped to its own class into the widget root, once', () => {
    const { root } = adoptingRoot();

    renderHostAbsentNotice(root);
    renderHostAbsentNotice(root);

    expect(root.adoptedStyleSheets).toHaveLength(1);
    expect(root.adoptedStyleSheets[0]).toBeInstanceOf(FakeSheet);
    expect(root.adoptedStyleSheets[0].cssText).toContain('.wn-host-absent');
    expect(everyNode(root).some((n) => n.tagName === 'STYLE')).toBe(false);
  });

  it('builds one sheet per document and shares it between widgets on the page', () => {
    const first = adoptingRoot();
    const second = adoptingRoot(first.ownerDocument);

    renderHostAbsentNotice(first.root);
    renderHostAbsentNotice(second.root);

    expect(first.root.adoptedStyleSheets[0]).toBeInstanceOf(FakeSheet);
    expect(second.root.adoptedStyleSheets[0]).toBe(first.root.adoptedStyleSheets[0]);
  });

  it('adopts into the root node of a light-DOM widget, not the document', () => {
    const { ownerDocument } = adoptingRoot();
    // A widget that renders into its own element, mounted inside somebody's shadow root.
    const foreignShadowRoot = { adoptedStyleSheets: [], ownerDocument };
    ownerDocument.adoptedStyleSheets = [];
    const element = node('demo-widget', ownerDocument);
    element.getRootNode = () => foreignShadowRoot;

    renderHostAbsentNotice(element);

    expect(foreignShadowRoot.adoptedStyleSheets).toHaveLength(1);
    expect(ownerDocument.adoptedStyleSheets).toHaveLength(0);
  });

  it('adopts nothing, and throws nothing, where there is no CSSStyleSheet', () => {
    const { root } = widgetRoot();
    root.adoptedStyleSheets = [];
    root.getRootNode = () => root;

    expect(() => renderHostAbsentNotice(root)).not.toThrow();
    expect(root.adoptedStyleSheets).toHaveLength(0);
    expect(root.children[0].className).toBe('wn-host-absent');
  });
});

describe('the banner never announces itself, and that is a requirement', () => {
  it('creates no live region anywhere in the widget root', () => {
    const { root } = widgetRoot();

    renderHostAbsentNotice(root);

    // A11Y-005. One region exists page-wide and the host owns it. There being no host is
    // the condition itself, and a widget that invents a region because none turned up has
    // committed the violation rather than found the workaround.
    const live = ['aria-live', 'aria-atomic', 'aria-relevant', 'aria-busy'];
    for (const element of everyNode(root)) {
      for (const attribute of live) {
        expect(element.attributes[attribute]).toBeUndefined();
      }
    }
  });

  it('sets no role carrying implicit live semantics', () => {
    const { root } = widgetRoot();

    renderHostAbsentNotice(root);

    // The half of A11Y-005 that an attribute scan alone would miss: the requirement names
    // roles with implicit live-region semantics explicitly, because `role="alert"` is a
    // live region that never spells the word.
    const implicitlyLive = ['alert', 'status', 'log', 'marquee', 'timer', 'alertdialog'];
    for (const element of everyNode(root)) {
      expect(implicitlyLive).not.toContain(element.attributes.role);
    }
  });

  it('names no live-region construct in its source at all', () => {
    // Source-level, and it is not redundant with the two cases above. Those show that the
    // path exercised here set nothing; this shows the file contains no such construct to
    // set on any path, including one a future edit adds behind a condition.
    expect(SOURCE).not.toMatch(/aria-live|aria-atomic|aria-relevant/);
    expect(SOURCE).not.toMatch(/role["'\s]*[:=]/);
  });
});

describe('the banner never takes focus', () => {
  it('moves focus nowhere when it renders', () => {
    const { root, content } = widgetRoot();

    renderHostAbsentNotice(root);

    // No host means no host-initiated focus move, and only a host-initiated move is a
    // pending operation anything sequences. A widget grabbing focus on its own initiative
    // produces the race the ordering rules exist to prevent while being invisible to the
    // host that is supposed to order it — and here there is not even a host to be
    // invisible to.
    for (const element of everyNode(root)) {
      expect(element.focusCalls).toBe(0);
    }
    expect(content.focusCalls).toBe(0);
  });

  it('makes nothing focusable declaratively either', () => {
    const { root } = widgetRoot();

    renderHostAbsentNotice(root);

    // The route a focus-call scan does not cover. `autofocus` moves focus with no call
    // anywhere, and a `tabindex` is how Surface 1 takes focus deliberately — which is
    // correct there and forbidden here (UI-SPEC V-3: Surface 1 is the only claimant).
    for (const element of everyNode(root)) {
      expect(element.attributes.tabindex).toBeUndefined();
      expect(element.attributes.autofocus).toBeUndefined();
    }
  });

  it('contains no focus call in its source', () => {
    expect(SOURCE).not.toMatch(/\.focus\(/);
  });
});

describe('at most one banner per widget', () => {
  it('does not produce a second on a second render', () => {
    const { root } = widgetRoot();

    renderHostAbsentNotice(root);
    renderHostAbsentNotice(root);
    renderHostAbsentNotice(root);

    // UI-SPEC V-2. The hook that calls this runs on every update, so "at most once" has
    // to hold here rather than at the call site — a guard in one caller is a guarantee
    // the next caller does not inherit.
    expect(root.children.filter((n) => n.attributes.part === HOST_ABSENT_PART)).toHaveLength(1);
  });

  it('gives each of six orphaned widgets its own banner', () => {
    // Also V-2, and it is the case that stops the rule above being implemented as a
    // module-wide "already done" flag. Six orphaned widgets show six in-widget banners
    // and no page-level one, because each is separately not recording.
    const roots = Array.from({ length: 6 }, (_, index) => widgetRoot(`widget-${index}`));

    for (const { root } of roots) renderHostAbsentNotice(root);

    for (const { root } of roots) {
      expect(root.children.filter((n) => n.attributes.part === HOST_ABSENT_PART)).toHaveLength(1);
    }
  });
});

describe('every custom-property reference carries a fallback', () => {
  const references = SOURCE.match(/var\([^)]*\)/g) ?? [];

  it('found custom-property references to check', () => {
    // Anti-vacuity, and it carries real weight here. A file with no reference at all
    // satisfies "every reference has a fallback" vacuously and forever, which is exactly
    // how a themed surface quietly becomes an unthemeable one.
    expect(references.length).toBeGreaterThan(0);
  });

  it('gives every one of them a fallback', () => {
    // UI-SPEC W-2. A fallback-less reference in a widget is a STANDALONE-005 violation,
    // and this is the surface where that is guaranteed rather than merely likely: it
    // renders EXACTLY when there is no host, which means exactly when there is no token
    // layer. Without a fallback the text goes to its initial value against a background
    // that collapsed with it, and the banner renders unreadable on the one deployment
    // nobody is watching.
    expect(references.filter((reference) => !reference.includes(','))).toEqual([]);
  });

  it('uses the documented default as the fallback rather than a second palette', () => {
    // A fallback that disagrees with its token is a second palette nobody knows exists,
    // and it is invisible precisely because it only shows up where the token is absent.
    // Spot-checked against the phase's Color and Spacing tables.
    expect(SOURCE).toContain('var(--wn-danger-tint, #fcecea)');
    expect(SOURCE).toContain('var(--wn-danger, #8f1e18)');
    expect(SOURCE).toContain('var(--wn-fg, #16191d)');
    expect(SOURCE).toContain('var(--wn-invalid-rail-width, 3px)');
    expect(SOURCE).toContain('var(--wn-space-md, 16px)');
  });

  it('identifies the region with a rail rather than with the tint alone', () => {
    // A tint is a fill and a fill is never a boundary — the danger tint is 1.15:1 against
    // white, far under 3:1. The inline-start rail at 8.87:1 is the only element meeting
    // 1.4.11, so removing it on the grounds that the tint already shows the region is the
    // change this case exists to fail.
    expect(SOURCE).toMatch(/border-inline-start:/);
  });

  it('uses logical properties only', () => {
    // W-5 and L-4. The content language arrives from the host and includes Arabic and
    // Hebrew; a physical rail would sit on the wrong side of the widget for half its
    // audience, on the surface that exists to be noticed.
    expect(SOURCE).not.toMatch(/\b(margin|padding|border)-(left|right|top|bottom)\s*:/);
  });

  it('introduces no scroller and no fixed height', () => {
    // UI-SPEC E7 `overflow`: the banner wraps within the widget's own root and the page
    // gets longer. A fixed height is also the standard way to fail 1.4.12 text spacing.
    expect(SOURCE).not.toMatch(/overflow\s*:\s*(auto|scroll)/);

    // The lookbehind is load-bearing rather than pedantic: `line-height` is required by
    // the Typography contract and `\bheight` matches inside it, so the naive form of this
    // assertion fails against a correct file and teaches the next person to delete it.
    expect(SOURCE).not.toMatch(/(?<![-\w])(height|block-size)\s*:/);
  });
});

describe('the operator diagnostic', () => {
  /** @type {import('vitest').MockInstance} */
  let warn;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('is emitted exactly once per widget', () => {
    const { root } = widgetRoot('scored-mcq');

    renderHostAbsentNotice(root);
    renderHostAbsentNotice(root);

    // Once per banner, not once per render. The hook that calls this runs on every update
    // of the element, and a diagnostic that repeated there would bury itself in its own
    // output by the third re-render.
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('names the widget and the marker state', () => {
    const { root } = widgetRoot('scored-mcq');

    renderHostAbsentNotice(root);
    const [message] = warn.mock.calls[0];

    // The two facts that make it fixable: which widget, and what the page claimed. Either
    // alone leaves whoever is debugging the page guessing at the other.
    expect(message).toContain('scored-mcq');
    expect(message).toContain(HOST_EXPECTED_ATTRIBUTE);
  });

  it('carries no stack and no internal path', () => {
    const { root } = widgetRoot();

    renderHostAbsentNotice(root);
    const [message] = warn.mock.calls[0];

    // A learner may have the console open. A module path or a stack there is a disclosure
    // nobody authorised, and it is useless to the only person who can act on the notice.
    expect(message).not.toMatch(/packages\/|\.js:|at \w+ \(/);
    expect(SOURCE).not.toMatch(/\.stack\b|import\.meta\.url/);
  });

  it('is the operator half and never reaches the learner surface', () => {
    const { root } = widgetRoot('scored-mcq');

    renderHostAbsentNotice(root);
    const [message] = warn.mock.calls[0];
    const rendered = root.children[0].children.map((n) => n.textContent).join(' ');

    // Two audiences, two surfaces, and neither gets the other's text. The tag name is
    // meaningless to a learner and forbidden as content besides; the plain-terms
    // consequence is not what whoever is debugging the page needs.
    expect(rendered).not.toContain('scored-mcq');
    expect(rendered).not.toContain(HOST_EXPECTED_ATTRIBUTE);
    expect(message).not.toContain(HOST_ABSENT_STRINGS.body);
  });
});

describe('the part is exposed and never required', () => {
  it('is on the banner container', () => {
    const { root } = widgetRoot();

    renderHostAbsentNotice(root);

    expect(root.children[0].attributes.part).toBe(HOST_ABSENT_PART);
  });

  it('says in its own source that nothing may depend on it', () => {
    // UI-SPEC W-3, and the reason it is asserted rather than trusted: a part that
    // something came to depend on would put a styling hook inside the conformance gate,
    // and a third-party implementer would then fail the suite for a reason with nothing
    // to do with the protocol. A widget exposing no part at all is fully conformant.
    expect(SOURCE).toMatch(/EXPOSED, NEVER REQUIRED/);
  });
});
