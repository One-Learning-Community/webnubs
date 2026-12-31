// The two transactions, as pure logic.
//
// UNDER THE `node` PROJECT AND NOT THE BROWSER ONE, deliberately. Every property here is
// a property of a returned object: which config comes back, how long the chain is,
// whether an envelope was written at all, and whether two members of one entry moved
// together. None of them needs a document, and the visual half of this application is
// already asserted in `packages/studio-editor`'s browser tests against the same
// components. A browser project exists to assert what only a browser can answer.
//
// IT DRIVES THE REAL FIXTURE WIDGET rather than a schema written for this file. That
// fixture is a vendor's artifact with four schema revisions and content authored at each
// one, and the whole demonstration turns on its shape: revision 3 adds a
// required defaultless field and revision 4 adds another inside each hint, so the
// content this application opens CANNOT publish cleanly until an author attends to
// three holes. A fixture written here to make the test pass would have deleted exactly
// the thing being demonstrated.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createResolver } from '@webnubs/studio-editor';
import { createSeam } from '@webnubs/editor/seam';
import { openContent } from '../src/open-content.js';
import { publishContent } from '../src/publish.js';
import { migrations } from '../../../packages/migrate/test/fixtures/widget/migrations.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');
const FIXTURE = resolve(HERE, '../../../packages/migrate/test/fixtures/widget');

/** @param {string} path @returns {object} */
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

const FORM_SCHEMA = readJson(join(FIXTURE, 'schemas/v4.form-schema.json'));
const CONTENT_V1 = readJson(join(FIXTURE, 'content/v1.json'));
const CONTENT_V4 = readJson(join(FIXTURE, 'content/v4.json'));
const ATTENDED_V4 = readJson(join(FIXTURE, 'content/attended-v4.json'));

const WIDGET_ID = 'prompt-card-1';

/** The resolved bundle, in the shape `openContent` takes. */
const BUNDLE = Object.freeze({ formSchema: FORM_SCHEMA, migrations });

/**
 * An envelope carrying one widget entry.
 *
 * @param {unknown} config
 * @param {number} configVersion
 * @returns {object}
 */
const envelopeWith = (config, configVersion) => ({
  schemaVersion: 1,
  contentInstanceId: 'studio-harness-test',
  widgets: [
    { widgetId: 'other-widget', config: { untouched: true }, configVersion: 2 },
    { widgetId: WIDGET_ID, config, configVersion },
  ],
  requiredCapabilities: [],
  metadata: { assets: [] },
});

/** The one entry the transactions act on. */
const entryOf = (envelope) => envelope.widgets.find((entry) => entry.widgetId === WIDGET_ID);

describe('the fixture is the one this application demonstrates against', () => {
  it('declares revision 4 and content at revision 1 with three records between them', () => {
    // ANTI-VACUITY, AND IT IS THE ASSERTION THE OTHER SIX REST ON. Every case below
    // concludes something from a chain; a fixture that had lost its records, or a schema
    // that had lost its revision, would make "the chain is empty" trivially true and the
    // convergence assertions vacuous.
    expect(FORM_SCHEMA.configVersion).toBe(4);
    expect(migrations).toHaveLength(3);
    expect(Object.keys(CONTENT_V1)).toContain('heading');
  });
});

describe('opening runs the chain and reports it', () => {
  it('returns a config at the current revision and a non-empty chain', () => {
    const opened = openContent(entryOf(envelopeWith(CONTENT_V1, 1)), BUNDLE);

    // The chain: three applied steps, ascending, the last of them lossy. Asserted on the
    // reported revisions rather than only on the count, because a runner that applied
    // one record three times would satisfy a count.
    expect(opened.warnings.map((entry) => entry.kind)).toStrictEqual([
      'applied',
      'applied',
      'applied',
    ]);
    expect(opened.warnings.map((entry) => [entry.fromVersion, entry.toVersion])).toStrictEqual([
      [1, 2],
      [2, 3],
      [3, 4],
    ]);
    expect(opened.warnings.at(-1).lossy).toBe(true);

    // The config arrives where content authored today already is (MIG-02).
    expect(opened.config).toStrictEqual(CONTENT_V4);
    expect(opened.declaredVersion).toBe(1);
    expect(opened.targetVersion).toBe(4);
  });

  it('returns an empty chain for content already at the current revision', () => {
    const opened = openContent(entryOf(envelopeWith(CONTENT_V4, 4)), BUNDLE);

    // MIGRATE-028: reported as nothing at all rather than as a step that did no work.
    // `toBe` rather than `toStrictEqual` on the config, so a runner that cloned an
    // unchanged document would fail here — the document must arrive untouched.
    expect(opened.warnings).toStrictEqual([]);
    expect(opened.config).toBe(CONTENT_V4);
  });
});

