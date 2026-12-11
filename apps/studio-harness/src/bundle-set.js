// The closed set of widget bundles this application can open, and the one place an
// address is written down.
//
// WHY THIS IS A MODULE AND NOT THE TOP OF `main.js`, WHICH IS WHERE IT USED TO LIVE.
// `main.js` mounts an application, so it statically imports a single-file component and
// cannot be loaded by anything without a document — which made every value below
// unreachable from a test. That is the same argument `./select-bundle.js` already carries
// one line down from where these records used to sit: a fact worth asserting is a fact
// nothing in a file that mounts an application can be. The set is now asserted rather than
// only exercised, and `main.js` is left holding the mount and nothing else.
//
// A WIDGET BUNDLE IS REACHED BY A RELATIVE SPECIFIER, WHICH IS THE POINT RATHER THAN
// AN INCONVENIENCE. `packages/migrate/test/fixtures/widget/` is not a workspace member
// and is not published; it is a widget vendor's artifact standing in for a third party,
// and importing it by path is what a bundler resolves at BUILD time. `widgets/flashcard/`
// is reached the same way and for the same reason — it is a widget whose distribution
// publishes a form schema, a field catalog and an element, and this application resolves
// those three exactly as a studio would resolve a vendor's. Nothing here assembles an
// address at runtime, and nothing in `@webnubs/studio-editor` does either — a schema is
// data that arrived with a widget, and a host that let one name code to load would have
// put code and content on the same side of the line this protocol exists to keep them on
// opposite sides of.
//
// THE BUNDLE IS RESOLVED THROUGH A LOADER FUNCTION rather than imported at the top of
// `Harness.vue`, so that the loading state is a state a person actually meets: a static
// import would have the whole bundle in hand before the first frame, and the busy
// indicator and the skeleton would be code nobody has ever seen run.
//
// ── TWO BUNDLES, AND THE SECOND ONE DOES NOT DISPLACE THE FIRST ──
//
// The fixture bundle is what this application opens when nothing selects otherwise, and
// that default is load-bearing rather than habit: `packages/conformance/tests/studio-*.spec.js`
// drive THIS page for the policy and accessibility gates, through the migration notice,
// the repeat group and the publish refusal that the fixture's four schema revisions
// produce. A second bundle that replaced it would take those two gates with it.
//
// SO THE FLASHCARD IS ADDED AS A SELECTABLE SECOND, and the selection is a KEY rather
// than an address — `?bundle=flashcard` names one of a closed set written below, exactly
// as a content envelope names WHICH configured origin and never WHAT origin. A name
// nobody configured resolves to the default and says so once, to the console, where an
// operator is: the toolbar already carries the identifier of the bundle that actually
// loaded, which is what a person checks first when a demonstration shows the wrong thing.
//
// ── ONE BUNDLE DECLARES A PREVIEW AND ONE DOES NOT (D-29) ──
//
// `preview: true` on a record is what puts the widget on the editor's stage, and the
// Flashcard's is the only one. The absence on the other record is TOTAL and it is
// load-bearing: `packages/conformance/tests/studio-a11y.spec.js` navigates with no query
// string, so the default bundle loads, and that spec's shadow-root census asserts zero
// while its node floors were calibrated against exactly that page. The fixture element
// would also be the wrong subject — it takes its content from an ATTRIBUTE rather than
// from a configuration property, so the studio, which delivers `config`, would mount it
// and watch it draw an empty heading.

import promptCardContent from '../../../packages/migrate/test/fixtures/widget/content/v1.json';
import promptCardCatalog from '../../../packages/migrate/test/fixtures/widget/authoring/en.json';
import flashcardCatalog from '../../../widgets/flashcard/authoring/en.json';

/**
 * The deck the Flashcard bundle opens, and the address the one image is attributed at.
 *
 * THE ADDRESS IS UNREACHABLE ON PURPOSE (`.invalid`, RFC 2606). Nothing on this screen
 * loads an asset — the asset-reference field renders the address and the picker that will
 * one day replace typing it — so an address that resolved would be an outbound request a
 * demonstration has no reason to make. What the value has to satisfy is FORM-024's scheme
 * rule and ENVELOPE-030's join, and it satisfies both.
 */
