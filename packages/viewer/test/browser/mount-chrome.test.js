// Every mount-point state UI-SPEC's E9 row names, in a real document with real layout.
//
// This file is in the browser tier for a reason that is not habit. Three of its claims
// are about GEOMETRY — the skeleton reserves a box, the widget lands where the skeleton
// was, a long pinned URL wraps instead of forcing horizontal scroll at 320px — and
// geometry is the thing JSDOM approximates rather than computes. this project's CLAUDE.md
// rules JSDOM out for rendering claims for exactly this
// reason. A layout assertion under JSDOM is a comment with an `expect` around it.
//
// The mount points are driven by an injected `resolve`, so a case can hold a mount point
// in `loading` for as long as it needs to measure it. What that seam replaces is the
// registration cache — which `registration.test.js` exercises against a real registry
// and real verified bytes — and not the DOM, which is real here throughout.
//
// EVERY FIXTURE IS COMPOSED AS DOM. The ban list in `packages/eslint-config` applies to a
// test as much as to shipped code, and this file's own subject is a chrome surface that
// obeys it, so reaching for a markup string here would be the thing under test failing in
// the test that asserts it does not.

import { afterEach, describe, expect, it } from 'vitest';
import { CHROME_CSS, adoptChromeStyles, chromeStyleSheet } from '../../src/chrome/chrome.css.js';
import { VIEWER_CHROME_EN, createMountPoint, createWidgetStack } from '../../src/chrome/mount.js';
import { createLiveRegion } from '../../src/announce.js';
import { VIEWER_AUTHOR_EN } from '../../src/index.js';
import { GatingError } from '../../src/gating.js';
import { AggregationError } from '../../src/aggregate.js';

/** Nodes this file put in the document, removed after each case. */
const mounted = [];

/** Distinct per fixture, so no case can take a tag name another case registered. */
let fixtureCounter = 0;

function mount(node) {
  document.body.append(node);
  mounted.push(node);
  return node;
}

afterEach(() => {
  while (mounted.length > 0) mounted.pop().remove();
});

/**
 * A container in the viewer's stack, already styled: the stack wrapper inside a shadow
 * root that has adopted the chrome sheet, which is the only place the chrome applies.
 */
function container() {
  const host = mount(document.createElement('div'));
  const shadowRoot = host.attachShadow({ mode: 'open' });
  adoptChromeStyles(shadowRoot);
  const wrapper = document.createElement('div');
  wrapper.className = 'wn-stack';
  shadowRoot.append(wrapper);
  return wrapper;
}

/** A mount box inside a container. */
function box(parent) {
  const element = document.createElement('div');
  parent.append(element);
  return element;
}

/**
 * A widget reference in the content envelope's own shape (ENVELOPE-007, ENVELOPE-014,
 * ENVELOPE-029) rather than in a shape invented for this file.
 */
const widgetRef = (overrides = {}) => ({
  widgetId: `w-${(fixtureCounter += 1)}`,
  module: {
    url: 'https://cdn.example.test/widgets/thing/1.0.0/index.js',
    integrity: `sha256-${'0'.repeat(64)}`,
  },
  config: { stem: 'anything' },
  configVersion: 1,
  ...overrides,
});

/**
 * Register a real custom element with a known block size and return its tag name.
 *
 * A real registration rather than a stub, because the claim under test is that the
 * SKELETON is replaced by THE ELEMENT — a stub div would satisfy every assertion below
 * while proving nothing about an upgraded custom element landing in the flow.
 */
function defineWidget({ blockSize = '160px' } = {}) {
  const tagName = `vendor-mountfixture-${(fixtureCounter += 1)}`;
  customElements.define(
    tagName,
    class extends HTMLElement {
      connectedCallback() {
        this.style.display = 'block';
        this.style.blockSize = blockSize;
        this.dataset.upgraded = 'yes';
      }
    },
  );
  return tagName;
}

