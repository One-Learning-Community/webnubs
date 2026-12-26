// Saved records, seeded into the recording host and read off the mounted element: what is in the
// field, and that nothing was submitted. A record built with the encoder in `src/state.js`
// restores. A record of the old flat shape `{v: 1, a}`, which earlier versions wrote, is not read
// any more: it is discarded whole and the field is empty.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeState } from '../../src/state.js';
import { mount, one, questionConfig, recordingHost, type } from './fixture.js';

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
      host.stored = encodeState(draft);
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
    host.stored = { ...encodeState('old words'), stateVersion: 999 };
    const element = await mount(questionConfig());
    mounted.push(element);
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual(['unknown-version']);
  });

  it('discards a compressed record, and shows an empty field', async () => {
    host.stored = { stateVersion: 1, payload: { a: 'x', z: 1 } };
    const element = await mount(questionConfig());
    mounted.push(element);
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual(['compressed']);
  });

  it('discards a record whose answer is not text', async () => {
    host.stored = { stateVersion: 1, payload: { a: 42 } };
    const element = await mount(questionConfig());
    mounted.push(element);
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual(['uninterpretable']);
  });
});

describe('records an earlier version saved', () => {
  for (const [name, stored] of [
    ['the old flat record', { v: 1, a: 'old words' }],
    ['the old flat record with an empty draft', { v: 1, a: '' }],
    ['the old flat record with the compression flag', { v: 1, a: 'eJzL', z: 1 }],
    ['the old flat record of another version', { v: 999, a: 'old words' }],
  ]) {
    it(`discards ${name} as uninterpretable, and shows an empty field`, async () => {
      host.stored = stored;
      const element = await mount(questionConfig());
      mounted.push(element);
      expect(fieldValue(element)).toBe('');
      expect(one(element, '.recorded')).toBeNull();
      expect(host.events).toEqual([]);
      expect(discards).toEqual(['uninterpretable']);
    });
  }

  it('lets the learner write again after the old record is discarded, in the new shape', async () => {
    host.stored = { v: 1, a: 'old words' };
    const element = await mount(questionConfig());
    mounted.push(element);
    await type(element, 'new words');
    expect(host.stored).toEqual({ stateVersion: 1, payload: { a: 'new words' } });
  });
});
