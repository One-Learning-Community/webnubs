// The refusal path: three audiences, three different facts, and none of them the wrong one.
//
// The design sets out what each of the three receives when a learner state
// write cannot be committed. Getting any one of them the wrong way round is a real
// failure, and two of the three fail SILENTLY — a learner shown a byte count simply
// cannot act on it, and a widget handed the ledger has been given everything it needs to
// compute the share STATE-013 forbids it from assuming. Neither produces an error.
//
//   the widget    the typed `budget` code and nothing else
//   the operator  the whole ledger, largest consumer first, with the numbers and the
//                 capacity's provenance
//   the learner   one sentence naming the widget by its authored title, with no numbers
//
// The fourth assertion in this file is about what did NOT happen: nothing reached the
// adapter, and nothing entered the ledger. STATE-017 makes a write that cannot be
// committed in full not committed at all, and the ledger is the operator report's only
// source — an entry with nothing behind it makes that report fiction at the one moment
// somebody is reading it.
//
// A NOTE ON THE SELECTOR. The `over-budget` roster entry belongs to the browser project
// and to `packages/viewer/test/browser/over-budget-notice.test.js`, which holds the cases for
// the rendered notice. This file is the NODE tier and deliberately does
// not claim that entry: what is asserted here is which facts are produced and to whom,
// which is a property of a function, and the browser tier's subject is what the banner
// looks like and where focus lands. Two files, two tiers, one selector — and the selector
// belongs to the tier that owns the surface.

import { describe, expect, it, vi } from 'vitest';

import { createAllocator } from '../src/allocator.js';
import { createContextTable } from '../src/context.js';
import { createHostServices } from '../src/host.js';

/** A payload of a chosen encoded size, built from two-byte characters. */
const payloadOfBytes = (bytes) => 'é'.repeat(Math.floor(bytes / 2)) + (bytes % 2 ? 'a' : '');

/**
 * A whole page: a context table, an allocator, a recording announcer, a recording adapter,
 * and the host services bound over them.
 *
 * The adapter double records every call and answers `{ok: true}`, so "nothing was written"
 * is observed on a log rather than inferred from an absence of effects. An adapter that
 * did nothing at all would make the assertion pass for a host that never called it and for
 * a host that called it correctly, which is no assertion.
 */
function createPage({ capacityBytes = 256, capacityProvenance = 'default-provisional' } = {}) {
  const contextTable = createContextTable();
  const allocator = createAllocator({ capacityBytes, capacityProvenance });

  const announcements = [];
  const announcer = { announce: (origin, text) => announcements.push({ origin, text }) };

  const written = [];
  const recorded = [];
  const adapter = {
    writeState(scope, value) {
      written.push({ scope, value });
      return { ok: true };
    },
    readState() {
      return { ok: true, found: false };
    },
    recordEvent(event) {
      recorded.push(event);
    },
  };

  const attributed = [];
  const notices = [];
  const logger = { error: vi.fn() };

  const services = createHostServices({
    contextTable,
    allocator,
    announcer,
    adapter,
    sink: (event, context) => attributed.push({ event, context }),
    onOverBudget: (context) => notices.push(context),
    logger,
  });

  /** Mount a widget: register its context, then bind its services. */
  const mount = (widgetId, { title = null, position = 0 } = {}) => {
    const element = {};
    contextTable.register(element, {
      contentInstanceId: 'course-7-page-3',
      widgetId,
      title,
      // Stated rather than omitted: `context.js` refuses an absent `parent`, because the
      // field the aggregate is keyed by must be a value somebody wrote down. Every widget
      // in this file is top-level, and `null` is what that is (D-18).
      parent: null,
      position,
    });
    return { element, grant: services.bindFor(element) };
  };

  return {
    allocator,
    services,
    mount,
    announcements,
    written,
    recorded,
    attributed,
    notices,
    logger,
  };
}

