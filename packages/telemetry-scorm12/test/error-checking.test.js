// "Read the error code after every call" as an executed property rather than a habit.
//
// THE ASSERTION IS MADE FROM AN ORDERED CALL LOG, NOT FROM THE SOURCE. A grep for
// `LMSGetLastError` proves the string appears; it does not prove the read happens after the
// call that needs it, and it cannot notice a branch that skips it. So this file wraps the
// double in a recorder that logs EVERY function the platform surface defines — including
// the error getter, which the double itself does not log — and asserts the pairing on the
// sequence.
//
// The double is wrapped rather than edited because the edit would change what
// `fake-api.test.js` asserts about the call log, and that file calibrates the instrument
// every other file here depends on.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it } from 'vitest';

import { createFakeScorm12Api, FAKE_SCORM_ERRORS, SCORM_12_FUNCTIONS } from './fake-api.js';
import { createScorm12Adapter } from '../src/index.js';

const CONTENT_INSTANCE = 'instance-1';
const SCOPE = { widgetId: 'mcq-1' };
const SCORE_RAW = 'cmi.core.score.raw';

/** The calls that command the platform to do something, as opposed to asking about them. */
const COMMANDING = new Set([
  'LMSInitialize',
  'LMSFinish',
  'LMSGetValue',
  'LMSSetValue',
  'LMSCommit',
]);

/**
 * Wrap a platform API so that every invocation of every function it defines is logged.
 *
 * Iterates {@link SCORM_12_FUNCTIONS} rather than a list written out here, so a function
 * added to the surface is wrapped without anybody remembering to add it.
 */
function recordingApi(api) {
  /** @type {Array<{name: string, args: unknown[]}>} */
  const log = [];
  const wrapped = Object.create(api);
  for (const name of SCORM_12_FUNCTIONS) {
    wrapped[name] = (...args) => {
      log.push({ name, args });
      return api[name](...args);
    };
  }
  wrapped.log = log;
  return wrapped;
}

/** A logger that records rather than prints. */
function recordingLogger() {
  /** @type {string[]} */
  const errors = [];
  return { errors, error: (m) => errors.push(m), warn: () => {}, info: () => {} };
}

const scored = (score, complete) => ({
  verb: 'result.scored',
  payload: { score, complete },
});

const responded = () => ({
  verb: 'item.responded',
  payload: { itemId: 'q1', itemKind: 'choice', response: ['a'], judgement: 'correct' },
});

describe('every call into the platform is followed by a read of the error code', () => {
  /** @type {ReturnType<typeof recordingApi>} */
  let api;
  /** @type {ReturnType<typeof recordingLogger>} */
  let logger;

  beforeEach(() => {
    api = recordingApi(createFakeScorm12Api());
    logger = recordingLogger();
    const adapter = createScorm12Adapter({
      startWindow: { API: api },
      contentInstanceId: CONTENT_INSTANCE,
      passThreshold: 0.6,
      logger,
    });

    // A whole session: a resume read, a state write, two answers, a score, and the end.
    adapter.readState(SCOPE);
    adapter.writeState(SCOPE, { chosen: ['a'] });
    adapter.recordEvent(responded());
    adapter.recordEvent(responded());
    adapter.recordEvent(scored(0.75, true));
    adapter.finish();
  });

  it('pairs every commanding call with an immediately following error read', () => {
    const unchecked = [];
    for (let n = 0; n < api.log.length; n += 1) {
      if (!COMMANDING.has(api.log[n].name)) continue;
      const next = api.log[n + 1];
      if (next === undefined || next.name !== 'LMSGetLastError') {
        unchecked.push(`${api.log[n].name}(${api.log[n].args.map(String).join(', ')})`);
      }
    }
    expect(unchecked).toEqual([]);
  });

  it('is a session substantial enough for the pairing to mean something', () => {
    // Anti-vacuity: the case above passes trivially against a log with no commanding calls
    // in it, which is exactly what a broken fixture or a short-circuited adapter produces.
    const commanding = api.log.filter((entry) => COMMANDING.has(entry.name));
    expect(commanding.length).toBeGreaterThanOrEqual(8);
    expect(commanding.map((entry) => entry.name)).toContain('LMSInitialize');
    expect(commanding.map((entry) => entry.name)).toContain('LMSSetValue');
    expect(commanding.map((entry) => entry.name)).toContain('LMSCommit');
    expect(commanding.map((entry) => entry.name)).toContain('LMSFinish');
  });

  it('would notice an unpaired call — the detector is not the trivially-true one', () => {
    // Prove the loop above can fail, by running it over a log with a call and no read.
    const forged = [{ name: 'LMSSetValue', args: ['x', 'y'] }];
    const unchecked = forged.filter((entry, n) => {
      const next = forged[n + 1];
      return COMMANDING.has(entry.name) && (next === undefined || next.name !== 'LMSGetLastError');
    });
    expect(unchecked).toHaveLength(1);
  });

  it('initialises exactly once across the whole session', () => {
    expect(api.log.filter((entry) => entry.name === 'LMSInitialize')).toHaveLength(1);
  });
});

