// A video file the browser plays itself: the `file` service.
//
// Everything above the player is the framed video's code, so what is checked here is what a
// file changes: the element that is drawn, its caption files, its poster and its transcript,
// and that the intermissions and the time spent still work over it.

import { afterEach, describe, expect, it } from 'vitest';

import { createFilePlayer, needsCrossOrigin, trackFor } from '../../src/providers/file.js';
import { CONFIG, FILE_CONFIG, SLOTS, mountVideo, settle, timeOf, watch } from './fixture.js';

let video;
afterEach(() => video?.cleanup());

const file = (overrides = {}) => ({
  ...FILE_CONFIG,
  video: { ...FILE_CONFIG.video, ...overrides },
});
const mountFile = async (config = FILE_CONFIG, pushed = {}) => {
  video = await mountVideo({ config, slots: SLOTS, ...pushed });
  return video;
};
const one = (selector) => video.root.querySelector(selector);
const all = (selector) => [...video.root.querySelectorAll(selector)];

describe('a video file is drawn as a video element', () => {
  it('holds the file, its poster and its name, with no browser controls and no frame', async () => {
    await mountFile();
    const element = one('video');

    expect(one('iframe')).toBeNull();
    expect(element.getAttribute('src')).toBe(FILE_CONFIG.video.src);
    expect(element.getAttribute('poster')).toBe(FILE_CONFIG.video.poster);
    expect(element.getAttribute('aria-label')).toBe(FILE_CONFIG.title);
    expect(element.controls).toBe(false);
    expect(element.autoplay).toBe(false);
    expect(element.preload).toBe('metadata');
    expect(video.player.frame).toBe(element);
  });

  it('draws one track for each caption file, captions unless it says subtitles', async () => {
    await mountFile();
    expect(
      all('track').map((track) => [
        track.getAttribute('src'),
        track.getAttribute('srclang'),
        track.getAttribute('label'),
        track.getAttribute('kind'),
      ]),
    ).toEqual([
      ['https://media.example.org/en.vtt', 'en', 'English', 'captions'],
      // No name was given, so the learner is shown the language.
      ['https://media.example.org/es.vtt', 'es', 'es', 'subtitles'],
    ]);
  });

  it('asks for the file across origins only when a caption file is on another origin', async () => {
    await mountFile();
    expect(one('video').getAttribute('crossorigin')).toBe('anonymous');
    video.cleanup();

    const beside = `${location.origin}/captions/en.vtt`;
    await mountFile(file({ tracks: [{ src: beside, lang: 'en' }] }));
    expect(one('video').hasAttribute('crossorigin')).toBe(false);
    expect(needsCrossOrigin([], location.origin)).toBe(false);
  });

  it('shows the notice for a poster or a caption file it must not load, never a video without them', async () => {
    // The widget's own check refuses these (see the last block of this file), so a video is
    // not drawn with captions an author believes are there.
    for (const overrides of [
      { poster: 'data:image/png;base64,AAAA' },
      { tracks: [{ src: 'http://media.example.org/en.vtt', lang: 'en' }] },
      { tracks: [{ src: 'https://media.example.org/xx.vtt' }] },
    ]) {
      await mountFile(file(overrides));
      expect(one('.notice'), JSON.stringify(overrides)).not.toBeNull();
      expect(one('video')).toBeNull();
      video.cleanup();
    }
  });

  it.each([
    ['no file at all', { provider: 'file', title: 'T', intermissions: [] }],
    ['a bare address where the file goes', { ...FILE_CONFIG, video: FILE_CONFIG.video.src }],
    ['an address that is not https', file({ src: 'http://media.example.org/a.mp4' })],
  ])('shows the notice, and no player, for %s', async (_name, config) => {
    await mountFile(config);
    expect(one('.notice')).not.toBeNull();
    expect(one('video')).toBeNull();
    expect(video.player).toBeNull();
  });

  it('still frames a YouTube video when the service says so', async () => {
    await mountFile(CONFIG);
    expect(one('iframe')).not.toBeNull();
    expect(one('video')).toBeNull();
  });

  it('says the file could not be played when the player fails', async () => {
    await mountFile();
    video.player.fail();
    await settle(video.element);
    expect(one('.notice-body').textContent).toContain("couldn't be played");
    expect(one('video')).toBeNull();
  });
});