describe('publishing is one transaction, and a refusal is not half of it', () => {
  it('writes nothing at all when the derivation returns entries', () => {
    const envelope = envelopeWith(CONTENT_V1, 1);
    const opened = openContent(entryOf(envelope), BUNDLE);

    const outcome = publishContent(envelope, WIDGET_ID, opened.config, FORM_SCHEMA);

    expect(outcome.published).toBe(false);
    // NOT AN UNCHANGED ENVELOPE — NONE AT ALL. A refusal that returned the document it
    // was handed makes "nothing was written" a claim the caller has to verify rather
    // than a value they can see, and a partial write on this path is how a gate becomes
    // advisory.
    expect(outcome.envelope).toBeNull();

    // The three the fixture is built to produce: one flat, two nested (MIGRATE-043).
    expect(outcome.needsAttention.map((entry) => entry.pointer)).toStrictEqual([
      '/audience',
      '/hints/0/weight',
      '/hints/1/weight',
    ]);

    // And the entry it was asked about is untouched, which is what "nothing was written"
    // has to mean about the document that already existed.
    expect(entryOf(envelope).configVersion).toBe(1);
    expect(entryOf(envelope).config).toBe(CONTENT_V1);
  });

  it('refuses settings its form schema refuses, with every field present, and writes nothing', () => {
    // FORM-055: accepting content is where settings validity is decided, because no widget
    // checks it again. Nothing here is MISSING, so the needs-attention gate alone would
    // publish it.
    const envelope = envelopeWith(CONTENT_V1, 1);
    const wrong = { ...ATTENDED_V4, audience: 'everyone', hints: [{ text: 'x', weight: 'heavy' }] };

    const outcome = publishContent(envelope, WIDGET_ID, wrong, FORM_SCHEMA);

    expect(outcome.published).toBe(false);
    expect(outcome.envelope).toBeNull();
    expect(outcome.needsAttention.map((entry) => entry.pointer).sort()).toStrictEqual([
      '/audience',
      '/hints/0/weight',
    ]);
    expect(entryOf(envelope).config).toBe(CONTENT_V1);
  });

  it('refuses a required field left out even when it has a default (FORM-055, FORM-026)', () => {
    // MIGRATE-040 keeps a defaulted field off the needs-attention list, but a JSON Schema
    // `default` does not satisfy `required`: the server's check refuses this document, so the
    // harness must too, or the two reference hosts disagree on what they accept.
    const schema = {
      type: 'object',
      required: ['title', 'provider'],
      properties: { title: { type: 'string' }, provider: { type: 'string', default: 'youtube' } },
    };
    const envelope = envelopeWith(CONTENT_V1, 1);
    const outcome = publishContent(envelope, WIDGET_ID, { title: 'Clip' }, schema);
    expect(outcome.published).toBe(false);
    expect(outcome.envelope).toBeNull();
    expect(outcome.needsAttention.map((entry) => entry.pointer)).toStrictEqual(['/provider']);
  });

  it('writes the config and the config revision on one object when it is clean', () => {
    const envelope = envelopeWith(CONTENT_V1, 1);
    const outcome = publishContent(envelope, WIDGET_ID, ATTENDED_V4, FORM_SCHEMA);

    expect(outcome.published).toBe(true);
    expect(outcome.needsAttention).toStrictEqual([]);

    // BOTH MEMBERS, READ FROM ONE OBJECT. The guarantee is that they MOVE TOGETHER, and
    // two assertions about two objects are exactly what a transaction that had come
    // apart would still satisfy: the config written against an unchanged revision, or
    // the revision bumped over a config nobody wrote.
    const written = entryOf(outcome.envelope);
    expect(written).toStrictEqual({
      widgetId: WIDGET_ID,
      config: ATTENDED_V4,
      configVersion: 4,
    });

    // The other widget in the envelope is carried through untouched — a publish acts on
    // one entry, and ENVELOPE-029 is per-widget precisely because one envelope can hold
    // two vendors at two different revisions.
    expect(outcome.envelope.widgets[0]).toStrictEqual({
      widgetId: 'other-widget',
      config: { untouched: true },
      configVersion: 2,
    });

    // The envelope handed in is not mutated. The caller decides whether to keep the new
    // one, which is what makes the write a transaction rather than a side effect.
    expect(entryOf(envelope).configVersion).toBe(1);
  });
});

