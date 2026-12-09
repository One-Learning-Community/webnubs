// What this application hands the viewer, as data rather than as a boot sequence.
//
// EVERYTHING THE VIEWER NEEDS IS BUILT HERE AND NOTHING IS BUILT INSIDE THE VIEWER. That
// is not an arrangement of this file's own choosing — `createViewer` has no default for an
// origins table, no default for a capacity, and no way to reach an environment variable, so
// an embedder either supplies these or has no viewer. This module is what supplying them
// looks like for one page.
//
// IT IS SEPARATE FROM `main.js` FOR THE REASON `apps/studio-harness/src/open-content.js` IS
// SEPARATE FROM ITS COMPONENT: every property worth asserting about a configuration is a
// property of a returned object — which origin a module resolved through, whether the two
// instances got two identifiers, whether the declared capacity reached the adapter — and
// none of them needs a document. `test/config.test.js` runs in the fast project against
// this file. The visual half is asserted against the same viewer in
// `packages/viewer/test/browser/`, in a real engine, where it belongs.
//
// ── NO ORIGIN IS WRITTEN DOWN HERE EITHER ──
//
// `originsFrom` takes the page's own address and derives the bases from it. A harness that
// wrote down a development server's address instead would be the one place in this
// repository that knows where anything is served from, and it would be the place a
// copy-and-paste later took it from — which is why the check for one in
// `test/config.test.js` reads this file as text and why this paragraph does not spell an
// example out. The mirror base is derived the same way and points at the same bytes, which
// is what makes selecting it a configuration change rather than a code path.

/**
 * The runtime modules this host supplies to every widget it loads, and the file each
 * specifier resolves to under `vendor/`.
 *
 * ── THE HOST SUPPLIES THESE. THE WIDGET MODULE DOES NOT CARRY THEM ──
 *
 * The widget substrate is ONE MEMBER of this set and the Markdown parser is another, so the
 * table is named after the arrangement rather than after either member. `MODULE-022` and
 * `MODULE-023` are that arrangement: a widget declares the specifiers it expects a host to
 * supply and carries none of them, and the host decides what each one resolves to.
 *
 * `MODULE-001` makes one copy per page the property rather than one copy per widget, and an
 * import map is the mechanism. This table is therefore duplicated across THREE places on
 * purpose — here; in `scripts/prepare-artifacts.mjs`, which builds one file per row into
 * `public/vendor/`; and in `index.html`, which maps one specifier per row onto it. No two of
 * them can be derived from the third — one runs in Node before the build and one is static
 * markup a browser parses before any script runs — so `test/config.test.js` asserts all
 * three agree instead. How many rows there are is deliberately not written down in this
 * comment: a stale count is how the next reader learns the wrong thing from the right file.
 *
 * THE MATHS ENTRY POINT IS NOT HERE, AND ITS ABSENCE IS A DECISION. A host that wants maths
 * opts in; supplying it by default puts hundreds of kilobytes on every page that renders any
 * Markdown at all. `test/config.test.js` asserts the absence, so it stays a decision rather
 * than becoming an omission somebody helpfully corrects.
 *
 * A ROW WHOSE FILE IS MISSING FAILS AS A BARE SPECIFIER THAT RESOLVES NOWHERE, inside a
 * blob-imported module, which is the least legible failure available on this page. That is
 * why the drift check exists at all.
 *
 * @type {ReadonlyArray<{specifier: string, file: string, resolvedFrom: 'self' | 'lit'}>}
 */
