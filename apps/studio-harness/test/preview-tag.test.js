// The tag the Flashcard bundle resolves, and whether it is still the tag the editor gets.
//
// UNDER THE `node` PROJECT, ON `./select-bundle.test.js`'S AND `./open-and-publish.test.js`'S
// TERMS: EVERY CLAIM HERE IS A CLAIM ABOUT A RETURNED VALUE. Not that an import ran, not
// that a function was called, not that a line of template says what it said yesterday — the
// value the loader yields, carried through the resolution the component performs, compared
// against the value the widget's own module publishes.
//
// WHY THAT IS THE WHOLE POINT OF THE FILE (D-22). `apps/studio-harness` has been resolving
// the Flashcard's element module — roughly fifty kilobytes in its own chunk — solely to read
// a suggested tag name that nothing consumed. This phase gives that import a consumer, and a
// test that asserted the import HAPPENS would have passed just as well before the consumer
// existed as after. So the assertion is about travel: the loader's value, the editor's prop,
// and the same string in both.
//
// WHAT THIS FILE CANNOT SEE, SAID PLAINLY RATHER THAN LEFT AS A GAP. The last hop —
// `v-bind="previewProps"` on `<FormRoot>` in `Harness.vue` — is inside a single-file
// component's template, which the node project does not compile and a source-text walk
// cannot parse (an earlier change measured that, and `src/bundle.js` carries the finding). It is covered
// instead by `packages/conformance/tests/studio-preview-a11y.spec.js`, which loads the built
// page with this bundle selected and finds the panel or does not. The two controls were run
// as a pair and both were observed red; see this plan's summary.
//
// IT DRIVES THE REAL LOADER AND THE REAL RECORDS, unlike `./select-bundle.test.js`, whose
// stand-in set is right for a test of a LOOKUP. The question here is what one specific
// vendor's module yields, so a stand-in would be asserting agreement between two things this
// file wrote.

import { describe, expect, it } from 'vitest';
import { resolveBundle } from '@webnubs/editor/open';
import { BUNDLES } from '../src/bundle-set.js';
import { HOST_EXPECTED_ATTRIBUTE, plantHostExpected, previewPropsFor } from '../src/preview.js';
import { HOST_EXPECTED_ATTRIBUTE as SUBSTRATE_ATTRIBUTE } from '../../../packages/widget-base/src/codes.js';

/**
 * Resolve a bundle record the way `Harness.vue` does and hand the result to the same
 * function the component hands it to.
 *
 * @param {string} name
 * @returns {Promise<{state: string, props: {previewTag?: string}}>}
 */
async function editorPreviewProps(name) {
  const record = BUNDLES[name];
  const resolved = await resolveBundle(record.load, record.artifact);
  return {
    state: resolved.state,
    props: previewPropsFor(record.preview, resolved.bundle, record.envelope.metadata),
  };
}

