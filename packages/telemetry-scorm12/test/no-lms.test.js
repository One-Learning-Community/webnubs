// The third absence state: the viewer booted and there is no platform.
//
// There are three distinct absences and conflating any two produces either a false alarm on
// a bare page or silence on a broken one. This is the third and it is the one nobody thinks
// about, because it looks like a failure and is not: the standalone preview runs this way,
// the studio preview runs this way, and the harness application runs this way. It is a
// NORMAL MODE.
//
// What that means concretely, and what this file asserts:
//
//  - state still works, against an in-memory store;
//  - telemetry still works, into a recording sink;
//  - exactly ONE operator diagnostic is emitted, and it names the search that was performed
//    rather than merely saying something failed; and
//  - NOTHING is rendered to the learner. The widget must not branch on this, the learner
//    cannot act on it, and the person who can — whoever assembled the page — reads consoles.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { makeWindowChain } from './support/fake-window-chain.js';
import { createScorm12Adapter } from '../src/index.js';

/**
 * The verbs the published contract defines, in the order it defines them.
 *
 * READ RATHER THAN LISTED. The vocabulary is closed and lives in one place — the `oneOf` of
 * `telemetry-event.schema.json`, each branch pinned by a `const` verb. A test that wrote the
 * list out again would be a second copy of the contract that can go stale independently of
 * it, which is exactly how the fifth verb came to be missing from this adapter's sink with
 * every test still green.
 *
 * @returns {string[]}
 */
function publishedVerbs() {
  const path = fileURLToPath(
    new URL('../../protocol-types/schemas/telemetry-event.schema.json', import.meta.url),
  );
  const schema = JSON.parse(readFileSync(path, 'utf8'));
  // Each `oneOf` branch is a local `$ref` into `$defs`, so the reference is followed rather
  // than the branch read directly. One level is all the contract uses and all this resolves:
  // a deeper indirection should fail this loudly rather than be silently skipped.
  return (schema.oneOf ?? [])
    .map((branch) => {
      const ref = branch?.$ref;
      const name = typeof ref === 'string' ? ref.replace('#/$defs/', '') : null;
      const resolved = name === null ? branch : (schema.$defs?.[name] ?? null);
      return resolved?.properties?.verb?.const;
    })
    .filter((verb) => typeof verb === 'string');
}

const CONTENT_INSTANCE = 'instance-1';
const SCOPE = { widgetId: 'mcq-1' };
const OTHER_SCOPE = { widgetId: 'mcq-2' };

function recordingLogger() {
  /** @type {string[]} */
  const errors = [];
  return { errors, error: (m) => errors.push(m), warn: () => {}, info: () => {} };
}

/**
 * An adapter over a chain that carries no API at any level.
 *
 * A real chain rather than an injected `() => null`, so the search that the diagnostic
 * describes is a search that actually ran.
 */
function build({ depth = 3, opener = null, logger = recordingLogger() } = {}) {
  const startWindow = makeWindowChain({ depth, apiAt: null, opener });
  const adapter = createScorm12Adapter({
    startWindow,
    contentInstanceId: CONTENT_INSTANCE,
    passThreshold: 0.6,
    logger,
  });
  return { adapter, logger, startWindow };
}

describe('no platform API was found', () => {
  it('reports itself as disconnected rather than throwing', () => {
    const { adapter } = build();
    expect(adapter.connected).toBe(false);
  });

  it('is a chain that genuinely has no API, at any level', () => {
    // Anti-vacuity on everything below: a fixture that placed the API somewhere unreachable
    // for the wrong reason would produce the same `connected: false`.
    const withApi = createScorm12Adapter({
      startWindow: makeWindowChain({ depth: 3, apiAt: 2 }),
      contentInstanceId: CONTENT_INSTANCE,
      passThreshold: 0.6,
      logger: recordingLogger(),
    });
    expect(withApi.connected).toBe(true);
    expect(withApi.sink).toBeNull();
  });
});

