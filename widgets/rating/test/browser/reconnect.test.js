// F-81: an element moved in the page (disconnected, then connected again) must keep saving the
// learner's work. Disconnection aborts the lifetime every state call runs under (LIFECYCLE-014);
// reconnection has to start a new one, or every later write settles as aborted.

import { afterEach, expect, test } from 'vitest';
import { all, mount, recordingHost, scaleConfig, settle } from './fixture.js';

let host;
let element;
afterEach(() => {
  element?.remove();
  host?.detach();
});

test('an element moved in the page keeps saving the learner\'s work', async () => {
  host = recordingHost();
  element = await mount(scaleConfig());
  element.remove();
  document.body.append(element);
  await settle(element);
  const before = host.writes.length;
  all(element, 'input[type="radio"]')[2].click();
  await settle(element);
  expect(host.writes.length).toBeGreaterThan(before);
  expect(host.writeSignals.at(-1)?.aborted).toBe(false);
});
