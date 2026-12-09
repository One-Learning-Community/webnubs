// The double's own behaviour, asserted before anything is built on top of it.
//
// A test double is a measuring instrument, and an instrument nobody calibrated reports
// whatever it reports. Every case in this file exists because the corresponding case in
// the adapter's tests would pass for the wrong reason if this one did not hold: an
// adapter proved safe against a double that never sets an error code has been proved
// nothing, and one proved safe against a double that returns booleans has been proved
// something about a platform that does not exist.

import { describe, expect, it } from 'vitest';

import { createFakeScorm12Api, FAKE_SCORM_ERRORS, SCORM_12_FUNCTIONS } from './fake-api.js';

describe('fake-scorm12-api', () => {
  describe('the string return type', () => {
    it('has all eight functions and no others missing from the roster', () => {
      // Anti-vacuity for the case below: a loop over a roster proves nothing if the roster
      // has drifted away from the object it is iterating.
      const api = createFakeScorm12Api();

      expect(SCORM_12_FUNCTIONS).toHaveLength(8);
      for (const name of SCORM_12_FUNCTIONS) {
        expect(typeof api[name], `${name} is missing from the double`).toBe('function');
      }
    });

    it('returns a string from every one of them, never a boolean', () => {
      const api = createFakeScorm12Api();
      const argumentsFor = {
        LMSInitialize: [''],
        LMSFinish: [''],
        LMSGetValue: ['cmi.core.lesson_status'],
        LMSSetValue: ['cmi.core.lesson_status', 'completed'],
        LMSCommit: [''],
        LMSGetLastError: [],
        LMSGetErrorString: ['405'],
        LMSGetDiagnostic: ['405'],
      };

      for (const name of SCORM_12_FUNCTIONS) {
        const returned = api[name](...argumentsFor[name]);
        expect(typeof returned, `${name} returned a ${typeof returned}`).toBe('string');
      }
    });

    it('spells success and failure as strings on the setter specifically', () => {
      // The one whose return type breaks integrations. `'false'` is truthy, which is the
      // whole reason this matters.
      const api = createFakeScorm12Api({
        failOn: (element) => (element === 'cmi.core.exit' ? 201 : 0),
      });

      expect(api.LMSSetValue('cmi.core.score.raw', '75')).toBe('true');
      expect(api.LMSSetValue('cmi.core.exit', 'suspend')).toBe('false');
      expect(Boolean('false')).toBe(true);
    });
  });

  describe('injected failure', () => {
    it('sets a non-zero code and reports failure, for the honest LMS', () => {
      const api = createFakeScorm12Api({
        failOn: (element) => (element === 'cmi.core.score.raw' ? 405 : 0),
      });

      expect(api.LMSSetValue('cmi.core.score.raw', '75')).toBe('false');
      expect(api.LMSGetLastError()).toBe('405');
      expect(api.store.has('cmi.core.score.raw')).toBe(false);
    });

    it('sets a non-zero code while returning the SUCCESS string, for the liar', () => {
      // The high-severity case. An adapter that branches on the return value passes here
      // and loses the learner's score in production; an adapter that reads the error code
      // catches it. That difference is the whole reason this shape is expressible.
      const api = createFakeScorm12Api({
        failOn: (element) =>
          element === 'cmi.core.score.raw' ? { code: 101, returns: 'true' } : 0,
      });

      expect(api.LMSSetValue('cmi.core.score.raw', '75')).toBe('true');
      expect(api.LMSGetLastError()).toBe('101');
      // And the write genuinely did not land, so an adapter that believed the return value
      // is wrong about a fact and not merely about a code.
      expect(api.store.has('cmi.core.score.raw')).toBe(false);
    });

    it('leaves untargeted writes alone', () => {
      // The control. Without it, "the failure fired" is also satisfied by a double that
      // fails every write.
      const api = createFakeScorm12Api({
        failOn: (element) => (element === 'cmi.core.score.raw' ? 405 : 0),
      });

      expect(api.LMSSetValue('cmi.core.score.max', '100')).toBe('true');
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
      expect(api.store.get('cmi.core.score.max')).toBe('100');
    });

    it('sees the value as well as the element, so a failure can be conditioned on content', () => {
      const seen = [];
      const api = createFakeScorm12Api({
        failOn: (element, value) => {
          seen.push([element, value]);
          return 0;
        },
      });

      api.LMSSetValue('cmi.suspend_data', '{"v":1}');

      expect(seen).toEqual([['cmi.suspend_data', '{"v":1}']]);
    });
  });

  describe('the error code is per-call', () => {
    it('clears on the next successful call rather than sticking', () => {
      // A sticky code would make every reading after the first failure report a failure
      // that did not happen, and an adapter that reads the code after every call — which
      // is the contract — would then fail loudly and wrongly.
      const api = createFakeScorm12Api({
        failOn: (element) => (element === 'cmi.core.score.raw' ? 405 : 0),
      });

      api.LMSSetValue('cmi.core.score.raw', '75');
      expect(api.LMSGetLastError()).toBe('405');

      api.LMSSetValue('cmi.core.score.max', '100');
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
    });

    it('is cleared by a commit, a read, an initialize and a finish too', () => {
      const failing = () =>
        createFakeScorm12Api({ failOn: (element) => (element === 'cmi.core.exit' ? 405 : 0) });

      for (const clear of [
        (api) => api.LMSCommit(''),
        (api) => api.LMSGetValue('cmi.core.score.raw'),
        (api) => api.LMSInitialize(''),
        (api) => api.LMSFinish(''),
      ]) {
        const api = failing();
        api.LMSSetValue('cmi.core.exit', 'suspend');
        expect(api.LMSGetLastError()).toBe('405');
        clear(api);
        expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
      }
    });
  });

  describe('the suspend-data limit, counted in characters', () => {
    it('stores a value at exactly the limit', () => {
      // The control. Without it, "over the limit was refused" is satisfied by a double
      // that refuses every suspend-data write.
      const api = createFakeScorm12Api({ suspendDataLimitChars: 16 });
      const exactly = 'a'.repeat(16);

      expect(api.LMSSetValue('cmi.suspend_data', exactly)).toBe('true');
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
      expect(api.store.get('cmi.suspend_data')).toBe(exactly);
    });

    it('refuses one character over with the incorrect-data-type code and does not store', () => {
      const api = createFakeScorm12Api({ suspendDataLimitChars: 16 });

      expect(api.LMSSetValue('cmi.suspend_data', 'a'.repeat(17))).toBe('false');
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.incorrectDataType);
      // STATE-016/017's shape, on the platform side: a write that cannot be taken in full
      // is not taken at all. A double that stored a prefix would model the silent
      // truncation the specification exists to forbid.
      expect(api.store.has('cmi.suspend_data')).toBe(false);
    });

    it('does not apply the limit to other elements', () => {
      const api = createFakeScorm12Api({ suspendDataLimitChars: 4 });

      expect(api.LMSSetValue('cmi.core.lesson_location', 'a'.repeat(40))).toBe('true');
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
    });

    it('counts CHARACTERS and not bytes — which is the whole gap the adapter must handle', () => {
      // 3,000 CJK characters: inside a 4,096-CHARACTER limit, and 9,000 bytes, which is
      // well outside a 4,096-BYTE budget. This double accepts it; the adapter's byte floor
      // will refuse it. That divergence is the documented false positive, and this case is
      // the half of it that lives here — the double is the platform that would have said
      // yes. The plan that writes the adapter asserts the other half.
      const api = createFakeScorm12Api({ suspendDataLimitChars: 4096 });
      const cjk = '漢'.repeat(3000);

      expect(cjk.length).toBe(3000);
      expect(Buffer.byteLength(cjk, 'utf8')).toBe(9000);

      expect(api.LMSSetValue('cmi.suspend_data', cjk)).toBe('true');
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
    });

    it('exposes its own limit, so a test can state the divergence rather than restate the number', () => {
      expect(createFakeScorm12Api().suspendDataLimitChars).toBe(4096);
      expect(createFakeScorm12Api({ suspendDataLimitChars: 64000 }).suspendDataLimitChars).toBe(
        64000,
      );
    });
  });

  describe('write-only elements', () => {
    it('accepts the write, keeps it in the store, and reads back empty', () => {
      const api = createFakeScorm12Api();

      expect(api.LMSSetValue('cmi.core.exit', 'suspend')).toBe('true');
      // The store is the test's window into the write.
      expect(api.store.get('cmi.core.exit')).toBe('suspend');
      // The API is the adapter's, and it does not offer the value back.
      expect(api.LMSGetValue('cmi.core.exit')).toBe('');
      // And no error, which is what makes this a trap rather than a message.
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
    });

    it('applies to every interaction element, by prefix', () => {
      const api = createFakeScorm12Api();

      api.LMSSetValue('cmi.interactions.0.id', 'q1');
      api.LMSSetValue('cmi.interactions.0.student_response', 'b');
      api.LMSSetValue('cmi.interactions.11.result', 'correct');

      expect(api.LMSGetValue('cmi.interactions.0.id')).toBe('');
      expect(api.LMSGetValue('cmi.interactions.0.student_response')).toBe('');
      expect(api.LMSGetValue('cmi.interactions.11.result')).toBe('');
      // Pitfall 3, stated as a case: this is the read an adapter must not build an index
      // on, and the empty string it gets is indistinguishable from "no interactions yet".
      expect(api.LMSGetValue('cmi.interactions._count')).toBe('');
    });

    it('does not swallow readable elements — the control on the prefix match', () => {
      const api = createFakeScorm12Api();

      api.LMSSetValue('cmi.core.lesson_status', 'passed');
      api.LMSSetValue('cmi.suspend_data', '{"v":1}');

      expect(api.LMSGetValue('cmi.core.lesson_status')).toBe('passed');
      expect(api.LMSGetValue('cmi.suspend_data')).toBe('{"v":1}');
    });

    it('reads an element that was never written as empty, same as a write-only one', () => {
      // Which is exactly why the write-only case is dangerous: the two are the same string.
      const api = createFakeScorm12Api();

      expect(api.LMSGetValue('cmi.core.lesson_status')).toBe('');
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
    });
  });

  describe('the read-only mastery score', () => {
    it('reads back empty by default, which is what many LMSs return for an unset one', () => {
      const api = createFakeScorm12Api();

      expect(api.LMSGetValue('cmi.student_data.mastery_score')).toBe('');
      // Pitfall 9 in one line: coerce that without an emptiness test and the threshold
      // becomes zero, so every learner passes.
      expect(Number('')).toBe(0);
    });

    it('reads back the configured value when the LMS has one', () => {
      const api = createFakeScorm12Api({ masteryScore: '0.8' });

      expect(api.LMSGetValue('cmi.student_data.mastery_score')).toBe('0.8');
    });

    it('refuses a write with the read-only code and leaves the value alone', () => {
      const api = createFakeScorm12Api({ masteryScore: '0.8' });

      expect(api.LMSSetValue('cmi.student_data.mastery_score', '0.1')).toBe('false');
      expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.readOnly);
      expect(api.LMSGetValue('cmi.student_data.mastery_score')).toBe('0.8');
    });
  });

  describe('the commit counter', () => {
    it('starts at zero and increments only on commit', () => {
      const api = createFakeScorm12Api();

      expect(api.commits()).toBe(0);

      api.LMSInitialize('');
      api.LMSSetValue('cmi.core.score.raw', '75');
      api.LMSGetValue('cmi.core.score.raw');
      expect(api.commits()).toBe(0);

      api.LMSCommit('');
      expect(api.commits()).toBe(1);

      api.LMSCommit('');
      api.LMSFinish('');
      expect(api.commits()).toBe(2);
    });
  });

  describe('the call log', () => {
    it('replays every call in order, with its arguments', () => {
      const api = createFakeScorm12Api();

      api.LMSInitialize('');
      api.LMSSetValue('cmi.core.score.raw', '75');
      api.LMSSetValue('cmi.core.score.max', '100');
      api.LMSCommit('');
      api.LMSGetValue('cmi.core.lesson_status');
      api.LMSFinish('');

      // Order, not membership. "The score was written and a commit happened" is satisfied
      // by an adapter that commits first, which is the ordering that loses the score.
      expect(api.calls).toEqual([
        ['init'],
        ['set', 'cmi.core.score.raw', '75'],
        ['set', 'cmi.core.score.max', '100'],
        ['commit'],
        ['get', 'cmi.core.lesson_status'],
        ['finish'],
      ]);
    });

    it('records a refused write too, so a test can see the attempt and not only the outcome', () => {
      const api = createFakeScorm12Api({ suspendDataLimitChars: 4 });

      api.LMSSetValue('cmi.suspend_data', 'far too long');

      expect(api.calls).toEqual([['set', 'cmi.suspend_data', 'far too long']]);
      expect(api.store.has('cmi.suspend_data')).toBe(false);
    });

    it('gives each instance its own log, store and counter', () => {
      const first = createFakeScorm12Api();
      const second = createFakeScorm12Api();

      first.LMSCommit('');
      first.LMSSetValue('cmi.core.score.raw', '75');

      expect(second.calls).toEqual([]);
      expect(second.commits()).toBe(0);
      expect(second.store.has('cmi.core.score.raw')).toBe(false);
    });
  });
});