describe('state still works, in memory', () => {
  it('round-trips a value through the in-memory store', () => {
    const { adapter } = build();

    expect(adapter.readState(SCOPE)).toEqual({ ok: true, found: false });
    expect(adapter.writeState(SCOPE, { chosen: ['a'] })).toEqual({ ok: true });
    expect(adapter.readState(SCOPE)).toEqual({ ok: true, found: true, value: { chosen: ['a'] } });
  });

  it('keeps two widgets apart, so the state key is doing its job', () => {
    const { adapter } = build();

    adapter.writeState(SCOPE, { chosen: ['a'] });
    adapter.writeState(OTHER_SCOPE, { chosen: ['b'] });

    expect(adapter.readState(SCOPE).value).toEqual({ chosen: ['a'] });
    expect(adapter.readState(OTHER_SCOPE).value).toEqual({ chosen: ['b'] });
  });

  it('still enforces the budget, because the absence of a platform is not a licence', () => {
    // The in-memory store has no size limit of its own, which is exactly why this has to be
    // asserted: an adapter that skipped the measurement when disconnected would let content
    // be authored against a budget it will meet for the first time in production.
    const { adapter } = build();
    expect(adapter.writeState(SCOPE, '課'.repeat(3000))).toEqual({ ok: false, code: 'budget' });
    expect(adapter.readState(SCOPE)).toEqual({ ok: true, found: false });
  });

  it('does not lose state that is still there when a later write is refused', () => {
    const { adapter } = build();
    adapter.writeState(SCOPE, { chosen: ['a'] });

    expect(adapter.writeState(SCOPE, '課'.repeat(3000))).toEqual({ ok: false, code: 'budget' });
    expect(adapter.readState(SCOPE).value).toEqual({ chosen: ['a'] });
  });
});

describe('telemetry still works, into the sink', () => {
  /**
   * One well-formed event per verb, keyed by verb.
   *
   * @type {Record<string, {verb: string, payload: Record<string, unknown>}>}
   */
  const EVENT_FOR_VERB = {
    'attempt.started': { verb: 'attempt.started', payload: {} },
    'item.responded': {
      verb: 'item.responded',
      payload: { itemId: 'q1', itemKind: 'choice', response: ['a'] },
    },
    'result.scored': { verb: 'result.scored', payload: { score: 0.5, complete: true } },
    'result.unscored': { verb: 'result.unscored', payload: {} },
    'progress.changed': { verb: 'progress.changed', payload: { progress: 0.5 } },
  };

  it('records every verb the published vocabulary defines, and the list is read rather than typed', () => {
    // ── READ FROM THE SCHEMA, NOT LISTED HERE, AND THAT IS THE WHOLE POINT OF THIS CASE ──
    //
    // This test used to be called "records all four verbs" and named four verbs. The
    // vocabulary went to five in this same phase, `result.unscored` fell through to the
    // adapter's `default` clause, and the sink held four of the five — silently, in the mode
    // the standalone page and the studio preview both run in. Nothing failed, because the
    // test's idea of the vocabulary and the adapter's idea of it were the same stale idea,
    // written down twice.
    //
    // So the list is taken from `packages/protocol-types/schemas/telemetry-event.schema.json`,
    // which is the published contract. A sixth verb added there and not taught to the adapter
    // fails this case at the missing fixture, which is a loud and locatable failure rather
    // than a quiet gap in a report.
    //
    // ── WHY THE SINK RATHER THAN THE DATA MODEL ──
    //
    // Whether a verb is PROJECTED onto SCORM's fields is a per-verb decision this adapter is
    // permitted to make (`TELEMETRY-039`), and it declines for two of them. Whether a verb is
    // RECORDED is not a decision at all in this mode: there is no data model here, the sink
    // IS the store, and a store that holds some of what happened is worse than one that holds
    // none, because a reader cannot tell which.
    const { adapter } = build();
    const verbs = publishedVerbs();

    expect(verbs.length, 'no verbs were read out of the schema, so this case is vacuous').toBe(5);
    for (const verb of verbs) {
      expect(EVENT_FOR_VERB[verb], `no fixture event for the published verb ${verb}`).toBeDefined();
      adapter.recordEvent(EVENT_FOR_VERB[verb]);
    }

    expect(adapter.sink.events.map((event) => event.verb)).toEqual(verbs);
  });

  it('keeps result.unscored, which the projection declines but the sink has no reason to', () => {
    // NAMED SEPARATELY BECAUSE IT IS THE ONE THAT WAS LOST, and a case that only ever ran as
    // part of a five-element comparison would report this as "the array differs".
    const { adapter } = build();

    adapter.recordEvent(EVENT_FOR_VERB['attempt.started']);
    adapter.recordEvent(EVENT_FOR_VERB['result.unscored']);

    expect(adapter.sink.events.map((event) => event.verb)).toEqual([
      'attempt.started',
      'result.unscored',
    ]);
    // The whole event, not a projection of it: this is the only record of the fact that the
    // learner finished and a verdict is owed.
    expect(adapter.sink.events[1]).toEqual(EVENT_FOR_VERB['result.unscored']);
  });

  it('says nothing to the operator about a verb it recorded', () => {
    // THE DIAGNOSTIC BELONGS TO THE PROJECTION, NOT TO THE VERB. In this mode nothing is
    // projected and nothing is declined, so a line telling an operator that `result.unscored`
    // was not recorded would be false — and it is exactly the line the fall-through used to
    // print. The only error this mode emits is the one about the absent platform.
    const { adapter, logger } = build();

    adapter.recordEvent(EVENT_FOR_VERB['result.unscored']);

    expect(logger.errors.filter((line) => line.includes('result.unscored'))).toEqual([]);
  });

  it('records two identical events as two (TELEMETRY-024, TELEMETRY-025)', () => {
    const { adapter } = build();
    const event = {
      verb: 'item.responded',
      payload: { itemId: 'q1', itemKind: 'choice', response: ['a'] },
    };

    adapter.recordEvent(event);
    adapter.recordEvent(event);

    expect(adapter.sink.events).toHaveLength(2);
  });

  it('records the whole event object rather than a projection of it', () => {
    // A sink holding verb strings answers "something happened" and nothing else, which is
    // not what a recording sink is for.
    const { adapter } = build();
    const event = { verb: 'result.scored', payload: { score: 0.5, complete: true } };

    adapter.recordEvent(event);

    expect(adapter.sink.events[0]).toEqual(event);
  });
});

