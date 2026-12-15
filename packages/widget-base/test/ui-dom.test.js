// The shared icons and the shared stylesheet in a live document: what an icon element carries,
// and (from the stylesheet's arrival) what the shared classes compute to.
import { html, render } from 'lit';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { ICONS, iconElement } from '../src/icons.js';
import { icon } from '../src/lit.js';
import { preferenceStyleSheet } from '../src/preferences.js';
import { dismissTips, uiStyleSheet } from '../src/ui.js';

/** @param {Element} svg */
function expectIconShape(svg, name) {
  expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(svg.getAttribute('aria-hidden')).toBe('true');
  expect(svg.getAttribute('focusable')).toBe('false');
  expect(svg.getAttribute('stroke')).toBe('currentColor');
  expect(svg.getAttribute('fill')).toBe('none');
  expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
  expect(svg.classList.contains('wn-icon')).toBe(true);
  expect(svg.children.length).toBe(ICONS[name].length);
}

describe('iconElement', () => {
  it('builds a hidden, unfocusable SVG drawn in the current colour', () => {
    expectIconShape(iconElement('check'), 'check');
    expectIconShape(iconElement('grip-vertical'), 'grip-vertical');
  });

  it('marks a direction icon so a right-to-left page can mirror it', () => {
    expect(iconElement('chevron-left', { dir: true }).classList.contains('wn-icon-dir')).toBe(true);
    expect(iconElement('chevron-left').classList.contains('wn-icon-dir')).toBe(false);
  });

  it('refuses a name it does not have', () => {
    expect(() => iconElement('nope')).toThrow(RangeError);
  });
});

describe('icon (Lit)', () => {
  it('renders the same SVG as the DOM builder', () => {
    const host = document.createElement('div');
    render(html`${icon('arrow-up')}${icon('circle-x', { dir: true })}`, host);
    const [up, x] = host.querySelectorAll('svg');
    expectIconShape(up, 'arrow-up');
    expectIconShape(x, 'circle-x');
    expect(x.classList.contains('wn-icon-dir')).toBe(true);
    expect(up.textContent).toBe('');
  });

  it('refuses a name it does not have', () => {
    expect(() => icon('nope')).toThrow(RangeError);
  });
});

/** A shadow root adopting the shared sheets, holding `markup` inside a `.root`. */
function mount(markup, { dir, hostStyle } = {}) {
  const host = document.createElement('div');
  if (dir) host.setAttribute('dir', dir);
  if (hostStyle) host.setAttribute('style', hostStyle);
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.adoptedStyleSheets = [uiStyleSheet(), preferenceStyleSheet()];
  const inner = document.createElement('div');
  inner.className = 'root';
  root.append(inner);
  render(markup, inner);
  return { host, root, inner, q: (s) => root.querySelector(s) };
}
const css = (el, prop) => getComputedStyle(el).getPropertyValue(prop).trim();

