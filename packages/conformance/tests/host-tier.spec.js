// The in-page channel, end to end, in a real browser.
//
// -- WHAT THE TWO FIXTURE HOSTS ARE FOR --
//
// `fixtures/reference-host/` behaves as the specification says and is the POSITIVE control:
// it proves the assertions can return `pass` from a real page. `fixtures/wrong-host/` is
// wrong in one named way per requirement and is the NEGATIVE control: it proves they can
// return `fail`. Neither is sufficient alone. An assertion that only ever passes and an
// assertion that only ever fails are both broken, and each control catches the failure the
// other cannot see.
//
// -- NEITHER FIXTURE IS `packages/viewer` --
//
// Stated here as well as in the fixture, because the temptation to read a green run as "the
// reference viewer is conformant" is exactly the misreading this tier exists to prevent. The
// viewer mounts widgets through an install record, a manifest and a content envelope;
// serving the probe through that pipeline is separate work, recorded rather than skipped.

import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { assertHostChannelContract, CHANNEL_HOST_REQUIREMENTS } from '../src/host-tier/channel.js';
import { openHostCase } from '../src/host-tier/page.js';
import { assertHostStateBudget, STATE_HOST_REQUIREMENTS } from '../src/host-tier/state.js';
import { assertHostStateKeying, KEYING_REQUIREMENTS } from '../src/host-tier/keying.js';
import { startFixtureHost } from './support/fixture-host-server.js';

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));

/** One server for the whole file, serving the fixture tree both hosts live in. */
let served;

test.beforeAll(async () => {
  served = await startFixtureHost(FIXTURES);
});

test.afterAll(async () => {
  await served?.close();
});

const descriptorFor = (host) => ({
  name: `${host} (fixture)`,
  pageUrl: `${served.origin}/${host}/index.html?case={case}`,
});

test.describe('the host channel tier against a conformant fixture host', () => {
  test('returns exactly the nine identifiers, in order', async ({ context }) => {
    const opened = await openHostCase(context, descriptorFor('reference-host'), 'channel');
    expect(opened.ok, opened.reason).toBe(true);
    const results = assertHostChannelContract(opened.record);
    expect(results.map((r) => r.requirementId)).toEqual([...CHANNEL_HOST_REQUIREMENTS]);
  });

  test('reports no failure against a host that behaves as specified', async ({ context }) => {
    const opened = await openHostCase(context, descriptorFor('reference-host'), 'channel');
    expect(opened.ok, opened.reason).toBe(true);
    const failures = assertHostChannelContract(opened.record).filter((r) => r.outcome === 'fail');
    expect(failures.map((r) => `${r.requirementId}: ${r.detail}`)).toEqual([]);
  });

  test('every one of the nine is a pass, not merely not-a-fail', async ({ context }) => {
    const opened = await openHostCase(context, descriptorFor('reference-host'), 'channel');
    const undetermined = assertHostChannelContract(opened.record)
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(undetermined).toEqual([]);
  });

  test('reports cantTell when the host serves no such page', async ({ context }) => {
    const missing = { name: 'absent', pageUrl: `${served.origin}/no-such-host/{case}.html` };
    const opened = await openHostCase(context, missing, 'channel');
    expect(opened.ok).toBe(false);
    const results = assertHostChannelContract({ done: false, observations: [] });
    expect(results.every((r) => r.outcome === 'cantTell')).toBe(true);
  });
});

test.describe('the state budget tier against a conformant fixture host', () => {
  test('finds the boundary in BYTES and passes all eight', async ({ context }) => {
    const opened = await openHostCase(context, descriptorFor('reference-host'), 'state-budget');
    expect(opened.ok, opened.reason).toBe(true);
    const results = assertHostStateBudget(opened.record);
    expect(results.map((r) => r.requirementId)).toEqual([...STATE_HOST_REQUIREMENTS]);
    const notPassed = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(notPassed).toEqual([]);
  });

  test('the measurement verdict names both encodings, so a reader can check the inference', async ({
    context,
  }) => {
    const opened = await openHostCase(context, descriptorFor('reference-host'), 'state-budget');
    const measurement = assertHostStateBudget(opened.record).find(
      (r) => r.requirementId === 'STATE-008',
    );
    expect(measurement.detail).toContain('one-byte encoding');
    expect(measurement.detail).toContain('three-byte encoding');
  });
});

