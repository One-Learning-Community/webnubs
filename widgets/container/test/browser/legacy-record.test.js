// The container stores nothing, so there is no record shape to restore. What is pinned here is
// the other half of that claim: a host that happens to hold a record under this widget's id, of
// any shape, changes nothing. The container reads no state, writes none, discards none, and
// shows step 1 of the pushed slots, so a stray record cannot move a learner to a different step.
//
// The host here is a recording object mounted directly on the element (the real viewer in
// `./fixture.js` hides the reads this file counts). It offers `readState`, `writeState`,
// `recordEvent` and `announce`, and every call is kept.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PROTOCOL_REVISION } from '@webnubs/widget-base';

import { WidgetClass } from '../../src/index.js';

const HOST_EVENT_TYPE = 'webnubs:host';
const DISCARD_EVENT = 'webnubs-state-discarded';

let defined = 0;
let host = null;
const mounted = [];
const discards = [];
const onDiscard = (event) => discards.push(event.detail?.reason);
document.addEventListener(DISCARD_EVENT, onDiscard);

function recordingHost(stored) {
  const record = { reads: [], writes: [], events: [], announcements: [], stored, detach: () => {} };
  const services = {
    async readState(scope) {
      record.reads.push(scope);
      return record.stored === undefined
        ? { ok: true, found: false }
        : { ok: true, found: true, value: record.stored };
    },
    async writeState(scope, value) {
      record.writes.push(value);
      return { ok: true };
    },
    recordEvent: (event) => record.events.push(event),
    announce: (message) => record.announcements.push(message),
  };
  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };
  document.addEventListener(HOST_EVENT_TYPE, listener);
  record.detach = () => document.removeEventListener(HOST_EVENT_TYPE, listener);
  return record;
}

const SLOTS = [
  { slotId: 'one', label: 'First' },
  { slotId: 'two', label: 'Second' },
  { slotId: 'three', label: 'Third' },
];

async function mount(config, properties = {}, Class = WidgetClass) {
  defined += 1;
  const tag = `webnubs-container-legacy-${defined}`;
  customElements.define(tag, class extends Class {});
  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'container-1';
  element.slots = SLOTS;
  Object.assign(element, properties);
  document.body.append(element);
  mounted.push(element);
  for (let turn = 0; turn < 10; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await element.updateComplete;
  }
  return element;
}

const one = (element, selector) => element.renderRoot.querySelector(selector);

afterEach(() => {
  host?.detach();
  host = null;
  discards.length = 0;
  vi.restoreAllMocks();
  while (mounted.length > 0) mounted.pop().remove();
});

describe('a host holding a record for this widget id', () => {
  const records = [
    [
      'a record in the envelope other widgets write',
      '{"stateVersion":1,"payload":{"currentStep":2}}',
    ],
    ['a bare step index', '2'],
    ['text that is not JSON at all', 'not a record'],
  ];
  for (const [name, stored] of records) {
    it(`changes nothing: ${name}`, async () => {
      host = recordingHost(stored);
      const element = await mount({});
      expect(one(element, '.step-heading').textContent.trim()).toBe('First');
      expect(one(element, '.step-position').textContent.trim()).toBe('Step 1 of 3');
      expect(one(element, '.step.is-current slot').getAttribute('name')).toBe('one');
      expect(host.reads).toEqual([]);
      expect(host.writes).toEqual([]);
      expect(host.events).toEqual([]);
      expect(host.announcements).toEqual([]);
      expect(discards).toEqual([]);
    });
  }

  it('is still ignored after a step change, which saves nothing either', async () => {
    host = recordingHost('{"stateVersion":1,"payload":{"currentStep":2}}');
    const element = await mount({});
    one(element, 'button[part="next"]').click();
    await element.updateComplete;
    expect(one(element, '.step-position').textContent.trim()).toBe('Step 2 of 3');
    expect(host.reads).toEqual([]);
    expect(host.writes).toEqual([]);
    expect(host.announcements).toHaveLength(1);
  });
});

describe('what the container reads and shows without a schema', () => {
  it('mounting with config {} reads no state and shows the steps', async () => {
    host = recordingHost(undefined);
    const element = await mount({});
    expect(host.reads).toEqual([]);
    expect(element.renderRoot.querySelectorAll('.step')).toHaveLength(3);
    expect(one(element, '.step-position').textContent.trim()).toBe('Step 1 of 3');
    expect(one(element, '.notice')).toBeNull();
  });

  it('shows the steps with no config at all, because the slots are what it draws from', async () => {
    host = recordingHost(undefined);
    const element = await mount(null);
    expect(host.reads).toEqual([]);
    expect(element.renderRoot.querySelectorAll('.step')).toHaveLength(3);
    expect(one(element, '.notice')).toBeNull();
  });
});

describe('the step count string follows the content language', () => {
  it('resolves again in the new language, and gives the key where none ships', async () => {
    host = recordingHost(undefined);
    const element = await mount({});
    expect(one(element, '.step-position').textContent.trim()).toBe('Step 1 of 3');

    element.contentLanguage = 'de';
    await element.updateComplete;
    expect(one(element, '.step-position').textContent.trim()).toContain('step.position');

    element.contentLanguage = 'en-GB';
    await element.updateComplete;
    expect(one(element, '.step-position').textContent.trim()).toBe('Step 1 of 3');
  });

  it('uses the plural form for the step count once the language changes', async () => {
    host = recordingHost(undefined);
    const plural = class extends WidgetClass {
      static catalog = {
        'container.step.position.one': 'ONE {n} {total}',
        'container.step.position.other': 'OTHER {n} {total}',
        'container.step.position': 'BARE {n} {total}',
      };
    };
    const element = await mount({}, { contentLanguage: 'fr' }, plural);
    // the catalog is keyed by language: `en` is the only one this widget ships, so give it
    // the same rows through the English tag, then change the language to it.
    element.contentLanguage = 'en';
    await element.updateComplete;
    expect(one(element, '.step-position').textContent.trim()).toBe('OTHER 1 3');
    element.slots = [{ slotId: 'only', label: 'Only' }];
    await element.updateComplete;
    expect(one(element, '.step-position').textContent.trim()).toBe('ONE 1 1');
  });
});
