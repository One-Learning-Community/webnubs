// The step header (widget polish, 2026-12-14): "Step 1 of 3" above the title, the score as a pill
// at the end of the header only once there is one, a decorative segmented bar, no grey band, and
// the shared outlined buttons with arrows. The container owns no accent fill: the step's own
// widget keeps the one solid blue button (Dan's decision).
import { afterEach, describe, expect, it } from 'vitest';
import { boot, containerElement, containerEnvelope, inside, settle, teardown } from './fixture.js';

afterEach(teardown);
const all = (container, selector) => [...container.renderRoot.querySelectorAll(selector)];

describe('the step header', () => {
  it('shows the position above the title, with no grey band', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);
    const band = inside(container, '.band');
    expect(getComputedStyle(band).backgroundColor).toBe('rgb(255, 255, 255)');
    const status = inside(container, '.step-status').getBoundingClientRect();
    const heading = inside(container, '.step-heading').getBoundingClientRect();
    expect(status.bottom).toBeLessThanOrEqual(heading.top + 1);
  });

  it('draws one bar segment per step, decorative, filled up to the current one', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);
    const bar = inside(container, '.steps-bar');
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(bar.querySelector('[tabindex], button, a')).toBeNull();
    const segments = all(container, '.steps-bar > span');
    expect(segments.length).toBeGreaterThan(1);
    expect(segments.map((s) => s.classList.contains('is-done'))).toEqual(
      segments.map((_, i) => i === 0),
    );
    all(container, '.step-control')[1].click();
    await settle();
    expect(all(container, '.steps-bar > span').map((s) => s.classList.contains('is-done'))).toEqual(
      segments.map((_, i) => i <= 1),
    );
  });

  it('puts the score pill in the header once there is a score, and nothing before', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);
    expect(inside(container, '.score')).toBeNull();
    container.aggregate = { state: 'scored', value: 1 };
    await settle();
    expect(inside(container, '.band .score')).not.toBeNull();
  });

  it('moves with two outlined buttons with arrows, at the start and the end', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);
    const [previous, next] = all(container, '.step-control');
    for (const button of [previous, next]) {
      expect(button.classList.contains('wn-btn--secondary')).toBe(true);
      expect(button.querySelector('svg.wn-icon-dir')).not.toBeNull();
      expect(getComputedStyle(button).backgroundColor).toBe('rgb(255, 255, 255)');
    }
    expect(previous.getBoundingClientRect().left).toBeLessThan(next.getBoundingClientRect().left);
    expect(inside(container, '.controls').querySelector('.wn-btn--primary')).toBeNull();
  });
});
