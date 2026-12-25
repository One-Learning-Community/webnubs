// What is remembered: the regions a learner has opened.
import { afterEach, describe, expect, it } from 'vitest';

import {
  boatConfig,
  mount,
  one,
  open,
  popover,
  recordingHost,
  regionButtons,
  verbs,
} from './fixture.js';

let host;
const mounted = [];
const track = (element) => {
  mounted.push(element);
  return element;
};

afterEach(() => {
  for (const element of mounted.splice(0)) element.parentElement.remove();
  host.detach();
});

const openedFlags = (element) =>
  regionButtons(element).map((button) => button.hasAttribute('data-opened'));

describe('saved state', () => {
  it('saves the regions opened, by position', async () => {
    host = recordingHost();
    const element = track(await mount(boatConfig()));
    await open(element, 2);
    await open(element, 0);
    expect(host.writes.at(-1)).toEqual({ v: 1, o: [0, 2] });
  });

  it('saves nothing when a region already opened is opened again', async () => {
    host = recordingHost();
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    const writes = host.writes.length;
    await open(element, 0);
    await open(element, 0);
    expect(host.writes).toHaveLength(writes);
  });

  it('marks restored regions as opened, opens none of them, and reports nothing', async () => {
    host = recordingHost({ stored: { v: 1, o: [1] } });
    const element = track(await mount(boatConfig()));
    expect(openedFlags(element)).toEqual([false, true, false]);
    expect(popover(element)).toBeNull();
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
  });

  it('shows a tick on an opened region and describes it as opened, without changing its name', async () => {
    host = recordingHost({ stored: { v: 1, o: [1] } });
    const element = track(await mount(boatConfig()));
    const [first, second] = regionButtons(element);
    expect(second.querySelector('svg')).not.toBeNull();
    expect(first.querySelector('svg')).toBeNull();
    expect(second.textContent.replace(/\s+/g, ' ').trim()).toBe('2. Jib');
    const note = element.renderRoot.getElementById(second.getAttribute('aria-describedby'));
    expect(note.textContent.trim()).toBe('Opened');
    expect(first.hasAttribute('aria-describedby')).toBe(false);
  });

  it('drops positions the content no longer has', async () => {
    host = recordingHost({ stored: { v: 1, o: [0, 3, 4] } });
    const element = track(await mount(boatConfig()));
    expect(openedFlags(element)).toEqual([true, false, false]);
    await open(element, 1);
    expect(host.writes.at(-1)).toEqual({ v: 1, o: [0, 1] });
  });

  it('does not report completion again when the content shrank to what was already opened', async () => {
    host = recordingHost({ stored: { v: 1, o: [0, 1, 2, 3, 4] } });
    const element = track(await mount(boatConfig()));
    expect(openedFlags(element)).toEqual([true, true, true]);
    await open(element, 0);
    await open(element, 1);
    expect(verbs(host)).not.toContain('result.unscored');
    expect(verbs(host)).not.toContain('progress.changed');
  });

  it('discards a record it cannot read, says so, and starts clean', async () => {
    host = recordingHost({ stored: { v: 7, o: [0] } });
    let reason;
    const listen = (event) => {
      reason = event.detail.reason;
    };
    document.addEventListener('webnubs-state-discarded', listen);
    const element = track(await mount(boatConfig()));
    document.removeEventListener('webnubs-state-discarded', listen);
    expect(openedFlags(element)).toEqual([false, false, false]);
    expect(reason).toBe('unrecognised-version');
    expect(one(element, '.notice')).toBeNull();
  });
});
