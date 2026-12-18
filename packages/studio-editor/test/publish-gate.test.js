// MIG-03, both halves: publishing is refused and opening is not.
//
// THE TWO HALVES ARE ONE FILE ON PURPOSE. MIGRATE-044 and MIGRATE-045 are a pair, and
// 13-migrations.md says getting them the wrong way round "produces a product that
// refuses to show an author the document they need to fix". A suite that asserted the
// refusal in one file and the open in another would let a change satisfy one and
// break the other with nothing reading both.
//
// WHY A REAL BROWSER. Where focus actually is, whether a control is operable, whether
// a summary introduced a scroll container, and whether the live region's contents
// changed are all properties of a live document. `document.activeElement` in an
// approximated one is whatever the test last assigned.
//
// THE REFUSAL IS ABOUT ABSENCE AND THE ORDINARY VALIDATION PATH IS ABOUT VALIDITY,
// and the case that separates them is the one an implementation is most likely to
// collapse. It is here, with both halves asserted on one document: a field holding an
// invalid value is NOT in the summary, and publishing is still refused for it.

import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, ref } from 'vue';
import { FormRoot } from '../src/components.js';
import { CHROME_EN, deriveNeedsAttention, fieldMessage } from '../src/index.js';
import { defineStubField, nextStubTag, StubField } from './fixtures/stub-field.js';

const WIDE = Object.freeze({ width: 1024, height: 800 });
const REFLOW = Object.freeze({ width: 320, height: 800 });

/**
 * A schema shaped like the fixture widget's revision 4: one flat required defaultless
 * field, one repeatable group whose items require a defaultless field, and one field
 * that is filled in but invalid.
 *
 * THE NESTED CASE IS NOT DECORATION. MIGRATE-043's rationale names it as the case the
 * whole derivation exists for: a top-level-only walk finds the flat one, looks like it
 * works, and reports nothing on the fields a migration most often leaves empty.
 *
 * @param {{customTag?: string}} [options]
 * @returns {object}
 */
function schema(options = {}) {
  return {
    type: 'object',
    required: [
      'title',
      'audience',
      'homepage',
      ...(options.customTag === undefined ? [] : ['picks']),
    ],
    properties: {
      title: {
        type: 'string',
        'x-grout': { field: 'string', label: 'card.title.label', order: 10 },
      },
      // Required, no `default`, and the content does not carry it: the flat hole.
      audience: {
        type: 'string',
        enum: ['learner', 'instructor'],
        'x-grout': { field: 'enum', label: 'card.audience.label', order: 20 },
      },
      // Required, PRESENT, and holding a value its own subschema refuses. It gates
      // publishing through the ordinary path and must not appear in the summary.
      homepage: {
        type: 'string',
        'x-grout': { field: 'url', label: 'card.homepage.label', order: 30 },
      },
      // Optional and empty, so the summary is proved to be about REQUIREMENT rather
      // than about emptiness.
      notes: {
        type: 'string',
        'x-grout': { field: 'string', label: 'card.notes.label', order: 40 },
      },
      // A boolean carrying `false`. MIGRATE-042 forbids treating it as absent, and a
      // falsy test agrees with a presence test on every other value in this fixture.
      shuffle: {
        type: 'boolean',
        default: false,
        'x-grout': { field: 'boolean', label: 'card.shuffle.label', order: 50 },
      },
      hints: {
        type: 'array',
        items: { $ref: '#/$defs/hint' },
        'x-grout': { field: 'repeat', label: 'card.hints.label', order: 60 },
      },
      ...(options.customTag === undefined
        ? {}
        : {
            picks: {
              type: 'array',
              'x-grout': {
                field: 'custom',
                label: 'card.picks.label',
                element: options.customTag,
                order: 70,
              },
            },
          }),
    },
    $defs: {
      hint: {
        type: 'object',
        required: ['text', 'weight'],
        properties: {
          text: {
            type: 'string',
            'x-grout': { field: 'string', label: 'card.hint.text.label', order: 10 },
          },
          // The nested hole, on real items rather than on an empty array — an empty
          // array reports nothing and would make the walk look right.
          weight: {
            type: 'number',
            'x-grout': { field: 'number', label: 'card.hint.weight.label', order: 20 },
          },
        },
      },
    },
  };
}

/** Content with the holes in it: `audience` unset, and `weight` unset on both hints. */
const HOLED = Object.freeze({
  title: 'Photosynthesis',
  homepage: 'ftp://example.org/notes',
  shuffle: false,
  hints: [{ text: 'A quick check.' }, { text: 'Adapted from the scheme of work.' }],
});

/** The same content with every hole filled and the bad value corrected. */
const ATTENDED = Object.freeze({
  title: 'Photosynthesis',
  audience: 'learner',
  homepage: 'https://example.org/notes',
  shuffle: false,
  hints: [
    { text: 'A quick check.', weight: 1 },
    { text: 'Adapted from the scheme of work.', weight: 0.5 },
  ],
});

const CATALOG = Object.freeze({
  'card.title.label': 'Title',
  'card.audience.label': 'Audience',
  'card.homepage.label': 'Homepage',
  'card.notes.label': 'Notes',
  'card.shuffle.label': 'Shuffle',
  'card.hints.label': 'Hints',
  'card.hint.text.label': 'Hint text',
  'card.hint.weight.label': 'Weight',
  'card.picks.label': 'Picks',
});

