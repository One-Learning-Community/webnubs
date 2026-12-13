// What configuration this application hands the viewer, as properties of a returned object.
//
// UNDER THE `node` PROJECT AND NOT A BROWSER ONE, on `apps/studio-harness`'s precedent and
// for its reason: every claim here is about a value, not about a document. Which origin a
// module resolved through, whether two instances got two identifiers, whether the manifest
// is keyed by the digest — none of them needs an engine, and the half that does is asserted
// against the same viewer in `packages/viewer/test/browser/end-to-end.test.js`.
//
// THE THREE-WAY DRIFT CHECK AT THE BOTTOM IS THE LEAST OBVIOUS CASE AND THE MOST USEFUL.
// The host-provided specifiers exist in three places that cannot derive one another — a
// table in `@webnubs/demo-host`, a build step that runs in Node, and an import map a browser
// parses before any script runs — and a disagreement between them fails as a bare specifier
// resolving nowhere INSIDE a blob-imported module, which is the least legible failure this
// page can produce.
//
// NO CASE NAME BELOW CARRIES A COUNT OF THOSE SPECIFIERS, and that is a rule rather than a
// coincidence. A name that says "six" goes stale the moment a seventh row is added, and the
// assertion underneath it keeps passing while the name lies — which is the same silent-green
// failure `scripts/gate-test-selectors.mjs` exists to convert, one level up.

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  buildViewerConfig,
  CONTENT_INSTANCE_ID,
  DECK_IMAGE_PATH,
  INSTALL_RECORD_PATH,
  originsFrom,
  WIDGET_MODULES,
} from '../src/config.js';
import { HOST_PROVIDED_MODULES, VENDOR_DIR } from '@webnubs/demo-host';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(HERE, '..');

const HREF = 'https://learning.example.test/courses/photosynthesis/';
const DIGEST = 'sha256-2fd4e1c67a2d28fced849ee1bb76e7391b93eb12b1b3c9c2f0d5ee5d9a1c1f11';
const DECK_DIGEST = 'sha256-9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca7';

/** The two configured modules, by the name an activity refers to them by. */
const MCQ_PATH = WIDGET_MODULES.find((module) => module.name === 'mcq').path;
const FLASHCARD_PATH = WIDGET_MODULES.find((module) => module.name === 'flashcard').path;

/** The digest each module is installed against, so a case can name one by module. */
const DIGEST_BY_PATH = { [MCQ_PATH]: DIGEST, [FLASHCARD_PATH]: DECK_DIGEST };

/**
 * An install record in the shape `scripts/prepare-artifacts.mjs` writes.
 *
 * BOTH MODULES, because the page installs both and a record naming one of them is the
 * half-installed case rather than the ordinary one — asserted on its own below.
 */
const installRecord = (overrides = {}) => ({
  modules: [
    { path: MCQ_PATH, integrity: DIGEST, title: 'Multiple choice question' },
    { path: FLASHCARD_PATH, integrity: DECK_DIGEST, title: 'Flashcard deck' },
  ],
  ...overrides,
});

/** The entries of one built config that are instances of a given module. */
const entriesFrom = (content, path) =>
  content.widgets.filter((widget) => widget.module.integrity === DIGEST_BY_PATH[path]);

/**
 * The import map `index.html` publishes, parsed out of the markup as a browser would find
 * it.
 *
 * READ FROM THE FILE RATHER THAN FROM A FIXTURE, because a fixture is a fourth copy of the
 * thing three copies of which is already the problem.
 */
const publishedImportMap = (page = 'index.html') => {
  const html = readFileSync(join(APP_ROOT, page), 'utf8');
  const start = html.indexOf('<script type="importmap">');
  return JSON.parse(html.slice(html.indexOf('{', start), html.indexOf('</script>', start)));
};

