// A recording on a side of a card: one button under the side's words, played through the shared
// player. The player is a stand-in, as in the audio widget's tests: a headless browser may refuse
// to make sound, and these tests are about the deck, not a codec.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WidgetClass } from '../../src/index.js';
import { all, one, recordingHost, settle } from './fixture.js';

const FRONT_CLIP = 'https://cdn.example.org/audio/hola.mp3';
const BACK_CLIP = 'https://cdn.example.org/audio/hello.mp3';
const OTHER_CLIP = 'https://cdn.example.org/audio/adios.mp3';

class FakePlayer extends EventTarget {
  constructor(element) {
    super();
    this.element = element;
    this.source = element.getAttribute('src');
    this.calls = [];
    this.destroyed = false;
  }
  play() {
    this.calls.push('play');
  }
  pause() {
    this.calls.push('pause');
  }
  seek(seconds) {
    this.calls.push(['seek', seconds]);
  }
  setRate() {}
  setCaptions() {}
  destroy() {
    this.destroyed = true;
  }
  state(state) {
    this.dispatchEvent(new CustomEvent('state', { detail: state }));
  }
  fail() {
    this.dispatchEvent(new CustomEvent('error'));
  }
}

let defined = 0;
let host;
const mounted = [];

async function mount(config) {
  defined += 1;
  const tag = `webnubs-flashcard-audio-case-${defined}`;
  const players = [];
  customElements.define(
    tag,
    class extends WidgetClass {
      static createPlayer = (element) => {
        const player = new FakePlayer(element);
        players.push(player);
        return player;
      };
    },
  );
  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'deck-1';
  document.body.append(element);
  await settle(element);
  Object.defineProperty(element, 'players', { value: players });
  Object.defineProperty(element, 'player', { get: () => players.at(-1) ?? null });
  mounted.push(element);
  return element;
}

const deck = () => ({
  cards: [
    {
      front: 'hola',
      back: 'hello',
      frontAudio: { src: FRONT_CLIP },
      backAudio: { src: BACK_CLIP },
    },
    { front: 'adiós', back: 'goodbye', frontAudio: { src: OTHER_CLIP } },
    { front: 'gracias', back: 'thank you' },
  ],
});

/** The button on the side that is up: the other side is inert. */
const clip = (element) =>
  all(element, 'button.clip').find((button) => button.closest('[inert]') === null) ?? null;

async function press(element, selector) {
  (typeof selector === 'string' ? one(element, selector) : selector).click();
  await settle(element);
}

async function playClip(element) {
  await press(element, clip(element));
  element.player.state('playing');
  await settle(element);
}

/** Flip and let the faces swap, which waits on the animation's midpoint. */
async function flip(element) {
  await press(element, '.flip');
  await vi.waitFor(() => expect(one(element, '.face--back').hasAttribute('inert')).toBe(false));
  await settle(element);
}

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
  host.detach();
  vi.restoreAllMocks();
});

describe('a card with no recording', () => {
  it('draws no button and no audio element, and makes no player', async () => {
    const element = await mount({ cards: [{ front: 'a', back: 'b' }] });

    expect(all(element, 'button.clip')).toEqual([]);
    expect(one(element, 'audio')).toBeNull();
    expect(element.players).toEqual([]);
  });
});

