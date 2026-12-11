// The teeth check.
//
// `pnpm lint` passing proves nothing about whether the ban works — a config whose
// selectors match nothing produces exactly the same green output as a config doing
// its job. This test removes that ambiguity by linting a file that violates every
// entry in the ban list and asserting the reported set matches the declared set.
//
// The assertion is over the SET of banned forms, not a count, so it fails in both
// directions: a rule that silently stops matching drops an entry, and a ban added
// without a fixture case never appears in the first place.

import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import config, { BANNED_FORMS } from '../index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, 'fixtures/violations.js');
const VUE_FIXTURE = join(HERE, 'fixtures/violations.vue');
const FORMKIT_RESTRICTED = join(HERE, 'fixtures/formkit-restricted.js');
const FORMKIT_ALLOWED = join(HERE, 'fixtures/formkit-allowed.js');

/** The four names the studio may not import from the render library. */
const RESTRICTED_FORMKIT_NAMES = ['plugin', 'defaultConfig', 'FormKit', 'FormKitIcon'];
const CLEAN_SOURCE = `
import { html } from 'lit';
export function render(node, text) {
  return html\`<p>\${text}</p>\${node}\`;
}
`;

/** Message text → ban id, so a report can be attributed to the entry that produced it. */
const MESSAGE_TO_ID = new Map(BANNED_FORMS.map(({ id, message }) => [message, id]));

async function lint(target) {
  const eslint = new ESLint({
    cwd: HERE,
    overrideConfigFile: true,
    overrideConfig: config,
  });
  return typeof target === 'string' && target.includes('\n')
    ? eslint.lintText(target, { filePath: join(HERE, 'clean-sample.js') })
    : eslint.lintFiles([target]);
}

/** The set of ban ids actually reported across every message in a lint result. */
function reportedBanIds(results) {
  const ids = new Set();
  for (const result of results) {
    for (const message of result.messages) {
      const id = MESSAGE_TO_ID.get(message.message);
      if (id) ids.add(id);
    }
  }
  return ids;
}

/** Every message in a lint result, flattened across files. */
function allMessages(results) {
  return results.flatMap((result) => result.messages);
}

/** Only the `no-restricted-imports` reports, which is the rule the @formkit cases assert. */
function restrictedImportMessages(results) {
  return allMessages(results).filter((message) => message.ruleId === 'no-restricted-imports');
}

describe('@webnubs/eslint-config ban list', () => {
  it('declares at least the thirteen enumerated banned forms', () => {
    // The number is in the title deliberately. A title naming ten beside an assertion
    // checking thirteen is the same drift between a claim and its check that this file
    // exists to catch one layer down, so the title moves when the list does.
    expect(BANNED_FORMS.length).toBeGreaterThanOrEqual(13);
  });

  it('declares the three markup-parsing sinks by name', () => {
    // By identifier rather than by count, because the floor above still adds up if one
    // of these is renamed or dropped and anything else is added in its place. A sink
    // leaving the list should be a failure that says which sink.
    const ids = BANNED_FORMS.map((entry) => entry.id);

    for (const id of ['parseFromString', 'createContextualFragment', 'srcdoc']) {
      expect(ids, `the ${id} markup-parsing sink is no longer declared`).toContain(id);
    }
  });

  it('gives every ban a unique id and a unique, non-empty message', () => {
    // Computed over the whole list rather than enumerated, so it covers additions
    // without anyone remembering to edit it.
    //
    // The message half is what makes `MESSAGE_TO_ID` safe. That map is keyed by message
    // text, so two entries sharing a message collapse to one key — `reportedBanIds`
    // would then attribute both reports to whichever id was inserted last, the
    // set-equality check below would report the survivor for both, and a ban that
    // matched nothing would read as enforced. Until now that rested on nobody having
    // duplicated a message, which is a habit rather than a property.
    const ids = BANNED_FORMS.map((entry) => entry.id);
    expect(new Set(ids).size, 'ban ids must be unique').toBe(ids.length);

    const messages = BANNED_FORMS.map((entry) => entry.message);
    expect(
      messages.filter((message) => typeof message !== 'string' || message.trim() === ''),
      'every ban needs a message; an empty one tells the reader nothing and breaks attribution',
    ).toEqual([]);
    expect(
      new Set(messages).size,
      'ban messages must be unique — MESSAGE_TO_ID is keyed by message text',
    ).toBe(messages.length);
  });

  it('names both KaTeX string-output entry points', () => {
    const serialised = JSON.stringify(BANNED_FORMS);
    expect(serialised).toContain('renderToString');
    expect(serialised).toContain('toMarkup');
  });

  it('reports every declared ban against the violating fixture', async () => {
    const results = await lint(FIXTURE);
    const reported = reportedBanIds(results);
    const declared = new Set(BANNED_FORMS.map((entry) => entry.id));

    const missing = [...declared].filter((id) => !reported.has(id));
    expect(
      missing,
      `these bans are declared but reported nothing against the fixture — either the ` +
        `selector has stopped matching or the fixture is missing a case: ${missing.join(', ')}`,
    ).toEqual([]);

    expect(reported).toEqual(declared);
  });

  it('reports every banned form as an error, never a warning', async () => {
    const results = await lint(FIXTURE);
    const nonErrors = results
      .flatMap((result) => result.messages)
      .filter((message) => MESSAGE_TO_ID.has(message.message) && message.severity !== 2);
    expect(nonErrors.map((message) => message.message)).toEqual([]);
  });

  it('reports nothing from the ban list against conforming code', async () => {
    const results = await lint(CLEAN_SOURCE);
    expect([...reportedBanIds(results)]).toEqual([]);
  });
});