describe('the preview reaches one bundle and not the other', () => {
  it("the flashcard bundle's tag reaches the preview prop", async () => {
    // THE WIDGET'S OWN MODULE IS THE SOURCE OF TRUTH FOR THE NAME, imported here directly
    // rather than transcribed. A literal written into this file would agree with itself
    // forever, including on the day the vendor renames its element.
    const { suggestedTagName } = await import('../../../widgets/flashcard/src/index.js');
    expect(suggestedTagName).toMatch(/^[a-z][a-z0-9]*-[a-z0-9-]+$/);

    const { state, props } = await editorPreviewProps('flashcard');

    // ANTI-VACUITY: a bundle that failed to resolve produces no preview prop, correctly,
    // and the absence assertion further down would then pass for the wrong reason on the
    // OTHER bundle too. Establish that this one actually resolved before reading anything
    // off it.
    expect(state).toBe('ready');

    expect(props.previewTag).toBe(suggestedTagName);
    // Stated separately because `toBe` against a value that had itself gone empty would be
    // two empty strings agreeing, which is what a loader returning `undefined` through a
    // `?? ''` looks like.
    expect(props.previewTag).not.toBe('');

    // THE ATTRIBUTION BLOCK TRAVELS WITH IT, and this deck is exactly the case that makes
    // it matter: card 2 carries an image, so the preview's whole-document check refuses the
    // deck outright unless it can see the entry that attributes that address. Asserting the
    // JOIN rather than the presence of a key — a `metadata` that arrived empty would be a
    // prop delivered and a check still failing.
    expect(props.metadata.assets.map((asset) => asset.source)).toContain(
      BUNDLES.flashcard.envelope.widgets[0].config.cards.find((card) => card.image !== undefined)
        .image.src,
    );
  });

  it('gives the prompt-card bundle no preview prop at all, not an empty one', async () => {
    const { state, props } = await editorPreviewProps('prompt-card');

    expect(state).toBe('ready');

    // THE ABSENCE IS THE ASSERTION (V-1, D-29). `FormRoot` defaults `previewTag` to `''`,
    // so passing the empty string would draw nothing and look identical on screen — and
    // would make "declares no preview" and "declares a preview whose name is blank" the
    // same value. `v-bind` spreads own keys, so a missing key is a prop the editor never
    // receives.
    expect(Object.hasOwn(props, 'previewTag')).toBe(false);
    expect(Object.keys(props)).toStrictEqual([]);
  });

  it('resolves a tag for the fixture bundle and still declines to preview it', async () => {
    // THE DECLINE IS A DECISION AND NOT A CONSEQUENCE OF HAVING NOTHING TO SHOW. Both
    // loaders yield a tag name; only one record asks for it to be mounted. Without this
    // case, deleting `preview: true` from the flashcard record and deleting the fixture's
    // element resolution would produce the same green run, and only one of those is the
    // behaviour D-29 describes.
    const record = BUNDLES['prompt-card'];
    const resolved = await resolveBundle(record.load, record.artifact);

    expect(typeof resolved.bundle.tagName).toBe('string');
    expect(resolved.bundle.tagName).not.toBe('');
    expect(record.preview).toBe(false);
    expect(previewPropsFor(true, resolved.bundle, null)).toStrictEqual({
      previewTag: resolved.bundle.tagName,
      metadata: null,
    });
  });

  it('supplies no preview prop before the bundle has resolved', async () => {
    // `Harness.vue` renders the editor in every state, so this is asked once with a null
    // bundle. Handing the panel `undefined` would put the string "undefined" through
    // `document.createElement`.
    expect(previewPropsFor(true, null)).toStrictEqual({});
    expect(previewPropsFor(true, {})).toStrictEqual({});
  });
});

describe('the page says a host was expected, and the application is what says it', () => {
  it('plants the marker only for a bundle that declares a preview', () => {
    const document = recordingDocument();

    expect(plantHostExpected(document, BUNDLES['prompt-card'].preview)).toBe(false);
    expect(document.attributes).toStrictEqual({});

    expect(plantHostExpected(document, BUNDLES.flashcard.preview)).toBe(true);
    expect(document.attributes).toStrictEqual({ [HOST_EXPECTED_ATTRIBUTE]: '' });
  });

  it('spells the attribute the substrate reads', () => {
    // THE THIRD COPY OF THE STRING, CHECKED THE WAY THE SECOND ONE IS.
    // `packages/viewer/test/marker.test.js` asserts the viewer's literal against the
    // substrate's; this does the same for the application's. The import is by relative path
    // because `@webnubs/widget-base` is not a dependency of this application and must not
    // become one — the attribute is a page-level convention taken from the specification,
    // and a third-party embedder gets it from there rather than from a package. Same
    // test-only edge `widgets/*/test/export-contract.test.js` takes for the same reason.
    expect(HOST_EXPECTED_ATTRIBUTE).toBe(SUBSTRATE_ATTRIBUTE);
  });

  it('does nothing, and says so, when handed something that is not a document', () => {
    // Total by construction: this runs before the mount, so a throw here would take out the
    // page the marker exists to make debuggable.
    for (const notADocument of [null, undefined, {}, { documentElement: null }, 'document']) {
      expect(plantHostExpected(notADocument, true)).toBe(false);
    }
  });
});

/**
 * A document that records what was set on its root rather than having one.
 *
 * D-24's discipline in the shape this project needs it here: the evidence is read back off
 * the object that received the write, so a function that decided correctly and wrote nothing
 * is distinguishable from one that wrote.
 *
 * @returns {{attributes: Record<string, string>, documentElement: {setAttribute: Function}}}
 */
function recordingDocument() {
  const attributes = {};
  return {
    attributes,
    documentElement: {
      setAttribute: (name, value) => {
        attributes[name] = value;
      },
    },
  };
}
