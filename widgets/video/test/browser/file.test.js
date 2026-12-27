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

  it('leaves out a poster and a caption file it must not load', async () => {
    await mountFile(
      file({
        poster: 'data:image/png;base64,AAAA',
        tracks: [
          { src: 'http://media.example.org/en.vtt', lang: 'en' },
          { src: 'https://media.example.org/fr.vtt', lang: 'fr' },
          { src: 'https://media.example.org/xx.vtt' },
        ],
      }),
    );
    expect(one('video').hasAttribute('poster')).toBe(false);
    expect(all('track').map((track) => track.getAttribute('srclang'))).toEqual(['fr']);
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
    const first = video.player;
    video.element.config = file({ src: 'https://media.example.org/other.mp4' });
    await settle(video.element);

    expect(first.destroyed).toBe(true);
    expect(video.player).not.toBe(first);
    expect(one('video').getAttribute('src')).toBe('https://media.example.org/other.mp4');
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
