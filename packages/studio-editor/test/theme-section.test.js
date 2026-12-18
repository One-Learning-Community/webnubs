// The Theme section: an author's values for the widget's declared tokens, built from the
// declarations alone, applied to the preview, and emitted for the host to keep in the entry.
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, ref } from 'vue';

import { FormRoot, ThemeSection } from '../src/components.js';
import { definePreviewWidget, nextPreviewTag, PreviewWidget } from './fixtures/preview-widget.js';

const SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    title: { type: 'string', 'x-grout': { field: 'string', label: 'w.title.label', order: 10 } },
  },
});

const DECLARATIONS = Object.freeze([
  { name: '--t-surface', syntax: '<color>', default: '#ffffff', description: 'Background.' },
  {
    name: '--t-fg',
    syntax: '<color>',
    default: '#000000',
    description: 'Text colour.',
    on: '--t-surface',
  },
  { name: '--t-gap', syntax: '<length>', default: '8px', description: 'Gap between items.' },
]);

/** A controlled harness, as an embedder is: what the section emits is handed back to it. */
function mount(props = {}, options = {}) {
  const emitted = [];
  const Harness = defineComponent({
    setup: () => {
      const tokens = ref(props.tokens ?? {});
      return () =>
        h(FormRoot, {
          formSchema: SCHEMA,
          ready: true,
          config: { title: 'Hello' },
          catalogs: { field: { bundle: { 'w.title.label': 'Title' } } },
          tokenDeclarations: DECLARATIONS,
          ...props,
          tokens: tokens.value,
          onTokens: (next) => {
            emitted.push(next);
            tokens.value = next;
          },
        });
    },
  });
  const result = render(Harness, options);
  return { ...result, emitted };
}

const section = (container) => container.querySelector('[data-wn-theme]');
const inputFor = (container, name) =>
  section(container).querySelector(`[data-wn-token="${name}"] input[type="text"]`);

const pickerFor = (container, name) =>
  section(container).querySelector(`[data-wn-token="${name}"] input[type="color"]`);

/** Opens the section and its "More settings", as an author does before changing a value. */
async function openAll(container) {
  const toggle = section(container).querySelector('.wn-theme__toggle');
  if (toggle.getAttribute('aria-expanded') === 'false') toggle.click();
  await nextTick();
  const more = section(container).querySelector('.wn-theme__toggle--more');
  if (more !== null && more.getAttribute('aria-expanded') === 'false') more.click();
  await nextTick();
}

const visible = (element) => element.closest('[hidden]') === null;

async function change(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await nextTick();
}