export const HOST_PROVIDED_MODULES = Object.freeze([
  Object.freeze({ specifier: 'lit', file: 'lit.js', resolvedFrom: 'self' }),
  Object.freeze({ specifier: 'lit-html', file: 'lit-html.js', resolvedFrom: 'lit' }),
  Object.freeze({ specifier: 'lit-element', file: 'lit-element.js', resolvedFrom: 'lit' }),
  Object.freeze({
    specifier: '@lit/reactive-element',
    file: 'lit-reactive-element.js',
    resolvedFrom: 'lit',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base',
    file: 'widget-base.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/lit',
    file: 'widget-base-lit.js',
    resolvedFrom: 'self',
  }),
  // The Lit-free per-nub plumbing: state calls under a deadline, the single-answer keyboard,
  // catalog text. Every subpath widget-base exports has a row, and `test/config.test.js`
  // reads the package's export list to hold it there.
  Object.freeze({
    specifier: '@webnubs/widget-base/state',
    file: 'widget-base-state.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/text',
    file: 'widget-base-text.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/keys-single',
    file: 'widget-base-keys-single.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/slots',
    file: 'widget-base-slots.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/attempts',
    file: 'widget-base-attempts.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/drag',
    file: 'widget-base-drag.js',
    resolvedFrom: 'self',
  }),
  // ── THE MARKDOWN PARSER, SUPPLIED THE WAY THE SUBSTRATE IS ──
  //
  // A widget that renders a rich-text field imports `@webnubs/markdown` as a bare specifier
  // and never bundles it, for the reason it never bundles `lit`: the tokenizer configuration
  // that disables raw markup is worth exactly one copy per page, and a widget carrying its
  // own copy is a widget whose parser nobody audited. The tier table is a SECOND specifier
  // rather than a re-export, so a widget that only needs to know which tier a field is does
  // not pull the tokenizer in behind it.
  Object.freeze({ specifier: '@webnubs/markdown', file: 'markdown.js', resolvedFrom: 'self' }),
  Object.freeze({
    specifier: '@webnubs/markdown/tiers',
    file: 'markdown-tiers.js',
    resolvedFrom: 'self',
  }),
]);

/**
 * Where `prepare-artifacts.mjs` puts the modules above, relative to the published document.
 */
export const VENDOR_DIR = 'vendor';

/**
 * The widget modules this page installs, and where each is served from relative to the
 * published document.
 *
 * TWO MODULES RATHER THAN ONE, AND THE SECOND ONE IS WHAT MAKES THE IMPORT MAP ABOVE A
 * DEMONSTRATION RATHER THAN AN ASSERTION. A page carrying one module cannot show that ten
 * widgets share one substrate: one copy and per-widget copies are the same page when there
 * is one widget. Two independently built modules, externalising the same specifiers and
 * resolving them through the same map, is the smallest arrangement in which MODULE-001's
 * one-copy-per-page property is observable — both elements extend the SAME
 * `ReactiveElement`, and a second copy of the substrate would break `instanceof` across
 * them while every version range still agreed.
 *
 * `name` IS A KEY AND NEVER AN ADDRESS. `scripts/prepare-artifacts.mjs` keys the built
 * artifact it copies in by this name, and an activity below names the module it is an
 * instance of by the same one, so nothing in this table has to be repeated at a call site.
 *
 * @type {ReadonlyArray<{name: string, path: string}>}
 */
export const WIDGET_MODULES = Object.freeze([
  Object.freeze({ name: 'mcq', path: 'widgets/webnubs-widget-mcq.js' }),
  Object.freeze({ name: 'flashcard', path: 'widgets/webnubs-widget-flashcard.js' }),
  // THE HOST CONFORMANCE PROBE, AND IT IS NOT PART OF THE DEMONSTRATION DECK.
  //
  // `host-conformance.html` mounts it; `index.html` does not, and the deck's content is
  // unchanged by its presence. It is installed here rather than served as a loose file
  // because the whole point of pointing the host tier at this application is to grade the
  // REAL install path — verified digest, manifest lookup, blob-URL evaluation — rather than
  // a shortcut that would prove nothing about the viewer.
  //
  // IT NEEDS NO BUILD, unlike the two above. The probe imports nothing at all (that is a
  // property `packages/conformance/test/host-probe-shape.test.js` asserts over its bytes),
  // so the artifact and the source are the same file and `prepare-artifacts.mjs` copies it
  // straight from the conformance package's fixtures.
  Object.freeze({ name: 'host-probe', path: 'widgets/grout-host-probe.js' }),
]);