/**
 * A page whose STORE decides the answer, for the refusal the viewer's own ledger cannot see.
 *
 * `createPage` above answers `{ok: true}` unconditionally and measures against a small
 * capacity, so every refusal it can produce is an ALLOCATOR refusal. The second refusal
 * path is the opposite shape: the capacity is large, the allocator admits, and the adapter
 * refuses anyway — because the adapter measures its own framing and its own per-entry key
 * overhead, which this host's ledger does not model and, per `allocator.js`'s header,
 * must not learn to. Parameterising the adapter's answer is what lets a case drive that
 * path without the viewer knowing anything about an encoding.
 *
 * The two spies are the whole subject. `createPage`'s equivalent case carried neither, so
 * it asserted the ledger and the returned value and could not observe that the learner was
 * told nothing at all.
 *
 * @param {{answer?: (call: {scope: object, value: unknown}) => object, capacityBytes?: number,
 *   capacityProvenance?: string}} [options]
 */
function createStorePage({
  answer = () => ({ ok: false, code: 'budget' }),
  capacityBytes = 4_096,
  capacityProvenance = 'operator-declared',
} = {}) {
  const contextTable = createContextTable();
  const allocator = createAllocator({ capacityBytes, capacityProvenance });

  const written = [];
  const adapter = {
    writeState(scope, value) {
      written.push({ scope, value });
      return answer({ scope, value });
    },
    readState: () => ({ ok: true, found: false }),
    recordEvent: () => {},
  };

  const logger = { error: vi.fn() };
  const onOverBudget = vi.fn();

  const services = createHostServices({
    contextTable,
    allocator,
    announcer: { announce: () => {} },
    adapter,
    sink: () => {},
    onOverBudget,
    logger,
  });

  const mount = (widgetId, { title = null, position = 0 } = {}) => {
    const element = {};
    contextTable.register(element, {
      contentInstanceId: 'course-7-page-3',
      widgetId,
      title,
      // Stated rather than omitted: `context.js` refuses an absent `parent`, because the
      // field the aggregate is keyed by must be a value somebody wrote down. Every widget
      // in this file is top-level, and `null` is what that is (D-18).
      parent: null,
      position,
    });
    return { element, grant: services.bindFor(element) };
  };

  return { allocator, services, mount, written, logger, onOverBudget };
}