describe('an injected failure on the score write surfaces loudly', () => {
  it('reports the element, the code and the platform strings', () => {
    const logger = recordingLogger();
    const api = createFakeScorm12Api({
      failOn: (element) =>
        element === SCORE_RAW ? Number(FAKE_SCORM_ERRORS.incorrectDataType) : 0,
    });
    const adapter = createScorm12Adapter({
      startWindow: { API: api },
      contentInstanceId: CONTENT_INSTANCE,
      passThreshold: 0.6,
      logger,
    });

    adapter.recordEvent(scored(0.75, true));

    const about = logger.errors.filter((line) => line.includes(SCORE_RAW));
    expect(about).toHaveLength(1);
    expect(about[0]).toContain(FAKE_SCORM_ERRORS.incorrectDataType);
    expect(about[0]).toContain('LMSSetValue');
    // The platform's own two strings, so an administrator has something to look up.
    expect(about[0]).toContain(`error ${FAKE_SCORM_ERRORS.incorrectDataType}`);
    expect(about[0]).toContain(`diagnostic ${FAKE_SCORM_ERRORS.incorrectDataType}`);
  });

  it('does not report a failure on the writes that succeeded', () => {
    // Anti-vacuity in the other direction: an adapter that logged on every call would
    // satisfy the case above and would be useless.
    const logger = recordingLogger();
    const api = createFakeScorm12Api({
      failOn: (element) =>
        element === SCORE_RAW ? Number(FAKE_SCORM_ERRORS.incorrectDataType) : 0,
    });
    const adapter = createScorm12Adapter({
      startWindow: { API: api },
      contentInstanceId: CONTENT_INSTANCE,
      passThreshold: 0.6,
      logger,
    });

    adapter.recordEvent(scored(0.75, true));

    expect(logger.errors).toHaveLength(1);
    expect(logger.errors[0]).toContain(SCORE_RAW);
  });
});

describe('the platform that lies — success string, error code set', () => {
  /** The liar shape: the call reports success and sets a code anyway. */
  const liar = (element) =>
    element === SCORE_RAW
      ? { code: Number(FAKE_SCORM_ERRORS.incorrectDataType), returns: 'true' }
      : 0;

  it('still fails loudly, because the return value is not the evidence', () => {
    const logger = recordingLogger();
    const api = createFakeScorm12Api({ failOn: liar });
    const adapter = createScorm12Adapter({
      startWindow: { API: api },
      contentInstanceId: CONTENT_INSTANCE,
      passThreshold: 0.6,
      logger,
    });

    adapter.recordEvent(scored(0.75, true));

    expect(logger.errors.filter((line) => line.includes(SCORE_RAW))).toHaveLength(1);
  });

  it('is genuinely the liar shape — the call really did report success', () => {
    // Anti-vacuity on the case above. If the double returned the failure string here, the
    // case would pass against an adapter that trusted the return value, which is the exact
    // adapter this whole file exists to fail.
    const api = createFakeScorm12Api({ failOn: liar });
    expect(api.LMSSetValue(SCORE_RAW, '75')).toBe('true');
    expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.incorrectDataType);
    expect(api.store.has(SCORE_RAW)).toBe(false);
  });

  it('never reads a setter return value anywhere in the source', () => {
    // The structural half. The defence is not a rule about being careful with the return
    // value — it is that no expression in the module captures one. A later edit that
    // introduced `if (api.LMSSetValue(...) === 'true')` would pass every behavioural case
    // above against this double and fail against a platform that lies differently.
    const source = readFileSync(fileURLToPath(new URL('../src/index.js', import.meta.url)), 'utf8');
    expect(source).toMatch(/api\.LMSSetValue\(/);
    expect(source).not.toMatch(/[=(]\s*api\.LMSSetValue\(/);
    expect(source).not.toMatch(/return\s+api\.LMSSetValue\(/);
    // The detector is real: it fires on the shape it is looking for.
    expect(/[=(]\s*api\.LMSSetValue\(/.test("const ok = api.LMSSetValue('a', 'b');")).toBe(true);
  });
});