/**
 * The install record the preparation step writes beside the widget.
 *
 * FETCHED AT BOOT RATHER THAN COMPILED IN, because its content is a DIGEST of bytes that do
 * not exist until the widget has been built. A digest written into source is a digest
 * somebody has to remember to update, and the failure mode of forgetting is a page where
 * every widget is refused for a reason that looks like corruption.
 */
export const INSTALL_RECORD_PATH = 'install-record.json';

/**
 * Where the deck's one image is served from, relative to the published document.
 *
 * COPIED IN BY THE PREPARATION STEP alongside the widget modules, from `media/` at the
 * application root, because `public/` is rebuilt from scratch on every run.
 */
export const DECK_IMAGE_PATH = 'media/leaf-cross-section.svg';

/**
 * Everything this page renders, as authored content.
 *
 * ── THE TWO QUESTIONS ARE TWO INSTANCES OF ONE MODULE, AND THAT IS STILL THE POINT ──
 *
 * One pinned URL is imported once and one element is registered once, and the two questions
 * are then two instances of it — so the page demonstrates the registration cache, the
 * per-instance context derivation, and the two keyboard patterns at the same time. THE
 * FIRST IS SINGLE-ANSWER AND THE SECOND IS MULTIPLE-ANSWER, deliberately, because those are
 * the two incompatible keyboard surfaces (`UI-SPEC` K-2 and K-4) and a person tabbing
 * through this page is meant to feel the difference rather than read about it.
 *
 * ── THE DECK IS A THIRD MOUNT POINT FROM A SECOND MODULE, AND IT COSTS THE FIRST THREE
 *    NOTHING ──
 *
 * This file used to argue that a page carrying two different widgets would demonstrate none
 * of those three. That argument was about REPLACING the pair, and it stands: replace them
 * and the registration cache has nothing to cache, the context table has one entry per
 * module, and one keyboard surface is on screen. The pair is therefore untouched and the
 * deck is ADDED, which buys the three properties one module cannot show at all — one
 * substrate shared across two independently built modules (`MODULE-001`), two installed
 * digests in one manifest, and the host's own live region carrying announcements from a
 * widget that owns none of its own (`A11Y-004`, `A11Y-005`).
 *
 * ── THE DECK'S CONTENT IS WHAT THE FLASHCARD'S PUBLISHED SCHEMA REQUIRES, NOT A SKETCH ──
 *
 * Every card carries the `id` the schema makes required — learner state stores identifiers
 * rather than content, so a card's identity survives an author rewriting its front — and the
 * card that carries an image carries the description `dependentSchemas` makes conditionally
 * required with it. A deck missing either is a deck no author could have published, and this
 * page would be demonstrating the widget's error state rather than the widget.
 *
 * @param {string} href The document's own address. The deck's image is reached through an
 *   address derived from it, for the reason `originsFrom` is: an address written down here
 *   would be the one place in this repository that knows where anything is served from.
 * @returns {ReadonlyArray<{widgetId: string, module: string, config: object}>}
 */