describe('a card with a recording', () => {
  it('offers no recording from plain http anywhere but this machine', async () => {
    const element = await mount({
      cards: [
        { front: 'hola', back: 'hello', frontAudio: { src: 'http://cdn.example.org/hola.mp3' } },
      ],
    });
    expect(all(element, '[part~="clip"]')).toEqual([]);
    expect(element.players).toEqual([]);
  });

  it('draws one button on the side that has one, under its words', async () => {
    const element = await mount(deck());
    const button = clip(element);

    expect(button.textContent.trim()).toBe('Play recording');
    expect(button.closest('.face--front')).not.toBeNull();
    expect(
      one(element, '.face--front .rich-text, .face--front .face-content').compareDocumentPosition(
        button,
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("loads the recording of the side that is up, with no controls of the browser's own", async () => {
    const element = await mount(deck());
    const audio = one(element, 'audio');

    expect(audio.getAttribute('src')).toBe(FRONT_CLIP);
    expect(audio.hasAttribute('controls')).toBe(false);
    expect(audio.hasAttribute('autoplay')).toBe(false);
    expect(element.players).toHaveLength(1);
  });

  it('plays nothing until the learner presses the button', async () => {
    const element = await mount(deck());
    expect(element.player.calls).toEqual([]);

    await press(element, clip(element));
    expect(element.player.calls).toEqual(['play']);
  });

  it('says Stop while it plays, and stopping goes back to the start', async () => {
    const element = await mount(deck());
    await playClip(element);
    expect(clip(element).textContent.trim()).toBe('Stop recording');

    await press(element, clip(element));
    expect(element.player.calls).toEqual(['play', 'pause', ['seek', 0]]);
    element.player.state('paused');
    await settle(element);
    expect(clip(element).textContent.trim()).toBe('Play recording');
  });

  it('can be stopped while the recording is still loading', async () => {
    const element = await mount(deck());
    await press(element, clip(element));
    expect(clip(element).textContent.trim()).toBe('Stop recording');

    await press(element, clip(element));
    expect(element.player.calls).toEqual(['play', 'pause', ['seek', 0]]);
    expect(clip(element).textContent.trim()).toBe('Play recording');
  });

  it('offers Play again once the recording has ended', async () => {
    const element = await mount(deck());
    await playClip(element);
    element.player.state('ended');
    await settle(element);

    expect(clip(element).textContent.trim()).toBe('Play recording');
  });

  it('does not flip the card when the button is pressed', async () => {
    const element = await mount(deck());
    await press(element, clip(element));

    expect(one(element, '.card').classList.contains('card--flipped')).toBe(false);
  });

  it('counts pressing play as the learner acting: the attempt begins', async () => {
    const element = await mount(deck());
    await press(element, clip(element));

    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
  });

  it('records nothing else for a recording, and saves nothing', async () => {
    const element = await mount(deck());
    await playClip(element);
    element.player.state('ended');
    await settle(element);

    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
    expect(host.writes).toEqual([]);
  });
});

describe('moving on', () => {
  it("stops the sound on a flip, and loads the other side's recording", async () => {
    const element = await mount(deck());
    await playClip(element);
    const first = element.player;
    await flip(element);

    expect(first.calls).toContain('pause');
    expect(one(element, 'audio').getAttribute('src')).toBe(BACK_CLIP);
    expect(first.destroyed).toBe(true);
    expect(element.player.source).toBe(BACK_CLIP);
    expect(clip(element).closest('.face--back')).not.toBeNull();
    expect(clip(element).textContent.trim()).toBe('Play recording');
    expect(element.player.calls).toEqual([]);
  });

  it("stops the sound on the next card, and loads that card's recording", async () => {
    const element = await mount(deck());
    await playClip(element);
    const first = element.player;
    await press(element, '.next');

    expect(first.calls).toContain('pause');
    expect(one(element, 'audio').getAttribute('src')).toBe(OTHER_CLIP);
    expect(clip(element).textContent.trim()).toBe('Play recording');
  });

  it('stops the sound on a flip when both sides share one recording', async () => {
    const element = await mount({
      cards: [
        {
          front: 'hola',
          back: 'hello',
          frontAudio: { src: FRONT_CLIP },
          backAudio: { src: FRONT_CLIP },
        },
      ],
    });
    await playClip(element);
    const player = element.player;
    await flip(element);

    expect(element.player).toBe(player);
    expect(player.calls).toEqual(['play', 'pause', ['seek', 0]]);
    expect(clip(element).textContent.trim()).toBe('Play recording');
  });

  it('stops the sound on the next card when it has the same recording', async () => {
    const element = await mount({
      cards: [
        { front: 'a', back: 'b', frontAudio: { src: FRONT_CLIP } },
        { front: 'c', back: 'd', frontAudio: { src: FRONT_CLIP } },
      ],
    });
    await playClip(element);
    const player = element.player;
    await press(element, '.next');

    expect(player.calls).toEqual(['play', 'pause', ['seek', 0]]);
    expect(clip(element).textContent.trim()).toBe('Play recording');
  });

  it('does not play the outgoing side when the button is pressed as the card turns', async () => {
    const element = await mount(deck());
    const outgoing = clip(element);
    one(element, '.flip').click();
    outgoing.click();
    await settle(element);

    expect(element.players.flatMap((player) => player.calls)).not.toContain('play');
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
  });

  it('drops the audio element and the player on a card with no recording', async () => {
    const element = await mount(deck());
    await press(element, '.next');
    const second = element.player;
    await press(element, '.next');

    expect(one(element, 'audio')).toBeNull();
    expect(clip(element)).toBeNull();
    expect(second.destroyed).toBe(true);
  });

  it('shows no button on a side with no recording, though the other side has one', async () => {
    const element = await mount(deck());
    await press(element, '.next');
    await flip(element);

    expect(clip(element)).toBeNull();
    expect(one(element, 'audio')).toBeNull();
  });

  it('stops the sound when the deck is taken off the page', async () => {
    const element = await mount(deck());
    await playClip(element);
    const player = element.player;
    element.remove();
    mounted.length = 0;

    expect(player.destroyed).toBe(true);
  });
});

describe('a recording that cannot be played', () => {
  it('says so in one line under the button, announced once, and the card still flips', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const element = await mount(deck());
    await press(element, clip(element));
    element.player.fail();
    element.player.fail();
    await settle(element);

    expect(one(element, '.face--front .clip-unavailable').textContent.trim()).toBe(
      "This card's recording could not be played.",
    );
    expect(clip(element).textContent.trim()).toBe('Play recording');
    expect(host.announcements).toEqual(["This card's recording could not be played."]);
    await flip(element);
    expect(one(element, '.face--back .clip-unavailable')).toBeNull();
  });

  it('keeps the button, and focus on it: the deck moves focus nowhere by itself', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const element = await mount(deck());
    const button = clip(element);
    button.focus();
    await press(element, button);
    element.player.fail();
    await settle(element);

    expect(clip(element)).toBe(button);
    expect(element.renderRoot.activeElement).toBe(button);
  });

  it('tries again from a fresh audio element when the button is pressed again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const element = await mount(deck());
    await press(element, clip(element));
    const failed = one(element, 'audio');
    element.player.fail();
    await settle(element);
    expect(one(element, 'audio')).toBeNull();

    await press(element, clip(element));
    expect(one(element, 'audio')).not.toBe(failed);
    expect(one(element, 'audio').getAttribute('src')).toBe(FRONT_CLIP);
    expect(element.players).toHaveLength(2);
    expect(element.player.calls).toEqual(['play']);
    expect(one(element, '.clip-unavailable')).toBeNull();

    element.player.fail();
    await settle(element);
    expect(host.announcements).toHaveLength(2);
  });

  it('is forgotten on the way to another card, and tried afresh on the way back', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const element = await mount(deck());
    await press(element, clip(element));
    element.player.fail();
    await settle(element);
    await press(element, '.next');
    await press(element, '.previous');

    expect(one(element, '.clip-unavailable')).toBeNull();
    expect(one(element, 'audio').getAttribute('src')).toBe(FRONT_CLIP);
  });

  it('is not loaded at all from an address that is not http or https', async () => {
    const element = await mount({
      cards: [{ front: 'a', back: 'b', frontAudio: { src: 'data:audio/wav;base64,AAAA' } }],
    });

    expect(one(element, 'audio')).toBeNull();
    expect(clip(element)).toBeNull();
    expect(element.players).toEqual([]);
  });
});