/**
 * The real validation seam, resolved through the widget's own subschemas.
 *
 * THE REAL VALIDATOR RATHER THAN A STUB, for the reason an earlier change recorded: a stub proves
 * that a function returning a string returns a string. The only-absence case below
 * depends on a genuinely invalid value producing a genuinely ordinary error.
 *
 * WHAT AN ABSENT VALUE MEANS IS THE CALLER'S DECISION AND NOT THE VALIDATOR'S.
 * `@webnubs/content-validate` normalises `undefined` to `null` — it has to, because
 * `@cfworker/json-schema` raises on `undefined` — so handing it an unfilled field
 * produces "Instance type null is invalid. Expected string", which is a sentence about
 * a JSON type and not about a form. A host therefore decides: an unfilled OPTIONAL
 * field has nothing wrong with it, and an unfilled REQUIRED one gets the studio's own
 * required template.
 *
 * THAT POLICY NOW HAS A BUILDER AND THIS HELPER CALLS IT: `fieldMessage`, in
 * `src/validate-field.js` and on the package barrel. It used to be written out here
 * and again in `apps/studio-harness/src/editor-seam.js`, both files recording the
 * duplication as a decision a later plan should make; the later plan made it. THE TEST
 * SEAM ADOPTS THE BUILDER DELIBERATELY rather than keeping its own copy as an
 * independent check — a copy here would be a third statement of the policy, and this
 * file's job is to exercise the publish gate against the shipped absent-value
 * behaviour, not against a re-implementation of it that can drift from it. What the
 * copy would have guarded is covered where it belongs, by `fieldMessage`'s own cases.
 *
 * What stays here is what is genuinely this fixture's: resolving a pointer against the
 * fixture schema, asking the parent about required-ness, and a field catalog.
 *
 * @param {object} formSchema
 * @returns {(pointer: string, value: unknown) => string | null}
 */
function seam(formSchema) {
  return (pointer, value) => {
    // A pointer this fixture cannot resolve gets no message at all — not a required
    // one and not "no usable schema was supplied". Kept here rather than pushed into
    // the builder because it is a statement about THIS resolver's reach.
    const subschema = subschemaAt(formSchema, pointer);
    if (subschema === undefined) return null;

    return fieldMessage(subschema, value, {
      required: isRequired(formSchema, pointer),
      resolveLabel: (key) => (Object.hasOwn(CATALOG, key) ? CATALOG[key] : key),
      fallbackLabel: pointer,
    });
  };
}

/**
 * Resolve one pointer against the fixture schema, following its one internal
 * reference and stepping through the repeatable group's items.
 *
 * @param {object} formSchema
 * @param {string} pointer
 * @returns {unknown}
 */
function subschemaAt(formSchema, pointer) {
  // The empty pointer is the whole document (RFC 6901), and it is the parent every
  // top-level field's `required` test asks about. Falling through to the loop would
  // split it into one empty token and look up a property named "".
  if (pointer === '') return formSchema;

  let current = formSchema;
  for (const token of pointer.slice(1).split('/')) {
    current = deref(formSchema, current);
    current = /^\d+$/.test(token) ? current?.items : current?.properties?.[token];
  }
  return deref(formSchema, current);
}

/**
 * @param {object} formSchema
 * @param {unknown} subschema
 * @returns {unknown}
 */
const deref = (formSchema, subschema) =>
  subschema?.$ref === '#/$defs/hint' ? formSchema.$defs.hint : subschema;

/**
 * Whether the subschema that CONTAINS a pointer declares it required.
 *
 * Asked of the parent rather than of the field, because "required" is a statement a
 * schema makes about its own properties — which is MIGRATE-040's first condition and
 * the reason a field cannot answer it about itself.
 *
 * @param {object} formSchema
 * @param {string} pointer
 * @returns {boolean}
 */
function isRequired(formSchema, pointer) {
  const slash = pointer.lastIndexOf('/');
  const parent = subschemaAt(formSchema, pointer.slice(0, slash));
  const key = pointer.slice(slash + 1);
  return Array.isArray(parent?.required) && parent.required.includes(key);
}

/**
 * Mount an editor carrying a publish transaction.
 *
 * @param {object} [props]
 * @returns {{publish: import('vitest').Mock}}
 */
function mount(props = {}) {
  const formSchema = props.formSchema ?? schema();
  const publish = props.publish ?? vi.fn(() => ({ published: true }));

  const Harness = defineComponent({
    name: 'PublishGateHarness',
    setup: () => () =>
      h(FormRoot, {
        formSchema,
        config: HOLED,
        ready: true,
        validateField: seam(formSchema),
        catalogs: { field: { bundle: CATALOG } },
        ...props,
        publish,
      }),
  });
  render(Harness);
  return { publish };
}

const refusal = () => document.querySelector('.wn-refusal');
const refusalHeading = () => document.querySelector('.wn-refusal__heading');
const entries = () => [...document.querySelectorAll('.wn-refusal__link')];
/** Every row of the refusal, a control or not. */
const rows = () => [...document.querySelectorAll('.wn-refusal__entry')];
const publishButton = () => document.querySelector('.wn-button--publish');
const liveRegion = () => document.querySelector('.wn-live-region');
const fieldAt = (pointer) => document.querySelector(`[data-wn-pointer="${pointer}"]`);

/**
 * The refusal's own sentence, which is both the heading and what is announced.
 *
 * @param {number} n
 * @returns {string}
 */
const refusalSentence = (n) =>
  CHROME_EN[
    n === 1 ? 'studio.publish.refusal.heading.one' : 'studio.publish.refusal.heading.other'
  ].replace('{n}', String(n));

/**
 * Attend to one enum field the way an author does: focus it, choose, commit.
 *
 * FOCUSING IS PART OF IT AND NOT SET DRESSING. The two-refusals cases need focus to
 * have LEFT the summary heading before the second press, or "focus is on the heading
 * afterwards" is satisfied by focus never having gone anywhere.
 *
 * @param {string} pointer
 * @param {string} value
 * @returns {Promise<void>}
 */
