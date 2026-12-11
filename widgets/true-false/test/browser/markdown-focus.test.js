// Authored text is rendered from Markdown into real DOM nodes. A learner who has tabbed to a
// link inside that text must keep focus there when the widget re-renders for an unrelated
// reason, and the same text in two places must render in both. These are the two ways a
// renderer that hands back fresh nodes goes wrong.
import { afterEach, expect, test } from 'vitest';
import { VALID, check, choose, mount, one, recordingHost, settle, teardown } from './fixture.js';

afterEach(teardown);

const LINKED = {
  ...VALID,
  trueFeedback: 'Right. See [the source](https://example.org/boiling) for the detail.',
};

test('focus on a link in feedback survives an unrelated re-render', async () => {
  recordingHost();
  const element = await mount(LINKED);
  await choose(element, 0);
  await check(element);
  const link = one(element, '.feedback a');
  expect(link?.getAttribute('href')).toBe('https://example.org/boiling');
  link.focus();
  expect(element.shadowRoot.activeElement).toBe(link);

  element.reducedMotion = true;
  await settle(element);
  element.contrast = 'more';
  await settle(element);

  expect(one(element, '.root')?.classList.contains('reduced-motion')).toBe(true);
  expect(element.shadowRoot.activeElement).toBe(link);
  expect(link.isConnected).toBe(true);
});

test('the same authored text in two places renders in both', async () => {
  recordingHost();
  const same = 'Water boils at **100 °C**.';
  const element = await mount({ ...VALID, statement: same, trueFeedback: same });
  await choose(element, 0);
  await check(element);
  expect(one(element, '.statement strong')?.textContent).toBe('100 °C');
  expect(one(element, '.feedback strong')?.textContent).toBe('100 °C');
});

test('focus on a link in the statement survives the host setting an equal config again', async () => {
  // A host may hand over a new config object whose statement is unchanged (an authoring
  // preview does on every keystroke elsewhere in the form). The statement is the same text,
  // so it keeps its nodes and the learner keeps focus.
  recordingHost();
  const statement = 'Water boils at 100 °C, says [the source](https://example.org/boiling).';
  const element = await mount({ ...VALID, statement });
  const link = one(element, '.statement a');
  link.focus();
  expect(element.shadowRoot.activeElement).toBe(link);

  element.config = { ...VALID, statement, maxAttempts: 3 };
  await settle(element);

  expect(one(element, '.attempts')).not.toBeNull();
  expect(element.shadowRoot.activeElement).toBe(link);
  expect(link.isConnected).toBe(true);
});
