// A record a learner saved before the widget core still restores. The record is built with the
// encoder in `src/state.js` (unchanged by the core), seeded into the recording host, and the
// visible state is read off the mounted element: which point is checked, and nothing else.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { encodeStateValue } from '../../src/state.js';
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
      host.stored = encodeStateValue(id);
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
    host.stored = encodeStateValue('gone');
    const element = await mount(scaleConfig());
    mounted.push(element);
    expect(checkedIds(element)).toEqual([]);
    expect(discards).toEqual(['unknown-point']);
  });

  it('discards a record of another version', async () => {
    host.stored = { ...encodeStateValue('agree'), v: 999 };
    const element = await mount(scaleConfig());
    mounted.push(element);
    expect(checkedIds(element)).toEqual([]);
    expect(discards).toEqual(['unrecognised-version']);
  });
});