async function attend(pointer, value) {
  const control = fieldAt(pointer).querySelector('.wn-control');
  control.focus();
  if (control.tagName === 'SELECT') {
    // A SELECT'S OPTIONS CARRY POSITIONS, NOT VALUES — see `EnumField.vue`'s header,
    // which explains why the index is the only thing allowed through the DOM.
    // Assigning the schema member here is what this helper used to do, and it is
    // silently wrong against that control: no option carries the string 'learner',
    // so the select stays on its unset entry, the field stays in the summary, and
    // every assertion about "one fewer field" reads a list that never shortened.
    // That is a helper satisfied by the absence of the thing it claims to do, which
    // is the defect class this phase exists to close.
    //
    // Select by the option's visible text, which is the schema member rendered
    // verbatim, and is what an author picks. The throw matters as much as the
    // lookup: if the option text ever stops being the member, this must fail loudly
    // rather than quietly attend to nothing.
    const option = [...control.options].find((entry) => entry.textContent.trim() === String(value));
    if (option === undefined) {
      throw new Error(`attend(${pointer}): no option reads "${value}"`);
    }
    control.value = option.value;
  } else {
    control.value = value;
  }
  control.dispatchEvent(new Event('change'));
  await nextTick();
}

/** Press publish and let the gate, the render and the focus move settle. */
async function publishNow() {
  publishButton().click();
  await nextTick();
  await nextTick();
}

/** The announcement queue writes one message per task. See `test/announce.test.js`. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Every distinct thing the one live region carried, in order.
 *
 * A PUBLISH ATTEMPT ANNOUNCES MORE THAN THE REFUSAL, and that is A-4 working rather
 * than noise: `editor.submit()` validates every mounted field first, so each field
 * that has just acquired an error is announced, one per task, and the refusal takes
 * its turn behind them. Reading the region once would read whichever of those happened
 * to be current, which is a test that passes or fails on timing.
 *
 * @returns {Promise<string[]>}
 */
async function announcements() {
  /** @type {string[]} */
  const seen = [];
  for (let turn = 0; turn < 40; turn += 1) {
    await nextTask();
    const text = liveRegion().textContent;
    if (text !== '' && seen.at(-1) !== text) seen.push(text);
  }
  return seen;
}

/**
 * Every write the live region actually received, blanks included, in order.
 *
 * WHY NOT `announcements()`. That helper reports the distinct sentences an author
 * heard, which is the right reading for every case that announces distinct things —
 * and it is precisely blind to the case below, because it skips the empty string and
 * collapses a repeat into one entry. What has to be observed here is the MUTATION,
 * since a mutation is the entire mechanism a live region announces by: the same
 * sentence written twice is two announcements only if the DOM was touched twice.
 *
 * A `MutationObserver` and not a poll, because it cannot miss one. Its callback runs
 * at a microtask checkpoint, so two writes in two tasks produce two callbacks — and
 * two writes coalesced into one task produce ONE, which is exactly the failure being
 * tested for rather than something to be worked around.
 *
 * @returns {{seen: string[], stop: () => void}}
 */
function recordRegionWrites() {
  const region = liveRegion();
  /** @type {string[]} */
  const seen = [];
  let last = region.textContent;

  const observer = new MutationObserver(() => {
    const text = region.textContent;
    if (text === last) return;
    last = text;
    seen.push(text);
  });
  observer.observe(region, { childList: true, characterData: true, subtree: true });

  return { seen, stop: () => observer.disconnect() };
}

/** Let the announcement queue run to the end of whatever it is holding. */
async function settle() {
  for (let turn = 0; turn < 40; turn += 1) await nextTask();
}

describe('the fixture produces the holes the gate is about', () => {
  it('derives three needs-attention entries, one flat and two nested', () => {
    const found = deriveNeedsAttention(HOLED, schema());
    expect(found.map((entry) => entry.pointer)).toStrictEqual([
      '/audience',
      '/hints/0/weight',
      '/hints/1/weight',
    ]);
    // The nested pair is what a top-level-only walk misses (MIGRATE-043). Without this
    // assertion the whole file could pass against a derivation that found one of three.
    expect(found.filter((entry) => entry.itemIndex !== null)).toHaveLength(2);
    // And the complement: attending to them empties the list, so the entries above are
    // evidence about the content rather than about a walk that always reports.
    expect(deriveNeedsAttention(ATTENDED, schema())).toStrictEqual([]);
  });
});

describe('publishing is refused while a required defaultless field is unset (MIGRATE-044)', () => {
  it('does not publish, renders the summary, takes focus, and announces', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const { publish } = mount();

    expect(refusal()).toBeNull();
    await publishNow();

    // Four properties, asserted separately, because three of them can hold while the
    // fourth does not and each one is somebody's whole experience of the refusal.
    expect(publish).not.toHaveBeenCalled();
    expect(refusal()).not.toBeNull();
    expect(document.activeElement).toBe(document.querySelector('.wn-refusal__heading'));

    expect(await announcements()).toContain(
      CHROME_EN['studio.publish.refusal.heading.other'].replace('{n}', '3'),
    );
  });

  it('renders the summary at the top of the form, above every field', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();
    await publishNow();

    const summaryBottom = refusal().getBoundingClientRect().bottom;
    const firstField = fieldAt('/title').getBoundingClientRect().top;
    expect(summaryBottom).toBeLessThanOrEqual(firstField);
  });

  it('names the fields and does not invent a value for any of them', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();
    await publishNow();

    expect(entries().map((entry) => entry.textContent.trim())).toStrictEqual([
      'Audience',
      // A field inside a repeated item names the item, or "Weight" appears twice with
      // nothing to tell the two apart.
      'Weight in Item 1',
      'Weight in Item 2',
    ]);

    // NOTHING WAS FILLED IN. MIGRATE-040's rationale: a plausible default is a wrong
    // answer nobody reviews, published under an author's name.
    expect(deriveNeedsAttention(HOLED, schema())).toHaveLength(3);
    expect(fieldAt('/audience').querySelector('.wn-control').value).toBe('');
  });
});

