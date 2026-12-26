import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { clip, mount, one, recordingHost, settle } from './fixture.js';

let host;
const mounted = [];
const track = (element) => {
  mounted.push(element);
  return element;
};

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  for (const element of mounted.splice(0)) element.parentElement.remove();
  host.detach();
});

describe('the transcript', () => {
  it('starts closed, behind a button that says what it will do', async () => {
    const element = track(await mount(clip()));
    const toggle = one(element, 'button.transcript-toggle');
    const transcript = one(element, '.transcript');

    expect(toggle.textContent.trim()).toBe('Show transcript');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(transcript.id);
    expect(transcript.hidden).toBe(true);
    expect(getComputedStyle(transcript).display).toBe('none');
  });

  it('opens and closes, as rendered Markdown under its own heading', async () => {
    const element = track(await mount(clip()));
    const toggle = one(element, 'button.transcript-toggle');
    toggle.click();
    await settle(element);

    const transcript = one(element, '.transcript');
    expect(transcript.hidden).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent.trim()).toBe('Hide transcript');
    expect(transcript.getAttribute('role')).toBe('group');
    expect(one(element, `#${transcript.getAttribute('aria-labelledby')}`).textContent.trim()).toBe(
      'Transcript',
    );
    expect(transcript.querySelector('strong').textContent).toBe('low');

    toggle.click();
    await settle(element);
    expect(one(element, '.transcript').hidden).toBe(true);
  });

  it('renders the author’s text as text, never as markup', async () => {
    const element = track(
      await mount(clip({ transcript: 'Before <img src=x onerror=alert(1)> after' })),
    );
    one(element, 'button.transcript-toggle').click();
    await settle(element);

    expect(one(element, '.transcript img')).toBeNull();
    expect(one(element, '.transcript').textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('reports nothing and saves nothing for reading it', async () => {
    const element = track(await mount(clip()));
    one(element, 'button.transcript-toggle').click();
    await settle(element);

    expect(host.events).toEqual([]);
    expect(host.writes).toEqual([]);
  });
});
