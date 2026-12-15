// The deck (widget polish, 2026-12-14): stacked edges behind the card, a striped header naming the
// side, a flip strip along the card's foot that is the real button, clicking the card as a pointer
// shortcut, round neutral arrows with the position between them.
import { afterEach, describe, expect, it } from 'vitest';
import { all, deckConfig, mount, mountWithMotion, one, recordingHost, settle } from './fixture.js';

let host = null;
const mounted = [];
const track = (element) => {
  mounted.push(element);
  return element;
};
afterEach(() => {
  host?.detach();
  host = null;
  while (mounted.length > 0) mounted.pop().remove();
});

const showing = (element) => one(element, '.face:not([inert])');

describe('the deck', () => {
  it('stacks two decorative edges behind the card', async () => {
    host = recordingHost();
    const element = track(await mount(deckConfig()));
    const edges = all(element, '.deck-edge');
    expect(edges).toHaveLength(2);
    for (const edge of edges) {
      expect(edge.getAttribute('aria-hidden')).toBe('true');
      expect(edge.querySelector('[tabindex], button, a')).toBeNull();
    }
  });

  it('labels each face and stripes its top: accent on the front, muted on the back', async () => {
    host = recordingHost();
    const element = track(await mountWithMotion(deckConfig(), true));
    expect(showing(element).querySelector('.face-label').textContent.trim()).toBe('Front');
    const front = getComputedStyle(one(element, '.face--front')).borderTopColor;
    const back = getComputedStyle(one(element, '.face--back')).borderTopColor;
    expect(front).toBe('rgb(21, 74, 158)');
    expect(back).not.toBe(front);
  });

  it('flips from the strip, which is a button named for the other side', async () => {
    host = recordingHost();
    const element = track(await mountWithMotion(deckConfig(), true));
    const strip = one(element, 'button.flip');
    expect(strip.classList.contains('flip-strip')).toBe(true);
    expect(strip.textContent.trim()).toBe('Show back');
    expect(strip.querySelector('svg.wn-icon')).not.toBeNull();
    strip.click();
    await settle(element);
    expect(showing(element).querySelector('.face-label').textContent.trim()).toBe('Back');
    expect(one(element, 'button.flip').textContent.trim()).toBe('Show front');
  });

  it('flips when the card itself is clicked, but not when a link on it is', async () => {
    host = recordingHost();
    const element = track(
      await mountWithMotion(
        deckConfig({
          cards: [
            { id: 'a', front: 'See [the docs](https://example.org/docs).', back: 'Done.' },
            { id: 'b', front: 'Two', back: 'Second.' },
          ],
        }),
        true,
      ),
    );
    const link = showing(element).querySelector('a');
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
    await settle(element);
    expect(showing(element).querySelector('.face-label').textContent.trim()).toBe('Front');
    showing(element).querySelector('.face-content').click();
    await settle(element);
    expect(showing(element).querySelector('.face-label').textContent.trim()).toBe('Back');
  });

  it('moves with round neutral arrows and shows the position between them', async () => {
    host = recordingHost();
    const element = track(await mount(deckConfig()));
    const previous = one(element, 'button.previous');
    const next = one(element, 'button.next');
    for (const button of [previous, next]) {
      expect(button.classList.contains('wn-btn--round')).toBe(true);
      expect(button.querySelector('svg.wn-icon-dir')).not.toBeNull();
      expect(getComputedStyle(button).backgroundColor).toBe('rgb(255, 255, 255)');
    }
    expect(previous.getAttribute('aria-label')).toBe('Previous card');
    expect(next.getAttribute('aria-label')).toBe('Next card');
    const nav = [...one(element, '.nav').children];
    expect(nav.map((child) => child.className.split(' ')[0])).toEqual([
      'previous',
      'position',
      'next',
    ]);
    expect(one(element, '.position').textContent.trim()).toBe('1 of 2');
  });

  it('shows each arrow its name as a tooltip, toward the position, and Escape hides it', async () => {
    // An icon-only control still shows words a speech-input user can read and say (review,
    // 2026-12-15). Both tooltips sit toward the middle, over the position text, never off the
    // widget's edge.
    host = recordingHost();
    const element = track(await mount(deckConfig()));
    const previous = one(element, 'button.previous');
    const next = one(element, 'button.next');
    expect(previous.dataset.tip).toBe('Previous card');
    expect(next.dataset.tip).toBe('Next card');
    expect(previous.getAttribute('aria-label')).toContain(previous.dataset.tip);
    expect(previous.classList.contains('wn-tip--end')).toBe(true);
    expect(next.classList.contains('wn-tip')).toBe(true);
    expect(next.classList.contains('wn-tip--end')).toBe(false);
    next.focus();
    next.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(next.hasAttribute('data-tip-dismissed')).toBe(true);
  });
});