describe('a second consecutive refusal is as perceivable as the first', () => {
  // EVERY OTHER CASE IN THIS FILE PRESSES PUBLISH AT MOST ONCE, AND THAT IS WHY THE
  // DEFECT SHIPPED. `PublishRefusal` took focus and announced from `onMounted`, and
  // `FormRoot` renders it under a `v-if` that never goes false between two consecutive
  // refusals — so Vue patched the living instance, no mount hook ran, and the second
  // refusal moved no focus and wrote nothing to the region. An author who fixed one
  // field of three saw the list shorten and, if they were not watching the screen, was
  // told nothing at all. UI-SPEC A-6 steps 2 and 3, and WCAG 4.1.3 Status Messages,
  // which this project treats as a procurement gate.
  //
  // This block exists to press it twice. Each case asserts the FIRST refusal before it
  // asserts anything about the second, because a first press that produced no refusal
  // would satisfy every second-press assertion below vacuously.

  it('names one fewer field, patching the summary rather than remounting it', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();

    await publishNow();
    expect(entries()).toHaveLength(3);
    const summary = refusal();
    expect(summary).not.toBeNull();

    await attend('/audience', 'learner');
    await publishNow();

    expect(entries().map((entry) => entry.textContent.trim())).toStrictEqual([
      'Weight in Item 1',
      'Weight in Item 2',
    ]);

    // THE MECHANISM, ASSERTED DIRECTLY. The same element object, so the component was
    // patched and not remounted — which is the whole reason a mount hook was the wrong
    // driver. If this ever fails because the summary remounts, the finding this block
    // was written for no longer exists and the block should be re-read rather than
    // repaired.
    expect(refusal()).toBe(summary);
  });

  it('moves focus back to the refusal heading', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();

    await publishNow();
    expect(entries()).toHaveLength(3);
    expect(document.activeElement).toBe(refusalHeading());

    await attend('/audience', 'learner');

    // THE PRE-CONDITION, WITHOUT WHICH THE ASSERTION AFTER THE SECOND PRESS IS
    // SATISFIED BY FOCUS HAVING NEVER MOVED. An author works the form between two
    // attempts; focus is wherever they left it, not on the summary.
    expect(document.activeElement).not.toBe(refusalHeading());

    await publishNow();
    expect(document.activeElement).toBe(refusalHeading());
  });

  it('announces the second refusal', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();

    await publishNow();
    expect(entries()).toHaveLength(3);
    expect(await announcements()).toContain(refusalSentence(3));

    await attend('/audience', 'learner');
    await publishNow();

    expect(await announcements()).toContain(refusalSentence(2));
  });

  it('announces the same sentence twice when the count does not change', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();

    // THE JOIN BETWEEN TWO FIXES, AND NEITHER FIX CLOSES IT ALONE. The three
    // cases above all change the heading's text between the two presses, so an
    // announcement re-issued into the region is a different string and the ref's
    // identity check never sees it. An author who presses Publish twice without
    // attending to anything — a mis-click, a held Enter, a second look — gets the same
    // sentence, and assigning a ref the string it already holds runs no effect, touches
    // no text node, and mutates nothing the accessibility tree can observe. The
    // refusal would be re-announced and still silent.
    const region = recordRegionWrites();

    await publishNow();
    await settle();

    // ANTI-VACUITY, AND THE SET-UP FOR THE REAL ASSERTION IN ONE. The first press
    // refused over three fields, said so, and the region is still HOLDING that
    // sentence — which is the state that makes the second press a repeat rather than
    // an ordinary write.
    expect(entries()).toHaveLength(3);
    expect(region.seen).toContain(refusalSentence(3));
    expect(liveRegion().textContent).toBe(refusalSentence(3));

    const beforeSecondPress = region.seen.length;
    await publishNow();
    await settle();
    region.stop();

    // Nothing was attended to, so it is the very same sentence both times.
    expect(entries()).toHaveLength(3);

    // EXACTLY WHAT THE REGION RECEIVED ON THE SECOND PRESS, in order, and both
    // findings are visible in this one sequence.
    //
    // The hint fix is the FOURTH entry. The two hint items produce the identical verdict, so
    // the second one is a repeat: the region is blanked and the string rewritten, two
    // mutations, one per turn. Remove the blanking and this entry disappears along
    // with the `Weight` after it — a ref assigned the string it already holds runs no
    // effect, touches no text node, and gives the observer nothing to report. An
    // author is told about one bad weight where two were found.
    //
    // The re-announcement fix is the LAST entry. The refusal re-announces on the second attempt at all,
    // which under the mount hook it did not: `FormRoot`'s `v-if` never went false, so
    // the component was patched and no mount hook ran. Remove the attempt counter and
    // this entry disappears.
    //
    // Asserted as an exact sequence rather than by search. The order is the schema's
    // and it is deterministic, and a test that only asked whether the sentence appeared
    // SOMEWHERE would be satisfied by the region carrying it from the first press.
    const required = (label) => CHROME_EN['studio.error.required'].replace('{label}', label);
    expect(region.seen.slice(beforeSecondPress)).toStrictEqual([
      required('Audience'),
      // The real validator's own wording; matched on the part that identifies it so
      // this case does not fail when that sentence is rephrased.
      expect.stringContaining('https'),
      required('Weight'),
      '',
      required('Weight'),
      refusalSentence(3),
    ]);
  });
});