const DECK_IMAGE = 'https://assets.webnubs.invalid/flashcard/leaf-cross-section.png';

/**
 * The two bundles this application can open, as a closed set.
 *
 * KEYED BY A NAME AND NEVER BY AN ADDRESS. Every address this application knows sits
 * inside one of these records, written down at build time. `./select-bundle.js` is what
 * turns a name from the page's own query string into one of them, and it lives in its own
 * module because a name arriving from outside this process is used to INDEX this object —
 * a fact worth asserting, and one nothing in a file that mounts an application can be.
 */
export const BUNDLES = Object.freeze({
  /**
   * The fixture vendor's prompt card, at revision 1.
   *
   * THE CONTENT IS AT REVISION 1, DELIBERATELY. It is the oldest document in the corpus,
   * so the chain that opens it is three steps long, the last of them lossy, and the notice
   * has something real to report. A demonstration that opened content already at the
   * current revision would render no notice at all, correctly, and demonstrate nothing.
   */
  'prompt-card': Object.freeze({
    /** What the could-not-be-built state names. A protocol fact: never a host path. */
    artifact: '@webnubs/prompt-card-fixture@4.0.0',
    /**
     * NO PREVIEW, AND THE FALSE IS WRITTEN OUT RATHER THAN LEFT ABSENT.
     *
     * Two reasons, and the second is the one a reader would otherwise supply wrongly for
     * themselves. The default screen's structure is asserted by a conformance spec that
     * navigates here with no query string; a preview drawn unasked would fire that spec's
     * shadow-root census and de-calibrate its node floors, three coupled changes taken on
     * silently. And this widget is the wrong SUBJECT anyway: `element.js` reads its
     * content from a `prompt` ATTRIBUTE and never from a configuration property, so a
     * studio delivering `config` would mount it correctly and watch it render an empty
     * heading — a preview that looks broken because the preview is right.
     */
    preview: false,
    title: 'Prompt card',
    widgetId: 'prompt-card-1',
    fieldCatalog: promptCardCatalog,
    /**
     * The envelope this bundle opens.
     *
     * ASSEMBLED HERE RATHER THAN STORED AS A FIXTURE, because the fixture corpus is
     * content — the `config` of one widget entry — and not envelopes. `configVersion: 1`
     * is the declared revision (ENVELOPE-029), and it is what makes the chain three steps
     * long.
     *
     * `module.url` and `module.integrity` are what a real envelope pins. This application
     * resolves neither: it has no server to verify a hash against, and `src/bundle.js`
     * says so plainly rather than implying a check it does not make.
     */
    envelope: {
      schemaVersion: 1,
      contentInstanceId: 'studio-harness-demo',
      widgets: [
        {
          widgetId: 'prompt-card-1',
          module: {
            url: 'https://cdn.webnubs.invalid/prompt-card/4.0.0/element.js',
            integrity: 'sha384-0000000000000000000000000000000000000000000000000000000000000000',
          },
          config: promptCardContent,
          configVersion: 1,
        },
      ],
      requiredCapabilities: [],
      metadata: { title: 'Photosynthesis', assets: [] },
    },
    load: loadPromptCardBundle,
  }),

  /**
   * The reference Flashcard, whose published schema is the one that pushes on this form
   * library: a repeatable group, BOTH Markdown tiers in one item, and an asset reference
   * nested inside the repeat rather than at deck level.
   *
   * THE CONTENT OPENS AT THE CURRENT REVISION AND THE CHAIN IS EMPTY, and both halves of
   * that are the honest state of a widget at content schema revision 1 rather than a hole
   * in this record. The Flashcard publishes no migrations entry point because it has no
   * earlier revision to migrate from; MIGRATE-028 makes an empty chain something the
   * runner reports as nothing at all rather than as a step that did no work, so this
   * bundle renders no migration notice — correctly. Inventing a record to make one appear
   * would be inventing a revision of a schema nobody published.
   */
  flashcard: Object.freeze({
    artifact: '@webnubs/widget-flashcard@0.0.0',
    /**
     * THE ONE BUNDLE THAT DECLARES A PREVIEW, AND WHAT THAT DECLARATION BUYS.
     *
     * It is what makes `Harness.vue` hand the editor a tag to mount, and it is also what
     * makes this application plant `data-webnubs-host-expected` on the document element.
     * The two travel together deliberately: the marker's whole job is to make a widget
     * whose host discovery went unanswered say so, and there is no widget on the page to
     * say it unless a preview mounted one.
     */
    preview: true,
    title: 'Flashcard deck',
    widgetId: 'flashcard-1',
    fieldCatalog: flashcardCatalog,
    /**
     * A deck that VALIDATES, and one whose image is attributed.
     *
     * A valid deck is the one worth opening here: the demonstration is the authoring path
     * end to end, so it has to be possible to reach a clean publish — and the conditional
     * that makes a description required is then something an author can PROVE to
     * themselves by clearing the description and watching the gate refuse, rather than
     * something the seed content already broke for them.
     *
     * `metadata.assets` CARRIES THE JOIN AND IS NOT DECORATION. FORM-025 and ENVELOPE-030
     * make an asset reference valid only when some attribution entry names the same
     * address in `source`; `Harness.vue` hands this block to the validation seam, so an
     * envelope without it reports a false absence on a field the author filled in
     * correctly.
     */
    envelope: {
      schemaVersion: 1,
      contentInstanceId: 'studio-harness-deck',
      widgets: [
        {
          widgetId: 'flashcard-1',
          module: {
            url: 'https://cdn.webnubs.invalid/flashcard/0.0.0/element.js',
            integrity: 'sha384-0000000000000000000000000000000000000000000000000000000000000000',
          },
          config: {
            cards: [
              {
                id: 'inputs',
                front: 'What does a leaf take in **from the air**?',
                back: [
                  'Carbon dioxide, through the **stomata** on the underside.',
                  '',
                  '- Water arrives from the roots.',
                  '- Oxygen leaves by the same pores.',
                ].join('\n'),
              },
              {
                id: 'anatomy',
                front: 'Where in the leaf does most of the work happen?',
                back: 'In the *palisade* layer, whose cells are packed with chloroplasts.',
                image: DECK_IMAGE,
                alt: 'A cross-section of a leaf, with an arrow entering through one open stoma.',
              },
              {
                id: 'products',
                front: 'What comes out?',
                back: 'Glucose, which the plant keeps, and oxygen, which it releases.',
              },
            ],
          },
          configVersion: 1,
        },
      ],
      requiredCapabilities: [],
      metadata: {
        title: 'Photosynthesis review',
        assets: [{ source: DECK_IMAGE, title: 'Leaf cross-section' }],
      },
    },
    load: loadFlashcardBundle,
  }),
});

