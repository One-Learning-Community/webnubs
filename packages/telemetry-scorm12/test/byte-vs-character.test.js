// The documented false positive, as a regression test rather than a paragraph.
//
// The claim in the README is that the adapter's byte measurement will refuse payloads a
// character-counting platform would have accepted, that the gap is real and bounded, and
// that an operator's remedy is a larger capacity IN BYTES rather than a character mode. A
// paragraph making that claim is a paragraph that goes stale the first time somebody
// "fixes" the refusal. This file makes the claim executable in both directions:
//
//  - the double ACCEPTS a payload the adapter REFUSES — which is the false positive, with
//    both halves asserted in the same case so neither half can drift alone; and
//  - the identical payload SUCCEEDS once an operator declares a larger capacity — which is
//    the remedy, proven to work rather than described.
//
// Plus the two negative assertions Resolution 1 part 4 demands, asserted against the source
// text so that they outlive this file's own cases: no admission path anywhere tests a
// string's length, and there is no character-counting mode to switch on.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { createFakeScorm12Api } from './fake-api.js';
import {
  CAPACITY_PROVENANCE,
  DEFAULT_SUSPEND_CAPACITY_BYTES,
  createScorm12Adapter,
} from '../src/index.js';

const SUSPEND_DATA = 'cmi.suspend_data';
const CONTENT_INSTANCE = 'instance-1';
const SCOPE = { widgetId: 'mcq-1' };

/**
 * Three thousand characters outside the basic Latin range.
 *
 * Every one of them encodes to three UTF-8 bytes, so this is 3,000 characters and 9,000
 * bytes: comfortably inside a 4,096-CHARACTER store and more than twice a 4,096-BYTE
 * capacity. That gap is the false positive, and this string is the instrument.
 */
const CJK_PAYLOAD = '課'.repeat(3000);

/** A logger that records rather than prints, so a case can read what an operator would. */
function recordingLogger() {
  /** @type {string[]} */
  const errors = [];
  return {
    errors,
    error: (/** @type {string} */ message) => errors.push(message),
    warn: () => {},
    info: () => {},
  };
}

/** Read one of this package's source files as text, for the negative assertions. */
function source(name) {
  return readFileSync(fileURLToPath(new URL(`../src/${name}`, import.meta.url)), 'utf8');
}