describe('the Theme section', () => {
  it('lists each declared token with its description and an input of its kind', () => {
    const { container } = mount();
    expect(section(container).querySelector('h2, h3').textContent).toBe('Theme');
    expect(inputFor(container, '--t-fg').type).toBe('text');
    expect(pickerFor(container, '--t-fg').type).toBe('color');
    expect(inputFor(container, '--t-gap').type).toBe('text');
    expect(section(container).textContent).toContain('Gap between items.');
  });

  it('labels the text field of a colour, which shows only what the author set', () => {
    const { container } = mount({ tokens: { '--t-fg': 'rebeccapurple' } });
    const row = section(container).querySelector('[data-wn-token="--t-fg"]');
    const label = row.querySelector('label');
    expect(document.getElementById(label.htmlFor)).toBe(inputFor(container, '--t-fg'));
    expect(inputFor(container, '--t-fg').value).toBe('rebeccapurple');
    expect(inputFor(container, '--t-surface').value).toBe('');
  });

  it('offers a picker that starts from the colour in force, when it is six-digit hex', () => {
    const { container } = mount({ tokenBaseline: { '--t-surface': '#fafafa' } });
    expect(pickerFor(container, '--t-surface').value).toBe('#fafafa');
    expect(pickerFor(container, '--t-fg').value).toBe('#000000');
    const text = inputFor(container, '--t-fg').getBoundingClientRect();
    const picker = pickerFor(container, '--t-fg').getBoundingClientRect();
    expect(picker.left).toBeGreaterThanOrEqual(text.right);
    expect(Math.abs(picker.top - text.top)).toBeLessThan(8);
    expect(pickerFor(container, '--t-fg').getAttribute('aria-label')).toBe(
      'Pick a colour: Text colour',
    );
  });

  it('shows no picker for a colour no picker can show, such as transparent', () => {
    const { container } = mount({
      tokenDeclarations: [
        { name: '--t-surface', syntax: '<color>', default: 'transparent', description: 'Background.' },
      ],
    });
    expect(pickerFor(container, '--t-surface')).toBeNull();
    expect(section(container).textContent).toContain('Default: transparent');
  });

  it('takes any colour typed into the text field, and a picked one', async () => {
    const { container, emitted } = mount();
    await change(inputFor(container, '--t-surface'), 'rgb(250 250 250)');
    expect(emitted.at(-1)).toEqual({ '--t-surface': 'rgb(250 250 250)' });
    expect(pickerFor(container, '--t-surface')).toBeNull();
    await change(inputFor(container, '--t-surface'), '#fefefe');
    await change(pickerFor(container, '--t-surface'), '#123456');
    expect(emitted.at(-1)).toEqual({ '--t-surface': '#123456' });
    expect(inputFor(container, '--t-surface').value).toBe('#123456');
  });

  it('puts Publish after the Theme section, and Publish still submits the form', async () => {
    const published = [];
    const { container } = mount({
      publish: async ({ config }) => {
        published.push(config);
      },
    });
    const button = container.querySelector('.wn-button--publish');
    expect(
      section(container).compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(button.form).toBe(container.querySelector('form'));
    button.click();
    await expect.poll(() => published.length).toBe(1);
  });

  it("puts the Theme section in the form's column, and Publish at its fields' edge", () => {
    const { container } = mount({ publish: async () => {} });
    const form = container.querySelector('form').getBoundingClientRect();
    const field = container.querySelector('form input').getBoundingClientRect();
    const theme = section(container).getBoundingClientRect();
    const button = container.querySelector('.wn-button--publish').getBoundingClientRect();
    expect([theme.left, theme.right]).toEqual([form.left, form.right]);
    expect(Math.abs(button.right - field.right)).toBeLessThan(1);
  });

  it('moves focus from a colour field to its Reset when a typed colour takes the picker away', async () => {
    const { container } = mount();
    await openAll(container);
    const field = inputFor(container, '--t-surface');
    await userEvent.click(field);
    await userEvent.keyboard('transparent');
    await userEvent.tab();
    await expect.poll(() => pickerFor(container, '--t-surface')).toBeNull();
    expect(document.activeElement).toBe(
      section(container).querySelector('[data-wn-token="--t-surface"] .wn-theme__reset'),
    );
  });

  it("names the picker after the token's description without its full stop", () => {
    const { container } = mount();
    expect(pickerFor(container, '--t-fg').getAttribute('aria-label')).toBe(
      'Pick a colour: Text colour',
    );
  });

  it('keeps Publish under the Theme section beside a preview taller than both, on a wide page', async () => {
    const wide = document.body.appendChild(document.createElement('div'));
    wide.style.inlineSize = '1400px';
    const tag = nextPreviewTag();
    const { container } = mount(
      { previewTag: tag, publish: async () => {} },
      { container: wide },
    );
    definePreviewWidget(tag, PreviewWidget);
    await nextTick();
    await openAll(container);
    const preview = container.querySelector('.wn-preview');
    preview.style.minBlockSize = '3000px';
    const theme = section(container).getBoundingClientRect();
    const lastRow = [...section(container).querySelectorAll('.wn-theme__row')].at(-1);
    const bar = container.querySelector('.wn-publish-bar').getBoundingClientRect();
    expect(preview.getBoundingClientRect().left).toBeGreaterThan(theme.right);
    expect(bar.top - lastRow.getBoundingClientRect().bottom).toBeLessThan(200);
    wide.remove();
  });

  it('is absent with no declarations, and when the host switched author theming off', () => {
    expect(section(mount({ tokenDeclarations: [] }).container)).toBeNull();
    expect(section(mount({ authorTheming: false }).container)).toBeNull();
  });

  it('is titled for the group on a container', () => {
    const { container } = mount({ themeGroup: true });
    expect(section(container).querySelector('h2, h3').textContent).toBe('Theme this group');
  });

  it('emits a valid value, and refuses a length without a unit', async () => {
    const { container, emitted } = mount();
    await change(inputFor(container, '--t-gap'), '8');
    expect(emitted).toEqual([]);
    expect(section(container).querySelector('[data-wn-token="--t-gap"]').textContent).toContain(
      'Enter a length, such as 8px or 0.5rem.',
    );
    await change(inputFor(container, '--t-gap'), '12px');
    expect(emitted.at(-1)).toEqual({ '--t-gap': '12px' });
  });

  it('warns when a colour falls under 4.5:1 against the colour it is drawn on, and still emits it', async () => {
    const { container, emitted } = mount();
    await change(inputFor(container, '--t-fg'), '#eeeeee');
    expect(emitted.at(-1)).toEqual({ '--t-fg': '#eeeeee' });
    expect(
      section(container).querySelector('[data-wn-token="--t-fg"] .wn-theme__warning').textContent,
    ).toBe('Low contrast against Background.');
  });

  it('resets a token to its default by removing it', async () => {
    const { container, emitted } = mount({ tokens: { '--t-gap': '12px' } });
    section(container).querySelector('[data-wn-token="--t-gap"] button').click();
    await nextTick();
    expect(emitted.at(-1)).toEqual({});
  });

  it("applies the author's values to the preview", async () => {
    const tag = nextPreviewTag();
    const { container } = mount({ previewTag: tag, tokens: { '--t-gap': '12px' } });
    definePreviewWidget(tag, PreviewWidget);
    await nextTick();
    const widget = container.querySelector(tag);
    await widget.settled;
    await expect
      .poll(() => getComputedStyle(widget).getPropertyValue('--t-gap').trim())
      .toBe('12px');
  });
  it('gives every label its own input when two sections share token names', () => {
    const { container } = render(
      defineComponent({
        setup: () => () =>
          h('div', [
            h(ThemeSection, { declarations: DECLARATIONS, idPrefix: 'a' }),
            h(ThemeSection, { declarations: DECLARATIONS, idPrefix: 'b' }),
          ]),
      }),
    );
    const sections = [...container.querySelectorAll('[data-wn-theme]')];
    expect(sections).toHaveLength(2);
    const ids = [...container.querySelectorAll('input[id]')].map((input) => input.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const own of sections) {
      for (const label of own.querySelectorAll('label[for]')) {
        const input = document.getElementById(label.htmlFor);
        expect(input).not.toBeNull();
        expect(own.contains(input)).toBe(true);
      }
    }
  });

  it('takes its heading from the embedder when given one', () => {
    const { container } = render(ThemeSection, {
      props: { declarations: DECLARATIONS, heading: 'Multiple choice' },
    });
    expect(section(container).querySelector('h2').textContent.trim()).toBe('Multiple choice');
  });

  it("starts from the host's baseline and says so, and resets to it", async () => {
    const { container, emitted } = mount({
      tokenBaseline: { '--t-gap': '20px', '--t-fg': '#777777' },
      tokens: { '--t-gap': '4px' },
    });
    const gapRow = () => section(container).querySelector('[data-wn-token="--t-gap"]');
    expect(gapRow().textContent).toContain('Host value: 20px');
    expect(gapRow().textContent).not.toContain('Default: 8px');
    expect(
      section(container).querySelector('[data-wn-token="--t-surface"]').textContent,
    ).toContain('Default: #ffffff');
    expect(pickerFor(container, '--t-fg').value).toBe('#777777');
    gapRow().querySelector('button').click();
    await nextTick();
    expect(emitted.at(-1)).toEqual({});
    expect(inputFor(container, '--t-gap').value).toBe('');
  });

  it('measures contrast against the colours the baseline sets', () => {
    const { container } = mount({ tokenBaseline: { '--t-surface': '#000000' } });
    expect(
      section(container).querySelector('[data-wn-token="--t-fg"] .wn-theme__warning')?.textContent,
    ).toBe('Low contrast against Background.');
  });
  it('renders its heading at the level the embedder asks for', () => {
    const { container } = render(ThemeSection, {
      props: { declarations: DECLARATIONS, heading: 'Token values', headingLevel: 3 },
    });
    expect(section(container).querySelector('h2')).toBeNull();
    expect(section(container).querySelector('h3').textContent.trim()).toBe('Token values');
  });

  it('tells the embedder which tokens hold a value that is not valid, and when none do', async () => {
    const invalid = [];
    const { container } = render(ThemeSection, {
      props: { declarations: DECLARATIONS, onInvalid: (names) => invalid.push(names) },
    });
    await change(inputFor(container, '--t-gap'), '8');
    expect(invalid.at(-1)).toEqual(['--t-gap']);
    await change(inputFor(container, '--t-gap'), '8px');
    expect(invalid.at(-1)).toEqual([]);
  });
  it('passes the names of tokens marked not valid on to its embedder, through FormRoot', async () => {
    const invalid = [];
    const { container } = mount({ onThemeInvalid: (names) => invalid.push(names) });
    await change(inputFor(container, '--t-gap'), '8');
    expect(invalid.at(-1)).toEqual(['--t-gap']);
  });

  it('starts closed, with the heading as its disclosure, so Publish follows the form', async () => {
    const { container } = mount({ publish: async () => {} });
    const toggle = section(container).querySelector('h2 > button.wn-theme__toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(visible(inputFor(container, '--t-fg'))).toBe(false);
    const form = container.querySelector('form').getBoundingClientRect();
    const button = container.querySelector('.wn-button--publish').getBoundingClientRect();
    expect(button.top - form.bottom).toBeLessThan(200);
    toggle.click();
    await nextTick();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(visible(inputFor(container, '--t-fg'))).toBe(true);
    expect(document.getElementById(toggle.getAttribute('aria-controls'))).not.toBeNull();
  });

  it('shows colours first and keeps lengths behind "More settings"', async () => {
    const { container } = mount();
    section(container).querySelector('.wn-theme__toggle').click();
    await nextTick();
    const more = section(container).querySelector('.wn-theme__toggle--more');
    expect(more.textContent.trim()).toBe('More settings');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(visible(inputFor(container, '--t-surface'))).toBe(true);
    expect(visible(inputFor(container, '--t-gap'))).toBe(false);
    more.click();
    await nextTick();
    expect(visible(inputFor(container, '--t-gap'))).toBe(true);
  });

  it('has no "More settings" when every token is of one kind', async () => {
    const { container } = mount({ tokenDeclarations: DECLARATIONS.filter((d) => d.syntax === '<length>') });
    await openAll(container);
    expect(section(container).querySelector('.wn-theme__toggle--more')).toBeNull();
    expect(visible(inputFor(container, '--t-gap'))).toBe(true);
  });

  it('starts open, "More settings" too, when the embedder asks', () => {
    const { container } = render(ThemeSection, { props: { declarations: DECLARATIONS, open: true } });
    expect(visible(inputFor(container, '--t-fg'))).toBe(true);
    expect(visible(inputFor(container, '--t-gap'))).toBe(true);
  });

  it('keeps a group holding a value marked not valid open', async () => {
    const { container } = mount();
    await openAll(container);
    await change(inputFor(container, '--t-gap'), '8');
    section(container).querySelector('.wn-theme__toggle--more').click();
    await nextTick();
    section(container).querySelector('.wn-theme__toggle').click();
    await nextTick();
    expect(visible(inputFor(container, '--t-gap'))).toBe(true);
  });

  it('moves focus to the value marked not valid when the author tries to close its group', async () => {
    const { container } = mount();
    await openAll(container);
    const gap = inputFor(container, '--t-gap');
    await change(gap, '8');
    const more = section(container).querySelector('.wn-theme__toggle--more');
    more.click();
    await nextTick();
    expect(document.activeElement).toBe(gap);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    // Fixed, the group the author opened stays open: it does not snap shut under them.
    await change(gap, '8px');
    expect(visible(gap)).toBe(true);
  });

  it('keeps every label on its own input when a token is named after a wrapper', async () => {
    const declarations = [
      { name: '--body', syntax: '<color>', default: '#ffffff', description: 'Body.' },
      { name: '--more', syntax: '<length>', default: '8px', description: 'More.' },
    ];
    const { container } = render(ThemeSection, { props: { declarations, open: true } });
    for (const label of container.querySelectorAll('.wn-theme__label')) {
      expect(document.getElementById(label.htmlFor).tagName).toBe('INPUT');
    }
  });

  it("draws its inputs and Reset as the form's own controls", async () => {
    const { container } = mount();
    expect(inputFor(container, '--t-fg').classList.contains('wn-control')).toBe(true);
    expect(
      section(container).querySelector('[data-wn-token="--t-fg"] .wn-theme__reset').classList,
    ).toContain('wn-button');
  });
});