describe('over-budget', () => {
  describe('what the widget is told', () => {
    it('resolves with the typed budget code (STATE-014, CHANNEL-016)', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      const result = await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));

      expect(result).toEqual({ ok: false, code: 'budget' });
    });

    it('is told nothing about any other widget’s consumption (STATE-013)', async () => {
      const page = createPage();
      const big = page.mount('q1', { title: 'The big one' });
      const small = page.mount('q2', { title: 'The small one', position: 1 });

      // q1 fills most of the attempt, legitimately.
      expect((await big.grant.writeState({ widgetId: 'q1' }, payloadOfBytes(200))).ok).toBe(true);

      const refusal = await small.grant.writeState({ widgetId: 'q2' }, payloadOfBytes(200));

      // The refusal is the code and the code alone. A widget forbidden to assume a share
      // must not be handed the arithmetic to derive one — and the serialised refusal is
      // checked as a whole rather than field by field, so a field added later is a failing
      // test rather than a quiet leak.
      expect(refusal).toEqual({ ok: false, code: 'budget' });
      expect(Object.keys(refusal)).toEqual(['ok', 'code']);
      const asText = JSON.stringify(refusal);
      expect(asText).not.toContain('q1');
      expect(asText).not.toContain('The big one');
      expect(asText).not.toMatch(/\d{2,}/);
    });

    it('distinguishes a full store from a capability error', async () => {
      // `refused` means the widget named a service it never declared — permanent, and
      // correctly answered by never calling again. `budget` means the write was permitted,
      // well-formed and too large, which a widget may answer by writing less. One code for
      // both facts destroys the only decision STATE-014 leaves with the widget.
      const page = createPage();
      const { grant } = page.mount('q1');
      const result = await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));
      expect(result.code).not.toBe('refused');
      expect(result.code).toBe('budget');
    });
  });

  describe('what reaches the store', () => {
    it('writes nothing at all — not a prefix, not a partial payload (STATE-016, STATE-017)', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));

      expect(page.written).toEqual([]);
    });

    it('does write when the payload fits, so the case above is about the refusal', async () => {
      // The anti-vacuity. "Nothing reached the adapter" is also what a host that never
      // calls the adapter produces, and that host would pass every case above.
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      const fits = payloadOfBytes(100);
      expect((await grant.writeState({ widgetId: 'q1' }, fits)).ok).toBe(true);
      expect(page.written).toHaveLength(1);
      expect(page.written[0].value).toBe(fits);
    });

    it('keys the store by the bound scope, never by the one the widget passed', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      // A widget asking for another widget's slot. Honouring it would let one widget
      // overwrite another's work; refusing it would break a widget carrying a stale
      // identifier through no fault of a learner's. The call proceeds against the binding
      // and the operator is told.
      await grant.writeState({ contentInstanceId: 'somewhere-else', widgetId: 'q2' }, 'x');

      expect(page.written[0].scope).toEqual({
        contentInstanceId: 'course-7-page-3',
        widgetId: 'q1',
      });
      expect(page.logger.error).toHaveBeenCalledTimes(1);
      expect(page.logger.error.mock.calls[0][0]).toContain('q2');
    });
  });

  describe('what the ledger records', () => {
    it('is unchanged by a refused write', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));

      expect(page.allocator.ledger()).toEqual([]);
      expect(page.allocator.committedBytes()).toBe(0);
    });

    it('is unchanged when the adapter refuses a write the viewer had admitted', async () => {
      // The two admissions are different questions and both have to hold. The viewer
      // allocates across the widgets on the page (STATE-012); the adapter answers for the
      // store it actually writes to. An admission here is not a commitment there, and
      // ledgering on admission rather than on acceptance is exactly the drift that makes
      // the operator report untrue.
      //
      // THE LEDGER ASSERTION WAS ONCE THE WHOLE OF THIS CASE AND THAT WAS THE HOLE. A host
      // that told the learner nothing at all on this path satisfied both of the original
      // expectations, so this case occupied the scenario's name while passing OVER the
      // defect it was named for (the over-budget defect found in review). The raise is
      // asserted here for that reason.
      const page = createStorePage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      const result = await grant.writeState({ widgetId: 'q1' }, 'small');

      expect(result).toEqual({ ok: false, code: 'budget' });
      expect(page.allocator.ledger()).toEqual([]);

      // The learner-facing condition is raised on the same terms as an allocator refusal,
      // and it is raised for THIS widget — the argument is the bound context, which is the
      // only thing that can name the widget by its authored title.
      expect(page.onOverBudget).toHaveBeenCalledTimes(1);
      expect(page.onOverBudget.mock.calls[0][0].widgetId).toBe('q1');
      expect(page.services.affected()).toEqual(['q1']);
    });

    it('records the committed size and the authored title on a write that lands', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(100));

      expect(page.allocator.ledger()).toEqual([
        // 102 rather than 100: the payload is serialised before it is measured, and the
        // two quotation marks are two of the bytes the store will hold. Measuring before
        // serialisation measures a different thing, which is what STATE-008 forbids.
        { widgetId: 'q1', title: 'Photosynthesis check', bytes: 102 },
      ]);
    });
  });

  describe('what the operator is told (STATE-018)', () => {
    it('emits one report for one refused write, with the numbers and the provenance', async () => {
      const page = createPage({ capacityProvenance: 'default-provisional' });
      const filler = page.mount('q1', { title: 'The big one' });
      await filler.grant.writeState({ widgetId: 'q1' }, payloadOfBytes(200));
      page.logger.error.mockClear();

      const { grant } = page.mount('q2', { title: 'The small one', position: 1 });
      await grant.writeState({ widgetId: 'q2' }, payloadOfBytes(200));

      expect(page.logger.error).toHaveBeenCalledTimes(1);
      const [, report] = page.logger.error.mock.calls[0];

      // The first row is the actual cause — the widget consuming the space — and not the
      // widget that happened to write last. That is Resolution 2's whole point.
      expect(report.ledger[0].widgetId).toBe('q1');
      expect(report.ledger[0].title).toBe('The big one');
      expect(report.rejectedWrite.widgetId).toBe('q2');
      expect(report.rejectedWrite.shortfallBytes).toBeGreaterThan(0);
      expect(report.capacityBytes).toBe(256);
      // Without the provenance an administrator cannot tell a conservative default from a
      // verified limit, and those two call for opposite responses.
      expect(report.capacityProvenance).toBe('default-provisional');
    });

    it('reports every refused write, not only the first', async () => {
      // The operator half is deliberately NOT rate-limited the way the learner half is. A
      // console is where somebody goes to find out what is happening, and a diagnostic
      // that stopped after the first occurrence would hide how often it is happening.
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));
      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));

      expect(page.logger.error).toHaveBeenCalledTimes(2);
    });
  });

  describe('what the learner is shown (UI-SPEC C-2, Surface 1)', () => {
    it('raises the notice once per condition, not once per rejected write', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));
      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));
      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(500));

      // Three refusals, one request. Re-raising would take focus and re-announce a fact
      // already on the page, for a learner who has already been told.
      expect(page.notices).toHaveLength(1);
      expect(page.notices[0].title).toBe('Photosynthesis check');
    });

    it('raises again for a SECOND widget, because the banner’s list changed (V-1)', async () => {
      const page = createPage();
      const first = page.mount('q1', { title: 'Photosynthesis check' });
      const second = page.mount('q2', { title: 'Cell division', position: 1 });

      await first.grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));
      await second.grant.writeState({ widgetId: 'q2' }, payloadOfBytes(400));

      expect(page.notices.map((context) => context.title)).toEqual([
        'Photosynthesis check',
        'Cell division',
      ]);
      expect(page.services.affected()).toEqual(['q1', 'q2']);
    });

    it('carries no byte count and no budget anywhere in what it is handed', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));

      // A learner cannot act on "4,312 of 4,096 bytes". The numbers go to the console,
      // where the person who can act on them is.
      const handed = JSON.stringify(page.notices[0]);
      expect(handed).not.toMatch(/\d{3,}/);
      expect(page.notices[0]).not.toHaveProperty('bytes');
      expect(page.notices[0]).not.toHaveProperty('capacityBytes');
    });

    it('names the widget by its authored title, and by null when there is none', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: null });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));

      // `null` and not a tag name: MODULE-019 makes the resolved name non-contractual, and
      // it names nothing a learner would recognise in any case. UI-SPEC E6's `error` row
      // is what turns this null into a generic phrase, in an earlier change.
      expect(page.notices[0].title).toBeNull();
    });

    it('takes the widget off the list once it is storing again', async () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));
      expect(page.services.affected()).toEqual(['q1']);

      // Showing a learner a warning about work that has since been saved is its own
      // failure — the notice's presence is the whole of its signal (UI-SPEC E6 `empty`).
      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(40));
      expect(page.services.affected()).toEqual([]);
    });

    it('announces nothing itself, because the notice owns that (M-4, Surface 1)', async () => {
      // The over-budget announcement happens once, when the banner appears, and the banner
      // is the earlier change's. A second announcement raised from here would be the same fact said
      // twice and would contend with the focus move the banner takes.
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));

      expect(page.announcements).toEqual([]);
    });
  });

  describe('when the STORE refuses a write this host admitted', () => {
    // ONE CONDITION, TWO PARTICIPANTS WHO CAN DETECT IT, AND THE SAME THREE FACTS EITHER
    // WAY. The viewer allocates across the widgets on the page; the adapter answers for
    // the store, and it measures its own framing and a per-entry key the viewer's ledger
    // deliberately does not model. The adapter's number is therefore the larger one for
    // every non-empty map, which makes THIS the refusal that fires first at the capacity
    // boundary — so a banner reachable only from the allocator branch is a banner
    // effectively unreachable.

    it('raises the learner-facing condition once per condition, not once per rejected write', async () => {
      const page = createStorePage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, 'first');
      await grant.writeState({ widgetId: 'q1' }, 'second');

      // A widget already named on the banner gains nothing from being named again, and
      // re-raising would take focus and re-announce a fact already on the page. The
      // operator half is deliberately not rate-limited; the learner half is.
      expect(page.onOverBudget).toHaveBeenCalledTimes(1);
      expect(page.services.affected()).toEqual(['q1']);
      expect(page.logger.error).toHaveBeenCalledTimes(2);
    });

    it('withdraws the widget once the store accepts a write from it again', async () => {
      let accept = false;
      const page = createStorePage({
        answer: () => (accept ? { ok: true } : { ok: false, code: 'budget' }),
      });
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, 'too much');
      // Asserted BEFORE the recovery, because "the list is empty" is also what a host that
      // never put the widget on it produces — and that host is precisely the defect.
      expect(page.services.affected()).toEqual(['q1']);

      accept = true;
      await grant.writeState({ widgetId: 'q1' }, 'small');

      // Showing a learner a warning about work that has since been saved is its own
      // failure, and the ledger records only what the store accepted — one row, from the
      // write that landed, never from the one that was refused (STATE-017).
      expect(page.services.affected()).toEqual([]);
      expect(page.allocator.ledger()).toEqual([
        { widgetId: 'q1', title: 'Photosynthesis check', bytes: 7 },
      ]);
    });

    it('gives the operator a report naming the store as the refusing party (STATE-018)', async () => {
      const page = createStorePage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      await grant.writeState({ widgetId: 'q1' }, 'small');

      expect(page.logger.error).toHaveBeenCalledTimes(1);
      const [message, report] = page.logger.error.mock.calls[0];

      // Which widget, and which participant refused. A support ticket that cannot name the
      // second is a refusal nobody can route.
      expect(message).toContain('q1');
      expect(message).toMatch(/store/i);
      expect(message).toMatch(/admitted/i);

      // The same report shape as the allocator branch, so an operator reads one format on
      // both paths.
      expect(report).toHaveProperty('capacityProvenance', 'operator-declared');
      expect(report).toHaveProperty('capacityBytes', 4_096);
      expect(report).toHaveProperty('ledger');
      expect(report.rejectedWrite.widgetId).toBe('q1');
      // Zero, and not a bug on this path: this host genuinely saw no shortfall. That IS
      // the fact the operator needs, because it is what says the two participants
      // disagreed rather than that the write was obviously too large.
      expect(report.rejectedWrite.shortfallBytes).toBe(0);
    });

    it('says something different from the allocator’s refusal, so a ticket is routable', async () => {
      // Two identical sentences would make the two participants indistinguishable in a
      // console, and they call for different investigations: one is the page's own
      // allocation, the other is the store's encoding.
      const storePage = createStorePage();
      const store = storePage.mount('q1', { title: 'Photosynthesis check' });
      await store.grant.writeState({ widgetId: 'q1' }, 'small');

      const allocatorPage = createPage();
      const allocatorWidget = allocatorPage.mount('q1', { title: 'Photosynthesis check' });
      await allocatorWidget.grant.writeState({ widgetId: 'q1' }, payloadOfBytes(400));

      const storeMessage = storePage.logger.error.mock.calls[0][0];
      const allocatorMessage = allocatorPage.logger.error.mock.calls[0][0];

      expect(typeof storeMessage).toBe('string');
      expect(typeof allocatorMessage).toBe('string');
      expect(storeMessage).not.toBe(allocatorMessage);
      // Not merely different strings: the store's names the store, and the allocator's
      // does not, so the difference is the routable fact rather than an incidental one.
      expect(allocatorMessage).not.toMatch(/store refused/i);
    });

    it('hands the widget the typed code and nothing else (STATE-013)', async () => {
      const page = createStorePage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      const result = await grant.writeState({ widgetId: 'q1' }, 'small');

      // Deep equality rather than field-by-field, so an edit that attached the ledger, the
      // totals or a share to the widget's answer fails here. A widget forbidden to assume
      // a share must not be handed the arithmetic to derive one.
      expect(result).toEqual({ ok: false, code: 'budget' });
      expect(Object.keys(result)).toEqual(['ok', 'code']);
    });

    it('raises nothing for a refusal that is not about budget (negative control)', async () => {
      // THE CONTROL, AND WITHOUT IT EVERY CASE ABOVE PASSES FOR A HOST THAT RAISED THE
      // BANNER ON EVERY UNSUCCESSFUL RESULT. `transport` means the store could not be
      // reached — a different fault with a different fix, and one the over-budget sentence
      // would actively misdescribe to a learner.
      const page = createStorePage({ answer: () => ({ ok: false, code: 'transport' }) });
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      const result = await grant.writeState({ widgetId: 'q1' }, 'small');

      expect(result).toEqual({ ok: false, code: 'transport' });
      expect(page.onOverBudget).not.toHaveBeenCalled();
      expect(page.services.affected()).toEqual([]);
    });
  });

  describe('the bound recording service', () => {
    it('takes exactly one parameter, so there is no slot for a context (TELEMETRY-020)', () => {
      // The structural half of `no-context-in-payload.test.js`, asserted here because this
      // is the file that builds a bound service. A widget cannot supply an origin it has
      // no argument for, which is a stronger guarantee than any validator: validation
      // cannot tell a widget lying about its position from one that is merely stale.
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check' });

      expect(grant.recordEvent).toHaveLength(1);
      expect(grant.announce).toHaveLength(1);
    });

    it('returns undefined and is not async (CHANNEL-017, LIFECYCLE-021)', () => {
      const page = createPage();
      const { grant } = page.mount('q1');

      const returned = grant.recordEvent({ verb: 'attempt.started', payload: {} });

      // Not merely `undefined` — not a thenable either. A resolved promise returned for
      // symmetry is an invitation to await one, and a widget that awaits telemetry has
      // made it a blocking step of its own rendering.
      expect(returned).toBeUndefined();
      expect(grant.announce('hello')).toBeUndefined();
    });

    it('hands the sink the SAME event object, with nothing added to it', () => {
      const page = createPage();
      const { grant } = page.mount('q1', { title: 'Photosynthesis check', position: 2 });

      const event = Object.freeze({
        verb: 'item.responded',
        payload: Object.freeze({ itemId: 'selection', itemKind: 'choice', response: ['b'] }),
      });
      grant.recordEvent(event);

      // Identity, not equality. A host that merged the context in would produce an event
      // that still passed a shape check and that carried a position — the payload field
      // TELEMETRY-020 forbids, assembled by the host.
      expect(page.attributed[0].event).toBe(event);
      expect(Object.keys(page.attributed[0].event)).toEqual(['verb', 'payload']);
      // The context travels beside it, and carries the two facts the widget never had.
      expect(page.attributed[0].context).toMatchObject({ widgetId: 'q1', position: 2 });
    });

    it('passes the whole event to the adapter, and repeats through (TELEMETRY-024, 025)', () => {
      const page = createPage();
      const { grant } = page.mount('q1');

      const event = { verb: 'result.scored', payload: { score: 0.5, complete: true } };
      grant.recordEvent(event);
      grant.recordEvent({ ...event });

      // Two identical events are two events. Deciding they are duplicates is not the
      // host's call, and a host that de-duplicated would delete a learner answering the
      // same way twice.
      expect(page.recorded).toHaveLength(2);
      expect(page.recorded[0]).toEqual(page.recorded[1]);
    });
  });

  describe('binding refuses what it cannot attribute', () => {
    it('throws when an element has no registered context', () => {
      // The alternative is a binding that records events belonging to no widget in
      // particular for the rest of the page's life, which is a silence nothing reports.
      const page = createPage();
      expect(() => page.services.bindFor({})).toThrow(/before its context was registered/);
    });

    it('refuses to be built without a sink to put the attribution in', () => {
      expect(() =>
        createHostServices({
          contextTable: createContextTable(),
          allocator: createAllocator({ capacityBytes: 256, capacityProvenance: 'x' }),
          announcer: { announce: () => {} },
        }),
      ).toThrow(TypeError);
    });
  });

  describe('announcing', () => {
    it('uses the element as the origin, so a flooding widget spends only its own share', () => {
      const page = createPage();
      const first = page.mount('q1', { title: 'First' });
      const second = page.mount('q2', { title: 'Second', position: 1 });

      first.grant.announce('one');
      second.grant.announce('two');

      expect(page.announcements[0].origin).toBe(first.element);
      expect(page.announcements[1].origin).toBe(second.element);
      // And there is no argument by which the first could have claimed to be the second.
      expect(first.grant.announce).toHaveLength(1);
    });
  });
});