describe('captions on a video file', () => {
  const captionCalls = () => video.player.calls.filter((call) => call[0] === 'captions');

  it('start on, in the page language when there is a file for it', async () => {
    document.documentElement.lang = 'es-MX';
    try {
      await mountFile();
      expect(captionCalls().at(-1)).toEqual(['captions', true, 1]);
      expect(one('select.caption-language').value).toBe('1');
    } finally {
      document.documentElement.lang = 'en';
    }
  });

  it('turn off and on with the toggle, keeping the language', async () => {
    await mountFile();
    one('button.captions').click();
    await settle(video.element);
    expect(one('button.captions').getAttribute('aria-pressed')).toBe('false');
    expect(captionCalls().at(-1)).toEqual(['captions', false, 0]);

    one('button.captions').click();
    await settle(video.element);
    expect(captionCalls().at(-1)).toEqual(['captions', true, 0]);
  });

  it('change language from the list, which turns them on', async () => {
    await mountFile();
    one('button.captions').click();
    await settle(video.element);

    const list = one('select.caption-language');
    expect([...list.options].map((option) => option.textContent.trim())).toEqual(['English', 'es']);
    list.value = '1';
    list.dispatchEvent(new Event('change'));
    await settle(video.element);

    expect(captionCalls().at(-1)).toEqual(['captions', true, 1]);
    expect(one('button.captions').getAttribute('aria-pressed')).toBe('true');
  });

  it('have a toggle and no list with one file, and neither with none', async () => {
    await mountFile(file({ tracks: [FILE_CONFIG.video.tracks[0]] }));
    expect(one('button.captions')).not.toBeNull();
    expect(one('select.caption-language')).toBeNull();
    video.cleanup();

    await mountFile(file({ tracks: [] }));
    expect(one('button.captions')).toBeNull();
    expect(one('select.caption-language')).toBeNull();
  });

  it('picks the first file when none is in the page language', () => {
    const tracks = [{ lang: 'en' }, { lang: 'pt-BR' }];
    expect(trackFor(tracks, 'pt-PT')).toBe(1);
    expect(trackFor(tracks, 'fr')).toBe(0);
    expect(trackFor(tracks, '')).toBe(0);
    expect(trackFor([], 'en')).toBe(0);
  });
});

