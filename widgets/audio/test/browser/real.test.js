// The one file that uses the real player on a real file: that the pieces meet. The element reads
// the recording's length, and a file that is not there ends in the notice.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MISSING_AUDIO, clip, mount, one, recordingHost, settle } from './fixture.js';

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

/** Wait, up to five seconds, for something the browser does in its own time. */
async function until(check) {
  for (let turn = 0; turn < 100; turn += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

describe('with the real player', () => {
  it('reads the length of a real recording', async () => {
    const element = track(await mount(clip(), { real: true }));
    await until(() => one(element, '.time')?.textContent.includes('0:06'));
    await settle(element);

    expect(one(element, '.time').textContent.trim()).toBe('0:00 of 0:06');
    expect(one(element, 'input.scrubber').max).toBe('6');
  });

  it('does not finish a real recording that is moved to its end while stopped', async () => {
    const element = track(await mount(clip(), { real: true }));
    await until(() => one(element, '.time')?.textContent.includes('0:06'));
    const slider = one(element, 'input.scrubber');
    slider.value = '6';
    slider.dispatchEvent(new Event('input'));
    await until(() => one(element, 'audio').currentTime >= 5.9);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await settle(element);

    expect(one(element, 'audio').currentTime).toBeGreaterThanOrEqual(5.9);
    expect(host.events).toEqual([]);
  });

  it('says a recording that is not there could not be played', async () => {
    const element = track(await mount(clip({ audio: MISSING_AUDIO }), { real: true }));
    await until(() => one(element, '[part~="unavailable"]') !== null);

    expect(one(element, '[part~="unavailable"]')).not.toBeNull();
    expect(host.announcements).toEqual(['The recording could not be played.']);
  });
});
