// Criterion 5, in a real document: two widgets emit the identical event and the viewer
// tells them apart — with neither event carrying anything that could have told it which.
//
// `no-context-in-payload.test.js` proves the absences: no telemetry shape declares a
// parent, a container, an ancestry, a context or a position; the viewer merges nothing
// into an event on its way past; the bound recording service takes one argument. Those
// are properties of source text and of a function, and they are asserted where they
// belong. What none of them can show is the positive half — that after all those
// absences the viewer STILL knows which widget emitted what — and showing that needs two
// real elements, in one real document, at two real places in it.
//
// THE LOAD-BEARING ASSERTION IS THE PAIR, NOT EITHER HALF. "The two events are
// indistinguishable" alone is satisfied by a viewer that recorded nothing. "The two
// attributions differ" alone is satisfied by a viewer that read a position off a payload
// field, which is precisely what TELEMETRY-020 forbids. Together they say the thing
// criterion 5 actually claims: the information is not in the event, and the viewer has it
// anyway.
//
// THIS FILE ALSO SETTLES D4-2, BY DEMONSTRATION RATHER THAN BY ASSERTION IN A SUMMARY.
// `deferred-items.md` records that three conformance fixtures still call the recording
// service in the old two-argument form and names this plan as the first that would read
// `packages/conformance/src/host/minimal-host.js`'s `records.events`. It does not, and the
// case below is why: that log is a flat array of what widgets handed one shared host, so
// two widgets emitting identical events are indistinguishable in it WHATEVER call shape
// they used. Updating the fixtures would not have made it answer the question. The answer
// requires per-widget bound services, which is what this file drives. See the summary for
// the decision in full.
//
// EVERY FIXTURE IS COMPOSED AS DOM. `packages/eslint-config` bans markup-parsing entry
// points repo-wide, and the ban applies to a test as much as to shipped code.

import { afterEach, describe, expect, it } from 'vitest';

import { createAllocator } from '../../src/allocator.js';
import { createContextTable } from '../../src/context.js';
import { createHostServices } from '../../src/host.js';

/** Nodes this file put in the document, removed after each case. */
const mounted = [];

afterEach(() => {
  while (mounted.length > 0) mounted.pop().remove();
});

/**
 * One custom element definition, under a name nothing else on this page has used.
 *
 * A fresh name per call, because `customElements` has no reset and MODULE-018 makes a
 * registration a lifetime-of-the-page fact — the same reason `register.test.js` uses
 * distinct pinned URLs rather than asking for a cache reset. The two elements below are
 * deliberately the SAME class registered under two names: if they were different classes
 * the viewer could conceivably tell them apart by their constructor, and the point is
 * that it does not have to.
 */
let definitions = 0;
function defineOne() {
  const name = `wn-origin-fixture-${(definitions += 1)}`;
  customElements.define(
    name,
    class extends HTMLElement {
      connectedCallback() {
        // An open root, per the project's normative requirement. Nothing is read out of
        // it here; it exists so the fixture is a real widget rather than a bare div.
        if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      }
    },
  );
  return name;
}

/**
 * A page holding two widgets at two positions, each with its own bound services.
 *
 * The two widgets are given the SAME authored title and the same class, so that nothing
 * about them except their place in the page and their identifier could distinguish them.
 * A fixture whose two widgets differed visibly would let an assertion pass on a
 * coincidence.
 */
function mountTwoWidgets() {
  const contextTable = createContextTable();
  const allocator = createAllocator({
    capacityBytes: 4_096,
    capacityProvenance: 'default-provisional',
  });

  /** Everything the viewer attributed, in order: the event, and the context beside it. */
  const attributed = [];
  /** Everything the widgets handed over, with no context at all — the shared log. */
  const sharedLog = [];

  const services = createHostServices({
    contextTable,
    allocator,
    announcer: { announce: () => {} },
    adapter: {
      // One argument, by contract. This stands in for the real adapter and is what makes
      // the shared-log half of the pair a real object rather than a rhetorical one.
      recordEvent: (event) => sharedLog.push(event),
      readState: () => ({ ok: true, found: false }),
      writeState: () => ({ ok: true }),
    },
    sink: (event, context) => attributed.push({ event, context }),
    logger: { error: () => {} },
  });

  const container = document.createElement('div');
  document.body.append(container);
  mounted.push(container);

  const widgets = ['first', 'second'].map((label, position) => {
    const element = document.createElement(defineOne());
    container.append(element);

    contextTable.register(element, {
      contentInstanceId: 'course-7-page-3',
      widgetId: `q-${label}`,
      // Identical titles on purpose: the title is what a learner reads, not what the
      // viewer attributes by, and a fixture with two different titles would let a wrong
      // attribution look right.
      title: 'Multiple choice',
      // Stated rather than omitted: `context.js` refuses an absent `parent` because the
      // field the aggregate is keyed by has to be a value somebody wrote down. Both widgets
      // here are top-level, and `null` is what that is (D-18).
      parent: null,
      position,
    });

    return { element, grant: services.bindFor(element) };
  });

  return { container, widgets, attributed, sharedLog, allocator, contextTable, services };
}

/** The identical event both widgets emit. A fresh object per call, deep-equal to the other. */
const identicalEvent = () => ({
  verb: 'item.responded',
  payload: { itemId: 'selection', itemKind: 'choice', response: ['b'] },
});

