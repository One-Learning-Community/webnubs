// Markdown.rozie: authored Markdown in a Rozie view, rendered through markdown-dom's own
// renderers into a ref, never through a markup string. Compiled here by Rozie's Solid target, the
// way a Rozie nub compiles it.
import { afterEach, describe, expect, it } from 'vitest';
import { createComponent, createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import Markdown from '../../src/Markdown.rozie';

const disposers = [];

function mount(props) {
  const host = document.createElement('div');
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  disposers.push(
    render(() => createComponent(Markdown, props), root),
    () => host.remove(),
  );
  return root;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
});

describe('Markdown.rozie', () => {
  it('renders inline emphasis', async () => {
    const root = mount({ source: 'Pick every **verb**.' });
    await settle();
    expect(root.querySelector('strong')?.textContent).toBe('verb');
    expect(root.querySelector('.md')?.tagName).toBe('SPAN');
  });

  it('renders a block when asked', async () => {
    const root = mount({ source: 'One\n\nTwo', block: true });
    await settle();
    expect(root.querySelector('.md')?.tagName).toBe('DIV');
    expect(root.querySelectorAll('p')).toHaveLength(2);
  });

  it('updates when source changes', async () => {
    const [source, setSource] = createSignal('a');
    const root = mount({
      get source() {
        return source();
      },
    });
    await settle();
    expect(root.querySelector('em')).toBeNull();
    setSource('*b*');
    await settle();
    expect(root.querySelector('em')?.textContent).toBe('b');
  });

  it('drops a non-https link', async () => {
    const root = mount({ source: '[x](http://e.test)' });
    await settle();
    expect(root.querySelector('a[href^="http:"]')).toBeNull();
  });
});

describe('Markdown.rozie source', () => {
  it('never uses innerHTML or r-html', async () => {
    const source = await (await fetch(new URL('../../src/Markdown.rozie', import.meta.url))).text();
    expect(source).not.toMatch(/innerHTML|r-html/);
  });
});