describe('the transcript of a video file', () => {
  it('opens under the controls as text, and closes again', async () => {
    await mountFile();
    const toggle = one('button.transcript-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(one('.transcript').hidden).toBe(true);

    toggle.click();
    await settle(video.element);
    expect(one('button.transcript-toggle').getAttribute('aria-expanded')).toBe('true');
    expect(one('.transcript').hidden).toBe(false);
    expect(one('.transcript strong').textContent).toBe('Narrator:');
  });

  it('renders no markup an author typed into it', async () => {
    await mountFile(file({ transcript: 'Before <img src=x onerror=alert(1)> after' }));
    expect(one('.transcript img')).toBeNull();
    expect(one('.transcript').textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('is not offered when there is none, or for a framed video', async () => {
    await mountFile(file({ transcript: '  ' }));
    expect(one('button.transcript-toggle')).toBeNull();
    video.cleanup();
    await mountFile(CONFIG);
    expect(one('button.transcript-toggle')).toBeNull();
  });
});

describe('intermissions and time over a video file', () => {
  it('stops at an intermission, opens its panel and hides the video behind it', async () => {
    await mountFile();
    one('button.play').click();
    video.player.state('playing');
    await settle(video.element);
    await watch(video, 0, 91);

    expect(video.player.calls).toContain('pause');
    expect(one('.panel.is-current')).not.toBeNull();
    expect(one('video').getAttribute('aria-hidden')).toBe('true');
  });

  it('reports the time spent as it does for a framed video', async () => {
    await mountFile({ ...FILE_CONFIG, intermissions: [] }, { slots: [] });
    one('button.play').click();
    video.player.state('playing');
    await settle(video.element);
    await watch(video, 0, 93);

    expect(video.host.events.map((event) => [event.verb, timeOf(event)])).toEqual([
      ['progress.changed', { secondsSpent: 93, secondsPlayed: 93 }],
    ]);
  });

  it('starts a new player, and a new count, when the file changes', async () => {
    await mountFile();
    one('button.play').click();
    video.player.state('playing');
    await settle(video.element);
    await watch(video, 0, 91);
    const first = video.player;
    video.element.config = file({ src: 'https://media.example.org/other.mp4' });
    await settle(video.element);

    expect(first.destroyed).toBe(true);
    expect(video.player).not.toBe(first);
    expect(one('video').getAttribute('src')).toBe('https://media.example.org/other.mp4');
    // And a new count: the position and the length are the new file's, not yet known.
    expect(one('.time').textContent).not.toContain('1:31');
  });
});

describe('one video after another', () => {
  it('draws a good file after one that could not be played', async () => {
    await mountFile();
    video.player.fail();
    await settle(video.element);
    expect(one('video')).toBeNull();

    video.element.config = file({ src: 'https://media.example.org/good.mp4' });
    await settle(video.element);
    expect(one('.notice')).toBeNull();
    expect(one('video').getAttribute('src')).toBe('https://media.example.org/good.mp4');
  });

  it('goes from a framed video to a file and back, with one player each time', async () => {
    await mountFile(CONFIG);
    const framed = video.player;
    expect(framed.frame.tagName).toBe('IFRAME');

    video.element.config = FILE_CONFIG;
    await settle(video.element);
    expect(framed.destroyed).toBe(true);
    expect(one('iframe')).toBeNull();
    expect(video.player.frame.tagName).toBe('VIDEO');

    const played = video.player;
    video.element.config = CONFIG;
    await settle(video.element);
    expect(played.destroyed).toBe(true);
    expect(one('video')).toBeNull();
    expect(video.player.frame.tagName).toBe('IFRAME');
  });

  it('tells the player again when a caption file is added under the same video', async () => {
    await mountFile(file({ tracks: [FILE_CONFIG.video.tracks[0]] }));
    const player = video.player;
    const before = player.calls.length;

    video.element.config = FILE_CONFIG;
    await settle(video.element);
    expect(video.player).toBe(player);
    expect(player.calls.slice(before)).toEqual([['captions', true, 0]]);
  });

  it('falls back to the first caption file when the chosen one is taken away', async () => {
    await mountFile();
    const list = one('select.caption-language');
    list.value = '1';
    list.dispatchEvent(new Event('change'));
    await settle(video.element);

    video.element.config = file({ tracks: [FILE_CONFIG.video.tracks[0]] });
    await settle(video.element);
    expect(video.player.calls.at(-1)).toEqual(['captions', true, 0]);
  });
});

describe('a play that did not come from the controls', () => {
  // A media key, the browser's picture-in-picture window or its own menu plays the element
  // directly. The widget hears of it only as the player saying it is playing.
  it('is stopped behind an open panel, and stays stopped', async () => {
    await mountFile();
    one('button.play').click();
    video.player.state('playing');
    await settle(video.element);
    await watch(video, 0, 91);
    video.player.state('paused');
    await settle(video.element);
    expect(one('.panel.is-current')).not.toBeNull();

    const before = video.player.calls.length;
    video.player.state('playing');
    await settle(video.element);
    expect(video.player.calls.slice(before)).toEqual(['pause']);

    video.player.state('paused');
    await settle(video.element);
    expect(video.player.calls.slice(before)).toEqual(['pause']);
    expect(one('.panel.is-current')).not.toBeNull();
    expect(one('button.play').textContent.trim()).toBe('Play');
  });

  it('is sent round through the controls, so it plays when nothing is due', async () => {
    await mountFile();
    video.player.state('playing');
    await settle(video.element);
    expect(video.player.calls.at(-1)).toBe('pause');
    expect(one('button.play').textContent.trim()).toBe('Play');

    video.player.state('paused');
    await settle(video.element);
    expect(video.player.calls.at(-1)).toBe('play');

    video.player.state('playing');
    await settle(video.element);
    expect(one('button.pause, button.play').textContent.trim()).toBe('Pause');
  });

  it('opens the intermission due at that moment and does not play', async () => {
    await mountFile(
      { ...FILE_CONFIG, intermissions: [{ at: 0, slot: 'check' }] },
      {
        slots: [SLOTS[0]],
      },
    );
    video.player.state('playing');
    await settle(video.element);
    video.player.state('paused');
    await settle(video.element);

    expect(video.player.calls).not.toContain('play');
    expect(one('.panel.is-current')).not.toBeNull();
  });

  it('is left alone on a framed video, whose frame the learner plays by clicking it', async () => {
    await mountFile(CONFIG);
    video.player.state('playing');
    await settle(video.element);
    expect(video.player.calls).not.toContain('pause');
  });
});

describe('what the widget refuses of a file when the content is checked', () => {
  const problems = (config) => video.element.constructor.extraChecks(config);

  it('names a caption file or a poster it would leave out', async () => {
    await mountFile();
    expect(problems(FILE_CONFIG)).toEqual([]);
    expect(
      problems(
        file({
          poster: 'http://media.example.org/a.png',
          tracks: [
            { src: 'https://media.example.org/en.vtt', lang: 'en' },
            { src: 'http://media.example.org/fr.vtt', lang: 'fr' },
            { src: 'https://media.example.org/de.vtt' },
            'https://media.example.org/es.vtt',
          ],
        }),
      ),
    ).toEqual([
      { pointer: '/video/tracks/1/src', key: 'track' },
      { pointer: '/video/tracks/2/src', key: 'track' },
      { pointer: '/video/tracks/3/src', key: 'track' },
      { pointer: '/video/poster', key: 'poster' },
    ]);
  });

  it('names the file when there is none, and the id for a framed video', async () => {
    await mountFile();
    expect(problems({ provider: 'file', title: 'T', intermissions: [] })).toEqual([
      { pointer: '/video/src', key: 'video' },
    ]);
    expect(problems({ provider: 'youtube', title: 'T', intermissions: [] })).toEqual([
      { pointer: '/videoId', key: 'videoId' },
    ]);
  });
});

describe('the player over a real video element', () => {
  it('shows the one caption track it is told to, and no other', () => {
    const element = document.createElement('video');
    for (const [kind, lang] of [
      ['captions', 'en'],
      ['chapters', 'en'],
      ['subtitles', 'es'],
    ]) {
      const track = document.createElement('track');
      track.kind = kind;
      track.srclang = lang;
      element.append(track);
    }
    const player = createFilePlayer(element);
    const modes = () => [...element.textTracks].map((track) => track.mode);

    // The second caption file is the third track: a chapters track is not a caption file.
    player.setCaptions(true, 1);
    expect(modes()).toEqual(['disabled', 'disabled', 'showing']);
    player.setCaptions(true, 0);
    expect(modes()).toEqual(['showing', 'disabled', 'disabled']);
    player.setCaptions(false, 0);
    expect(modes()).toEqual(['disabled', 'disabled', 'disabled']);
    player.destroy();
  });
});
