import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { clip, mount, one, recordingHost } from './fixture.js';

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

describe('notices', () => {
  it('renders nothing before a configuration arrives', async () => {
    const element = track(await mount(undefined));
    expect(one(element, '.notice')).toBeNull();
    expect(one(element, 'audio')).toBeNull();
  });

  it('shows the error notice, and no player, when there is no usable recording or no title', async () => {
    for (const overrides of [
      { audio: undefined },
      { audio: '' },
      { audio: ['java', 'script:alert(1)'].join('') },
      { audio: 'media/three-notes.wav' },
      { audio: 'http://cdn.example.org/three-notes.wav' },
      // A bare address is what content held before a recording became an asset.
      { asset: 'https://cdn.example.org/three-notes.wav' },
      { asset: null },
      { asset: undefined },
      { title: undefined },
      { title: '' },
      { title: 7 },
    ]) {
      const element = track(await mount(clip(overrides)));
      expect(one(element, '.notice-heading')?.textContent.trim(), JSON.stringify(overrides)).toBe(
        'This recording could not be shown',
      );
      expect(one(element, 'audio')).toBeNull();
      expect(element.player).toBeNull();
    }
  });

  it('shows a recording whose transcript is not text, without the transcript', async () => {
    const element = track(await mount(clip({ transcript: 5 })));
    expect(one(element, '.notice')).toBeNull();
    expect(one(element, 'button.play')).not.toBeNull();
    expect(one(element, 'button.transcript-toggle')).toBeNull();
  });
});