/** What opens when nothing selects otherwise. See this file's header for why it is fixed. */
export const DEFAULT_BUNDLE = 'prompt-card';

/**
 * Resolve the fixture widget's two entry points and its schema.
 *
 * THE TWO ENTRY POINTS ARE RESOLVED SEPARATELY, which is MIGRATE-009's split observed
 * rather than described: the records live on `./migrations` and the element on `.`, and
 * a host's RENDER path resolves only the second. This is an authoring path, so it
 * resolves both — and it is the only place in this application that resolves the first.
 *
 * @returns {Promise<{formSchema: object, migrations: ReadonlyArray<object>, tagName: string}>}
 */
export async function loadPromptCardBundle() {
  const [schemaModule, migrationsModule, elementModule] = await Promise.all([
    import('../../../packages/migrate/test/fixtures/widget/schemas/v4.form-schema.json'),
    import('../../../packages/migrate/test/fixtures/widget/migrations.js'),
    import('../../../packages/migrate/test/fixtures/widget/element.js'),
  ]);

  return {
    formSchema: schemaModule.default,
    migrations: migrationsModule.migrations,
    tagName: elementModule.TAG_NAME,
  };
}

/**
 * Resolve the Flashcard's schema and element, and report the chain it has.
 *
 * THE EMPTY CHAIN IS WRITTEN OUT HERE RATHER THAN RESOLVED FROM A RECORDS ENTRY POINT,
 * because there is no records entry point to resolve: this widget is at content schema
 * revision 1 and has published no earlier one. An empty array is what MIGRATE-009's split
 * looks like on the side of a widget that has nothing to migrate — `src/bundle.js` refuses
 * a bundle whose records entry published no array at all, and that refusal is about a
 * PACKAGING fault, which this is not.
 *
 * THE ELEMENT IS RESOLVED AND THEN RENDERED, WHICH IT WAS NOT UNTIL AN EARLIER CHANGE. This comment
 * used to say that nothing on this screen rendered it, and the resolution was justified on
 * the fixture's terms alone: a studio's authoring path resolves the module a host would
 * install, and a bundle that resolved only the schema would be demonstrating half of one.
 * That reasoning still holds, and it is no longer the only reason — the tag this returns
 * is what the editor's preview panel mounts on its stage, so the roughly fifty-kilobyte
 * chunk this import buys now has a consumer. If the preview is ever removed, this import
 * goes with it rather than being left paying for nothing. It is reached through the
 * widget's own entry point, so what arrives is what a host resolves, and it lands in a
 * chunk that no page loads unless this bundle was selected.
 *
 * @returns {Promise<{formSchema: object, migrations: ReadonlyArray<object>, tagName: string}>}
 */