describe('viewer-harness config', () => {
  it('derives both origins from wherever the page is being served from', () => {
    // NO ADDRESS IS WRITTEN DOWN IN THIS APPLICATION, which is why this case passes the
    // address in rather than reading one. A harness holding `http://localhost:5173` would
    // be the one place in this repository that knows where anything is served from, and it
    // would be the place the next copy-and-paste took it from.
    const origins = originsFrom(HREF);

    expect(Object.keys(origins)).toEqual(['primary', 'mirror']);
    for (const base of Object.values(origins)) {
      expect(base).toBe('https://learning.example.test/courses/photosynthesis/');
    }
  });

  it('names the configured origin in the content and never a URL', () => {
    const { content } = buildViewerConfig({ installRecord: installRecord(), href: HREF });

    // Content chooses WHICH configured origin and never WHAT origin (INTEGRITY-010). The
    // reference carries an origin KEY, so a document moved between deployments resolves
    // through whatever that deployment configured rather than dragging an address with it.
    const paths = new Set([MCQ_PATH, FLASHCARD_PATH].map((path) => `./${path}`));
    for (const widget of content.widgets) {
      expect(widget.module.origin).toBe('primary');
      expect(widget.module).not.toHaveProperty('url');
      expect(paths.has(widget.module.path)).toBe(true);
    }
  });

  it('changes only the origin name when the mirror is selected', () => {
    const primary = buildViewerConfig({ installRecord: installRecord(), href: HREF });
    const mirror = buildViewerConfig({
      installRecord: installRecord(),
      href: HREF,
      origin: 'mirror',
    });

    // COMPARED AS WHOLE OBJECTS with the one expected difference normalised away, so a
    // field that started depending on the origin fails here by name rather than by a count.
    const withoutOriginName = (config) => ({
      ...config,
      content: {
        ...config.content,
        widgets: config.content.widgets.map((widget) => ({
          ...widget,
          module: { ...widget.module, origin: null },
        })),
      },
    });

    expect(withoutOriginName(mirror)).toEqual(withoutOriginName(primary));
    expect(mirror.content.widgets[0].module.origin).toBe('mirror');
  });

  it('refuses an origin nobody configured rather than resolving it', () => {
    expect(() =>
      buildViewerConfig({ installRecord: installRecord(), href: HREF, origin: 'somewhere-else' }),
    ).toThrow(/did not configure/);
  });

  it('gives every instance its own identifier under one content instance', () => {
    const { content } = buildViewerConfig({ installRecord: installRecord(), href: HREF });

    // BOTH HALVES OF THE STATE KEY, and the pair is the point. A widget-only key makes one
    // learner's answer on a copied page appear on every other copy of it, and a
    // document-only key makes every activity on this page share one record.
    expect(content.contentInstanceId).toBe(CONTENT_INSTANCE_ID);
    expect(content.widgets.map((widget) => widget.widgetId)).toEqual([
      'photosynthesis-inputs',
      'photosynthesis-products',
      'photosynthesis-review-deck',
    ]);
    expect(new Set(content.widgets.map((widget) => widget.widgetId)).size).toBe(3);
  });

  it('renders the two incompatible keyboard surfaces rather than two of one', () => {
    const { content } = buildViewerConfig({ installRecord: installRecord(), href: HREF });

    // The page's whole demonstration value is that K-2 and K-4 are two different surfaces.
    // Two single-answer questions would look identical and prove nothing. Read off the MCQ
    // entries rather than off every entry, because `multipleAnswer` is a property of that
    // widget's schema and a deck has no opinion about it.
    const questions = entriesFrom(content, MCQ_PATH);
    expect(questions.map((widget) => widget.config.multipleAnswer)).toEqual([false, true]);
  });

  it('points both questions at one module, so one import registers one element', () => {
    const { content } = buildViewerConfig({ installRecord: installRecord(), href: HREF });

    const pins = entriesFrom(content, MCQ_PATH).map((widget) => widget.module.integrity);
    expect(pins).toHaveLength(2);
    expect(new Set(pins).size).toBe(1);
    expect(pins[0]).toBe(DIGEST);
  });

  it('points the deck at the other module, so the page carries two installed digests', () => {
    const { content } = buildViewerConfig({ installRecord: installRecord(), href: HREF });

    // THE PROPERTY THE SECOND MODULE BUYS. Two independently built modules resolving the
    // same host-provided specifiers through one import map is what makes MODULE-001's
    // one-copy-per-page claim observable; one module cannot show it, because one copy and a
    // copy per widget are the same page when there is one widget.
    const deck = entriesFrom(content, FLASHCARD_PATH);
    expect(deck.map((widget) => widget.widgetId)).toEqual(['photosynthesis-review-deck']);
    expect(deck[0].module.path).toBe(`./${FLASHCARD_PATH}`);
    expect(new Set(content.widgets.map((widget) => widget.module.integrity)).size).toBe(2);
  });

  it('authors the deck as the published Flashcard schema requires', () => {
    const { content } = buildViewerConfig({ installRecord: installRecord(), href: HREF });
    const [deck] = entriesFrom(content, FLASHCARD_PATH);

    // ANTI-VACUITY FIRST: a deck that had lost its cards would satisfy every `every` below.
    expect(deck.config.cards.length).toBeGreaterThan(1);

    // THE PER-CARD `id` IS REQUIRED BY THE SCHEMA AND IS NOT DECORATION — learner state
    // stores identifiers rather than content — so a deck without one is a deck no author
    // could have published, and this page would demonstrate the widget's error state.
    expect(deck.config.cards.every((card) => typeof card.id === 'string' && card.id !== '')).toBe(
      true,
    );
    expect(new Set(deck.config.cards.map((card) => card.id)).size).toBe(deck.config.cards.length);
    expect(deck.config.cards.every((card) => 'front' in card && 'back' in card)).toBe(true);

    // The card carrying an image carries the description `dependentSchemas` makes
    // conditionally required with it. Asserted as an implication over every card rather than
    // about the one that has an image today, so a card gaining an image later fails here.
    for (const card of deck.config.cards) {
      if (card.image === undefined) continue;
      expect(card.image, 'the image address is derived from the page it is served from').toBe(
        new URL(DECK_IMAGE_PATH, HREF).href,
      );
      expect(typeof card.alt === 'string' && card.alt.length > 0).toBe(true);
    }
    expect(deck.config.cards.some((card) => card.image !== undefined)).toBe(true);
  });

  it('keys the manifest by the digest and carries the installed name', () => {
    const { manifest } = buildViewerConfig({ installRecord: installRecord(), href: HREF });

    // KEYED BY THE CONTENT HASH. A manifest keyed on a URL pins an origin under another
    // name, and so does one keyed on `${origin}/${path}`.
    expect(Object.keys(manifest)).toEqual([DIGEST, DECK_DIGEST]);
    expect(manifest[DIGEST].title).toBe('Multiple choice question');
    expect(manifest[DECK_DIGEST].title).toBe('Flashcard deck');
  });

  it('refuses an install record that installed one of the two modules', () => {
    // THE HALF-INSTALLED CASE, WHICH IS THE ONE THE SECOND WIDGET INTRODUCED. A record
    // short of a module leaves content pointing at a digest the manifest does not carry,
    // which the viewer refuses on the ordinary widget surface in a notice that reads
    // exactly like a tampered digest — so it is refused here, in the words of what actually
    // went wrong.
    expect(() =>
      buildViewerConfig({
        installRecord: {
          modules: [{ path: MCQ_PATH, integrity: DIGEST, title: 'Multiple choice question' }],
        },
        href: HREF,
      }),
    ).toThrow(/carries no module at/);
  });

  it('refuses an install record naming no module', () => {
    // A page published with no widget serves mount points that all refuse, which looks
    // exactly like an integrity failure — the most expensive way to learn a build step did
    // not run.
    expect(() => buildViewerConfig({ installRecord: { modules: [] }, href: HREF })).toThrow(
      /names no module/,
    );
    expect(() => buildViewerConfig({ installRecord: {}, href: HREF })).toThrow(/names no module/);
  });

  it('names one set of specifiers in the table, the build step and the import map', () => {
    const map = publishedImportMap();

    // ── ANTI-VACUITY FIRST. A parse that produced an empty map would satisfy a
    // subset comparison and would mean this case read nothing. ──
    expect(HOST_PROVIDED_MODULES.length).toBeGreaterThan(0);
    expect(Object.keys(map.imports)).toHaveLength(HOST_PROVIDED_MODULES.length);

    const expected = Object.fromEntries(
      HOST_PROVIDED_MODULES.map((module) => [module.specifier, `./${VENDOR_DIR}/${module.file}`]),
    );
    expect(
      map.imports,
      'the import map in index.html and the host-provided table in @webnubs/demo-host (packages/demo-host/src/host-provided.js) disagree. ' +
        'A row present in one and missing from the other fails as a bare specifier that ' +
        'resolves nowhere INSIDE a blob-imported module, which is the least legible ' +
        'failure this page can produce.',
    ).toEqual(expected);

    // EVERY ENTRY IS IN TOP-LEVEL `imports` BECAUSE A BLOB URL HAS AN OPAQUE PATH, which no
    // scope prefix can match — so a `scopes` entry is invisible to exactly the module that
    // needs it. A spike established that by measurement. Asserted here rather than left
    // to the comment in `index.html`, because a comment cannot fail.
    expect(map).not.toHaveProperty('scopes');

    // The build step reads the same table, so the three agree by construction once the two
    // above do. Asserted rather than assumed, because "the script imports the constant" is
    // a fact about today's script.
    const script = readFileSync(join(APP_ROOT, 'scripts/prepare-artifacts.mjs'), 'utf8');
    expect(script).toContain('installHostRuntime');
  });

  it('maps every subpath @webnubs/widget-base exports', () => {
    // A WIDGET MAY IMPORT ANY OF THEM, AND AN UNMAPPED ONE FAILS INSIDE A BLOB MODULE. The
    // runtime's export list is read from its own manifest rather than restated, so a subpath
    // added there without a row here fails this case instead of failing on the page.
    const manifest = JSON.parse(
      readFileSync(resolve(APP_ROOT, '../../packages/widget-base/package.json'), 'utf8'),
    );
    const exported = Object.keys(manifest.exports).filter((key) => key !== './package.json');

    // Anti-vacuity: the main entry, `./lit` and the three Lit-free subpaths at least.
    expect(exported.length).toBeGreaterThanOrEqual(5);

    const specifiers = HOST_PROVIDED_MODULES.map((module) => module.specifier);
    for (const key of exported) {
      const specifier =
        key === '.' ? '@webnubs/widget-base' : `@webnubs/widget-base/${key.slice(2)}`;
      expect(specifiers, `no host-provided row maps ${specifier}`).toContain(specifier);
    }
  });

  it('copies the prebuilt runtime rather than building one', () => {
    // The runtime is @webnubs/host-runtime's one build, the same bytes every host gets. A page
    // that built its own would be a second copy of the table, and the drift this file guards.
    const script = readFileSync(join(APP_ROOT, 'scripts/prepare-artifacts.mjs'), 'utf8');
    expect(script).toContain('installHostRuntime');
    expect(script).not.toContain('buildHostProvidedModules');
    const install = readFileSync(join(APP_ROOT, '../../packages/demo-host/src/install.js'), 'utf8');
    expect(install).not.toMatch(/from 'vite'/);
  });

  it('carries the same import map in host-conformance.html as in index.html', () => {
    // Two pages, one arrangement: a widget that loads on one and not on the other would be a
    // difference between two copies of a map rather than anything about the widget.
    const map = publishedImportMap();
    expect(Object.keys(map.imports).length).toBeGreaterThan(0);
    expect(publishedImportMap('host-conformance.html')).toEqual(map);
  });

  it('supplies no maths entry point, in the table or in the import map', () => {
    // A DELIBERATE EXCLUSION WITH NO TEST IS AN ACCIDENT WAITING TO BE "CORRECTED". The
    // maths renderer is the entire ~359 kB difference between the two Markdown artifacts,
    // and a host that wants it opts in. The absent case reads exactly like an oversight to
    // the next person holding the table, so it is asserted rather than commented.
    const map = publishedImportMap();

    // Anti-vacuity: the parser IS supplied, so a case that passed because the whole set had
    // vanished would fail here first.
    expect(Object.keys(map.imports)).toContain('@webnubs/markdown');
    expect(HOST_PROVIDED_MODULES.map((module) => module.specifier)).toContain('@webnubs/markdown');

    expect(HOST_PROVIDED_MODULES.map((module) => module.specifier)).not.toContain(
      '@webnubs/markdown/math',
    );
    expect(Object.keys(map.imports)).not.toContain('@webnubs/markdown/math');
    expect(
      HOST_PROVIDED_MODULES.some((module) => module.file.includes('math')),
      'no row may resolve to a maths artifact under another file name',
    ).toBe(false);
  });

  it('installs an artifact for every configured module, named in the build step', () => {
    // THE OTHER HALF OF THE SAME DRIFT PROBLEM. The served path of a module is in
    // `src/config.js` and the artifact it is copied from is in the build step, because one
    // is a fact about a browser and the other is a fact about a checkout. The step refuses a
    // configured module it has no row for — this asserts the rows exist, so that refusal is
    // a guard rather than the ordinary outcome.
    const script = readFileSync(join(APP_ROOT, 'scripts/prepare-artifacts.mjs'), 'utf8');

    expect(WIDGET_MODULES.length).toBeGreaterThan(1);
    expect(script).toContain('WIDGET_MODULES');
    for (const module of WIDGET_MODULES) {
      expect(script, `the build step has no row for the "${module.name}" module`).toContain(
        `'${module.name}'`,
      );
      // A build that has not run is REFUSED rather than skipped, and the refusal names the
      // command that fixes it. A page serving one of two modules looks like a broken widget
      // rather than a preparation step that did not finish.
      expect(script).toContain(module.path.split('/').pop());
    }
    // The refusal of a missing build, naming the command, is the shared `installWidget`'s.
    expect(
      readFileSync(join(APP_ROOT, '../../packages/demo-host/src/install.js'), 'utf8'),
    ).toContain('pnpm --filter');
  });

  it('writes and reads the install record at one path', () => {
    // Two consumers, one constant: the preparation step writes this file and `main.js`
    // fetches it. A drifted literal would be a page whose every widget is refused.
    const script = readFileSync(join(APP_ROOT, 'scripts/prepare-artifacts.mjs'), 'utf8');
    const main = readFileSync(join(APP_ROOT, 'src/main.js'), 'utf8');

    expect(INSTALL_RECORD_PATH).toBe('install-record.json');
    expect(script).toContain('INSTALL_RECORD_PATH');
    expect(main).toContain('INSTALL_RECORD_PATH');
  });

  it('carries no origin literal of its own', () => {
    // The same scan `packages/viewer/test/no-hardcoded-origin.test.js` runs over the
    // viewer, applied to the one application that could reintroduce what that scan keeps
    // out. The example addresses in this test file are not in scope: they are inputs.
    for (const file of ['src/config.js', 'src/main.js', 'index.html']) {
      const source = readFileSync(join(APP_ROOT, file), 'utf8');
      expect(source, `${file} names an address`).not.toMatch(/https?:\/\/[a-z0-9]/i);
    }
  });
});