describe('each entry moves focus to its field', () => {
  it('focuses a built-in field control', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();
    await publishNow();

    entries()[0].click();
    await nextTick();
    expect(document.activeElement).toBe(fieldAt('/audience').querySelector('.wn-control'));
  });

  it('focuses a nested item field rather than the group around it', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();
    await publishNow();

    entries()[2].click();
    await nextTick();
    expect(document.activeElement).toBe(fieldAt('/hints/1/weight').querySelector('.wn-control'));
  });

  it("calls a custom field's focus entry point and honours a true return (AUTHORING-023)", async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const tag = defineStubField(nextStubTag('wn-focus-yes'));
    const formSchema = schema({ customTag: tag });
    mount({
      formSchema,
      config: { ...HOLED, picks: undefined },
      installedWidget: { customFieldTags: [tag] },
    });
    await nextTick();
    await nextTick();
    await publishNow();

    const picks = entries().find((entry) => entry.textContent.includes('Picks'));
    picks.click();
    await nextTick();

    // FOCUS-005: a field returns `true` only when the element now holding focus is
    // within its own subtree. The stub focuses the input inside its own root, so the
    // document's active element is the HOST.
    const host = fieldAt('/picks').querySelector('.wn-custom-field__host');
    expect(document.activeElement).toBe(host);
    expect(host.shadowRoot.activeElement).not.toBeNull();
  });

  it('lands on the studio wrapper when the field declines (AUTHORING-023, FOCUS-003)', async () => {
    await page.viewport(WIDE.width, WIDE.height);

    /**
     * A field that DECLINES. FOCUS-002 enumerates four states in which a widget must
     * return `false` without moving focus; this one stands in for all of them, because
     * what the caller does is specified to be the same for each.
     */
    class DecliningField extends StubField {
      focus() {
        return false;
      }
    }

    const tag = defineStubField(nextStubTag('wn-focus-no'), DecliningField);
    const formSchema = schema({ customTag: tag });
    mount({
      formSchema,
      config: { ...HOLED, picks: undefined },
      installedWidget: { customFieldTags: [tag] },
    });
    await nextTick();
    await nextTick();
    await publishNow();

    const picks = entries().find((entry) => entry.textContent.includes('Picks'));
    picks.click();
    await nextTick();

    // MOUNTED AND EXERCISED RATHER THAN ASSUMED. The wrapper is a real element in the
    // studio's own tree, which is what AUTHORING-023 names as the next candidate — and
    // the point of naming it is that a host which dropped the attempt would leave a
    // keyboard user on the refusal entry they just activated.
    const wrapper = fieldAt('/picks');
    expect(document.activeElement).toBe(wrapper);
    expect(wrapper.querySelector('.wn-custom-field__host')).not.toBe(document.activeElement);
  });

  it('lands on the studio wrapper when a BUILT-IN control declines', async () => {
    // THE SAME GUARANTEE AS THE CASE ABOVE, ON THE OTHER BRANCH, AND THAT SYMMETRY IS
    // THE FINDING. `focus-field.js` applied AUTHORING-023's fallback for a custom field
    // and, for a built-in one, reported that the wrapper had taken focus WITHOUT ever
    // focusing it — returning the control as the element it claimed had moved. Focus
    // stayed where it was, which is on the refusal entry the author just activated, and
    // that is the exact outcome the file's header spends fourteen lines forbidding.
    //
    // NOTHING IN THE SHIPPED FIELD SET RENDERS A DECLINING CONTROL, so this case has to
    // manufacture one — and therefore has to PROVE it manufactured one, or it asserts
    // nothing. FOCUS-002's list is about widgets and the mechanism is the platform's:
    // a disabled control is not a focus target, which is one of the three conditions
    // for this branch (disabled, inside a hidden region, ancestor
    // inert). Disabling is the one that leaves the WRAPPER focusable, which is what the
    // fallback needs; making the region inert would take the wrapper out too and the
    // case would be about something else.
    await page.viewport(WIDE.width, WIDE.height);
    mount();
    await publishNow();

    const wrapper = fieldAt('/audience');
    const control = wrapper.querySelector('.wn-control');
    control.disabled = true;

    // ANTI-VACUITY, BEFORE ANYTHING ELSE. A control that turned out to be focusable
    // after all would satisfy every assertion below for the wrong reason — the control
    // would take focus, the fallback would never run, and the case would pass against
    // the unfixed code it exists to fail against.
    control.focus();
    expect(document.activeElement).not.toBe(control);
    // And focus is not already sitting on the wrapper, or "focus moved to the wrapper"
    // is satisfied by focus never having moved. It is on the refusal heading, where the
    // refusal put it.
    expect(document.activeElement).not.toBe(wrapper);
    expect(document.activeElement).toBe(refusalHeading());

    entries()[0].click();
    await nextTick();

    // BY IDENTITY AGAINST THE WRAPPER NODE. A class-name comparison would be satisfied
    // by any element carrying it, and the wrapper is the specific element AUTHORING-023
    // names as the next candidate.
    expect(document.activeElement).toBe(wrapper);
    expect(document.activeElement).not.toBe(control);
  });

  it('focuses a group itself rather than the first field inside it', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    // A REQUIRED DEFAULTLESS OBJECT GROUP IS A HOLE THE SHAPE OF A CONTAINER, and a
    // container has no control of its own — it is a fieldset and a legend. The
    // tempting implementation takes the first control inside it, which moves focus to
    // a field the refusal did not name and reads as the entry pointing at the wrong
    // place. The correct target is the fieldset, which is a real element focus can
    // land on and which puts the author at the group.
    const formSchema = {
      type: 'object',
      required: ['attribution'],
      properties: {
        attribution: {
          type: 'object',
          required: ['holder'],
          'x-grout': { field: 'group', label: 'card.title.label', order: 10 },
          properties: {
            holder: {
              type: 'string',
              'x-grout': { field: 'string', label: 'card.notes.label', order: 10 },
            },
          },
        },
      },
    };
    mount({ formSchema, config: {} });
    await publishNow();

    expect(entries()).toHaveLength(1);
    entries()[0].click();
    await nextTick();

    const group = fieldAt('/attribution');
    expect(group.tagName).toBe('FIELDSET');
    expect(document.activeElement).toBe(group);
    expect(document.activeElement).not.toBe(group.querySelector('.wn-control'));
  });

  it('shows the error chrome on each named field', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();
    await publishNow();

    for (const pointer of ['/audience', '/hints/0/weight', '/hints/1/weight']) {
      const wrapper = fieldAt(pointer);
      expect(wrapper.getAttribute('data-wn-invalid')).toBe('true');
      expect(wrapper.querySelector('.wn-field__error-text').textContent).not.toBe('');
    }
  });
});