/** A deferred, so a case can hold a mount point in `loading` and measure it. */
function deferred() {
  let settle;
  const promise = new Promise((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

describe('mount-chrome', () => {
  describe('loading', () => {
    it('renders a skeleton at the widget’s own place in the flow, marked busy', async () => {
      const host = container();
      const point = createMountPoint({ container: box(host), ref: widgetRef(), resolve: () => new Promise(() => {}) });

      point.mount();
      await Promise.resolve();

      const skeleton = host.querySelector('.wn-mount__skeleton');
      expect(skeleton).not.toBeNull();
      expect(point.state()).toBe('loading');

      // Busy is on the MOUNT POINT, not on the page. A page-level busy state is the
      // aural form of the page-level spinner M-1 rules out: it says the whole page is
      // unusable when one of six widgets is still arriving.
      expect(skeleton.closest('.wn-mount').getAttribute('aria-busy')).toBe('true');
      expect(document.body.getAttribute('aria-busy')).toBeNull();

      // NOT AN EMPTY BOX. The skeleton has a real reserved box, measured rather than
      // inferred from the presence of a class name.
      const measured = skeleton.getBoundingClientRect();
      expect(measured.height).toBeGreaterThan(0);
      expect(measured.width).toBeGreaterThan(0);
    });

    it('leaves nothing of the skeleton behind when the element lands', async () => {
      const host = container();
      const tagName = defineWidget();
      const point = createMountPoint({
        container: box(host),
        ref: widgetRef(),
        resolve: async () => tagName,
      });

      await point.mount();

      // The three states are EXCLUSIVE. A skeleton left underneath a widget is the bug
      // that survives every "does the widget render" assertion ever written.
      expect(host.querySelector('.wn-mount__skeleton')).toBeNull();
      expect(host.querySelector('.wn-mount__notice')).toBeNull();
      expect(host.querySelector(tagName)?.dataset.upgraded).toBe('yes');
      expect(host.querySelector('.wn-mount').getAttribute('aria-busy')).toBeNull();
      expect(point.state()).toBe('ready');
    });

    it('hands the widget its configuration', async () => {
      const host = container();
      const tagName = defineWidget();
      const config = { stem: 'What is 6 times 7?' };
      const point = createMountPoint({
        container: box(host),
        ref: widgetRef({ config }),
        resolve: async () => tagName,
      });

      await point.mount();
      expect(host.querySelector(tagName).config).toBe(config);
    });

    it('lands the element where the skeleton was, measured', async () => {
      // THE HONEST VERSION OF M-1, AND IT IS NARROWER THAN "THE LAYOUT NEVER REFLOWS".
      // A widget's real height is unknowable before its bytes arrive, so a viewer cannot
      // promise the page height never changes. What it CAN promise, and what this
      // measures, is that the widget appears WHERE THE SKELETON WAS — the mount point's
      // block-start does not move, and neither does anything above it. That is the
      // difference between a widget arriving in place and a page that jumps.
      const host = container();
      const tagName = defineWidget({ blockSize: '160px' });
      const gate = deferred();

      const above = document.createElement('div');
      above.style.blockSize = '40px';
      host.append(above);

      const point = createMountPoint({
        container: box(host),
        ref: widgetRef(),
        resolve: () => gate.promise,
      });

      point.mount();
      await Promise.resolve();

      const mountBox = host.querySelector('.wn-mount');
      const skeletonBox = mountBox.getBoundingClientRect();
      const aboveBefore = above.getBoundingClientRect();
      expect(skeletonBox.height).toBeGreaterThan(0);

      gate.settle(tagName);
      await point.mount();
      await new Promise((resolve) => requestAnimationFrame(resolve));

      const landedBox = mountBox.getBoundingClientRect();
      expect(landedBox.top).toBeCloseTo(skeletonBox.top, 1);
      expect(above.getBoundingClientRect().top).toBeCloseTo(aboveBefore.top, 1);

      // And the reserved box was the right size for this widget, so nothing below moved
      // either. A skeleton that reserved zero would satisfy the two assertions above and
      // still make the page jump for everything after it.
      expect(landedBox.height).toBeCloseTo(skeletonBox.height, 0);
    });
  });

  describe('error', () => {
    it('renders the refusal naming the pinned URL, and registers nothing', async () => {
      const host = container();
      const url = 'https://cdn.example.test/widgets/thing/1.0.0/index.js';
      const point = createMountPoint({
        container: box(host),
        ref: widgetRef({ module: { url, integrity: `sha256-${'0'.repeat(64)}` } }),
        resolve: async () => {
          throw new Error('refused');
        },
        strings: VIEWER_AUTHOR_EN,
      });

      expect(await point.mount()).toBe('error');

      const notice = host.querySelector('.wn-mount__notice');
      expect(notice).not.toBeNull();
      expect(host.querySelector('.wn-mount__skeleton')).toBeNull();
      expect(host.querySelector('.wn-mount').getAttribute('aria-busy')).toBeNull();

      // The copy is the Copywriting Contract's, and the URL is in it.
      expect(notice.textContent).toContain(VIEWER_AUTHOR_EN['viewer/mount/error/heading']);
      expect(notice.querySelector('.wn-mount__url').textContent).toBe(url);
      expect(notice.textContent).toContain('packaging or delivery fault');
      expect(notice.textContent).toContain('not a problem with your work');
    });

    /** A refusal carrying a code, the way the viewer's own errors do. */
    function refusal(code) {
      return async () => {
        throw Object.assign(new Error('the words of the error itself'), code === undefined ? {} : { code });
      };
    }

    it('learner default: no URL and no cause', async () => {
      const host = container();
      const point = createMountPoint({ container: box(host), ref: widgetRef(), resolve: refusal('import-failed') });

      expect(await point.mount()).toBe('error');
      const notice = host.querySelector('.wn-mount__notice');
      expect(notice.querySelector('.wn-mount__notice-heading').textContent).toBe("This activity couldn't be loaded.");
      expect(notice.textContent).toContain('Let your instructor know.');
      expect(notice.querySelector('.wn-mount__url')).toBeNull();
      expect(notice.querySelector('.wn-mount__notice-cause')).toBeNull();
    });

    it("author catalog: the URL and the code's cause", async () => {
      const host = container();
      const url = 'https://cdn.example.test/widgets/thing/1.0.0/index.js';
      const point = createMountPoint({
        container: box(host),
        ref: widgetRef({ module: { url, integrity: `sha256-${'0'.repeat(64)}` } }),
        resolve: refusal('import-failed'),
        strings: VIEWER_AUTHOR_EN,
      });

      await point.mount();
      const notice = host.querySelector('.wn-mount__notice');
      expect(notice.querySelector('.wn-mount__url').textContent).toBe(url);
      expect(notice.querySelector('.wn-mount__notice-cause').textContent).toBe(
        VIEWER_AUTHOR_EN['viewer/mount/cause/import-failed'],
      );
      expect(notice.textContent).not.toContain('the words of the error itself');
    });

    it.each([[undefined], ['constructor'], ['no-such-code']])(
      'author catalog: code %s falls back to the general cause',
      async (code) => {
        const host = container();
        const point = createMountPoint({
          container: box(host),
          ref: widgetRef(),
          resolve: refusal(code),
          strings: VIEWER_AUTHOR_EN,
        });

        await point.mount();
        expect(host.querySelector('.wn-mount__notice-cause').textContent).toBe(
          VIEWER_AUTHOR_EN['viewer/mount/cause/other'],
        );
      },
    );

    it('author catalog: the console is named once, not twice', async () => {
      const host = container();
      const point = createMountPoint({ container: box(host), ref: widgetRef(), resolve: refusal(undefined), strings: VIEWER_AUTHOR_EN });

      await point.mount();
      const text = host.querySelector('.wn-mount__notice').textContent;
      expect(text.match(/browser console/gi)).toHaveLength(1);
    });

    it('the cause line is set like the body line', async () => {
      const host = container();
      const point = createMountPoint({ container: box(host), ref: widgetRef(), resolve: refusal('import-failed'), strings: VIEWER_AUTHOR_EN });

      await point.mount();
      const body = getComputedStyle(host.querySelector('.wn-mount__notice-body'));
      const cause = getComputedStyle(host.querySelector('.wn-mount__notice-cause'));
      for (const property of ['marginTop', 'marginBottom', 'fontSize', 'fontWeight', 'lineHeight', 'color']) {
        expect(cause[property], property).toBe(body[property]);
      }
    });

    it.each([
      ['gate', () => new GatingError('gate-slot-not-declared', 'words')],
      ['aggregation', () => new AggregationError('aggregation-policy-unknown', 'words')],
    ])('a %s refusal is a content fault: the structure notice, not the delivery one', async (_, make) => {
      for (const strings of [VIEWER_CHROME_EN, VIEWER_AUTHOR_EN]) {
        const host = container();
        const point = createMountPoint({
          container: box(host),
          ref: widgetRef(),
          resolve: async () => {
            throw make();
          },
          strings,
        });

        await point.mount();
        const notice = host.querySelector('.wn-mount__notice');
        expect(notice.querySelector('.wn-mount__notice-heading').textContent).toBe(strings['viewer/mount/structure/heading']);
        expect(notice.querySelector('.wn-mount__url')).toBeNull();
        expect(notice.querySelector('.wn-mount__notice-cause')).toBeNull();
      }
    });

    it('a host catalog without cause sentences shows no cause line', async () => {
      const host = container();
      const point = createMountPoint({
        container: box(host),
        ref: widgetRef(),
        resolve: refusal('hash-mismatch'),
        strings: { ...VIEWER_CHROME_EN, 'viewer/mount/error/heading': 'Ce contenu est indisponible.' },
      });

      await point.mount();
      expect(host.querySelector('.wn-mount__notice-cause')).toBeNull();
      expect(host.querySelector('.wn-mount__notice').textContent).not.toContain('viewer/mount/cause');
    });

    it.each([
      ['learner', VIEWER_CHROME_EN],
      ['author', VIEWER_AUTHOR_EN],
    ])('carries no stack, no internal path, and no digest (LIFECYCLE-026), %s catalog', async (_, strings) => {
      const host = container();
      const point = createMountPoint({
        container: box(host),
        ref: widgetRef(),
        resolve: async () => {
          const failure = new Error('internal detail nobody outside should read');
          failure.stack = 'at /srv/app/packages/viewer/src/integrity.js:317';
          failure.code = 'hash-mismatch';
          throw failure;
        },
        strings,
      });

      await point.mount();
      const text = host.querySelector('.wn-mount__notice').textContent;

      // The thrown error's own words must not reach a learner, and neither must the
      // expected or actual digest — `WidgetIntegrityError` carries both and only the
      // pinned URL is allowed through.
      expect(text).not.toContain('internal detail');
      expect(text).not.toContain('/srv/app');
      expect(text).not.toContain('integrity.js');
      expect(text).not.toMatch(/[0-9a-f]{64}/);
    });

    it('refuses content whose configVersion this viewer cannot interpret, on the same surface', async () => {
      // The question of unknown versions was answered by the studio design rather than invented
      // here: a render-time version disagreement is invalid content under ENVELOPE-005, and
      // the migration runner stays out of the viewer entirely. So it refuses, and it refuses BEFORE fetching anything.
      const host = container();
      let resolveCalls = 0;

      const point = createMountPoint({
        container: box(host),
        ref: widgetRef({ configVersion: 4 }),
        knownConfigVersion: 2,
        resolve: async () => {
          resolveCalls += 1;
          return 'never-reached';
        },
      });

      expect(await point.mount()).toBe('error');
      expect(resolveCalls).toBe(0);
      expect(host.querySelector('.wn-mount__notice').textContent).toContain(
        VIEWER_CHROME_EN['viewer/mount/version/heading'],
      );
      // No version NUMBER reaches the learner (Copywriting C-2); it goes to the console.
      expect(host.querySelector('.wn-mount__notice').textContent).not.toContain('4');
    });

    it('refuses an entry with no configVersion at all', async () => {
      // `configVersion` is required from the start (ENVELOPE-029).
      // An entry without one is malformed content, not old content, and there is no
      // legacy corpus to be gentle with.
      const host = container();
      const ref = widgetRef();
      delete ref.configVersion;

      const point = createMountPoint({ container: box(host), ref, resolve: async () => 'x-y' });
      expect(await point.mount()).toBe('error');
    });

    it('does not refuse a well-formed entry when no known version was supplied', async () => {
      // ANTI-VACUITY FOR THE TWO CASES ABOVE. A check that refused everything would pass
      // both of them, and this viewer only learns which config version it knows once the
      // widget has resolved — so the comparison must be absent rather than guessed.
      const host = container();
      const tagName = defineWidget();
      const point = createMountPoint({
        container: box(host),
        ref: widgetRef({ configVersion: 7 }),
        resolve: async () => tagName,
      });

      expect(await point.mount()).toBe('ready');
    });
  });

  describe('long-text', () => {
    it('wraps a long pinned URL at 320px instead of scrolling horizontally', async () => {
      // UI-SPEC L-2 (Reflow, AA) and L-6. A pinned URL is long by construction — origin,
      // package, version, content hash — and contains no spaces, so it is one unbreakable
      // token unless the stylesheet says otherwise.
      const host = container();
      host.style.inlineSize = '320px';

      const url = `https://cdn.example.test/${'segment-'.repeat(12)}/1.0.0/index-${'a'.repeat(96)}.js`;
      const point = createMountPoint({
        container: box(host),
        ref: widgetRef({ module: { url, integrity: `sha256-${'0'.repeat(64)}` } }),
        resolve: async () => {
          throw new Error('refused');
        },
        strings: VIEWER_AUTHOR_EN,
      });

      await point.mount();

      const notice = host.querySelector('.wn-mount__notice');
      // The notice fits its 320px column. `scrollWidth` beyond `clientWidth` is content
      // that has to be scrolled to, which is the 1.4.10 failure whether or not a scrollbar
      // is painted.
      expect(notice.scrollWidth).toBeLessThanOrEqual(notice.clientWidth + 1);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        document.documentElement.clientWidth,
      );

      // And it wrapped rather than being cut: the whole URL is still readable.
      expect(notice.querySelector('.wn-mount__url').textContent).toBe(url);
      expect(notice.querySelector('.wn-mount__url').getBoundingClientRect().height).toBeGreaterThan(
        20,
      );
    });
  });

  describe('partial', () => {
    it('lets one widget fail without blocking the others (M-3)', async () => {
      const host = container();
      const first = widgetRef();
      const failing = widgetRef();
      const last = widgetRef();

      // Keyed by reference identity rather than by position or by a counter, so the case
      // says which entry is expected to fail instead of computing it.
      const outcomes = new Map([
        [first, defineWidget()],
        [last, defineWidget()],
      ]);

      const stack = createWidgetStack({
        container: host,
        refs: [first, failing, last],
        resolve: async (ref) => {
          const tagName = outcomes.get(ref);
          if (tagName === undefined) throw new Error('refused');
          return tagName;
        },
      });

      const finalState = await stack.mountAll();

      expect(finalState).toBe('partial');
      expect(stack.points.map((point) => point.state()).filter((s) => s === 'ready')).toHaveLength(
        2,
      );
      expect(host.querySelectorAll('.wn-mount__notice')).toHaveLength(1);
      // The failure is at ITS OWN mount point. Nothing page-level renders.
      expect(host.querySelector('.wn-mount__notice').closest('.wn-mount')).not.toBeNull();
    });
  });

  describe('empty', () => {
    it('renders the live region and nothing else when content declares zero widgets', async () => {
      const host = container();
      const region = createLiveRegion(document);
      host.append(region);

      const stack = createWidgetStack({ container: host, refs: [] });

      expect(stack.state()).toBe('empty');
      expect(await stack.mountAll()).toBe('empty');

      // No spinner, no placeholder chrome, no reserved space — asserted as the container
      // holding exactly the live region and nothing beside it.
      expect(host.children).toHaveLength(1);
      expect(host.children[0]).toBe(region);
      expect(host.querySelector('.wn-mount')).toBeNull();
      expect(host.querySelector('.wn-mount__skeleton')).toBeNull();
      expect(host.querySelector('.wn-mount__notice')).toBeNull();
    });
  });

  describe('overflow', () => {
    it('introduces no inner scroller, so mount points lengthen the page', async () => {
      const host = container();
      host.style.inlineSize = '320px';

      const stack = createWidgetStack({
        container: host,
        refs: Array.from({ length: 8 }, () => widgetRef()),
        resolve: () => new Promise(() => {}),
      });
      stack.mountAll();
      await Promise.resolve();

      // Nothing the viewer created scrolls within itself (L-5). Eight skeletons make the
      // page longer, which is what keeps the 320px reflow requirement satisfiable for the
      // whole page rather than per widget.
      for (const element of [host, ...host.querySelectorAll('.wn-mount, .wn-mount__skeleton')]) {
        const style = getComputedStyle(element);
        expect([style.overflowX, style.overflowY].join(' ')).not.toMatch(/auto|scroll/);
        expect(element.scrollHeight).toBeLessThanOrEqual(element.clientHeight + 1);
      }

      expect(host.getBoundingClientRect().height).toBeGreaterThan(8 * 100);
    });
  });

  describe('the markup ban', () => {
    it('builds every chrome surface as DOM — the banned forms appear nowhere', async () => {
      // Structural, and it is a belt over the braces: `pnpm lint` fails the build on any
      // of these through `BANNED_FORMS`, and this case is what makes the guarantee legible
      // in the tier that renders the surface. A source scan is weaker than the linter and
      // is not standing in for it.
      const sources = await Promise.all(
        ['../../src/chrome/mount.js', '../../src/chrome/chrome.css.js'].map(async (path) =>
          (await fetch(new URL(path, import.meta.url))).text(),
        ),
      );

      for (const source of sources) {
        for (const banned of [
          'innerHTML',
          'outerHTML',
          'insertAdjacentHTML',
          'setHTMLUnsafe',
          'document.write',
          'parseFromString',
          'unsafeHTML',
          'srcdoc',
        ]) {
          expect(source).not.toContain(banned);
        }
      }

      // ANTI-VACUITY: the fetch really did return the modules, and not an empty string or
      // an index page, which would satisfy every assertion above.
      expect(sources[0]).toContain('createMountPoint');
      expect(sources[1]).toContain('wn-mount__notice');
    });

    it('the chrome sheet is one constructed sheet per document', () => {
      const frame = mount(document.createElement('iframe'));
      const other = /** @type {Document} */ (frame.contentDocument);

      const sheet = chromeStyleSheet(document);
      expect(chromeStyleSheet(document)).toBe(sheet);
      expect(sheet).toBeInstanceOf(CSSStyleSheet);

      const otherSheet = chromeStyleSheet(other);
      expect(otherSheet).not.toBe(sheet);

      // Adoption is same-document: a sheet built by this document would throw here.
      const otherHost = other.createElement('div');
      other.body.append(otherHost);
      const otherRoot = otherHost.attachShadow({ mode: 'open' });
      expect(() => adoptChromeStyles(otherRoot)).not.toThrow();
      expect(otherRoot.adoptedStyleSheets).toEqual([otherSheet]);
    });

    it('adopting twice adopts once, and no style element is ever created', () => {
      const host = mount(document.createElement('div'));
      const shadowRoot = host.attachShadow({ mode: 'open' });
      adoptChromeStyles(shadowRoot);
      adoptChromeStyles(shadowRoot);

      const sheet = chromeStyleSheet(document);
      expect(shadowRoot.adoptedStyleSheets.filter((s) => s === sheet)).toHaveLength(1);
      expect([...sheet.cssRules].map((r) => r.cssText).join('\n')).toContain('.wn-stack');
      expect(CHROME_CSS).not.toContain('.wn-viewer');
      // The test runner's page carries its own style element; what must be absent is any
      // style element carrying the chrome.
      const carriesChrome = (root) =>
        [...root.querySelectorAll('style')].some((style) => style.textContent.includes('wn-mount'));
      expect(carriesChrome(document)).toBe(false);
      expect(shadowRoot.querySelectorAll('style').length).toBe(0);
    });
  });
});
