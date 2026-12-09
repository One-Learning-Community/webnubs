// The default host reads the learner's environment, and this is the only file in the
// package that needs a real engine to say so.
//
// WHY THIS IS A BROWSER TEST AND WHY A NODE TEST WOULD HAVE BEEN WORTHLESS. Every other
// test in `packages/widget-base` runs against a bare `EventTarget`, and
// `test/connect-host.test.js` argues at length that this is right rather than convenient:
// an `EventTarget` is genuinely all `connectHost` needs. The behaviour asserted here is
// the exception. `pushPreferences` performs a MEDIA QUERY, and a media feature has no
// meaning outside an engine that has one. The only node test available would stub the
// query and then assert that the stub answered the way the test wrote it — a test that
// passes identically against a default host which reads the environment and against one
// which reads nothing at all.
//
// SO THE FEATURE IS VARIED THROUGH THE ENGINE RATHER THAN THROUGH THE CODE. Playwright's
// `emulateMedia` moves Chromium's own answer to `prefers-reduced-motion` and
// `prefers-contrast`; it is reached from here through the custom command declared in
// `packages/widget-base/vitest.config.ts`, because Playwright lives on the Node side of
// Browser Mode. Nothing below replaces `matchMedia`, and nothing below replaces the
// host's own method — what runs is the shipped code path, answering a preference the
// operating system would otherwise have to be configured to report.
//
// "BEFORE FIRST RENDER" IS ASSERTED AS A MOMENT, NOT AS AN EVENTUAL VALUE. LIFECYCLE-023
// requires the push to land before the widget first renders, and a preference that
// arrives after the first paint is a preference the first paint ignored — which is
// exactly the failure a test that simply awaited the connection and then read the
// property would fail to notice. The recorder below snapshots its three properties from a
// microtask queued during `connectedCallback`, which is where `ReactiveElement` schedules
// its own first update, so the snapshot is taken at the earliest tick any render could
// read them.
//
// THE RECORDER IS A PLAIN `HTMLElement` AND IMPORTS NOTHING BUT THE MAIN ENTRY. Reaching
// for `WebNubsElement` would test the Lit convenience rather than the substrate, and the
// substrate's whole claim is that a vanilla implementer gets this without inheriting a
// framework. If the push only reached Lit subclasses, this file would still be green.

import { afterEach, describe, expect, it } from 'vitest';
// `vitest/browser` rather than `@vitest/browser/context`: the latter is deprecated in 4.1
// and is removed in the next major. Same object, current specifier.
import { commands } from 'vitest/browser';

import { DECLARABLE, connectHost } from '../src/index.js';

/** Registered element names are permanent, so every mount gets its own. */
let defined = 0;

/** Everything appended to the document, so a case cannot leak an element into the next. */
const mounted = [];

/** The page's own language, restored after any case that moves it. */
const PAGE_LANGUAGE = document.documentElement.getAttribute('lang');

/**
 * The three properties a host pushes, read off an element.
 *
 * `in` as well as the value, because the failure being closed is a property left
 * UNDEFINED — a property the widget's own default answers. `false` and absent are the
 * same to a widget that initialises its own field to `false`, and they are not the same
 * fact: one is the environment's answer and the other is nobody's.
 *
 * @param {Element} element
 * @returns {object}
 */
function snapshot(element) {
  return {
    contentLanguage: element.contentLanguage,
    reducedMotion: element.reducedMotion,
    contrast: element.contrast,
    pushed: ['contentLanguage', 'reducedMotion', 'contrast'].every((name) => name in element),
  };
}

/**
 * Define a fresh recorder element and mount one, connected to whatever host the page has —
 * which is none, so the default host of STANDALONE-005 applies.
 *
 * @param {object} [options]
 * @param {readonly string[]} [options.capabilities]
 * @returns {Promise<Element>}
 */
async function mountRecorder({ capabilities = [] } = {}) {
  defined += 1;
  const tag = `webnubs-preference-recorder-${defined}`;

  customElements.define(
    tag,
    class extends HTMLElement {
      connectedCallback() {
        this.connecting = connectHost(this, { capabilities }).then((connection) => {
          this.connection = connection;
          return connection;
        });

        // The same tick `ReactiveElement` schedules its first update in. Guarded against
        // a second connection, because a moved element reconnects and the FIRST render is
        // the one under test.
        queueMicrotask(() => {
          if (this.atFirstRender === undefined) this.atFirstRender = snapshot(this);
        });
      }
    },
  );

  const element = document.createElement(tag);
  mounted.push(element);
  document.body.append(element);
  await element.connecting;
  return element;
}

afterEach(async () => {
  while (mounted.length > 0) mounted.pop().remove();

  // Emulation is per page and outlives a test, so a case that left the engine reporting a
  // preference would hand the next case an environment it did not ask for — and the next
  // case would pass or fail according to its position in the file.
  await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });

  if (PAGE_LANGUAGE === null) document.documentElement.removeAttribute('lang');
  else document.documentElement.setAttribute('lang', PAGE_LANGUAGE);
});