function activitiesFor(href) {
  return Object.freeze([
    Object.freeze({
      widgetId: 'photosynthesis-inputs',
      module: 'mcq',
      config: {
        stem: 'Which single input does photosynthesis take **from the air**?',
        multipleAnswer: false,
        options: [
          { id: 'co2', label: 'Carbon dioxide', correct: true },
          { id: 'water', label: 'Water', correct: false },
          { id: 'glucose', label: 'Glucose', correct: false },
          { id: 'nitrogen', label: 'Nitrogen', correct: false },
        ],
        passThreshold: 1,
        // `from` is a THRESHOLD and carries `exclusiveMaximum: 1`, so the top band opens
        // below full marks and closes at 1.0 inclusive. A band authored at 1 would cover the
        // single point 1.0, which the schema refuses outright.
        feedbackBands: [
          { from: 0, feedback: 'Not yet. Only one of these is drawn from the air.' },
          { from: 0.5, feedback: 'Correct. The others come from the soil or are products.' },
        ],
        maxAttempts: 3,
        scorePolicy: 'highest',
      },
    }),
    Object.freeze({
      widgetId: 'photosynthesis-products',
      module: 'mcq',
      config: {
        stem: 'Which of these are **products** of photosynthesis?',
        multipleAnswer: true,
        options: [
          { id: 'glucose', label: 'Glucose', correct: true },
          { id: 'oxygen', label: 'Oxygen', correct: true },
          { id: 'co2', label: 'Carbon dioxide', correct: false },
          { id: 'chlorophyll', label: 'Chlorophyll', correct: false },
        ],
        passThreshold: 0.5,
        feedbackBands: [
          { from: 0, feedback: 'Neither of the two products is among your answers yet.' },
          { from: 0.34, feedback: 'Part way. At least one product is still unmarked.' },
          { from: 0.67, feedback: 'Both products found.' },
        ],
        maxAttempts: 3,
        scorePolicy: 'highest',
      },
    }),
    Object.freeze({
      widgetId: 'photosynthesis-review-deck',
      module: 'flashcard',
      config: {
        cards: [
          {
            id: 'inputs',
            // The INLINE tier on the front and the BLOCK tier on the back (TEXT-005,
            // TEXT-006), which is the difference this deck exists to make visible on one
            // card rather than across two pages. Block syntax on a front is FLATTENED
            // rather than refused (FORM-023), so nothing here relies on the distinction
            // being a failure.
            front: 'What does a leaf take in **from the air**?',
            back: [
              'Carbon dioxide, through the **stomata** on the underside of the leaf.',
              '',
              '- Water arrives from the roots, not from the air.',
              '- Oxygen leaves by the same pores it came in through.',
            ].join('\n'),
          },
          {
            id: 'anatomy',
            front: 'Where in the leaf does most of the work happen?',
            back: 'In the *palisade* layer, whose cells are packed with chloroplasts.',
            // The image is the reason this activity is on the page at all: an asset
            // reference nested INSIDE a repeated item, which is a shape no other content in
            // this repository renders. The address is derived below rather than written
            // here.
            image: new URL(DECK_IMAGE_PATH, href).href,
            // REQUIRED THE MOMENT `image` IS SET, through the schema's `dependentSchemas`
            // clause. Not a courtesy: a deck carrying an image and no description fails
            // validation, and the widget renders the error state instead of the card.
            alt:
              'A cross-section of a leaf: an upper skin, a row of tall palisade cells, a ' +
              'loose spongy layer with air spaces, a lower skin, and an arrow entering ' +
              'through one open stoma.',
          },
          {
            id: 'equation',
            front: 'Write the overall reaction.',
            // A fenced block, which is the one inner scroller this project permits. A tier
            // that quietly flattened it would look correct on every other card here.
            back: ['```', '6 CO2 + 6 H2O + light  ->  C6H12O6 + 6 O2', '```'].join('\n'),
          },
          {
            id: 'products',
            front: 'What comes out?',
            back: 'Glucose, which the plant keeps, and oxygen, which it releases.',
          },
        ],
      },
    }),
  ]);
}

/** The identifier the whole document is stored under (`06-state.md`'s two-part key). */
export const CONTENT_INSTANCE_ID = 'viewer-harness-photosynthesis';

/**
 * The two origins this page configures, derived from wherever it is being served from.
 *
 * BOTH POINT AT THE SAME BYTES, WHICH IS THE MIRROR'S OWN CLAIM RATHER THAN A SHORTCUT.
 * The project's distribution rule is that the mirror serves byte-identical artifacts verified
 * against the same manifest hashes, and nothing in the code path knows which origin it used. Selecting the
 * mirror on this page therefore changes the URL the viewer resolves and nothing else, which
 * is exactly the property worth being able to watch.
 *
 * @param {string} href The document's own address.
 * @returns {Record<string, string>}
 */
export function originsFrom(href) {
  const base = new URL('./', href).href;
  return { primary: base, mirror: base };
}