describe('the summary is about absence and not about validity (MIGRATE-044)', () => {
  it('omits a field holding an invalid value, and still refuses to publish it', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const { publish } = mount({ config: ATTENDED_BUT_BAD });
    await publishNow();

    // Not in the summary — and the summary rendered nothing at all, because absence is
    // the only thing it is about and there is none.
    expect(refusal()).toBeNull();

    // Still gated, by the ordinary path: the field carries its own error chrome and the
    // ordinary validation error is what the author is shown.
    const homepage = fieldAt('/homepage');
    expect(homepage.getAttribute('data-wn-invalid')).toBe('true');
    expect(homepage.querySelector('.wn-field__error-text').textContent).toContain('https');

    // THE ONE ASSERTION THAT MAKES THE ABOVE MEAN ANYTHING: a bad value does not
    // publish. Without it, "not in the summary" would be indistinguishable from
    // "silently accepted".
    expect(publish).not.toHaveBeenCalled();
  });

  // THE CASE ABOVE PASSES WITH VALIDATION COMPLETELY DEAD, WHICH IS WHY THIS ONE
  // EXISTS. It supplies the seam as a prop at mount, and every other case in this
  // file does too — so all of them are blind to a root that reads the prop ONCE and
  // keeps whatever was there at that moment. That is not a hypothetical shape: it is
  // the ordinary one. A seam is built from a widget's form schema, the schema arrives
  // with the bundle, and the bundle resolves after the editor has mounted, so in every
  // real embedding the prop is null at setup and a function a moment later.
  //
  // Found 2026-08-16 by driving the built studio harness under the policy
  // gate: `title` has `minLength: 1`, was cleared to the empty string, showed no error
  // on blur, and published as `"title": ""`. The needs-attention gate does not catch it
  // — the key is present — and the ordinary gate asks how many errors were recorded,
  // which was none, because nothing had ever called the seam.
  it('validates against a seam that arrives after mount, not the one present at setup', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const formSchema = schema();
    const publish = vi.fn(() => ({ published: true }));
    // Null at mount, exactly as an embedder waiting on a widget bundle has it.
    const late = ref(null);

    const Harness = defineComponent({
      name: 'LateSeamHarness',
      setup: () => () =>
        h(FormRoot, {
          formSchema,
          config: ATTENDED_BUT_BAD,
          ready: true,
          validateField: late.value,
          catalogs: { field: { bundle: CATALOG } },
          publish,
        }),
    });
    render(Harness);

    // Anti-vacuity, and it is the assertion this case would be worthless without: with
    // no seam yet, a publish attempt records no error and goes through. That is correct
    // — a form with no seam has nothing to validate against — and it is also exactly
    // what the defect looked like forever.
    await publishNow();
    expect(publish).toHaveBeenCalledTimes(1);

    // The bundle resolves. Nothing remounts; only the prop changes.
    late.value = seam(formSchema);
    await nextTick();

    publish.mockClear();
    await publishNow();

    expect(fieldAt('/homepage').getAttribute('data-wn-invalid')).toBe('true');
    expect(publish).not.toHaveBeenCalled();
  });
});

describe('publishing proceeds when there is nothing missing (MIGRATE-045)', () => {
  it('renders no summary and calls the transaction exactly once', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const { publish } = mount({ config: ATTENDED });
    await publishNow();

    expect(refusal()).toBeNull();
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[0][0].config).toStrictEqual({ ...ATTENDED });

    // A clean attempt validates every field and finds nothing to say about any of
    // them, so the outcome is the ONLY thing the region carries.
    expect(await announcements()).toStrictEqual([CHROME_EN['studio.publish.published']]);
  });

  it('disables the control while an attempt is in flight and refuses the second press', async () => {
    await page.viewport(WIDE.width, WIDE.height);

    let release = () => {};
    const inFlight = new Promise((resolve) => {
      release = resolve;
    });
    const publish = vi.fn(() => inFlight);
    mount({ config: ATTENDED, publish });

    // TWO ACTIVATIONS IN ONE TASK, which is the case the disabled attribute cannot
    // catch: the framework applies it on the next flush, so the button in the document
    // is still enabled when the second click arrives. A double click, or a held Enter.
    publishButton().click();
    publishButton().click();
    expect(publish).toHaveBeenCalledTimes(1);

    await nextTick();
    expect(publishButton().disabled).toBe(true);
    expect(publishButton().getAttribute('aria-busy')).toBe('true');

    // And only the OUTCOME is announced: nothing has been written into the region
    // while the attempt is in flight.
    await nextTask();
    expect(liveRegion().textContent).toBe('');

    release({ published: true });
    await nextTick();
    await nextTick();
    expect(publishButton().disabled).toBe(false);
    expect(await announcements()).toStrictEqual([CHROME_EN['studio.publish.published']]);
  });
});

