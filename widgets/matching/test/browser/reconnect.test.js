// F-81: an element moved in the page (disconnected, then connected again) must keep saving the
// learner's work. Disconnection aborts the lifetime every state call runs under (LIFECYCLE-014);
// reconnection has to start a new one, or every later write settles as aborted.

import { afterEach, expect, test, vi } from 'vitest';
import { PAIRS, entryOf, mount, pick, recordingHost, settle, teardown } from './fixture.js';

afterEach(teardown);

test('a nub moved in the page keeps saving the learner\'s work', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const host = recordingHost();
  const element = await mount(PAIRS);
  element.remove();
  document.body.append(element);
  await settle(element);
  const before = host.writes.length;
  await pick(element, 0, entryOf(element, 'Paris'));
  await settle(element);
  expect(host.writes.length).toBeGreaterThan(before);
  expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('aborted'));
});