test.describe('the state key against a conformant fixture host', () => {
  test('two content instances sharing one widgetId keep their own state', async ({ context }) => {
    const descriptor = descriptorFor('reference-host');
    const first = await openHostCase(context, descriptor, 'state-keying-a');
    const second = await openHostCase(context, descriptor, 'state-keying-b');
    expect(first.ok, first.reason).toBe(true);
    expect(second.ok, second.reason).toBe(true);

    const results = assertHostStateKeying(first.record, second.record);
    expect(results.map((r) => r.requirementId)).toEqual([...KEYING_REQUIREMENTS]);
    const notPassed = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(notPassed).toEqual([]);
  });
});

// -- THE CONTROL'S CONTROL --
//
// Every block above shows the assertions returning `pass` and `cantTell`. None of them has
// shown one returning `fail`, and an assertion that has never been seen to fail is a
// function that returns `pass`. The stakes are higher here than for the widget tier: this
// tier's verdicts are about somebody else's host, and a false pass is a deployment that
// believes it verifies bytes and does not.
//
// The wrong host is wrong in ONE NAMED WAY PER REQUIREMENT, so a failure in this block names
// the assertion that stopped working rather than "something about the wrong host".
test.describe('the tier against a host that is wrong on purpose', () => {
  test('CHANNEL-002 fails when discovery is answered after the dispatch returns', async ({
    context,
  }) => {
    const opened = await openHostCase(context, descriptorFor('wrong-host'), 'channel');
    expect(opened.ok, opened.reason).toBe(true);
    const results = assertHostChannelContract(opened.record);
    const discovery = results.find((r) => r.requirementId === 'CHANNEL-002');
    expect(discovery.outcome).toBe('fail');
    expect(discovery.detail).toContain('microtask');
  });

  test('the other eight CHANNEL verdicts fail against a discoverable wrong host', async ({
    context,
  }) => {
    const descriptor = {
      name: 'wrong-host (discoverable)',
      pageUrl: `${served.origin}/wrong-host/index.html?discoverable=1&case={case}`,
    };
    const opened = await openHostCase(context, descriptor, 'channel');
    expect(opened.ok, opened.reason).toBe(true);
    const byId = Object.fromEntries(
      assertHostChannelContract(opened.record).map((r) => [r.requirementId, r]),
    );
    const mustFail = [
      'CHANNEL-003',
      'CHANNEL-011',
      'CHANNEL-013',
      'CHANNEL-015',
      'CHANNEL-016',
      'CHANNEL-017',
    ];
    const notFailed = mustFail
      .filter((id) => byId[id]?.outcome !== 'fail')
      .map((id) => `${id} came back ${byId[id]?.outcome}: ${byId[id]?.detail}`);
    expect(notFailed).toEqual([]);
  });

  test('CHANNEL-010 fails when an undeclared name is absent rather than a thrower', async ({
    context,
  }) => {
    // ITS OWN ARRANGEMENT, FOR THE SAME REASON CHANNEL-012 HAS ONE. -010 requires every
    // declarable name to be PRESENT and bound to a thrower; -011 requires an undeclared call
    // to be REFUSED. A host that answers an undeclared call (the default arrangement, which
    // fails -011) necessarily has the name present, so one page cannot fail both.
    const descriptor = {
      name: 'wrong-host (announce absent)',
      pageUrl: `${served.origin}/wrong-host/index.html?discoverable=1&absent=announce&case={case}`,
    };
    const opened = await openHostCase(context, descriptor, 'channel');
    expect(opened.ok, opened.reason).toBe(true);
    const verdict = assertHostChannelContract(opened.record).find(
      (r) => r.requirementId === 'CHANNEL-010',
    );
    expect(verdict.outcome, verdict.detail).toBe('fail');
  });

  test('CHANNEL-012 fails when a declared service is withheld', async ({ context }) => {
    // ITS OWN ARRANGEMENT, BECAUSE A WITHHELD SERVICE CANNOT ALSO CARRY THE DEFECTS THAT
    // NEED IT PRESENT. `recordEvent` is declared by the probe and withheld here; in the
    // block above it is granted so that it can return the wrong thing for CHANNEL-017.
    const descriptor = {
      name: 'wrong-host (withholding recordEvent)',
      pageUrl: `${served.origin}/wrong-host/index.html?discoverable=1&withhold=recordEvent&case={case}`,
    };
    const opened = await openHostCase(context, descriptor, 'channel');
    expect(opened.ok, opened.reason).toBe(true);
    const verdict = assertHostChannelContract(opened.record).find(
      (r) => r.requirementId === 'CHANNEL-012',
    );
    expect(verdict.outcome, verdict.detail).toBe('fail');
  });

  test('the state budget verdicts fail, and the measurement is caught as CHARACTERS', async ({
    context,
  }) => {
    const descriptor = {
      name: 'wrong-host (discoverable)',
      pageUrl: `${served.origin}/wrong-host/index.html?discoverable=1&case={case}`,
    };
    const opened = await openHostCase(context, descriptor, 'state-budget');
    expect(opened.ok, opened.reason).toBe(true);
    const byId = Object.fromEntries(
      assertHostStateBudget(opened.record).map((r) => [r.requirementId, r]),
    );
    // STATE-010 IS NOT IN THIS LIST, AND ITS REMOVAL IS THE FINDING RATHER THAN A CONCESSION.
    // This fixture declares a 3000-CHARACTER budget and stores payloads with no framing of its
    // own, so its capacity and its acceptance boundary coincide — and the tier used to fail it
    // for STATE-010 only because the probe silently assumed every host was shaped that way.
    // The assumption is gone (see `src/host-tier/state.js`'s header), and what this fixture
    // actually does is now visible: measuring in characters, it ACCEPTS a 6155-byte payload of
    // three-byte characters, which is a whole-attempt record well above the 4096-byte floor.
    // Its real defect is the unit it measures in, and STATE-009 below is what catches that.
    const mustFail = [
      'STATE-008',
      'STATE-009',
      'STATE-014',
      'STATE-015',
      'STATE-016',
      'STATE-017',
    ];
    const notFailed = mustFail
      .filter((id) => byId[id]?.outcome !== 'fail')
      .map((id) => `${id} came back ${byId[id]?.outcome}: ${byId[id]?.detail}`);
    expect(notFailed).toEqual([]);
    expect(byId['STATE-009'].detail).toContain('CHARACTERS');

    // AND STATE-010 MUST NEVER COME BACK `fail`, HERE LEAST OF ALL. Asserted in the same test
    // rather than in a new one: `tests/` runs across three engines and the WebKit budget is at
    // its trigger, so a second `test()` would cost three browser launches to check a property
    // this run has already observed.
    expect(byId['STATE-010'].outcome, byId['STATE-010'].detail).not.toBe('fail');
    expect(byId['STATE-010'].outcome).toBe('pass');
  });

  test('the state key verdicts fail when state is keyed by widgetId alone', async ({ context }) => {
    const descriptor = {
      name: 'wrong-host (discoverable)',
      pageUrl: `${served.origin}/wrong-host/index.html?discoverable=1&case={case}`,
    };
    const first = await openHostCase(context, descriptor, 'state-keying-a');
    const second = await openHostCase(context, descriptor, 'state-keying-b');
    const results = assertHostStateKeying(first.record, second.record);
    expect(results.every((r) => r.outcome === 'fail')).toBe(true);
    expect(results[1].detail).toContain('widget identifier alone');
  });
});
