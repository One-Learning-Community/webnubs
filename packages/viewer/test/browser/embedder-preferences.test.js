// An embedder can hand the viewer the learner's preferences.
//
// A host that has its own setting (an in-app "reduce motion" switch, a language picker, a
// developer's preview toolbar) knows something the page's media queries and `lang` do not.
// `createViewer({preferences})` lets it say so: each member it gives replaces what the viewer
// would have read, and each member it leaves out is still read from the page, at boot and after
// a media change alike.

import { afterEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import { createViewer } from '../../src/index.js';

let counter = 0;
const built = [];
const boxes = [];

afterEach(async () => {
  while (built.length > 0) built.pop().destroy();
  while (boxes.length > 0) boxes.pop().remove();
  document.documentElement.removeAttribute('lang');
  await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
});

/**
 * A widget that records what it held when it connected. It discovers its host, because a
 * media change is re-delivered only to the elements in the viewer's context table, and an
 * element enters that table by the handshake (see `defineChangeRecorder` in
 * preferences.test.js).
 */
function defineRecorder() {
  const tagName = `vendor-embedder-pref-${(counter += 1)}`;
  customElements.define(
    tagName,
    class extends HTMLElement {
      connectedCallback() {
        this.dispatchEvent(
          new CustomEvent('webnubs:host', {
            detail: { version: null, connect: null },
            bubbles: true,
            composed: true,
          }),
        );
        this.atConnection ??= {
          contentLanguage: this.contentLanguage,
          reducedMotion: this.reducedMotion,
          contrast: this.contrast,
        };
      }
    },
  );
  return tagName;
}

async function boot(preferences) {
  const root = document.createElement('div');
  document.body.append(root);
  boxes.push(root);
  const tagName = defineRecorder();
  const viewer = createViewer({
    root,
    origins: { primary: 'https://cdn.example.test/' },
    content: {
      schemaVersion: 1,
      contentInstanceId: `instance-${(counter += 1)}`,
      widgets: [
        {
          widgetId: 'w0',
          module: {
            origin: 'primary',
            path: 'widgets/thing/1.0.0/index.js',
            integrity: `sha256-${'0'.repeat(64)}`,
          },
          config: { stem: 'anything' },
          configVersion: 1,
        },
      ],
    },
    probe: async () => true,
    resolveModule: async () => tagName,
    preferences,
  });
  built.push(viewer);
  await viewer.boot();
  const element = root
    .querySelector(':scope > [data-webnubs-viewer]')
    ?.shadowRoot?.querySelector(tagName);
  if (!element) throw new Error('the widget did not mount');
  return element;
}

describe("an embedder's preferences", () => {
  it("reach the widget before it connects, in place of the page's", async () => {
    document.documentElement.setAttribute('lang', 'en');
    const element = await boot({ contentLanguage: 'fr', reducedMotion: true, contrast: 'more' });

    expect(element.atConnection).toEqual({
      contentLanguage: 'fr',
      reducedMotion: true,
      contrast: 'more',
    });
  });

  it('leave the members they omit to be read from the page', async () => {
    document.documentElement.setAttribute('lang', 'de');
    await commands.emulateMedia({ reducedMotion: 'reduce', contrast: 'no-preference' });

    const element = await boot({ contrast: 'more' });

    expect(element.atConnection).toEqual({
      contentLanguage: 'de',
      reducedMotion: true,
      contrast: 'more',
    });
  });

  it('still win after a media change', async () => {
    const element = await boot({ reducedMotion: false });

    await commands.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
    // Chromium announces a media change on its own schedule, not within the next task (see
    // `changeMedia` in preferences.test.js). The page's contrast arriving is the sign the
    // viewer re-read; the embedder's reducedMotion must have survived that re-read.
    await expect.poll(() => element.contrast, { timeout: 5000 }).toBe('more');
    expect(element.reducedMotion).toBe(false);
  });

  it('are refused at construction when they are not an object', () => {
    expect(() =>
      createViewer({
        root: document.createElement('div'),
        origins: { primary: 'https://cdn.example.test/' },
        content: { schemaVersion: 1, contentInstanceId: 'x', widgets: [] },
        preferences: 'fr',
      }),
    ).toThrow(TypeError);
  });

  it('are refused at construction when a member has the wrong type', () => {
    expect(() =>
      createViewer({
        root: document.createElement('div'),
        origins: { primary: 'https://cdn.example.test/' },
        content: { schemaVersion: 1, contentInstanceId: 'x', widgets: [] },
        preferences: { reducedMotion: 'yes' },
      }),
    ).toThrow(TypeError);
  });
});