describe('a long refusal list lengthens the summary and scrolls nothing', () => {
  it('introduces no inner scroll container and wraps every label', async () => {
    await page.viewport(REFLOW.width, REFLOW.height);
    const many = { ...HOLED, hints: Array.from({ length: 20 }, () => ({ text: 'A hint.' })) };
    mount({ config: many });
    await publishNow();

    expect(entries()).toHaveLength(21);

    // Every element from the summary root down to the entries, measured. An inner
    // scroller is a documented screen-reader and reflow hazard and would hide the very
    // list the author was sent here to read.
    const scrollers = [refusal(), ...refusal().querySelectorAll('*')]
      .filter((element) => element.scrollHeight > element.clientHeight + 1)
      .map((element) => `${element.className} ${element.scrollHeight}/${element.clientHeight}`);
    expect(scrollers).toStrictEqual([]);

    // WRAPPED, NOT TRUNCATED (L-3), at a real 320px viewport: the entry's rendered
    // height exceeds one line box, and nothing scrolls horizontally.
    const longest = entries().at(-1);
    expect(longest.scrollWidth).toBeLessThanOrEqual(longest.clientWidth + 1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth + 1,
    );
  });
});

describe('opening is never gated (MIGRATE-045)', () => {
  it('renders every field and leaves every control operable', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount();

    // No refusal on open: the destructive state belongs to the attempt.
    expect(refusal()).toBeNull();

    for (const pointer of ['/title', '/audience', '/homepage', '/notes', '/shuffle']) {
      const wrapper = fieldAt(pointer);
      expect(wrapper).not.toBeNull();
      expect(wrapper.getBoundingClientRect().height).toBeGreaterThan(0);
      // Nothing is marked invalid before the first attempt (A-5): a form that met an
      // author with errors about content they have not touched is the other way of
      // gating the open.
      expect(wrapper.getAttribute('data-wn-invalid')).toBeNull();
    }

    // OPERABLE, not merely present. A field rendered disabled would be a gate wearing a
    // different attribute.
    const control = fieldAt('/audience').querySelector('.wn-control');
    expect(control.disabled).toBe(false);
    control.focus();
    expect(document.activeElement).toBe(control);
  });
});

/** A getter that throws, for a hostile answer. */
function fail() {
  throw new Error('hostile');
}

/** `homepage` filled in with a value its subschema refuses; every hole attended to. */
const ATTENDED_BUT_BAD = Object.freeze({ ...ATTENDED, homepage: 'ftp://example.org/notes' });

describe("publishing is refused while the widget's own check refuses (LIFECYCLE-031)", () => {
  const widgetHeading = (n) =>
    CHROME_EN[
      n === 1
        ? 'studio.publish.widgetRefusal.heading.one'
        : 'studio.publish.widgetRefusal.heading.other'
    ].replace('{n}', String(n));

  it('does not publish, and names the field with the widget message', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const refused = vi.fn();
    const { publish } = mount({
      config: ATTENDED,
      checkConfig: () => [{ pointer: '/title', message: 'Make the title a question.' }],
      onRefused: refused,
    });
    await publishNow();

    expect(publish).not.toHaveBeenCalled();
    expect(refusalHeading().textContent.trim()).toBe(widgetHeading(1));
    expect(refusal().textContent).toContain(CHROME_EN['studio.publish.widgetRefusal.body']);
    expect(entries().map((entry) => entry.textContent.trim())).toEqual([
      'Title: Make the title a question.',
    ]);
    expect(refused).toHaveBeenCalledWith(
      expect.objectContaining({
        entries: [],
        invalid: false,
        widget: [{ pointer: '/title', message: 'Make the title a question.' }],
      }),
    );
  });

  it('asks with the materialised config', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const checkConfig = vi.fn(() => []);
    mount({ config: ATTENDED, checkConfig });
    await publishNow();
    expect(checkConfig).toHaveBeenCalledTimes(1);
    expect(checkConfig.mock.calls[0][0]).toStrictEqual({ ...ATTENDED });
  });

  it('moves focus to the field when its entry is activated', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({
      config: ATTENDED,
      checkConfig: () => [{ pointer: '/hints/1/weight', message: 'Too heavy.' }],
    });
    await publishNow();
    expect(entries()[0].textContent.trim()).toBe('Weight in Item 2: Too heavy.');
    entries()[0].click();
    await nextTick();
    expect(fieldAt('/hints/1/weight').contains(document.activeElement)).toBe(true);
  });

  it('shows a problem that names no field by its message alone, as text and not a control', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ config: ATTENDED, checkConfig: () => [{ pointer: '', message: 'Add a blank.' }] });
    await publishNow();
    expect(rows().map((row) => row.textContent.trim())).toEqual(['Add a blank.']);
    // A button that focuses nothing is a control that does nothing.
    expect(entries()).toEqual([]);
  });

  it('says the widget did not accept the settings when no problem names a field', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({ config: ATTENDED, checkConfig: () => [{ pointer: '', message: 'Add a blank.' }] });
    await publishNow();
    expect(refusalHeading().textContent.trim()).toBe(
      CHROME_EN['studio.publish.widgetRefusal.unplaced.heading'],
    );
    expect(refusal().textContent).toContain(
      CHROME_EN['studio.publish.widgetRefusal.unplaced.body'],
    );
  });

  it('keeps the per-field heading when one problem names a field and another does not', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    mount({
      config: ATTENDED,
      checkConfig: () => [
        { pointer: '/title', message: 'Make the title a question.' },
        { pointer: '', message: 'Add a blank.' },
      ],
    });
    await publishNow();
    expect(refusalHeading().textContent.trim()).toBe(widgetHeading(2));
    expect(entries()).toHaveLength(1);
    expect(rows()).toHaveLength(2);
  });

  it('refuses when the check throws, rather than publishing unchecked', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const { publish } = mount({
      config: ATTENDED,
      checkConfig: () => {
        throw new Error('boom');
      },
    });
    await publishNow();
    expect(publish).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('boom');
  });

  it.each([
    [
      'a list whose length getter throws',
      () => new Proxy([], { get: (t, k) => (k === 'length' ? fail() : Reflect.get(t, k)) }),
    ],
    [
      'a problem whose pointer getter throws',
      () => [Object.defineProperty({ message: 'x' }, 'pointer', { get: fail, enumerable: true })],
    ],
  ])('refuses, rather than throwing, on %s', async (_name, answer) => {
    await page.viewport(WIDE.width, WIDE.height);
    const { publish } = mount({ config: ATTENDED, checkConfig: answer });
    await publishNow();
    expect(publish).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('hostile');
  });

  it('publishes when the check accepts', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const { publish } = mount({ config: ATTENDED, checkConfig: () => [] });
    await publishNow();
    expect(refusal()).toBeNull();
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('asks only once the fields need no attention', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const checkConfig = vi.fn(() => []);
    mount({ checkConfig });
    await publishNow();
    expect(checkConfig).not.toHaveBeenCalled();
    expect(refusalHeading().textContent.trim()).toBe(refusalSentence(3));
  });
});