/*
 * A schema whose pointers and references are the ones an author's edit map can
 * actually produce, including the ones that name a member of `Object.prototype`.
 *
 * BUILT BY `JSON.parse`, not by an object literal, for the reason
 * `packages/studio-editor/test/editor-context.test.js` records: some of these keys
 * cannot be written as literal members without meaning something else to the engine.
 * Here it also states the honest premise — this is what a schema PARSED FROM A FILE
 * looks like, which is how every widget's form schema arrives.
 */
const PROTOTYPE_PROBE_SCHEMA = JSON.parse(`{
  "type": "object",
  "required": ["ordinary", "unlabelled"],
  "properties": {
    "ordinary": { "$ref": "#/$defs/card" },
    "hijackedRef": { "$ref": "#/$defs/toString" },
    "unlabelled": { "type": "string" }
  },
  "$defs": {
    "card": {
      "type": "string",
      "x-grout": { "field": "url", "label": "card.homepage.label" }
    }
  }
}`);

/** A field catalog carrying one ordinary key and nothing else. */
const FIELD_CATALOG = JSON.parse('{"card.homepage.label": "Homepage"}');

const resolveLabel = createResolver(undefined, FIELD_CATALOG, 'en');
const probeSeam = createSeam(PROTOTYPE_PROBE_SCHEMA, resolveLabel, { assets: [] });

describe('the reference embedding reads own properties only', () => {
  it('still resolves an ordinary pointer and an ordinary catalog key', () => {
    // ANTI-VACUITY, AND IT COMES FIRST. Every case below concludes something from a
    // seam returning `null` or from a label being rendered verbatim. A resolver that
    // had stopped resolving ANYTHING would satisfy all of them, and a catalog lookup
    // that returned the key for every key would satisfy the label ones.
    expect(probeSeam('/ordinary', 'http://example.org/a')).toBe(
      'This address uses http. It has to use https, even while you are testing on your own machine.',
    );
    expect(probeSeam('/ordinary', 'https://example.org/a')).toBeNull();
    expect(resolveLabel('card.homepage.label')).toBe('Homepage');
  });

  it('resolves a pointer token naming a prototype member to no subschema', () => {
    // `properties.constructor` is `Object` on any object that does not declare one.
    // Indexed bare it is a function, `deref` passes it through, and the seam then
    // hands a FUNCTION to the validator — which reports "No usable schema was
    // supplied", a sentence about a field the widget never declared.
    expect(probeSeam('/constructor', 'anything')).toBeNull();
    expect(probeSeam('/toString', 'anything')).toBeNull();
    expect(probeSeam('/__proto__', 'anything')).toBeNull();
  });

  it('resolves a $ref fragment naming a prototype member to no subschema', () => {
    // The `$defs` read is indexed with a fragment of an author-visible `$ref` string,
    // so `#/$defs/toString` is a reference a schema can legally contain and a bare
    // index answers it with `Object.prototype.toString`.
    expect(probeSeam('/hijackedRef', 'anything')).toBeNull();
  });

  it('renders a catalog key naming a prototype member verbatim', () => {
    // UI-SPEC I-2. `catalog['toString'] ?? key` never falls back, because a function
    // is not nullish — so the author reads the source of `toString` as the name of
    // their field.
    const rendered = resolveLabel('toString');

    expect(rendered).toBe('toString');
    expect(rendered).not.toContain('native code');
    expect(resolveLabel('constructor')).toBe('constructor');
  });

  it('names an unfilled required field by its pointer when it declares no label', () => {
    // The fallback, exercised through the seam rather than asserted about the
    // builder: a subschema with no `x-grout.label` is named by its pointer, and the
    // pointer goes through the same resolver rather than round the side of it.
    expect(probeSeam('/unlabelled', undefined)).toBe('/unlabelled is required.');
  });

  it('says nothing about an unfilled optional field', () => {
    // The other half, seen from the embedding: `hijackedRef` is not in `required`.
    expect(probeSeam('/hijackedRef', undefined)).toBeNull();
  });
});