describe('the shared stylesheet', () => {
  it('colours a correct row with success, a wrong one with danger, and dashes a missed one', () => {
    const { q, host } = mount(html`
      <div class="wn-option is-correct">a</div>
      <div class="wn-option is-incorrect">b</div>
      <div class="wn-option is-missed">c</div>
      <div class="wn-option is-selected">d</div>
    `);
    expect(css(q('.is-correct'), 'border-top-color')).toBe('rgb(3, 88, 124)');
    expect(css(q('.is-correct'), 'background-color')).toBe('rgb(237, 245, 248)');
    expect(css(q('.is-incorrect'), 'border-top-color')).toBe('rgb(143, 30, 24)');
    expect(css(q('.is-missed'), 'border-top-style')).toBe('dashed');
    expect(css(q('.is-selected'), 'border-top-color')).toBe('rgb(21, 74, 158)');
    host.remove();
  });

  it('draws an unselected radio as an empty ring (rating showed solid dots)', () => {
    const { q, host } = mount(
      html`<span class="wn-mark wn-mark--radio"></span
        ><span class="wn-mark wn-mark--radio is-on"></span>`,
    );
    expect(css(q('.wn-mark--radio:not(.is-on)'), 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(css(q('.wn-mark--radio.is-on'), 'border-top-color')).toBe('rgb(21, 74, 158)');
    host.remove();
  });

  it('fills the primary button with the accent and outlines the secondary', () => {
    const { q, host } = mount(
      html`<button class="wn-btn wn-btn--primary">a</button
        ><button class="wn-btn wn-btn--secondary">b</button>`,
    );
    expect(css(q('.wn-btn--primary'), 'background-color')).toBe('rgb(21, 74, 158)');
    expect(css(q('.wn-btn--primary'), 'color')).toBe('rgb(255, 255, 255)');
    expect(css(q('.wn-btn--secondary'), 'background-color')).toBe('rgb(255, 255, 255)');
    expect(css(q('.wn-btn--secondary'), 'border-top-color')).toBe('rgb(21, 74, 158)');
    expect(css(q('.wn-btn--secondary'), 'color')).toBe('rgb(21, 74, 158)');
    host.remove();
  });

  it('mirrors a direction icon on a right-to-left page, and only there', () => {
    const rtl = mount(html`${icon('chevron-left', { dir: true })}`, { dir: 'rtl' });
    expect(css(rtl.q('svg'), 'transform')).toBe('matrix(-1, 0, 0, 1, 0, 0)');
    rtl.host.remove();
    const ltr = mount(html`${icon('chevron-left', { dir: true })}`);
    expect(css(ltr.q('svg'), 'transform')).toBe('none');
    ltr.host.remove();
  });

  it('shows an icon button its spoken name as a tooltip', () => {
    const { q, host } = mount(
      html`<button
        class="wn-btn wn-btn--icon wn-tip"
        aria-label="Move earlier"
        data-tip="Move earlier"
      >
        ${icon('arrow-up')}
      </button>`,
    );
    expect(getComputedStyle(q('button'), '::after').content).toBe('"Move earlier"');
    host.remove();
  });

  // WCAG 1.4.13: content shown on hover or focus must be hoverable and dismissible, and a
  // tooltip that overlaps another control steals its clicks (review, 2026-12-15).
  const tipButton = (extra = '') => html`<button
    class="wn-btn wn-btn--icon wn-tip ${extra}"
    aria-label="Move earlier"
    data-tip="Move earlier"
  >
    ${icon('arrow-up')}
  </button>`;

  it('keeps a tooltip hoverable and beside its button, never above it', () => {
    const { q, host } = mount(tipButton());
    const button = q('button');
    const tip = getComputedStyle(button, '::after');
    expect(tip.visibility).toBe('hidden');
    expect(tip.pointerEvents).not.toBe('none');
    // Beside, on the inline-start side, touching it through a transparent border.
    expect(tip.right).toBe(`${button.clientWidth}px`);
    expect(tip.bottom).not.toBe(`${button.clientHeight}px`);
    host.remove();
  });

  it('puts a tooltip on the inline-end side when asked', () => {
    const { q, host } = mount(tipButton('wn-tip--end'));
    const button = q('button');
    expect(getComputedStyle(button, '::after').left).toBe(`${button.clientWidth}px`);
    host.remove();
  });

  it('hides a hovered tooltip on Escape, wherever focus is', async () => {
    const { q, host, root } = mount(tipButton());
    const detach = dismissTips(root);
    const button = q('button');
    document.body.focus();
    await userEvent.hover(button);
    await userEvent.keyboard('{Escape}');
    expect(button.hasAttribute('data-tip-dismissed')).toBe(true);
    expect(getComputedStyle(button, '::after').visibility).toBe('hidden');
    await userEvent.unhover(button);
    detach();
    host.remove();
  });

  it('keeps a dismissed tooltip hidden while the pointer moves within its button', () => {
    const { q, host, root } = mount(tipButton());
    const detach = dismissTips(root);
    const button = q('button');
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(button.hasAttribute('data-tip-dismissed')).toBe(true);
    const svg = button.querySelector('svg');
    svg.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: button }));
    expect(button.hasAttribute('data-tip-dismissed')).toBe(true);
    button.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
    button.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
    expect(button.hasAttribute('data-tip-dismissed')).toBe(false);
    detach();
    host.remove();
  });

  it('hides a tooltip on Escape until focus or the pointer leaves its button', () => {
    const { q, host, root } = mount(tipButton());
    const detach = dismissTips(root);
    const button = q('button');
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(button.hasAttribute('data-tip-dismissed')).toBe(true);
    expect(getComputedStyle(button, '::after').visibility).toBe('hidden');
    button.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
    expect(button.hasAttribute('data-tip-dismissed')).toBe(false);
    detach();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(button.hasAttribute('data-tip-dismissed')).toBe(false);
    host.remove();
  });

  it('strengthens the success colour under raised contrast, like danger', () => {
    const { q, host } = mount(html`<div class="wn-option is-correct">a</div>`, {
      hostStyle: '--wn-contrast-more-success: #003300',
    });
    q('.wn-option').parentElement.classList.add('contrast-more');
    expect(css(q('.is-correct'), 'border-top-color')).toBe('rgb(0, 51, 0)');
    host.remove();
  });
});
