// `@webnubs/widget-base/media` in a browser: the control bar drawn with Lit's `html`, which the
// caller hands in so the module itself imports nothing.
import { html, render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEDIA_RATES, clipButton, mediaControls, mediaStyleSheet } from '../src/media.js';

const WORDS = {
  play: 'Play',
  pause: 'Pause',
  position: 'Position',
  captions: 'Captions',
  speed: 'Speed',
};

/** A catalog stand-in: the key's word, with any values filled in. */
function text(key, values = {}) {
  if (key === 'time') return `${values.current} of ${values.duration}`;
  if (key === 'speed.option') return `${values.rate}×`;
  return WORDS[key] ?? key;
}

let host = null;

function draw(model = {}) {
  host ??= document.body.appendChild(document.createElement('div'));
  const handlers = { onPlay: vi.fn(), onPause: vi.fn(), onSeek: vi.fn() };
  render(
    mediaControls(html, {
      text,
      playing: false,
      current: 0,
      duration: 100,
      ...handlers,
      ...model,
    }),
    host,
  );
  return handlers;
}

afterEach(() => {
  host?.remove();
  host = null;
});

const $ = (selector) => host.querySelector(selector);

describe('mediaControls', () => {
  it('draws a play button, a position slider and the time', () => {
    draw({ current: 65, duration: 250 });

    expect($('.controls').getAttribute('part')).toBe('controls');
    expect($('button.play').textContent.trim()).toBe('Play');
    expect($('button.play').type).toBe('button');
    expect($('input.scrubber').type).toBe('range');
    expect($('input.scrubber').max).toBe('250');
    expect($('input.scrubber').value).toBe('65');
    expect($('input.scrubber').getAttribute('aria-label')).toBe('Position');
    expect($('input.scrubber').getAttribute('aria-valuetext')).toBe('1:05 of 4:10');
    expect($('.time').textContent.trim()).toBe('1:05 of 4:10');
  });

  it('plays when stopped and pauses when playing', () => {
    const stopped = draw();
    $('button.play').click();
    expect(stopped.onPlay).toHaveBeenCalledTimes(1);
    expect(stopped.onPause).not.toHaveBeenCalled();

    const playing = draw({ playing: true });
    expect($('button.play').textContent.trim()).toBe('Pause');
    $('button.play').click();
    expect(playing.onPause).toHaveBeenCalledTimes(1);
    expect(playing.onPlay).not.toHaveBeenCalled();
  });

  it('reports where the slider was moved to, as a number', () => {
    const handlers = draw();
    $('input.scrubber').value = '40';
    $('input.scrubber').dispatchEvent(new Event('input'));

    expect(handlers.onSeek).toHaveBeenCalledWith(40);
  });

  it('stops the slider at a seek limit shorter than the clip', () => {
    draw({ current: 90, duration: 250, max: 60 });

    expect($('input.scrubber').max).toBe('60');
    expect($('input.scrubber').value).toBe('60');
  });

  it('uses the limit alone while the length is unknown', () => {
    draw({ duration: null, max: 30 });
    expect($('input.scrubber').max).toBe('30');

    draw({ duration: null });
    expect($('input.scrubber').max).toBe('0');
  });

  it('draws no speed or captions control unless asked', () => {
    draw();

    expect($('select.rate')).toBeNull();
    expect($('button.captions')).toBeNull();
  });

  it('offers every speed, with the current one chosen, and reports a change as a number', () => {
    const onChange = vi.fn();
    draw({ rate: { value: 1.25, onChange } });

    const select = $('select.rate');
    expect(select.getAttribute('aria-label')).toBe('Speed');
    expect([...select.options].map((option) => Number(option.value))).toEqual([...MEDIA_RATES]);
    expect([...select.options].map((option) => option.textContent.trim())).toEqual([
      '0.75×',
      '1×',
      '1.25×',
      '1.5×',
      '2×',
    ]);
    expect(select.value).toBe('1.25');

    select.value = '2';
    select.dispatchEvent(new Event('change'));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('draws captions as a pressed or unpressed toggle', () => {
    const onToggle = vi.fn();
    draw({ captions: { on: true, onToggle } });

    expect($('button.captions').getAttribute('aria-pressed')).toBe('true');
    $('button.captions').click();
    expect(onToggle).toHaveBeenCalledTimes(1);

    draw({ captions: { on: false, onToggle } });
    expect($('button.captions').getAttribute('aria-pressed')).toBe('false');
  });
});

describe('mediaStyleSheet', () => {
  it('is one sheet, built once, that lays the controls out in a wrapping row', () => {
    const sheet = mediaStyleSheet();
    expect(mediaStyleSheet()).toBe(sheet);

    draw();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    try {
      expect(getComputedStyle($('.controls')).display).toBe('flex');
      expect(getComputedStyle($('.controls')).flexWrap).toBe('wrap');
    } finally {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((each) => each !== sheet);
    }
  });
});

describe('clipButton', () => {
  const words = { 'clip.play': 'Play recording', 'clip.stop': 'Stop recording' };
  function drawClip(model = {}) {
    host ??= document.body.appendChild(document.createElement('div'));
    const handlers = { onPlay: vi.fn(), onStop: vi.fn() };
    render(
      clipButton(html, { text: (key) => words[key] ?? key, playing: false, ...handlers, ...model }),
      host,
    );
    return handlers;
  }

  it('is one button that plays, with nothing else beside it', () => {
    const handlers = drawClip();
    const button = $('button.clip');

    expect(host.querySelectorAll('button, input, select')).toHaveLength(1);
    expect(button.type).toBe('button');
    expect(button.getAttribute('part')).toBe('clip');
    expect(button.classList.contains('wn-btn')).toBe(true);
    expect(button.textContent.trim()).toBe('Play recording');
    expect(button.disabled).toBe(false);

    button.click();
    expect(handlers.onPlay).toHaveBeenCalledTimes(1);
    expect(handlers.onStop).not.toHaveBeenCalled();
  });

  it('stops while it plays, and says so in its words, not in a pressed state', () => {
    const handlers = drawClip({ playing: true });
    const button = $('button.clip');

    expect(button.textContent.trim()).toBe('Stop recording');
    expect(button.hasAttribute('aria-pressed')).toBe(false);
    button.click();
    expect(handlers.onStop).toHaveBeenCalledTimes(1);
    expect(handlers.onPlay).not.toHaveBeenCalled();
  });

  it('is the same element from one state to the next, so focus stays on it', () => {
    drawClip();
    const before = $('button.clip');
    before.focus();
    drawClip({ playing: true });

    expect($('button.clip')).toBe(before);
    expect(document.activeElement).toBe(before);
  });

  it('is as tall as a target must be', () => {
    host ??= document.body.appendChild(document.createElement('div'));
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, mediaStyleSheet()];
    drawClip();
    expect($('button.clip').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
      (sheet) => sheet !== mediaStyleSheet(),
    );
  });
});