describe('the component resolves catalog keys through the package, not by indexing', () => {
  it('imports createResolver and holds no bare catalog index', () => {
    const source = readFileSync(join(SRC, 'Harness.vue'), 'utf8');

    // Anti-vacuity: the file was read and is the one that wires the seam.
    expect(source).toContain('createSeam');
    expect(source.length).toBeGreaterThan(2000);

    expect(source).toContain('createResolver');
    // The shape the review named. A source-text check because the resolver is built
    // inside a component's setup, which the node project does not mount — and because
    // what must not come back is a SYNTAX, which is what source text is good at.
    expect(source).not.toMatch(/fieldCatalog\s*\[/);
  });
});

describe('the runner is called from exactly one module in this application', () => {
  it('finds the specifier in src/open-content.js and nowhere else', () => {
    const files = sourcesUnder(SRC);

    // ANTI-VACUITY FIRST, AND THIS CHECK NEEDS IT MORE THAN MOST: a walk that found no
    // files, or a matcher that stopped matching, reports a clean application forever and
    // is indistinguishable from one.
    expect(files.length).toBeGreaterThanOrEqual(4);
    const corpus = files.map((path) => readFileSync(path, 'utf8')).join('\n');
    expect(corpus).toContain('@webnubs/studio-editor');

    const importers = files.filter((path) =>
      IMPORT_PATTERNS.some((pattern) => {
        pattern.lastIndex = 0;
        return pattern.test(readFileSync(path, 'utf8'));
      }),
    );

    expect(importers.map((path) => relative(SRC, path))).toStrictEqual(['open-content.js']);
  });
});

/**
 * The two positions a specifier can occupy. Both are matched, because MIGRATE-034 is
 * about a path reaching the runner at all and a dynamic import reaches it just as well
 * as a static one.
 *
 * `g` so `lastIndex` can be reset per file — a shared regular expression with `g` that
 * is not reset produces a clean result on the second file that means nothing, which is
 * the exact trap `no-lit-in-main.test.js` records.
 */
const IMPORT_PATTERNS = Object.freeze([
  /\bfrom\s*['"]@webnubs\/migrate['"]/g,
  /\bimport\s*\(\s*['"]@webnubs\/migrate['"]/g,
]);

/**
 * Every JavaScript and single-file-component source under a directory.
 *
 * `.vue` FILES ARE INCLUDED EVEN THOUGH THE MATCHER READS THEM AS PLAIN TEXT. It is a
 * weaker check there than it looks — an earlier change measured that a source-text walk cannot parse
 * a component's script block, and a specifier written across a line break inside one
 * would be missed. What keeps this honest is that `Harness.vue` holds no logic and says
 * so, and `src/bundle.js` carries the reason the resolution lives outside it.
 *
 * @param {string} directory
 * @returns {string[]}
 */
function sourcesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((item) => {
    const path = join(directory, item.name);
    if (item.isDirectory()) return sourcesUnder(path);
    return /\.(js|vue)$/.test(item.name) ? [path] : [];
  });
}