describe('@webnubs/eslint-config single-file components', () => {
  // Two assertions rather than one, because they prove two different things, and a
  // single combined assertion would go green when only one of the two mechanisms works.
  it('reaches both halves of a single-file component', async () => {
    const results = await lint(VUE_FIXTURE);
    const messages = allMessages(results);

    // Anti-vacuity, and it comes first. A `.vue` file the config cannot parse produces
    // no AST; a selector with no AST to run against reports nothing; and nothing is
    // byte-identical to a clean file. Prove the lint found something before believing
    // anything about what it did not find.
    expect(
      messages.length,
      'the single-file-component fixture produced no messages at all — the file is ' +
        'almost certainly not being parsed, which is how this whole check goes vacuous',
    ).toBeGreaterThan(0);

    // A count alone is not enough, and this was confirmed by deliberately deleting the
    // `.vue` block and watching what happened. ESLint did not fall silent — it returned
    // exactly one message, `File ignored because no matching configuration was supplied.`,
    // with a null ruleId and severity 1. So the count assertion above passed, and so did
    // a fatal-message check, while the ban reported nothing at all.
    //
    // That message IS the silent skip, wearing the clothes of a result. Assert its
    // absence explicitly, or "the lint found something" stays true while the thing it
    // found is ESLint declining to look.
    expect(
      messages.filter((message) => message.ruleId === null).map((message) => message.message),
      'ESLint returned a configuration or parse complaint instead of lint results — ' +
        'the fixture was never actually linted',
    ).toEqual([]);

    // First mechanism: the parser wiring made the EXISTING enumerated selectors reach
    // into a `<script setup>` block. These entries were configured to apply here all
    // along — the block that carries them has no `files` key — and still saw nothing.
    const reported = [...reportedBanIds(results)];
    expect(reported).toContain('innerHTML');
    expect(
      reported.filter((id) => id === 'eval' || id === 'newFunction'),
      'no dynamic-evaluation ban reported inside the script block',
    ).not.toEqual([]);

    // Second mechanism, and a different one: the template rule. `v-html` is an
    // attribute, not a member expression, so no selector in BANNED_FORMS can see it.
    const vueRuleIds = messages
      .map((message) => message.ruleId)
      .filter((id) => id?.startsWith('vue/'));
    expect(vueRuleIds).toContain('vue/no-v-html');
  });
});

describe('@webnubs/eslint-config @formkit/vue import surface', () => {
  it('reports each of the four restricted names', async () => {
    const results = await lint(FORMKIT_RESTRICTED);
    const restricted = restrictedImportMessages(results);

    expect(restricted.map((message) => message.message)).toHaveLength(4);

    // Quoted, because ESLint writes the offending name in single quotes and `FormKit` is
    // a prefix of `FormKitIcon` — an unquoted substring check would let a list missing
    // `FormKit` pass on `FormKitIcon`'s message.
    for (const name of RESTRICTED_FORMKIT_NAMES) {
      expect(
        restricted.some((message) => message.message.includes(`'${name}'`)),
        `no report named '${name}' — check the importNames array for a typo`,
      ).toBe(true);
    }
  });

  it('reports nothing against the schema renderer', async () => {
    const results = await lint(FORMKIT_ALLOWED);

    // `toEqual([])` rather than a length check: a count says something broke, a list
    // says what. If this ever fails, the studio cannot import the one binding it needs
    // and the layout engine is unreachable — which is a worse outcome than the leak the
    // restriction guards against.
    expect(restrictedImportMessages(results).map((message) => message.message)).toEqual([]);
  });
});

describe('@webnubs/eslint-config markup sinks added after the first list', () => {
  it('reports the svg-tagged innerHTML binding and the Lit srcdoc binding on their own lines', async () => {
    const results = await lint(FIXTURE);
    const byId = (id) =>
      allMessages(results)
        .filter((message) => MESSAGE_TO_ID.get(message.message) === id)
        .map((message) => message.line);
    const source = (await import('node:fs')).readFileSync(FIXTURE, 'utf8').split('\n');
    const lineOf = (needle) => source.findIndex((line) => line.includes(needle)) + 1;
    expect(byId('litPropertyBinding')).toEqual(
      expect.arrayContaining([lineOf('litPropertyBinding (svg tag)')]),
    );
    expect(byId('litSrcdocBinding')).toEqual([lineOf('litSrcdocBinding')]);
    expect(byId('parseHTMLUnsafe')).toEqual([lineOf('parseHTMLUnsafe')]);
  });
});
