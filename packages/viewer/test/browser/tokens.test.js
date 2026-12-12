// Theming tokens, applied by the viewer (ENVELOPE-036..039, MODULE-032, A11Y-030).
//
// The widget's declarations come from the install record (the `manifest` option, keyed by
// digest); the author's values from its entry's `tokens`; the host's from the `tokens` option.
// Each case reads the element's computed custom properties, which is what the widget's own
// stylesheet would see.

import { afterEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import { createViewer } from '../../src/index.js';
import { WidgetClass as ContainerWidgetClass } from '../../../../widgets/container/src/index.js';

const ORIGIN_BASE = 'https://cdn.example.test/';
const DECLARED = [
  { name: '--t-accent', syntax: '<color>', default: '#000000' },
  { name: '--t-gap', syntax: '<length>', default: '8px' },
];

let counter = 0;
const built = [];
const roots = [];

afterEach(async () => {
  while (built.length > 0) built.pop().destroy();
  while (roots.length > 0) roots.pop().remove();
  await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
});

/** A widget written by hand, which finds its host so a preference change reaches it. */
class Leaf extends HTMLElement {
  connectedCallback() {
    this.dispatchEvent(
      new CustomEvent('webnubs:host', {
        detail: { version: null, connect: null },
        bubbles: true,
        composed: true,
      }),
    );
  }
}

const digestOf = (widgetId) => `sha256-tokens-${widgetId}`;
const entry = (widgetId, path, extra = {}) => ({
  widgetId,
  module: { origin: 'primary', path, integrity: digestOf(widgetId) },
  config: {},
  configVersion: 1,
  ...extra,
});

/** Each module path resolves to a fresh tag of the class published there. */
function seam() {
  const registered = new Map();
  return async (url) => {
    if (registered.has(url)) return registered.get(url);
    counter += 1;
    const tagName = `tokens-case-${counter}`;
    const base = String(url).endsWith('/container.js') ? ContainerWidgetClass : Leaf;
    customElements.define(tagName, class extends base {});
    registered.set(url, tagName);
    return tagName;
  };
}

async function boot({ widgets, tokens, preferences, logged = [] }) {
  const root = document.createElement('div');
  document.body.append(root);
  roots.push(root);
  counter += 1;
  const manifest = Object.fromEntries(
    widgets.map((w) => [w.module.integrity, { title: w.widgetId, tokens: DECLARED }]),
  );
  const viewer = createViewer({
    root,
    origins: { primary: ORIGIN_BASE },
    manifest,
    content: { schemaVersion: 1, contentInstanceId: `tokens-${counter}`, widgets },
    logger: {
      error: () => {},
      info: () => {},
      warn: (...args) => logged.push(args.join(' ')),
    },
    resolveModule: seam(),
    ...(tokens === undefined ? {} : { tokens }),
    ...(preferences === undefined ? {} : { preferences }),
  });
  built.push(viewer);
  await viewer.boot();
  for (let turn = 0; turn < 10; turn += 1) await new Promise((r) => setTimeout(r, 0));
  return root;
}

/** The mounted element for `widgetId`, through the viewer's shadow root and any container's. */
function elementOf(root, widgetId) {
  const walk = (node) => {
    for (const element of node.querySelectorAll('*')) {
      if (element.dataset?.webnubsWidgetId === widgetId || element.widgetId === widgetId) {
        return element;
      }
      if (element.shadowRoot) {
        const found = walk(element.shadowRoot);
        if (found) return found;
      }
    }
    return null;
  };
  const found = walk(root);
  if (!found) throw new Error(`no element for ${widgetId}`);
  return found;
}

const value = (element, name) => getComputedStyle(element).getPropertyValue(name).trim();

describe('theming tokens', () => {
  it("applies an author's values to the widget's element", async () => {
    const root = await boot({
      widgets: [entry('w', 'w.js', { tokens: { '--t-accent': '#aa0000', '--t-gap': '12px' } })],
    });
    const element = elementOf(root, 'w');
    expect(value(element, '--t-accent')).toBe('#aa0000');
    expect(value(element, '--t-gap')).toBe('12px');
    expect(element.hasAttribute('style')).toBe(true);
  });

  it("applies the host's values under the author's", async () => {
    const root = await boot({
      widgets: [entry('w', 'w.js', { tokens: { '--t-accent': '#aa0000' } })],
      tokens: { [digestOf('w')]: { values: { '--t-accent': '#0000aa', '--t-gap': '4px' } } },
    });
    const element = elementOf(root, 'w');
    expect(value(element, '--t-accent')).toBe('#aa0000');
    expect(value(element, '--t-gap')).toBe('4px');
  });

  it("leaves only the host's values when it switched author theming off", async () => {
    const root = await boot({
      widgets: [entry('w', 'w.js', { tokens: { '--t-accent': '#aa0000' } })],
      tokens: {
        [digestOf('w')]: { values: { '--t-gap': '4px' }, authorTheming: false },
      },
    });
    const element = elementOf(root, 'w');
    expect(value(element, '--t-accent')).toBe('');
    expect(value(element, '--t-gap')).toBe('4px');
  });

  it('ignores an undeclared token and an invalid value, says so, and still renders', async () => {
    const logged = [];
    const root = await boot({
      widgets: [
        entry('w', 'w.js', {
          tokens: { '--t-accent': 'url(https://x.example/a.png)', '--t-other': '#fff' },
        }),
      ],
      logged,
    });
    const element = elementOf(root, 'w');
    expect(value(element, '--t-accent')).toBe('');
    expect(value(element, '--t-other')).toBe('');
    expect(element.isConnected).toBe(true);
    expect(logged.filter((line) => line.includes('ignored'))).toHaveLength(2);
  });

  it('applies no colour while the learner asks for more contrast', async () => {
    const root = await boot({
      widgets: [entry('w', 'w.js', { tokens: { '--t-accent': '#aa0000', '--t-gap': '12px' } })],
      preferences: { contrast: 'more' },
    });
    const element = elementOf(root, 'w');
    expect(value(element, '--t-accent')).toBe('');
    expect(value(element, '--t-gap')).toBe('12px');
  });

  it('contrast toggled after mount: colours go, and come back', async () => {
    const root = await boot({
      widgets: [entry('w', 'w.js', { tokens: { '--t-accent': '#aa0000', '--t-gap': '12px' } })],
    });
    const element = elementOf(root, 'w');
    expect(value(element, '--t-accent')).toBe('#aa0000');

    await commands.emulateMedia({ contrast: 'more' });
    await expect.poll(() => value(element, '--t-accent')).toBe('');
    expect(value(element, '--t-gap')).toBe('12px');

    await commands.emulateMedia({ contrast: 'no-preference' });
    await expect.poll(() => value(element, '--t-accent')).toBe('#aa0000');
  });

  it("container group: a container's values reach its children, and a child's own win", async () => {
    const widgets = [
      entry('box', 'container.js', {
        slots: [
          { slotId: 'one', childWidgetId: 'child-a', label: 'A' },
          { slotId: 'two', childWidgetId: 'child-b', label: 'B' },
        ],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'exclude-from-denominator',
        tokens: { '--t-accent': '#ff0000' },
      }),
      entry('child-a', 'a.js', { tokens: { '--t-accent': '#00ff00' } }),
      entry('child-b', 'b.js'),
    ];
    const root = await boot({ widgets });
    expect(value(elementOf(root, 'child-a'), '--t-accent')).toBe('#00ff00');
    expect(value(elementOf(root, 'child-b'), '--t-accent')).toBe('#ff0000');

    await commands.emulateMedia({ contrast: 'more' });
    await expect.poll(() => value(elementOf(root, 'child-a'), '--t-accent')).toBe('');
    expect(value(elementOf(root, 'child-b'), '--t-accent')).toBe('');
  });

  it("a host's author-theming switch holds inside a container: the group's values don't reach that child", async () => {
    const widgets = [
      entry('box', 'container.js', {
        slots: [{ slotId: 'one', childWidgetId: 'child-a', label: 'A' }],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'exclude-from-denominator',
        tokens: { '--t-accent': '#ff00ff' },
      }),
      entry('child-a', 'a.js'),
    ];
    const root = await boot({
      widgets,
      tokens: { [digestOf('child-a')]: { authorTheming: false } },
    });
    expect(value(elementOf(root, 'box'), '--t-accent')).toBe('#ff00ff');
    expect(value(elementOf(root, 'child-a'), '--t-accent')).toBe('');
  });

  it('refuses a host tokens option of the wrong shape', () => {
    expect(() =>
      createViewer({
        root: document.createElement('div'),
        origins: { primary: ORIGIN_BASE },
        content: { schemaVersion: 1, contentInstanceId: 'x', widgets: [] },
        tokens: 'nonsense',
      }),
    ).toThrow(TypeError);
  });
});