describe('exactly one operator diagnostic, and it names the search', () => {
  it('emits one line, not one per call', () => {
    const { adapter, logger } = build();

    adapter.readState(SCOPE);
    adapter.writeState(SCOPE, { chosen: ['a'] });
    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({ verb: 'result.scored', payload: { score: 1, complete: true } });
    adapter.finish();

    expect(logger.errors).toHaveLength(1);
  });

  it('names the ancestor depth reached and the cap it was reached against', () => {
    const { logger } = build({ depth: 3 });

    expect(logger.errors[0]).toMatch(/3 ancestor level\(s\) reachable of a maximum 7/);
  });

  it('names the depth the chain actually had, not a constant', () => {
    // Anti-vacuity: a diagnostic that printed a fixed number would satisfy the case above.
    const shallow = build({ depth: 1 });
    expect(shallow.logger.errors[0]).toMatch(/1 ancestor level\(s\)/);

    const deep = build({ depth: 5 });
    expect(deep.logger.errors[0]).toMatch(/5 ancestor level\(s\)/);
  });

  it('says whether there was an opener to search', () => {
    const without = build({ opener: null });
    expect(without.logger.errors[0]).toContain('opener absent, not searched');

    const with_ = build({ opener: makeWindowChain({ depth: 1, apiAt: null }) });
    expect(with_.logger.errors[0]).toContain('opener present and searched');
  });

  it('says what the consequence is, not merely that something was not found', () => {
    // The line has to be actionable by whoever assembled the page. "No API found" alone
    // does not say that the learner's work is not being persisted.
    const { logger } = build();
    expect(logger.errors[0]).toMatch(/in memory for this session only/);
  });
});

describe('nothing is rendered to the learner', () => {
  it('exposes exactly the surface the viewer drives, and nothing learner-facing', () => {
    const { adapter } = build();

    expect(Object.keys(adapter).sort()).toEqual(
      [
        'capacityBytes',
        'capacityProvenance',
        'connected',
        'finish',
        // What this adapter's own framing costs for a given set of entries, which the viewer
        // adds to the whole-attempt total it allocates against (STATE-012). It joins the two
        // capacity members above as a third thing the viewer takes off the adapter and
        // carries without interpreting — and like them it is operator-facing arithmetic that
        // reaches no learner and no widget.
        'hostBookkeepingBytes',
        'passThreshold',
        'readState',
        'recordEvent',
        'sink',
        'writeState',
        // The viewer's own record of what it observed, kept beside the widgets' state so a
        // container's score and gates survive a reload. Host bookkeeping, not learner-facing.
        'readHostRecord',
        'writeHostRecord',
      ].sort(),
    );
  });

  it('has no member whose name offers a learner-facing message', () => {
    // The surface assertion above pins the current shape; this one states the rule the shape
    // is an instance of, so a future member is judged against the rule rather than against
    // whichever list somebody remembered to update.
    const { adapter } = build();
    for (const key of Object.keys(adapter)) {
      expect(key).not.toMatch(/notice|banner|message|render|display|learner|toast|alert/i);
    }
  });

  it('returns nothing from the recording call, so there is nothing to show', () => {
    const { adapter } = build();
    expect(adapter.recordEvent({ verb: 'attempt.started', payload: {} })).toBeUndefined();
  });

  it('reports the same state result shape as a connected adapter does', () => {
    // The widget must not be able to tell. Same shapes, same codes, whichever mode.
    const { adapter } = build();
    expect(adapter.writeState(SCOPE, { chosen: ['a'] })).toEqual({ ok: true });
    expect(adapter.readState(SCOPE)).toEqual({ ok: true, found: true, value: { chosen: ['a'] } });
    expect(adapter.readState(OTHER_SCOPE)).toEqual({ ok: true, found: false });
  });
});