describe('origin-derivation', () => {
  it('attributes two identical events to two different instances', () => {
    const page = mountTwoWidgets();

    page.widgets[0].grant.recordEvent(identicalEvent());
    page.widgets[1].grant.recordEvent(identicalEvent());

    expect(page.attributed).toHaveLength(2);
    expect(page.attributed[0].context.widgetId).toBe('q-first');
    expect(page.attributed[1].context.widgetId).toBe('q-second');
  });

  it('gives them the positions the viewer knows and the widgets do not', () => {
    const page = mountTwoWidgets();

    page.widgets[0].grant.recordEvent(identicalEvent());
    page.widgets[1].grant.recordEvent(identicalEvent());

    expect(page.attributed.map((row) => row.context.position)).toEqual([0, 1]);
    // ENVELOPE-008 forbids a widgetId encoding its own position, so the position cannot
    // have been read back off the identifier either. The viewer is the only party that
    // knows it, which is what TELEMETRY-021's rationale says it should be.
    expect(page.attributed[0].context.widgetId).not.toContain('0');
    expect(page.attributed[1].context.widgetId).not.toContain('1');
  });

  it('had nothing in either event that could have told it which (TELEMETRY-020)', () => {
    const page = mountTwoWidgets();

    page.widgets[0].grant.recordEvent(identicalEvent());
    page.widgets[1].grant.recordEvent(identicalEvent());

    // The other half of the pair, and the half that makes the two above mean something.
    // The two events are deep-equal, so no property of either one distinguishes them —
    // and the shared log a single host would keep is therefore two identical entries.
    expect(page.sharedLog).toHaveLength(2);
    expect(page.sharedLog[0]).toEqual(page.sharedLog[1]);
    expect(JSON.stringify(page.sharedLog[0])).toBe(JSON.stringify(page.sharedLog[1]));

    for (const event of page.sharedLog) {
      for (const forbidden of [
        'parent',
        'parentId',
        'container',
        'ancestry',
        'context',
        'position',
      ]) {
        expect(event).not.toHaveProperty(forbidden);
        expect(event.payload).not.toHaveProperty(forbidden);
      }
    }
  });

  it('is not merely recording distinct objects — the events are the SAME shape', () => {
    // Anti-vacuity for the case above. If `identicalEvent()` had drifted into producing
    // two different payloads, every assertion here would pass while proving nothing about
    // origin derivation at all.
    const a = identicalEvent();
    const b = identicalEvent();
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });

  it('hands the sink the same object the widget passed, unmodified', () => {
    const page = mountTwoWidgets();
    const event = identicalEvent();

    page.widgets[0].grant.recordEvent(event);

    // Identity. A viewer that merged the context in would produce an event carrying a
    // position — the forbidden payload field, assembled one layer past every check that
    // is looking at the widget.
    expect(page.attributed[0].event).toBe(event);
    expect(Object.keys(event)).toEqual(['verb', 'payload']);
  });

  it('keeps the attribution when the two widgets are moved in the document', () => {
    const page = mountTwoWidgets();
    const [first, second] = page.widgets;

    // A DOM move is exactly the case TELEMETRY-021's rationale names: a widget that knew
    // its position by looking at the DOM around it would now be wrong. The viewer's table
    // is keyed by the element itself, so a move changes nothing it recorded.
    page.container.insertBefore(second.element, first.element);

    first.grant.recordEvent(identicalEvent());
    second.grant.recordEvent(identicalEvent());

    expect(page.attributed.map((row) => row.context.widgetId)).toEqual(['q-first', 'q-second']);
    expect(page.attributed.map((row) => row.context.position)).toEqual([0, 1]);
  });

  it('keeps two widgets’ learner state apart even when one asks for the other’s scope', () => {
    const page = mountTwoWidgets();
    const [first, second] = page.widgets;

    first.grant.announce('ignored');
    // The state services accept a scope for shape compatibility and derive the
    // authoritative one from the binding. A widget asking for its neighbour's slot is
    // answered against its own — an honoured argument here is one widget overwriting
    // another learner's work (ENVELOPE-011, ENVELOPE-012).
    return Promise.all([
      first.grant.writeState({ widgetId: 'q-second' }, 'from the first'),
      second.grant.writeState({ widgetId: 'q-second' }, 'from the second'),
    ]).then(() => {
      const ledger = page.allocator.ledger();
      expect(ledger.map((row) => row.widgetId).sort()).toEqual(['q-first', 'q-second']);
    });
  });

  it('refuses to bind a released widget, and leaves its neighbour attributing', () => {
    const page = mountTwoWidgets();
    const [first, second] = page.widgets;

    expect(page.contextTable.release(first.element)).toBe(true);
    first.element.remove();

    // Re-binding a torn-down element would attribute its events to whatever the table
    // happened to still hold, which is an attribution nothing reports as wrong. The bind
    // refuses instead.
    expect(() => page.services.bindFor(first.element)).toThrow(/before its context was registered/);
    expect(page.contextTable.lookup(first.element)).toBeUndefined();
    expect(page.contextTable.lookup(second.element)?.widgetId).toBe('q-second');

    // And the widget still on the page is unaffected — one teardown is not a page-wide
    // event, which is what makes each widget's attribution independent of its siblings'.
    second.grant.recordEvent(identicalEvent());
    expect(page.attributed).toHaveLength(1);
    expect(page.attributed[0].context.widgetId).toBe('q-second');
  });
});