export async function loadFlashcardBundle() {
  const [schemaModule, elementModule] = await Promise.all([
    import('../../../widgets/flashcard/form-schema.json'),
    import('../../../widgets/flashcard/src/index.js'),
  ]);

  return {
    formSchema: schemaModule.default,
    migrations: [],
    tagName: registerWidget(elementModule),
  };
}

/**
 * Register a resolved widget module's element and return the name it is registered under.
 *
 * THE HOST HAS TO DO THIS AND THE WIDGET MUST NOT. `widgets/flashcard/src/index.js` calls
 * `customElements.define` nowhere and says at length why: MODULE-019 makes the resolved
 * tag name host-determined, so a module that registered itself would take a name that is
 * not its to take. What the module publishes is a SUGGESTION, and an application that
 * forwarded that suggestion to the editor without registering anything would hand the
 * preview a name no registry has ever heard of — which the panel reports, correctly, as a
 * definition that never became available. A preview that says the widget never arrived,
 * on a page where the widget did arrive, is the exact wrong-but-plausible screen this
 * phase exists to prevent.
 *
 * THE SUGGESTION IS TAKEN VERBATIM, WITH NO DISCRIMINATOR. `packages/conformance`'s host
 * appends a short hash of the PINNED MODULE URL, because it resolves modules by URL and
 * two pinned builds of one widget must not collide in one registry. This application
 * resolves no URL — the specifier is relative and the bundler settles it at build time —
 * so there is no second build to distinguish from and no value to derive a discriminator
 * out of that would not be invented. Taking the suggestion is a host determination; what
 * MODULE-019 forbids is content, style selectors and conformance assertions REFERENCING
 * the resolved name, and none of them do.
 *
 * IDEMPOTENT, AND GUARDED ON THE REGISTRY EXISTING AT ALL. `customElements.define` throws
 * `NotSupportedError` on a second call for one name, and a loader is called once per page
 * today but is not owed that by anything. The registry is absent under the node test
 * project, where this function is called for its RETURN VALUE and the definition is not
 * the question; returning the name there rather than throwing is what lets the value be
 * asserted without a document.
 *
 * @param {{suggestedTagName?: unknown, WidgetClass?: unknown}} elementModule
 * @returns {string} The name the editor's preview should mount.
 */
function registerWidget(elementModule) {
  const { suggestedTagName, WidgetClass } = elementModule ?? {};
  const registry = globalThis.customElements;

  if (
    registry !== undefined &&
    typeof WidgetClass === 'function' &&
    registry.get(suggestedTagName) === undefined
  ) {
    registry.define(suggestedTagName, WidgetClass);
  }

  return suggestedTagName;
}
