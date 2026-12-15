// Author-named sides (widget polish, 2026-12-14): the names show on the card's header and the
// flip strip. Announcements keep their whole fixed sentences ("Back, card 1 of 2"), because a
// translated word dropped into a translated sentence breaks its grammar (C-6, Dan's decision).
import { afterEach, describe, expect, it } from 'vitest';
import { deckConfig, mountWithMotion, one, recordingHost, settle } from './fixture.js';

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
const label = (element) => one(element, '.face:not([inert]) .face-label').textContent.trim();
const strip = (element) => one(element, 'button.flip').textContent.trim();

describe('author side names', () => {
  it('name the header and the strip, but not the announcement', async () => {
    host = recordingHost();
    const config = deckConfig({ frontLabel: 'Term', backLabel: 'Definition' });
    const element = track(await mountWithMotion(config, true));
    expect(label(element)).toBe('Term');
    expect(strip(element)).toBe('Show Definition');
    one(element, 'button.flip').click();
    await settle(element);
    expect(label(element)).toBe('Definition');
    expect(strip(element)).toBe('Show Term');
    expect(host.announcements.at(-1)).toBe('Back, card 1 of 2');
  });

  it('treat a blank name as no name, so the side keeps its default', async () => {
    // The schema cannot refuse spaces (a pattern is not permitted in a form schema), so the
    // widget does: a blank name would otherwise show an empty header and "Show   ".
    host = recordingHost();
    const element = track(await mountWithMotion(deckConfig({ frontLabel: '   ', backLabel: '\t' }), true));
    expect(label(element)).toBe('Front');
    expect(strip(element)).toBe('Show back');
  });

  it('render a Markdown-looking name as the characters typed', async () => {
    host = recordingHost();
    const element = track(await mountWithMotion(deckConfig({ frontLabel: '**Q**' }), true));
    expect(label(element)).toBe('**Q**');
    expect(one(element, '.face-label strong')).toBeNull();
  });

  it('wrap a forty-character name without making the card scroll sideways', async () => {
    host = recordingHost();
    const long = 'Vocabulary word in the original language';
    const element = track(
      await mountWithMotion(deckConfig({ frontLabel: long, backLabel: long }), true),
    );
    element.style.display = 'block';
    element.style.inlineSize = '320px';
    await settle(element);
    const deck = one(element, '.deck');
    expect(deck.scrollWidth).toBeLessThanOrEqual(deck.clientWidth);
  });

  it('never reach telemetry', async () => {
    host = recordingHost();
    const element = track(
      await mountWithMotion(deckConfig({ frontLabel: 'Termzz', backLabel: 'Defzz' }), true),
    );
    one(element, 'button.flip').click();
    await settle(element);
    one(element, 'button.next').click();
    await settle(element);
    expect(JSON.stringify(host.events)).not.toMatch(/Termzz|Defzz/);
  });
});
