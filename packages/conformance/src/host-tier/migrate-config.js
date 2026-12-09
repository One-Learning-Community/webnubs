// What the config coming back may and may not contain: the work earlier steps did, and
// nothing the runner wrote for its own benefit.
//
// MIGRATE-032 forbids the applied chain being written into the content envelope, and the
// `migrate` command returns no envelope — so at first reading it looks unreachable. It is not.
// The config this command returns IS the value that becomes the widget entry's `config` in the
// envelope, so a runner that stamps its own bookkeeping into that config has written the chain
// into content and the extra key is directly observable. The identifier therefore keeps a real
// `fail` branch. THE LIMIT: a host that keeps the returned config clean and writes the chain
// into some OTHER part of the envelope at publish time is not caught here. That host is graded
// by the `authoring` command's publish path, where an envelope exists to inspect.

import { pass } from '../assertions/support.js';
import { failing, failingBecause, quote } from './migrate-verdicts.js';
import { caseNamed, sameConfig } from './migrate-scope.js';

/**
 * Graders for the identifiers that read the returned config rather than the warnings.
 *
 * @param {ReturnType<import('./migrate-scope.js').createScope>} scope
 */
export const configGraders = (scope) => {
  const { answeredCases, configOf } = scope;

  return {
    'MIGRATE-024': () => {
      // A UNIVERSAL OVER EVERY RUN THAT STOPPED ON A RAISE. The obligation binds any chain a
      // transform interrupted; four corpus cases do that and the corpus publishes an expected
      // config for each, so the obligation is observable in all four. Reading one of them lets
      // a subject returning a config no step produced pass under a bare universal sentence.
      const stopped = answeredCases().filter((entry) =>
        (entry.expect.warnings ?? []).some((member) => member.kind === 'failed'),
      );
      const discarded = stopped.filter(
        (entry) => !sameConfig(configOf(entry.name), entry.expect.config),
      );
      if (discarded.length > 0) {
        const first = discarded[0];
        return failing(
          'MIGRATE-024',
          `${discarded.length} case(s) whose chain stopped on a raise did not return the ` +
            `last config a step produced successfully. First: case "${first.name}" expected ` +
            `${quote(first.expect.config)}; received ${quote(configOf(first.name))}. The ` +
            `author loses the work the earlier steps did, or is handed a config from the ` +
            `middle of a transform that never completed.`,
        );
      }
      const want = caseNamed('stop-at-failure').expect.config;
      const got = configOf('stop-at-failure');
      if (!sameConfig(got, want)) {
        return failing(
          'MIGRATE-024',
          'case "stop-at-failure" applies one record successfully and then meets one that ' +
            `raises, so the config that comes back is the one the first step produced: ` +
            `${quote(want)}. Received: ${quote(got)}`,
        );
      }
      return pass(
        'MIGRATE-024',
        `When a step raised, the runner returned the last config a step produced ` +
          `successfully, so the work the earlier step did was not discarded — across all ` +
          `${stopped.length} case(s) whose chain stopped on a raise, not only the one that ` +
          `applies a record first.`,
      );
    },

    'MIGRATE-032': () => {
      // THE OBLIGATION IS ON EVERY CONFIG THE RUNNER RETURNS, NOT ON ONE. "The applied chain
      // MUST NOT be written into the content envelope" is a universal over what comes back, so
      // inspecting `chain-not-written-back` alone reads one config of fourteen.
      //
      // A key the case's own expectation does not contain is, by construction, a key no
      // transform produced — the expectation IS the transforms' output — so it is the runner's
      // own bookkeeping filed inside somebody's content.
      const stamped = answeredCases()
        .map((entry) => {
          const returned = configOf(entry.name);
          const expected = Object.keys(entry.expect.config ?? {});
          const received =
            returned !== null && typeof returned === 'object' && !Array.isArray(returned)
              ? Object.keys(returned)
              : [];
          // A NULL-VALUED KEY IS NOT BOOKKEEPING. The inference above holds only for a
          // serialiser that drops `undefined` the way `JSON.stringify` does; an encoder writing
          // the corpus's trailing `prompt: undefined` as `"prompt": null` produces one extra
          // key and zero bookkeeping. `sameConfig` carries the same exemption.
          return {
            name: entry.name,
            // ONLY KEYS THE RUNNER ADDED. A key the request already carried is the author's own:
            // a runner that never migrated returns it, and that is MIGRATE-015's wrong document,
            // not something written into the content (final review, I2).
            extra: received.filter(
              (key) =>
                !expected.includes(key) &&
                !Object.hasOwn(entry.request.config ?? {}, key) &&
                returned[key] !== null,
            ),
          };
        })
        .filter((entry) => entry.extra.length > 0);
      if (stamped.length > 0) {
        const first = stamped[0];
        // THE OBSERVATION, NOT A MECHANISM. A key the expectation lacks is one no record IN
        // THE WINDOW produced; a runner that also ran a record outside it returns that record's
        // keys, and "wrote its own bookkeeping" was untrue of all five such broken hosts. Both
        // causes carry the same consequence, so the sentence states what was seen.
        return failingBecause(
          'MIGRATE-032',
          'The runner returned a config carrying keys that the records its window selects do ' +
            'not produce, and that config is what gets written into the envelope. Whether they ' +
            "are the runner's own bookkeeping or the output of a record that should not have " +
            'run, they travel with the document to every host that opens it afterwards.',
          `${stamped.length} case(s) came back with keys no transform in their window produced. ` +
            `First: case "${first.name}" carries ${first.extra.length} such key(s): ` +
            `${first.extra.join(', ')}. Full config: ${quote(configOf(first.name))}. That ` +
            `config is the value that becomes the envelope's config, so a key the transforms ` +
            `did not write travels with the document.`,
        );
      }
      const want = caseNamed('chain-not-written-back').expect.config;
      const got = configOf('chain-not-written-back');
      if (!sameConfig(got, want)) {
        return failingBecause(
          'MIGRATE-032',
          "The runner's config for the two-step chain is not the one its transforms produce, " +
            'and that config is what gets written into the envelope.',
          `case "chain-not-written-back": expected ${quote(want)}; received ${quote(got)}`,
        );
      }
      return pass(
        'MIGRATE-032',
        `A two-step chain ran and the config that came back carries exactly what the ` +
          `transforms produced. No config from any case that answered carries a key its ` +
          `transforms did not produce — no applied-chain array, no migratedFrom stamp, ` +
          `nothing of the runner’s own bookkeeping — across ${answeredCases().length} case(s).`,
      );
    },
  };
};
