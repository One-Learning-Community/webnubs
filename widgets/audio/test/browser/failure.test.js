import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { OTHER_AUDIO, clip, mount, one, play, recordingHost, settle } from './fixture.js';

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

describe('a recording that cannot be played', () => {
  it('says so in place of the controls, keeps the title and the transcript, and announces it once', async () => {
    const element = track(await mount(clip()));
    element.player.fail();
    await settle(element);

    expect(one(element, '[part~="unavailable"]').textContent.trim()).toBe(
      'The recording could not be played.',
    );
    expect(one(element, '.controls')).toBeNull();
    expect(one(element, '.title').textContent.trim()).toBe('Three notes');
    expect(one(element, 'button.transcript-toggle')).not.toBeNull();
    expect(host.announcements).toEqual(['The recording could not be played.']);
  });

  it('reports nothing and saves nothing', async () => {
    const element = track(await mount(clip()));
    element.player.fail();
    await settle(element);

    expect(host.events).toEqual([]);
    expect(host.writes).toEqual([]);
  });

  it('puts protocol focus on the transcript button, the one control left', async () => {
    const element = track(await mount(clip()));
    element.player.fail();
    await settle(element);
    element.focus();

    expect(element.renderRoot.activeElement).toBe(one(element, 'button.transcript-toggle'));
  });

  it('moves focus to the transcript button when the control that had it goes', async () => {
    const element = track(await mount(clip()));
    element.player.ready();
    await play(element);
    one(element, 'button.play').focus();
    element.player.fail();
    await settle(element);

    expect(element.renderRoot.activeElement).toBe(one(element, 'button.transcript-toggle'));
  });

  it('moves focus to the line itself when there is no transcript', async () => {
    const element = track(await mount(clip({ transcript: undefined })));
    element.player.ready();
    one(element, 'input.scrubber').focus();
    element.player.fail();
    await settle(element);

    expect(element.renderRoot.activeElement).toBe(one(element, '[part~="unavailable"]'));
  });

  it('leaves focus alone when it was somewhere else', async () => {
    const element = track(await mount(clip()));
    element.player.fail();
    await settle(element);

    expect(element.renderRoot.activeElement).toBeNull();
  });

  it('tries again when the author points it at another file', async () => {
    const element = track(await mount(clip()));
    element.player.fail();
    await settle(element);
    element.config = clip({ audio: OTHER_AUDIO });
    await settle(element);

    expect(one(element, '[part~="unavailable"]')).toBeNull();
    expect(one(element, 'button.play')).not.toBeNull();
  });

  it('stays failed when the same content is pushed again', async () => {
    const element = track(await mount(clip()));
    element.player.fail();
    await settle(element);
    element.config = clip();
    await settle(element);

    expect(one(element, '[part~="unavailable"]')).not.toBeNull();
  });

  it('stops showing Pause when playback fails part-way', async () => {
    const element = track(await mount(clip()));
    element.player.ready();
    await play(element);
    element.player.fail();
    await settle(element);

    expect(one(element, 'button.play')).toBeNull();
    expect(one(element, '[part~="unavailable"]')).not.toBeNull();
  });
});
