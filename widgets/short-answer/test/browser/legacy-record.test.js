// A record a learner saved before the widget core still restores. The record is built with the
// encoder in `src/state.js` (unchanged by the core), seeded into the recording host, and the
// visible state is read off the mounted element: what is in the field, and that nothing was
// submitted.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeStateValue } from '../../src/state.js';
import { mount, one, questionConfig, recordingHost } from './fixture.js';

const DISCARD_EVENT = 'webnubs-state-discarded';

let host = null;
const mounted = [];
const discards = [];
const onDiscard = (event) => discards.push(event.detail.reason);
document.addEventListener(DISCARD_EVENT, onDiscard);

beforeEach(() => {
  host = recordingHost();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  host?.detach();
  host = null;
  discards.length = 0;
  while (mounted.length > 0) mounted.pop().remove();
  vi.restoreAllMocks();
});

const fieldValue = (element) => one(element, 'input.field').value;

describe('records the widget has saved', () => {
  for (const [name, draft] of [
    ['an ordinary draft', 'because the air pressure is lower up there'],
    ['an empty draft', ''],
    ['angle brackets and markup characters', '<b>bold</b> & *star* [link](https://example.org)'],
    ['multi-byte text', 'température 100 °C, 水は沸騰する'],
  ]) {
    it(`restores ${name} into the field, with no event and no submission`, async () => {
      host.stored = encodeStateValue(draft);
      const element = await mount(questionConfig());
      mounted.push(element);
      expect(fieldValue(element)).toBe(draft);
      expect(one(element, '.recorded')).toBeNull();
      expect(host.events).toEqual([]);
      expect(discards).toEqual([]);
    });
  }

  it('shows an empty field when nothing was saved', async () => {
    const element = await mount(questionConfig());
    mounted.push(element);
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual([]);
  });

  it('discards a record of another version, and shows an empty field', async () => {
    host.stored = { ...encodeStateValue('old words'), v: 999 };
    const element = await mount(questionConfig());
    mounted.push(element);
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual(['unrecognised-version']);
  });

  it('discards a compressed record, and shows an empty field', async () => {
    host.stored = { v: 1, a: 'x', z: 1 };
    const element = await mount(questionConfig());
    mounted.push(element);
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual(['compressed']);
  });

  it('discards a record whose answer is not text', async () => {
    host.stored = { v: 1, a: 42 };
    const element = await mount(questionConfig());
    mounted.push(element);
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual(['uninterpretable']);
  });
});