describe('the byte/character false positive', () => {
  describe('the platform half — the double would have taken it', () => {
    it('accepts the payload, because its limit is counted in characters', () => {
      // THE CONTROL. Without this the adapter's refusal proves nothing: a payload no store
      // would take is refused by a correct adapter and by a broken one alike, and the case
      // below would pass against an adapter that refused everything.
      const api = createFakeScorm12Api();
      expect(CJK_PAYLOAD.length).toBeLessThan(api.suspendDataLimitChars);
      expect(api.LMSSetValue(SUSPEND_DATA, CJK_PAYLOAD)).toBe('true');
      expect(api.LMSGetLastError()).toBe('0');
      expect(api.store.get(SUSPEND_DATA)).toBe(CJK_PAYLOAD);
    });

    it('is a payload whose two units genuinely disagree', () => {
      // Anti-vacuity on everything below. If this string were ASCII the two units would
      // agree and the whole file would be asserting nothing.
      const bytes = Buffer.byteLength(CJK_PAYLOAD, 'utf8');
      expect(CJK_PAYLOAD.length).toBe(3000);
      expect(bytes).toBe(9000);
      expect(bytes).toBeGreaterThan(DEFAULT_SUSPEND_CAPACITY_BYTES);
      expect(CJK_PAYLOAD.length).toBeLessThan(DEFAULT_SUSPEND_CAPACITY_BYTES);
    });
  });

  describe('the adapter half — it is refused at the byte floor', () => {
    it('refuses the write, and refuses it as an over-budget failure specifically', () => {
      const api = createFakeScorm12Api();
      const adapter = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        logger: recordingLogger(),
      });

      expect(adapter.connected).toBe(true);
      expect(adapter.writeState(SCOPE, CJK_PAYLOAD)).toEqual({ ok: false, code: 'budget' });
    });

    it('writes nothing at all — not a prefix, not a partial payload, nothing', () => {
      // STATE-016 and STATE-017. The store is the test's window into what the platform
      // received; an adapter that trimmed to fit would leave a plausible-looking value
      // here, which is the failure mode this whole design is built to make impossible.
      const api = createFakeScorm12Api();
      const adapter = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        logger: recordingLogger(),
      });

      adapter.writeState(SCOPE, CJK_PAYLOAD);

      expect(api.store.has(SUSPEND_DATA)).toBe(false);
      expect(api.calls.filter(([kind]) => kind === 'set')).toHaveLength(0);
      expect(api.commits()).toBe(0);
    });

    it('leaves the adapter reporting no stored state, so nothing was half-adopted', () => {
      const api = createFakeScorm12Api();
      const adapter = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        logger: recordingLogger(),
      });

      adapter.writeState(SCOPE, CJK_PAYLOAD);

      expect(adapter.readState(SCOPE)).toEqual({ ok: true, found: false });
    });

    it('tells an operator the numbers AND where the capacity came from (STATE-018)', () => {
      const logger = recordingLogger();
      const api = createFakeScorm12Api();
      const adapter = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        logger,
      });

      adapter.writeState(SCOPE, CJK_PAYLOAD);

      expect(logger.errors).toHaveLength(1);
      const [diagnostic] = logger.errors;
      expect(diagnostic).toContain(SCOPE.widgetId);
      expect(diagnostic).toContain(String(DEFAULT_SUSPEND_CAPACITY_BYTES));
      // The provenance is the part an administrator cannot do without: it separates a
      // conservative default from a capacity somebody verified.
      expect(diagnostic).toContain(CAPACITY_PROVENANCE.default);
      expect(adapter.capacityProvenance).toBe(CAPACITY_PROVENANCE.default);
    });
  });

  describe('the operator remedy — a larger capacity in BYTES', () => {
    it('accepts the identical payload once the capacity is declared', () => {
      const api = createFakeScorm12Api();
      const adapter = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        // 4096 characters of three-byte text. Declared in bytes, as everything downstream
        // stays in bytes — this is the STATE-011 escape valve, not a character mode.
        suspendDataCapacityBytes: 12288,
        logger: recordingLogger(),
      });

      expect(adapter.writeState(SCOPE, CJK_PAYLOAD)).toEqual({ ok: true });
      expect(api.store.get(SUSPEND_DATA)).toContain(CJK_PAYLOAD);
      expect(adapter.readState(SCOPE)).toEqual({ ok: true, found: true, value: CJK_PAYLOAD });
    });

    it('records the capacity as operator-declared rather than defaulted', () => {
      const api = createFakeScorm12Api();
      const adapter = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        suspendDataCapacityBytes: 12288,
        logger: recordingLogger(),
      });

      expect(adapter.capacityBytes).toBe(12288);
      expect(adapter.capacityProvenance).toBe(CAPACITY_PROVENANCE.operator);
    });

    it('distinguishes a declared capacity that equals the default from an omitted one', () => {
      // A default parameter cannot tell these two apart, and the provenance is the whole
      // difference for an operator reading a refusal.
      const api = createFakeScorm12Api();
      const declared = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        suspendDataCapacityBytes: DEFAULT_SUSPEND_CAPACITY_BYTES,
        logger: recordingLogger(),
      });
      const omitted = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        logger: recordingLogger(),
      });

      expect(declared.capacityBytes).toBe(omitted.capacityBytes);
      expect(declared.capacityProvenance).toBe(CAPACITY_PROVENANCE.operator);
      expect(omitted.capacityProvenance).toBe(CAPACITY_PROVENANCE.default);
    });

    it('is still a byte capacity — a payload over the DECLARED number is still refused', () => {
      // The remedy raises the number; it does not switch off the rule. An adapter that
      // treated a declared capacity as "stop checking" would pass every case above.
      const api = createFakeScorm12Api({ suspendDataLimitChars: 100000 });
      const adapter = createScorm12Adapter({
        startWindow: { API: api },
        contentInstanceId: CONTENT_INSTANCE,
        // Declared so that the ONLY diagnostic these cases can produce is the budget one.
        // An adapter built without a threshold logs its own line about that, correctly, and
        // an exact-count assertion below would then be counting two unrelated facts.
        passThreshold: 0.6,
        suspendDataCapacityBytes: 12288,
        logger: recordingLogger(),
      });

      expect(adapter.writeState(SCOPE, '課'.repeat(5000))).toEqual({ ok: false, code: 'budget' });
      expect(api.store.has(SUSPEND_DATA)).toBe(false);
    });
  });

  describe('the two prohibitions, asserted against the source', () => {
    const files = ['index.js', 'suspend.js', 'project.js', 'find-api.js'];

    it('has no admission path anywhere that tests a string length against a capacity', () => {
      for (const name of files) {
        expect(source(name)).not.toMatch(/\.length\s*[<>]=?\s*(?:\d|capacity|budget|limit)/i);
      }
    });

    it('has no character-counting mode to switch on', () => {
      for (const name of files) {
        const text = source(name);
        // A `unit` option, a characters literal, and the two shapes a character mode would
        // take if somebody added one anyway.
        expect(text).not.toMatch(/unit\s*[:=]/);
        expect(text).not.toMatch(/['"]characters['"]/);
        expect(text).not.toMatch(/codePointCount|countCharacters/);
      }
    });

    it('has nothing in the state path that could shorten a payload', () => {
      const text = source('suspend.js');
      expect(text).not.toMatch(/\bslice\(|\bsubstring\(|\bsubstr\(/);
      expect(text).not.toMatch(/\btruncate|\btrimTo|\bfitWithin/i);
    });

    it('reads its source at all, and would notice a violating string', () => {
      // Anti-vacuity on the three cases above: a `source()` that returned the empty string
      // would satisfy every one of them.
      for (const name of files) {
        expect(source(name).length).toBeGreaterThan(500);
      }
      expect(/\.length\s*[<>]=?\s*(?:\d|capacity|budget|limit)/i.test('if (s.length > 4096)')).toBe(
        true,
      );
      expect(/['"]characters['"]/.test("unit === 'characters'")).toBe(true);
      expect(/\bslice\(/.test('value.slice(0, 4096)')).toBe(true);
    });
  });
});