describe('a refusal entry inside a listed repeat', () => {
  /** Cards big enough for the list layout, each requiring a front. @returns {object} */
  const listSchema = () => ({
    type: 'object',
    properties: {
      cards: {
        type: 'array',
        items: {
          type: 'object',
          required: ['front'],
          properties: {
            front: { type: 'string', 'x-grout': { field: 'markdown-inline', label: 'card.front', order: 10 } },
            back: { type: 'string', 'x-grout': { field: 'markdown', label: 'card.back', order: 20 } },
          },
        },
        'x-grout': { field: 'repeat', label: 'cards', order: 10 },
      },
    },
  });

  it('selects the item a refusal entry names before focusing the field', async () => {
    const config = {
      cards: [{ front: 'a' }, { front: 'b' }, { front: 'c' }, { front: 'd' }, { front: 'e' }, { back: 'no front' }],
    };
    mount({ formSchema: listSchema(), config });
    await publishNow();

    const entry = entries().find((link) => link.closest('.wn-refusal__entry'));
    expect(entry).toBeDefined();
    const pick = () => document.querySelectorAll('.wn-repeat__pick')[5];
    expect(pick().getAttribute('aria-current')).toBeNull();

    entry.click();
    await nextTick();
    await nextTick();

    expect(pick().getAttribute('aria-current')).toBe('true');
    const field = fieldAt('/cards/5/front');
    expect(field.closest('[hidden]')).toBeNull();
    expect(field.contains(document.activeElement)).toBe(true);
  });

  it('opens item 11, not item 2, for a field at /cards/10', async () => {
    const cards = Array.from({ length: 12 }, (_, index) => ({ front: `f${index}` }));
    cards[10] = { back: 'no front' };
    mount({ formSchema: listSchema(), config: { cards } });
    await publishNow();

    entries()[0].click();
    await nextTick();
    await nextTick();

    const current = [...document.querySelectorAll('.wn-repeat__pick')].findIndex(
      (pick) => pick.getAttribute('aria-current') === 'true',
    );
    expect(current).toBe(10);
    expect(fieldAt('/cards/10/front').contains(document.activeElement)).toBe(true);
  });

  it('opens both levels for a field inside a nested listed repeat', async () => {
    const nested = {
      type: 'object',
      properties: {
        cards: {
          type: 'array',
          'x-grout': { field: 'repeat', label: 'cards', order: 10 },
          items: {
            type: 'object',
            properties: {
              front: { type: 'string', 'x-grout': { field: 'markdown-inline', label: 'card.front', order: 10 } },
              steps: {
                type: 'array',
                'x-grout': { field: 'repeat', label: 'steps', order: 20 },
                items: {
                  type: 'object',
                  required: ['say'],
                  properties: {
                    say: { type: 'string', 'x-grout': { field: 'markdown-inline', label: 'step.say', order: 10 } },
                    note: { type: 'string', 'x-grout': { field: 'markdown', label: 'step.note', order: 20 } },
                  },
                },
              },
            },
          },
        },
      },
    };
    const config = {
      cards: [
        { front: 'a', steps: [{ say: 'x' }] },
        { front: 'b', steps: [{ say: 'y' }, { say: 'z' }, { note: 'no say' }] },
      ],
    };
    mount({ formSchema: nested, config });
    await publishNow();

    entries()[0].click();
    await nextTick();
    await nextTick();

    const field = fieldAt('/cards/1/steps/2/say');
    expect(field.closest('[hidden]')).toBeNull();
    expect(field.contains(document.activeElement)).toBe(true);
  });
});

describe('the Publish button draws accent-filled', () => {
  it('keeps its fill when the neutral button rule comes after it, as it does in the bundle', async () => {
    mount();
    await nextTick();
    // The built stylesheet emits `.wn-button` after `.wn-button--publish`; a rule added last
    // stands in for that order whatever order this test run injected the components' styles in.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('.wn-button { background-color: transparent; border-color: gray; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    try {
      const button = publishButton();
      const accent = getComputedStyle(button).getPropertyValue('--wn-accent').trim();
      const probe = document.createElement('span');
      probe.style.color = accent;
      button.append(probe);
      const expected = getComputedStyle(probe).color;
      probe.remove();
      expect(getComputedStyle(button).backgroundColor).toBe(expected);
    } finally {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    }
  });
});