/**
 * Turn an install record into the three arguments `createViewer` takes.
 *
 * @param {object} options
 * @param {{modules: Array<{path: string, integrity: string, title?: string}>}} options.installRecord
 *   What the preparation step wrote: one entry per installed module, carrying the digest an
 *   administrator installed against and the name they installed it under.
 * @param {string} options.href The document's own address.
 * @param {string} [options.origin] Which configured origin the content names. Content
 *   chooses WHICH configured origin and never WHAT origin (`INTEGRITY-010`), which is why
 *   this is a key into the table above rather than a URL.
 * @returns {{origins: Record<string, string>, manifest: Record<string, object>, content: object}}
 */
export function buildViewerConfig({ installRecord, href, origin = 'primary' }) {
  const modules = installRecord?.modules;
  if (!Array.isArray(modules) || modules.length === 0) {
    throw new Error(
      'the install record names no module. It is written by ' +
        '`scripts/prepare-artifacts.mjs` from the built widget, so an empty one means the ' +
        'preparation step did not run — and a viewer given an empty record refuses every ' +
        'widget on the page for a reason that reads like corruption.',
    );
  }

  // ONE ENTRY PER CONFIGURED MODULE, LOOKED UP BY THE PATH IT WAS INSTALLED AT. The record
  // is a list rather than a map because it is what an administrator installed, in the order
  // they installed it; the join key is the path, which is the one member of an entry this
  // application also knows before the preparation step has run.
  const byPath = new Map(modules.map((entry) => [entry.path, entry]));

  const origins = originsFrom(href);
  if (!Object.hasOwn(origins, origin)) {
    throw new Error(
      `content named the origin "${origin}", which this deployment did not configure. ` +
        `The configured names are: ${Object.keys(origins).join(', ')}.`,
    );
  }

  // KEYED BY THE DIGEST, WHICH IS TO SAY BY THE CONTENT HASH. The manifest pins content
  // hashes and not origins, so the digest is the only key that carries no origin inside it.
  // Supplying one turns on the install gate: a module this record does not carry is a
  // widget nobody installed.
  const manifest = {};
  for (const entry of modules) {
    manifest[entry.integrity] = { title: entry.title };
  }

  return {
    origins,
    manifest,
    content: {
      schemaVersion: 1,
      contentInstanceId: CONTENT_INSTANCE_ID,
      widgets: activitiesFor(href).map((activity) => {
        const installed = byPath.get(moduleNamed(activity.module).path);
        if (installed === undefined) {
          // REFUSED HERE RATHER THAN AT THE MOUNT POINT, for the reason the empty-record
          // check above is refused here: a content entry pointed at a module nobody
          // installed is refused by the viewer's install gate, on the ordinary widget
          // surface, in a notice that reads exactly like a tampered digest. The cause is
          // a preparation step that installed one widget and not the other, and that is
          // worth saying in the words of the thing that went wrong.
          throw new Error(
            `the install record carries no module at "${moduleNamed(activity.module).path}", ` +
              `which "${activity.widgetId}" is an instance of. ` +
              '`scripts/prepare-artifacts.mjs` installs one module per entry in ' +
              'WIDGET_MODULES and refuses outright when a build is missing, so a record ' +
              'short of one was written by an older run of it.',
          );
        }

        return {
          widgetId: activity.widgetId,
          module: { origin, path: `./${installed.path}`, integrity: installed.integrity },
          config: activity.config,
          configVersion: 1,
        };
      }),
    },
  };
}

/**
 * The configured module of a given name.
 *
 * @param {string} name
 * @returns {{name: string, path: string}}
 */
function moduleNamed(name) {
  const found = WIDGET_MODULES.find((module) => module.name === name);
  if (found === undefined) {
    throw new Error(
      `an activity names the module "${name}", which this application does not install. ` +
        `The configured names are: ${WIDGET_MODULES.map((module) => module.name).join(', ')}.`,
    );
  }
  return found;
}
