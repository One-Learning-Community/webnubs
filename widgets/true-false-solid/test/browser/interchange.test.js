// The two builds of true-false are one widget: a record saved by either restores the same visible
// state in the other, and one config renders the same in both. A learner whose platform swaps
// the Lit build for the Solid one (or back) keeps their work.
//
// The recording host and helpers are true-false's own (`../../../true-false/test/browser/
// fixture.js`); only the mount differs, because this file mounts both builds by name.

import { afterEach, describe, expect, test } from 'vitest';
import { HOST_EVENT_TYPE } from '@webnubs/widget-base';
import { WidgetClass as LitWidget } from '@webnubs/widget-true-false';
import { WidgetClass as SolidWidget } from 'widget-under-test';
import {
  VALID,
  check,
  checkedStates,
  choose,
  one,
  recordingHost,
  settle,
  teardown,
} from '../../../true-false/test/browser/fixture.js';

const builds = { lit: LitWidget, solid: SolidWidget };
const mounted = [];
let defined = 0;

const detachers = [];

/** A host that answers discovery with a protocol revision the widgets cannot run under. */
function refusingHost(revision) {
  const listener = (event) => {
    event.detail.version = revision;
    event.detail.connect = () => ({});
    event.stopPropagation();
  };
  document.addEventListener(HOST_EVENT_TYPE, listener);
  detachers.push(() => document.removeEventListener(HOST_EVENT_TYPE, listener));
}

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
  for (const detach of detachers.splice(0)) detach();
  teardown();
});

/** Mount one build as a fresh registration, keyed to the same state slot every time. */
async function mountBuild(kind, config = VALID) {
  defined += 1;
  const tag = `interchange-${kind}-${defined}`;
  customElements.define(tag, class extends builds[kind] {});
  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'nub-1';
  document.body.append(element);
  mounted.push(element);
  await settle(element);
  return element;
}

/** What a learner sees, as a comparable value. */
function visible(element) {
  return {
    checked: checkedStates(element),
    disabled: [...element.shadowRoot.querySelectorAll('[role="radio"]')].map((option) =>
      option.getAttribute('aria-disabled'),
    ),
    verdict: one(element, '.verdict')?.textContent.trim() ?? null,
    feedback: one(element, '.choice-feedback')?.textContent.trim() ?? null,
    retry: one(element, '.retry') !== null,
    check: one(element, '.check') !== null,
    attempts: one(element, '.attempts')?.textContent.trim() ?? null,
  };
}

const pairs = [
  ['lit', 'solid'],
  ['solid', 'lit'],
];

describe('a saved record crosses builds', () => {
  for (const [from, to] of pairs) {
    test(`a checked answer saved by ${from} restores in ${to}`, async () => {
      const host = recordingHost();
      const first = await mountBuild(from, { ...VALID, maxAttempts: 3 });
      await choose(first, 1);
      await check(first);
      const seen = visible(first);
      const record = host.stored;
      expect(record).toEqual({
        stateVersion: 1,
        payload: { attempt: 1, response: false, checked: true, best: 0 },
      });
      first.remove();

      const second = await mountBuild(to, { ...VALID, maxAttempts: 3 });
      expect(host.reads.length).toBe(2);
      expect(visible(second)).toEqual(seen);
    });

    test(`an unchecked choice saved by ${from} restores in ${to}`, async () => {
      const host = recordingHost();
      const first = await mountBuild(from);
      await choose(first, 0);
      const seen = visible(first);
      expect(host.stored).toEqual({
        stateVersion: 1,
        payload: { attempt: 1, response: true, checked: false, best: null },
      });
      first.remove();

      const second = await mountBuild(to);
      expect(visible(second)).toEqual(seen);
      expect(checkedStates(second)).toEqual(['true', 'false']);
    });
  }
});

describe('one config, one rendering', () => {
  const configs = [
    ['the activity', VALID],
    ['an attempt counter', { ...VALID, maxAttempts: 2 }],
    ['the empty notice', null],
    ['the error notice', { statement: '' }],
    ['the refusal notice', VALID, { revision: '9.0.0' }],
  ];
  for (const [label, config, hostOptions] of configs) {
    test(`${label} renders the same markup in both builds`, async () => {
      if (hostOptions) refusingHost(hostOptions.revision);
      else recordingHost();
      const lit = await mountBuild('lit', config);
      const solid = await mountBuild('solid', config);
      expect(markup(solid)).toBe(markup(lit));
    });
  }
});

/** The rendered tree, without Lit's comment markers and without inter-element whitespace. */
function markup(element) {
  // A shadow root cannot be cloned; its children can.
  const clone = document.createElement('div');
  clone.append(...[...element.shadowRoot.childNodes].map((node) => node.cloneNode(true)));
  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_TEXT);
  const drop = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.COMMENT_NODE) drop.push(node);
    else if (node.data.trim() === '') drop.push(node);
    else node.data = node.data.trim();
  }
  for (const node of drop) node.remove();
  clone.normalize();
  return clone.getHTML();
}
