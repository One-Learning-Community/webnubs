import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { OTHER_AUDIO, all, clip, mount, one, play, recordingHost, settle } from './fixture.js';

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

describe('the audio widget', () => {
  it('names the recording, and groups its controls under that name', async () => {
    const element = track(await mount(clip()));
    const group = one(element, '[part~="audio"]');
    const title = one(element, '.title');

    expect(title.textContent.trim()).toBe('Three notes');
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-labelledby')).toBe(title.id);
  });

  it('holds the recording in an audio element it draws no browser controls for', async () => {
    const element = track(await mount(clip()));
    const audio = one(element, 'audio');

    expect(audio.src).toBe(clip().audio.src);
    expect(audio.controls).toBe(false);
    expect(audio.autoplay).toBe(false);
    expect(audio.preload).toBe('metadata');
  });

  it('draws the shared controls: play, position, time and speed, and no captions toggle', async () => {
    const element = track(await mount(clip()));
    element.player.ready(125);
    await settle(element);

    expect(one(element, 'button.play').textContent.trim()).toBe('Play');
    expect(one(element, 'input.scrubber').getAttribute('aria-label')).toBe('Position in recording');
    expect(one(element, 'input.scrubber').max).toBe('125');
    expect(one(element, '.time').textContent.trim()).toBe('0:00 of 2:05');
    expect(one(element, 'select.rate').getAttribute('aria-label')).toBe('Playback speed');
    expect(one(element, 'button.captions')).toBeNull();
  });

  it('plays and pauses through the one button', async () => {
    const element = track(await mount(clip()));
    element.player.ready();
    await play(element);
    expect(element.player.calls).toContain('play');
    expect(one(element, 'button.play').textContent.trim()).toBe('Pause');

    one(element, 'button.play').click();
    element.player.state('paused');
    await settle(element);
    expect(element.player.calls.at(-1)).toBe('pause');
    expect(one(element, 'button.play').textContent.trim()).toBe('Play');
  });

  it('shows the time as it plays', async () => {
    const element = track(await mount(clip()));
    element.player.ready(60);
    await play(element);
    element.player.time(42, 60);
    await settle(element);

    expect(one(element, '.time').textContent.trim()).toBe('0:42 of 1:00');
    expect(one(element, 'input.scrubber').value).toBe('42');
  });

  it('seeks where the slider is moved to', async () => {
    const element = track(await mount(clip()));
    element.player.ready(60);
    await settle(element);
    const slider = one(element, 'input.scrubber');
    slider.value = '30';
    slider.dispatchEvent(new Event('input'));
    await settle(element);

    expect(element.player.calls).toContainEqual(['seek', 30]);
    expect(one(element, '.time').textContent.trim()).toBe('0:30 of 1:00');
  });

  it('sets the speed chosen, and keeps it for a new recording', async () => {
    const element = track(await mount(clip()));
    element.player.ready();
    await settle(element);
    const speed = one(element, 'select.rate');
    speed.value = '1.5';
    speed.dispatchEvent(new Event('change'));
    await settle(element);
    expect(element.player.calls).toContainEqual(['rate', 1.5]);

    element.config = clip({ audio: OTHER_AUDIO });
    await settle(element);
    expect(element.players).toHaveLength(2);
    expect(element.players[0].destroyed).toBe(true);
    element.player.ready();
    await settle(element);
    expect(element.player.calls).toContainEqual(['rate', 1.5]);
    expect(one(element, 'select.rate').value).toBe('1.5');
  });

  it('keeps its player when the host pushes the same content again', async () => {
    const element = track(await mount(clip()));
    element.player.ready();
    await play(element);
    element.config = clip();
    await settle(element);

    expect(element.players).toHaveLength(1);
    expect(one(element, 'button.play').textContent.trim()).toBe('Pause');
  });

  it('lets go of its player when it leaves the page', async () => {
    const element = await mount(clip());
    const player = element.player;
    element.parentElement.remove();
    expect(player.destroyed).toBe(true);
  });

  it('stops showing Pause, and saves what was listened to, when it is taken off the page', async () => {
    const element = track(await mount(clip()));
    element.player.ready(60);
    await play(element);
    element.player.time(10, 60);
    await settle(element);
    const frame = element.parentElement;
    element.remove();
    await settle(element);
    expect(host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { p: 10 } });

    frame.append(element);
    await settle(element);
    expect(one(element, 'button.play').textContent.trim()).toBe('Play');
    expect(element.players).toHaveLength(2);
  });

  it('puts protocol focus on the play button', async () => {
    const element = track(await mount(clip()));
    element.focus();
    expect(element.renderRoot.activeElement).toBe(one(element, 'button.play'));
  });

  it('draws nothing it was not given: no transcript button without a transcript', async () => {
    for (const transcript of [undefined, '', '   ']) {
      const element = track(await mount(clip({ transcript })));
      expect(all(element, '.transcript-toggle, .transcript')).toEqual([]);
    }
  });
});
