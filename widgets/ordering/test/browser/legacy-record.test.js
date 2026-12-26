// A record the widget saved restores, and a record of the shape it stored before the shared
// envelope is discarded cleanly. Each current record is built with the encoder in `src/state.js`,
// seeded into the recording host, and the visible state is read off the mounted element: the
// order of the rows and whether the list is still open for arranging.
//
// THE RECORD IS `{stateVersion: 1, payload: {o: [ids]}}` AND CARRIES NOTHING ELSE. The earlier
// flat `{v: 1, o: [ids]}` is not read: it is discarded as `uninterpretable`.
// In particular it carries no
// "checked" flag: a learner who pressed submit saved the same record as one who stopped one move
// earlier, because every move is saved and the submit saves nothing further. So a record saved
// after a submit restores the arrangement the learner submitted, with the list open again. The
// case below pins that, so a widget that started to infer "already submitted" from a full record
// would fail it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeState } from '../../src/state.js';
import {
  all,
  mount,
  one,
  orderingConfig,
  recordingHost,
  renderedLabels,
  targetIds,
} from './fixture.js';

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
  vi.restoreAllMocks();
  while (mounted.length > 0) mounted.pop().remove();
});

const config = orderingConfig();
const labelOf = new Map(config.items.map((item) => [item.id, item.label]));
const labelsFor = (ids) => ids.map((id) => labelOf.get(id));

describe('records the widget has saved', () => {
  const arrangements = [
    ['the starting order, reversed from the author’s', [...targetIds(config)].reverse()],
    ['the author’s own order, fully rearranged', targetIds(config)],
    ['a partly rearranged list', ['step-boil', 'step-strain', 'step-wait', 'step-pour']],
  ];
  for (const [name, ids] of arrangements) {
    it(`restores ${name}, silently and with the list open`, async () => {
      host.stored = encodeState(ids);
      const element = await mount(config);
      mounted.push(element);
      expect(renderedLabels(element)).toEqual(labelsFor(ids));
      expect(all(element, '.item-position').map((node) => node.textContent.trim())).toEqual([
        '1',
        '2',
        '3',
        '4',
      ]);
      expect(all(element, 'button.move')).toHaveLength(8);
      expect(one(element, 'button.submit')).not.toBeNull();
      expect(one(element, '.recorded')).toBeNull();
      expect(host.events).toEqual([]);
      expect(host.announcements).toEqual([]);
      expect(host.writes).toEqual([]);
      expect(discards).toEqual([]);
    });
  }

  it('a record saved after a submit restores the submitted arrangement, open for arranging', async () => {
    const first = await mount(config);
    mounted.push(first);
    // Arrange, submit, and take whatever the widget itself stored: that is the record a learner
    // who had checked would have left behind.
    all(first, 'button.move')[3].click();
    await first.updateComplete;
    one(first, 'button.submit').click();
    await first.updateComplete;
    expect(one(first, '.recorded')).not.toBeNull();
    const submitted = renderedLabels(first);
    const saved = host.stored;
    expect(Object.keys(saved).sort()).toEqual(['payload', 'stateVersion']);
    expect(saved).toEqual(encodeState(saved.payload.o));
    first.remove();

    host.stored = saved;
    const second = await mount(config);
    mounted.push(second);
    expect(renderedLabels(second)).toEqual(submitted);
    expect(one(second, 'button.submit')).not.toBeNull();
    expect(one(second, '.recorded')).toBeNull();
  });

  it('shows the starting order when nothing was saved', async () => {
    const element = await mount(config);
    mounted.push(element);
    expect(renderedLabels(element)).toEqual(labelsFor([...targetIds(config)].reverse()));
    expect(discards).toEqual([]);
  });

  const discarded = [
    [
      'an item the content does not have',
      encodeState(['step-boil', 'step-pour', 'step-wait', 'step-gone']),
      'unknown-item',
    ],
    [
      'an arrangement missing an item',
      encodeState(['step-boil', 'step-pour', 'step-wait']),
      'missing-item',
    ],
    [
      'an arrangement naming one item twice',
      { stateVersion: 1, payload: { o: ['step-boil', 'step-boil', 'step-wait', 'step-pour'] } },
      'duplicate-item',
    ],
    [
      'a version this widget does not know',
      { stateVersion: 999, payload: { o: targetIds(config) } },
      'unknown-version',
    ],
    [
      'a payload with a key it never wrote',
      { stateVersion: 1, payload: { o: targetIds(config), extra: true } },
      'uninterpretable',
    ],
    [
      'a record with a key it never wrote',
      { stateVersion: 1, payload: { o: targetIds(config) }, extra: true },
      'uninterpretable',
    ],
    ['a record that is not an object', 'a b c d', 'uninterpretable'],
    // The shape stored before the shared envelope. A good arrangement, and still not read.
    [
      'a record of the earlier flat shape',
      { v: 1, o: ['step-boil', 'step-strain', 'step-wait', 'step-pour'] },
      'uninterpretable',
    ],
    [
      'a record of the earlier flat shape at another version',
      { v: 2, o: targetIds(config) },
      'uninterpretable',
    ],
  ];
  for (const [name, record, reason] of discarded) {
    it(`discards ${name} and shows the starting order`, async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      host.stored = record;
      const element = await mount(config);
      mounted.push(element);
      expect(renderedLabels(element)).toEqual(labelsFor([...targetIds(config)].reverse()));
      expect(discards).toEqual([reason]);
      expect(warn).toHaveBeenCalledOnce();
    });
  }
});
