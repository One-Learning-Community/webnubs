// What the element does with a stored record: one it wrote restores, and one in the flat
// `{v: 1, p}` shape an earlier version wrote is discarded whole. The record is seeded into the
// recording host and the visible state is read off the mounted element: which point is checked.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { encodeState } from '../../src/state.js';
import { all, mount, recordingHost, scaleConfig } from './fixture.js';

const DISCARD_EVENT = 'webnubs-state-discarded';

let host = null;
const mounted = [];
const discards = [];
const onDiscard = (event) => discards.push(event.detail.reason);
document.addEventListener(DISCARD_EVENT, onDiscard);

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  host?.detach();
  host = null;
  discards.length = 0;
  while (mounted.length > 0) mounted.pop().remove();
});

const checkedIds = (element) =>
  all(element, 'input[type="radio"]')
    .filter((input) => input.checked)
    .map((input) => input.value);

describe('records the widget has saved', () => {
  for (const { id } of scaleConfig().points) {
    it(`restores ${id} as the one checked point, with no event for it`, async () => {
      host.stored = encodeState(id);
      const element = await mount(scaleConfig());
      mounted.push(element);
      expect(checkedIds(element)).toEqual([id]);
      expect(host.events).toEqual([]);
      expect(discards).toEqual([]);
    });
  }

  it('shows an unanswered scale when nothing was saved', async () => {
    const element = await mount(scaleConfig());
    mounted.push(element);
    expect(checkedIds(element)).toEqual([]);
    expect(discards).toEqual([]);
  });

  it('discards a record for a point the scale no longer has, and checks nothing', async () => {
    host.stored = encodeState('gone');
    const element = await mount(scaleConfig());
    mounted.push(element);
    expect(checkedIds(element)).toEqual([]);
    expect(discards).toEqual(['unknown-point']);
  });

  it('discards a record of another version', async () => {
    host.stored = { ...encodeState('agree'), stateVersion: 999 };
    const element = await mount(scaleConfig());
    mounted.push(element);
    expect(checkedIds(element)).toEqual([]);
    expect(discards).toEqual(['unknown-version']);
  });
});

describe('records in the earlier flat shape', () => {
  // No compatibility: `{v: 1, p}` is not this widget's record any more, whatever it names.
  for (const stored of [
    { v: 1, p: 'agree' },
    { v: 1, p: 'gone' },
    { v: 999, p: 'agree' },
    { v: 1, p: 'agree', stateVersion: 1 },
  ]) {
    it(`discards ${JSON.stringify(stored)} as uninterpretable, and checks nothing`, async () => {
      host.stored = stored;
      const element = await mount(scaleConfig());
      mounted.push(element);
      expect(checkedIds(element)).toEqual([]);
      expect(discards).toEqual(['uninterpretable']);
      expect(host.events).toEqual([]);
    });
  }

  it('lets the learner answer after the discard, and saves the new shape', async () => {
    host.stored = { v: 1, p: 'agree' };
    const element = await mount(scaleConfig());
    mounted.push(element);
    all(element, 'input[type="radio"]')[1].click();
    await element.updateComplete;
    const [, second] = scaleConfig().points;
    expect(checkedIds(element)).toEqual([second.id]);
    await expect.poll(() => host.stored).toEqual({ stateVersion: 1, payload: { p: second.id } });
  });
});