describe('the reduced-motion preference reaches a widget on a bare page', () => {
  it('is true before first render when the environment prefers reduced motion', async () => {
    await commands.emulateMedia({ reducedMotion: 'reduce' });

    const element = await mountRecorder();

    // A11Y-011 and LIFECYCLE-023 together, on a page with no host at all. This is the
    // assertion the whole plan exists for: without it the widget's own default decides,
    // and a learner who asked their operating system for less motion gets all of it.
    expect(element.atFirstRender.reducedMotion).toBe(true);
  });

  it('is false — set, not absent — when the environment prefers nothing', async () => {
    await commands.emulateMedia({ reducedMotion: 'no-preference' });

    const element = await mountRecorder();

    expect(element.atFirstRender.reducedMotion).toBe(false);
    // The distinction that matters. A host which pushed only the preferred case would
    // satisfy the assertion above and leave this one to the widget's constructor, which
    // is the silent decision being removed rather than a smaller version of it.
    expect(element.atFirstRender.pushed).toBe(true);
  });
});

describe('the contrast preference reaches a widget on a bare page', () => {
  it('carries the raised value when the environment prefers more contrast', async () => {
    await commands.emulateMedia({ contrast: 'more' });

    const element = await mountRecorder();

    // `'more'` rather than a boolean, because A11Y-011 names `contrast` as a string over
    // `prefers-contrast`'s own four states. A boolean could not carry `less` at all, and
    // this value is read back off the element rather than inferred from the push having
    // run — the property arriving is the claim, not the code path.
    expect(element.atFirstRender.contrast).toBe('more');
  });

  it('carries the not-preferred value when the environment prefers nothing', async () => {
    await commands.emulateMedia({ contrast: 'no-preference' });

    const element = await mountRecorder();

    // `'no-preference'` is `prefers-contrast`'s own name for this state, so the value the
    // host writes and the value the media feature reports are the same string. A host
    // that answered with a word of its own invention here would be pushing something
    // A11Y-011 does not name, which is the unenforced claim this file exists to prevent.
    expect(element.atFirstRender.contrast).toBe('no-preference');
  });
});

describe('the content language is delivered rather than inferred', () => {
  it('is the language the document states', async () => {
    document.documentElement.setAttribute('lang', 'cy');

    const element = await mountRecorder();

    // A11Y-010. The page's own statement, passed through unrepaired — a bare page has no
    // embedding to ask, and the document IS the only party that has said anything about
    // what language this content is in.
    expect(element.atFirstRender.contentLanguage).toBe('cy');
  });

  it('is the empty string when the document states none, and never a guess', async () => {
    document.documentElement.removeAttribute('lang');

    const element = await mountRecorder();

    // Deliberately not `'en'`. A host that invented a language would be making a
    // translation claim nobody made; the empty string is the page's own "I did not say",
    // which every widget already resolves through its own catalog rule.
    //
    // AND A11Y-010 NOW SAYS SO, which is what this assertion pins rather than merely
    // records. The requirement carried only "a BCP-47 language tag" until a later
    // amendment, and the empty string is not one — RFC 5646 gives every tag a primary
    // language subtag — so this test was green against a host the specification forbade.
    // The amended text names the empty string for content that declares no language and
    // forbids a guessed tag in its place; `packages/spec-tools/test/published-content-language.test.js`
    // pins that half, and this one pins the host's.
    expect(element.atFirstRender.contentLanguage).toBe('');
    expect(element.atFirstRender.pushed).toBe(true);
  });
});

describe('an environment with no media-feature API to ask', () => {
  /**
   * A document with no browsing context, and therefore no `defaultView` to query.
   *
   * THIS IS A REAL PLATFORM STATE RATHER THAN A STUB. `createHTMLDocument` returns a
   * document whose `defaultView` is `null`, which is the same shape the default host meets
   * under Node, inside a `DOMParser` result, and in any embedding that hands a widget an
   * element belonging to a document it did not display. Nothing is monkey-patched to
   * produce it.
   *
   * @returns {Element}
   */
  function elementInAViewlessDocument(language) {
    const doc = document.implementation.createHTMLDocument('');
    if (language !== undefined) doc.documentElement.setAttribute('lang', language);
    return doc.createElement('div');
  }

  it('does not throw, and reports both preferences as not preferred', async () => {
    // The engine is told to prefer BOTH, so an implementation that reached for the global
    // `matchMedia` instead of the element's own view would answer `true` and `'more'` here
    // and fail. That is the point of setting them: the assertion is not only "it did not
    // throw", it is "it did not report a preference it had no way to observe".
    await commands.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });

    const element = elementInAViewlessDocument();

    const connection = await connectHost(element, { capabilities: [] });

    expect(connection.mode).toBe('default');
    expect(element.reducedMotion).toBe(false);
    expect(element.contrast).toBe('no-preference');
  });

  it('still delivers the language, because the document states it without a window', async () => {
    const element = elementInAViewlessDocument('fr');

    await connectHost(element, { capabilities: [] });

    expect(element.contentLanguage).toBe('fr');
  });
});

describe('growing the host’s behaviour did not grow the widget’s privileges', () => {
  it('keeps the preference push out of the grant handed to the widget', async () => {
    const element = await mountRecorder({ capabilities: [...DECLARABLE] });

    const { services } = await element.connecting;

    // CHANNEL-008 closes the declarable set at four, and the push is
    // host-initiated: the host calls the widget, never the reverse. A widget that could
    // call it could tell itself whatever preference it liked and then claim it was
    // pushed.
    expect('pushPreferences' in services).toBe(false);
    expect(Object.keys(services)).toEqual([...DECLARABLE]);
  });
});
