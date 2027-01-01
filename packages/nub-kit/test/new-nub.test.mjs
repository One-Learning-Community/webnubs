// The kit's own test: the generator refuses what it must, and a nub generated from nothing
// builds with host-provided externals only and passes its own tests.
//
// THE PROBE LIVES IN A DOT-DIRECTORY UNDER `test-results/`, and both halves of that path are
// load-bearing. `test-results` is gitignored at the root, so a probe left behind by a killed
// run is never committed. The leading dot is what `scripts/gate-determinism.mjs` skips when
// it walks the tree for `vite.config*.js`, so a leftover probe cannot join that gate either.
//
// THE PROBE RESOLVES ITS DEPENDENCIES BY WALKING UP TO THIS PACKAGE'S `node_modules`, which is
// why the kit declares the template's whole dependency set and why the parity case below
// exists: a dependency the template gains and the kit does not would pass here only on a
// machine that happened to have it hoisted. The kit itself cannot be reached that way, so the
// one symlink `node_modules/@webnubs/nub-kit` is made by hand, which is what `pnpm install`
// gives a real nub.
//
// The generator is spawned with `process.execPath` and an argument vector, never through a
// shell, so a refused name is refused by the generator rather than by shell quoting. The
// probe's own package scripts DO go through `sh -c`, because a package script is a shell
// command line and running it any other way would test something a nub's author never runs.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { delimiter, join, relative, resolve } from 'node:path';
import { after, describe, test } from 'node:test';

import {
  HOST_PROVIDED,
  OLD_AUTHORING_MESSAGE,
  OLD_MESSAGES_MESSAGE,
  checkBuiltModule,
  checkCatalog,
  checkCatalogKeys,
  checkDemoConfig,
  checkElementManifest,
  checkFormSchema,
  isFirstParty,
  moduleFileName,
  runWidgetTier,
  oldLayoutProblems,
  staticChecks,
  tierArgs,
} from '../src/checks.mjs';

const KIT = resolve(import.meta.dirname, '..');
const GENERATOR = join(KIT, 'bin', 'new-nub.mjs');
const TEMPLATE = join(KIT, 'template');
const FRAMEWORKS = ['lit', 'solid', 'rozie'];
/** The skeleton's entry file, by framework. */
const ENTRY = { lit: 'src/index.js', solid: 'src/index.jsx', rozie: 'src/index.js' };
const KIT_BIN = join(KIT, 'node_modules', '.bin');
const RESULTS = join(KIT, 'test-results');

/** Every scratch directory this file makes, removed in `after` whatever happened. */
const scratch = [];

/** @returns {string} A fresh, existing, dot-prefixed directory under `test-results/`. */
function scratchDir(label) {
  const dir = join(RESULTS, `.${label}-${randomBytes(6).toString('hex')}`);
  mkdirSync(dir, { recursive: true });
  scratch.push(dir);
  return dir;
}

after(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true });
});

/**
 * @param {string[]} args
 * @returns {{status: number|null, stdout: string, stderr: string}}
 */
function generate(args) {
  const result = spawnSync(process.execPath, [GENERATOR, ...args], { encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/**
 * The environment a probe's scripts run in: the kit's binaries first on PATH, and WITHOUT
 * `NODE_TEST_CONTEXT`. This file runs under `node --test`, which sets that variable, and a
 * nested `node --test` that inherits it declines to run its files at all and exits 0 — so the
 * probe's distribution suite would "pass" by never starting.
 */
function probeEnv() {
  const env = { ...process.env, PATH: `${KIT_BIN}${delimiter}${process.env.PATH ?? ''}`, CI: '1' };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

/**
 * Run one of a generated nub's own package scripts, the way `pnpm run` would.
 *
 * @param {string} nub
 * @param {string} script
 * @returns {{status: number|null, output: string}}
 */
function runScript(nub, script) {
  const manifest = JSON.parse(readFileSync(join(nub, 'package.json'), 'utf8'));
  const command = manifest.scripts?.[script];
  assert.equal(typeof command, 'string', `the generated nub has no "${script}" script`);
  const result = spawnSync('sh', ['-c', command], {
    cwd: nub,
    encoding: 'utf8',
    env: probeEnv(),
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

/** The last lines of a long output, for an assertion message a person can read. */
const tail = (text, lines = 40) => text.split('\n').slice(-lines).join('\n');

/** Every file under `dir`, relative to it, sorted. */
function walk(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  )) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      out.push(...walk(full, base));
    } else {
      out.push(relative(base, full));
    }
  }
  return out;
}

describe('dependency parity', () => {
  for (const framework of FRAMEWORKS) {
    test(`the kit declares every dependency the ${framework} template names, at the same specifier`, () => {
      const template = JSON.parse(readFileSync(join(TEMPLATE, framework, 'package.json'), 'utf8'));
      const kit = JSON.parse(readFileSync(join(KIT, 'package.json'), 'utf8'));
      const declared = { ...kit.dependencies, ...kit.devDependencies };

      const missing = [];
      for (const section of ['dependencies', 'peerDependencies', 'devDependencies']) {
        for (const [name, specifier] of Object.entries(template[section] ?? {})) {
          if (name === '@webnubs/nub-kit') continue;
          // The workbench depends on the kit, so the kit cannot declare it back without a
          // cycle; and no script these tests run on a probe (build, test) uses it.
          if (name === '@webnubs/workbench') continue;
          if (declared[name] !== specifier) {
            missing.push(`${name}@${specifier} (template ${section}; kit has ${declared[name]})`);
          }
        }
      }
      assert.deepEqual(
        missing,
        [],
        `packages/nub-kit/package.json is missing: ${missing.join(', ')}`,
      );
    });
  }
});

describe('refusals: exit 2 and nothing written', () => {
  const cases = [
    ['a bare word with no vendor prefix', ['quiz']],
    ['a vendor prefix alone', ['olc']],
    ['a name with uppercase', ['Acme-quiz']],
    ['an underscore', ['acme_quiz']],
    ['a digit first after the prefix', ['acme-2thing']],
    ['a digit first in the prefix', ['2acme-thing']],
    ['a double hyphen', ['acme-true--false']],
    ['a trailing hyphen', ['acme-thing-']],
    ['a title with a quote', ['acme-thing', '--title', 'Say "hi"']],
    ['a title with a backslash', ['acme-thing', '--title', 'back\\slash']],
    ['no name at all', []],
    ['an unknown framework', ['acme-thing', '--framework', 'vue']],
    ['a framework flag with no value', ['acme-thing', '--framework']],
  ];

  for (const [label, args] of cases) {
    test(label, () => {
      const into = scratchDir('refusal');
      const result = generate([...args, '--into', into]);
      assert.equal(result.status, 2, `expected exit 2, got ${result.status}: ${result.stderr}`);
      assert.deepEqual(readdirSync(into), [], 'a refusal wrote something');
    });
  }

  test('an unknown framework is refused, naming the three that exist', () => {
    const into = scratchDir('refusal');
    const result = generate(['acme-thing', '--framework', 'vue', '--into', into]);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /"vue" is not a framework/);
    assert.match(result.stderr, /\blit\b/);
    assert.match(result.stderr, /\bsolid\b/);
    assert.match(result.stderr, /\brozie\b/);
  });

  test('an existing target is refused and left untouched', () => {
    const into = scratchDir('refusal');
    const target = join(into, 'acme-thing');
    mkdirSync(target);
    writeFileSync(join(target, 'keep.txt'), 'mine');

    const result = generate(['acme-thing', '--into', into]);
    assert.equal(result.status, 2, `expected exit 2, got ${result.status}: ${result.stderr}`);
    assert.deepEqual(readdirSync(into), ['acme-thing']);
    assert.deepEqual(readdirSync(target), ['keep.txt']);
    assert.equal(readFileSync(join(target, 'keep.txt'), 'utf8'), 'mine');
  });

  test('the name refusal cites MODULE-012 and asks for a vendor prefix', () => {
    const into = scratchDir('refusal');
    const result = generate(['quiz', '--into', into]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /MODULE-012/);
    assert.match(result.stderr, /vendor's prefix/);
  });
});

describe('names: any vendor prefix', () => {
  test('acme-quiz is accepted', () => {
    const into = scratchDir('names');
    const result = generate(['acme-quiz', '--into', into]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readdirSync(into), ['acme-quiz']);
  });

  test('acme-true-false gets class AcmeTrueFalse and title "True false"', () => {
    const into = scratchDir('names');
    const result = generate(['acme-true-false', '--into', into]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /\(AcmeTrueFalse, "True false"\)/);
    const source = readFileSync(join(into, 'acme-true-false', 'src', 'index.js'), 'utf8');
    assert.match(source, /class AcmeTrueFalse extends WebNubsElement/);
  });

  test('the widget is named by its title, through its catalog (FORM-042)', () => {
    const into = scratchDir('widget-name');
    const result = generate(['acme-true-false', '--title', 'Agree or not', '--into', into]);
    assert.equal(result.status, 0, result.stderr);
    const nub = join(into, 'acme-true-false');
    const schema = JSON.parse(readFileSync(join(nub, 'form-schema.json'), 'utf8'));
    const catalog = JSON.parse(readFileSync(join(nub, 'authoring', 'en.json'), 'utf8'));
    assert.deepEqual(schema['x-grout'], { name: 'acme-true-false.name' });
    assert.equal(catalog['acme-true-false.name'], 'Agree or not');
  });

  test("--into defaults to the repository's widgets/", () => {
    // An existing target is refused before anything is written, and the refusal names the
    // resolved path, so the default is observable without generating into the real tree.
    const name = `acme-default-${randomBytes(4).toString('hex')}`;
    const target = resolve(KIT, '..', '..', 'widgets', name);
    mkdirSync(target);
    try {
      const result = generate([name]);
      assert.equal(result.status, 2, result.stderr);
      assert.ok(result.stderr.includes(`${target} already exists`), result.stderr);
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });
});

describe('the three skeletons', () => {
  const generated = {};
  for (const [framework, args] of [
    ['lit', []],
    ['solid', ['--framework', 'solid']],
    ['rozie', ['--framework', 'rozie']],
  ]) {
    const into = scratchDir(`skeleton-${framework}`);
    const result = generate(['acme-skel', ...args, '--into', into]);
    assert.equal(result.status, 0, result.stderr);
    generated[framework] = join(into, 'acme-skel');
  }
  const entry = (framework) => readFileSync(join(generated[framework], ENTRY[framework]), 'utf8');

  test('no flag writes the Lit skeleton: src/index.js on the Lit base, and no Solid file', () => {
    const files = walk(generated.lit);
    assert.ok(files.includes('src/index.js'));
    assert.ok(!files.includes('src/index.jsx'));
    assert.match(entry('lit'), /from '@webnubs\/widget-base\/lit';/);
    assert.doesNotMatch(entry('lit'), /solid/);
  });

  test('--framework rozie writes src/index.js on the Rozie bridge, with no JSX, and the view in src/Activity.rozie', () => {
    const files = walk(generated.rozie);
    assert.ok(files.includes('src/index.js'));
    assert.ok(files.includes('src/Activity.rozie'));
    assert.ok(!files.includes('src/index.jsx'));
    const source = entry('rozie');
    assert.match(source, /from '@webnubs\/widget-base\/rozie';/);
    assert.match(source, /from '\.\/Activity\.rozie';/);
    assert.doesNotMatch(source, /<\w/, 'index.js holds JSX');
    assert.doesNotMatch(source, /from 'solid-js/);
    assert.doesNotMatch(source, /from 'lit/);
    const view = readFileSync(join(generated.rozie, 'src/Activity.rozie'), 'utf8');
    assert.match(view, /<emits>/);
    // Nothing falls through to the root: the bridge is the view's only caller, and a handler it
    // passes for an event the view doesn't declare would otherwise land on the root element as a
    // native listener (`focus` would fire whenever the root is focused).
    assert.match(view, /<rozie name="Activity" inherit-attrs="false" inherit-listeners="false">/);
    assert.doesNotMatch(view, /@keynav-commit=/);
    // Keyed by value, as Rozie's ROZ301 warning asks, which needs @solid-primitives/keyed: the
    // Solid 1 line, since hosts supply Solid 1.
    assert.match(view, /:key="name"/);
    const manifest = JSON.parse(readFileSync(join(generated.rozie, 'package.json'), 'utf8'));
    assert.equal(manifest.dependencies['@rozie/runtime-solid'], '0.11.3');
    assert.equal(manifest.dependencies['@solid-primitives/keyed'], '1.5.3');
    assert.equal(manifest.devDependencies['@rozie/unplugin'], '0.14.0');
    const vite = readFileSync(join(generated.rozie, 'vite.config.js'), 'utf8');
    assert.match(vite, /sidecar: false/);
    assert.match(vite, /styleTarget: 'root'/);
    assert.match(
      readFileSync(join(generated.rozie, 'vitest.config.ts'), 'utf8'),
      /'@rozie\/runtime-solid'/,
    );
  });

  test('--framework solid writes src/index.jsx on the Solid adapter, importing no lit', () => {
    const files = walk(generated.solid);
    assert.ok(files.includes('src/index.jsx'));
    assert.ok(!files.includes('src/index.js'));
    const source = entry('solid');
    assert.match(source, /from '@webnubs\/widget-base\/solid';/);
    assert.doesNotMatch(source, /from 'lit/);
    assert.doesNotMatch(source, /@webnubs\/widget-base\/lit/);
    for (const file of files.filter((name) => name.endsWith('.js') || name.endsWith('.jsx'))) {
      assert.doesNotMatch(readFileSync(join(generated.solid, file), 'utf8'), /from 'lit/, file);
    }
    const manifest = JSON.parse(readFileSync(join(generated.solid, 'package.json'), 'utf8'));
    assert.equal(manifest.devDependencies['vite-plugin-solid'], '2.11.17');
    assert.equal(manifest.peerDependencies.lit, undefined);
    assert.match(
      readFileSync(join(generated.solid, 'vite.config.js'), 'utf8'),
      /plugins: \[solid\(\)\]/,
    );
    assert.match(
      readFileSync(join(generated.solid, 'vitest.config.ts'), 'utf8'),
      /environment: 'node'/,
    );
  });

  test('the generated README starts with the generated name and title, not a mangled token', () => {
    for (const framework of FRAMEWORKS) {
      const readme = readFileSync(join(generated[framework], 'README.md'), 'utf8');
      assert.equal(readme.split('\n')[0], '# acme-skel — Skel', framework);
    }
  });

  test('both skeletons are under 100 lines', () => {
    for (const framework of FRAMEWORKS) {
      const lines = entry(framework).split('\n').length - 1;
      assert.ok(lines < 100, `${ENTRY[framework]} is ${lines} lines`);
    }
  });

  test('neither generation carries the old layout: no src/styles.js, i18n/ or src/i18n/', () => {
    for (const framework of FRAMEWORKS) {
      const files = walk(generated[framework]);
      for (const wanted of ['src/styles.css', 'authoring/en.json', 'src/messages/en.json']) {
        assert.ok(files.includes(wanted), `${framework}: ${wanted} is missing`);
      }
      for (const old of ['src/styles.js', 'i18n/en.json', 'src/i18n/en.json']) {
        assert.ok(!files.includes(old), `${framework}: ${old} was generated`);
      }
    }
  });

  test('both build on the same shared layer, so they share one behaviour test and one record', () => {
    for (const file of [
      'form-schema.json',
      'authoring/en.json',
      'src/messages/en.json',
      'src/state.js',
      'src/styles.css',
      'test/browser/behaviour.test.js',
      'test/distribution.test.mjs',
    ]) {
      assert.ok(
        readFileSync(join(generated.lit, file)).equals(readFileSync(join(generated.solid, file))),
        `${file} differs between the Lit and Solid generations`,
      );
    }
  });

  test('both name the widget as the Solid and Lit element manifests do', () => {
    for (const framework of FRAMEWORKS) {
      const manifest = JSON.parse(
        readFileSync(join(generated[framework], 'custom-elements.json'), 'utf8'),
      );
      assert.equal(manifest.modules[0].path, ENTRY[framework]);
      assert.deepEqual(checkElementManifest(manifest), [], framework);
    }
  });
});

describe("the widget tier: first party only for the project's own scope (MODULE-013)", () => {
  test('a @webnubs/ package is first party; anything else is not', () => {
    assert.equal(isFirstParty('@webnubs/widget-matching'), true);
    for (const name of ['acme-quiz', '@acme/widget-x', 'webnubs-quiz', '@webnubs-x/y']) {
      assert.equal(isFirstParty(name), false, name);
    }
  });

  test('tierArgs adds --first-party only when asked', () => {
    const base = { module: 'm.js', engine: 'chromium', json: 'r.json', seed: '1' };
    assert.deepEqual(tierArgs({ ...base, mode: 'plain' }), [
      'm.js',
      '--engine',
      'chromium',
      '--json',
      'r.json',
    ]);
    assert.deepEqual(tierArgs({ ...base, mode: 'hostile-isolated', firstParty: true }), [
      'm.js',
      '--engine',
      'chromium',
      '--json',
      'r.json',
      '--hostile',
      '--isolated',
      '--seed',
      '1',
      '--first-party',
    ]);
    assert.throws(() => tierArgs({ ...base, mode: 'other' }), /unknown widget-tier mode/);
  });
});

describe('a widget still on the old layout is told what moved', () => {
  const INSTALLER = join(KIT, 'bin', 'install-nub.mjs');

  /** A nub with the kit's old catalog folders (`i18n/`, `src/i18n/`) and none of the new. */
  function oldLayoutNub() {
    const dir = scratchDir('old-layout');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme-old' }));
    writeFileSync(join(dir, 'form-schema.json'), '{}');
    mkdirSync(join(dir, 'i18n'));
    writeFileSync(join(dir, 'i18n', 'en.json'), '{}');
    mkdirSync(join(dir, 'src', 'i18n'), { recursive: true });
    writeFileSync(join(dir, 'src', 'i18n', 'en.json'), '{}');
    return dir;
  }

  test('the catalog checks carry only the two "is now" messages, no ENOENT or key-resolution cascade', () => {
    const nub = oldLayoutNub();
    const catalogChecks = staticChecks({ dir: nub }).filter(({ name }) =>
      /catalog|FORM-029/.test(name),
    );
    assert.equal(catalogChecks.length, 2);
    const problems = catalogChecks.flatMap(({ run }) => run());
    assert.deepEqual(problems.sort(), [OLD_AUTHORING_MESSAGE, OLD_MESSAGES_MESSAGE].sort());
    for (const problem of problems) assert.doesNotMatch(problem, /ENOENT|x-grout|not a key/);
  });

  test('the checks say i18n/ is now authoring/ and src/i18n/ is now src/messages/', () => {
    const nub = oldLayoutNub();
    const all = staticChecks({ dir: nub }).flatMap(({ run }) => run());
    assert.ok(
      all.some((problem) => problem.includes('i18n/ is now authoring/')),
      all.join('\n'),
    );
    assert.ok(
      all.some((problem) => problem.includes('src/i18n/ is now src/messages/')),
      all.join('\n'),
    );
  });

  test('oldLayoutProblems is empty for the new layout', () => {
    const dir = scratchDir('new-layout');
    mkdirSync(join(dir, 'authoring'));
    mkdirSync(join(dir, 'src', 'messages'), { recursive: true });
    assert.deepEqual(oldLayoutProblems(dir), []);
  });

  test('install-nub refuses with the same wording', () => {
    const host = scratchDir('not-a-host');
    const result = spawnSync(process.execPath, [INSTALLER, oldLayoutNub(), '--host', host], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /i18n\/ is now authoring\//);
    assert.match(result.stderr, /src\/i18n\/ is now src\/messages\//);
    assert.doesNotMatch(result.stderr, /ENOENT|no authoring\/|is missing/);
  });
});

describe('install-nub: the package name', () => {
  const INSTALLER = join(KIT, 'bin', 'install-nub.mjs');

  /** A directory that passes every check before the name, under a given package name. */
  function fakeNub(name) {
    const dir = scratchDir('install');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name }));
    writeFileSync(join(dir, 'form-schema.json'), '{}');
    writeFileSync(join(dir, 'grout.json'), '{}');
    mkdirSync(join(dir, 'authoring'));
    return dir;
  }

  test('a folder with no grout.json is refused, naming the file', () => {
    const dir = fakeNub('@webnubs/widget-matching');
    rmSync(join(dir, 'grout.json'));
    const result = install(dir);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /has no grout\.json/);
  });

  const install = (dir) => {
    const host = scratchDir('not-a-host');
    return spawnSync(process.execPath, [INSTALLER, dir, '--host', host], { encoding: 'utf8' });
  };

  test('a name with no vendor prefix is refused', () => {
    const result = install(fakeNub('quiz'));
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /vendor prefix/);
  });

  test('a scoped widget name passes the name check', () => {
    const result = install(fakeNub('@webnubs/widget-matching'));
    assert.equal(result.status, 2, result.stderr);
    assert.doesNotMatch(result.stderr, /vendor prefix/);
    assert.match(result.stderr, /is not a grout-host/);
  });
});

describe("the built module's file name", () => {
  test('an unscoped package name is the file name', () => {
    assert.equal(moduleFileName('acme-quiz'), 'acme-quiz');
  });

  test('a scoped name drops the @ and joins scope and name with a hyphen', () => {
    assert.equal(moduleFileName('@webnubs/widget-matching'), 'webnubs-widget-matching');
    assert.equal(moduleFileName('@acme/quiz'), 'acme-quiz');
  });

  test('a name with no vendor prefix, or a malformed scope, is null', () => {
    for (const name of ['quiz', '@Acme/widget-x', '@acme/', 'acme-quiz/x', '@acme/a_b', '', 7]) {
      assert.equal(moduleFileName(name), null, String(name));
    }
  });
});

/** A template file with its tokens filled in as the generator would, parsed. */
function templateJson(file, name = 'acme-fixture') {
  const dir = file === 'custom-elements.json' ? 'lit' : 'shared';
  const text = readFileSync(join(TEMPLATE, dir, file), 'utf8')
    .replaceAll('__NUB_NAME__', name)
    .replaceAll('__NUB_CLASS__', 'AcmeFixture')
    .replaceAll('__NUB_TITLE__', 'Fixture');
  return JSON.parse(text);
}

describe('distribution checks: each one passes the skeleton and fails its violation', () => {
  test('the form schema: the skeleton passes', () => {
    assert.deepEqual(checkFormSchema(templateJson('form-schema.json')), []);
  });

  test('the form schema: a required string with no minLength names its pointer (F-49)', () => {
    const schema = templateJson('form-schema.json');
    delete schema.properties.statement.minLength;
    const problems = checkFormSchema(schema);
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.match(problems[0], /\/properties\/statement\b/);
    assert.match(problems[0], /F-49/);
  });

  test('the form schema: minLength 0 on a required string nested in array items fails too', () => {
    const schema = templateJson('form-schema.json');
    schema.required.push('rows');
    schema.properties.rows = {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['text'],
        properties: { text: { type: 'string', minLength: 0 } },
      },
    };
    const problems = checkFormSchema(schema);
    assert.ok(
      problems.some((problem) => problem.includes('/properties/rows/items/properties/text')),
      problems.join('\n'),
    );
  });

  test('the form schema: a required enum or const string needs no minLength (F-49)', () => {
    const schema = templateJson('form-schema.json');
    schema.required.push('stance', 'kind');
    schema.properties.stance = { type: 'string', enum: ['agree', 'disagree'] };
    schema.properties.kind = { type: 'string', const: 'statement' };
    assert.deepEqual(checkFormSchema(schema), []);
  });

  test('the form schema: an enum that admits the empty string still needs minLength (F-49)', () => {
    const schema = templateJson('form-schema.json');
    schema.required.push('stance');
    schema.properties.stance = { type: 'string', enum: ['', 'agree'] };
    assert.ok(checkFormSchema(schema).some((problem) => problem.includes('/properties/stance')));
  });

  test('the form schema: a configVersion that is not an integer of at least 1 fails', () => {
    const schema = templateJson('form-schema.json');
    schema.configVersion = 0;
    assert.ok(checkFormSchema(schema).some((problem) => /configVersion/.test(problem)));
  });

  test('a catalog: flat strings pass', () => {
    assert.deepEqual(checkCatalog(templateJson('authoring/en.json'), 'authoring/en.json'), []);
  });

  test('a catalog: a "//" key fails (F-39)', () => {
    const problems = checkCatalog({ '// note': 'a comment', 'acme-fixture.a': 'A' }, 'en.json');
    assert.equal(problems.length, 1);
    assert.match(problems[0], /F-39/);
  });

  test('a catalog: a non-string value fails, and so does a nested map', () => {
    assert.equal(checkCatalog({ 'acme-fixture.a': 1 }, 'en.json').length, 1);
    assert.equal(checkCatalog({ 'acme-fixture.a': { b: 'c' } }, 'en.json').length, 1);
    assert.equal(checkCatalog(['a'], 'en.json').length, 1);
  });

  test('catalog keys: every x-grout label and description resolves in authoring/en.json', () => {
    const schema = templateJson('form-schema.json');
    const catalog = templateJson('authoring/en.json');
    assert.deepEqual(checkCatalogKeys(schema, catalog), []);

    delete catalog['acme-fixture.statement.description'];
    const problems = checkCatalogKeys(schema, catalog);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /acme-fixture\.statement\.description/);
  });

  test("catalog keys: the root's x-grout.name resolves in authoring/en.json too", () => {
    const schema = templateJson('form-schema.json');
    const catalog = templateJson('authoring/en.json');
    delete catalog['acme-fixture.name'];
    assert.deepEqual(checkCatalogKeys(schema, catalog), [
      'form-schema.json/x-grout/name: "acme-fixture.name" is not a key in authoring/en.json.',
    ]);
  });

  test("catalog keys: a rule's own sentence resolves too, inside a condition as well", () => {
    const schema = templateJson('form-schema.json');
    const catalog = templateJson('authoring/en.json');
    schema.allOf = [
      { properties: { statement: { maxLength: 9, 'x-grout': { messages: { maxLength: 'acme-fixture.short' } } } } },
    ];
    assert.deepEqual(checkCatalogKeys(schema, catalog), [
      'form-schema.json/allOf/0/properties/statement/x-grout/messages/maxLength: "acme-fixture.short" is not a key in authoring/en.json.',
    ]);
    catalog['acme-fixture.short'] = 'Nine at most.';
    assert.deepEqual(checkCatalogKeys(schema, catalog), []);
  });

  test('the element manifest: the skeleton passes', () => {
    assert.deepEqual(checkElementManifest(templateJson('custom-elements.json')), []);
  });

  test('the element manifest: a missing export or no custom-element class fails', () => {
    const noExport = templateJson('custom-elements.json');
    noExport.modules[0].exports = noExport.modules[0].exports.filter(
      (entry) => entry.name !== 'capabilities',
    );
    assert.ok(checkElementManifest(noExport).some((problem) => /capabilities/.test(problem)));

    const noElement = templateJson('custom-elements.json');
    delete noElement.modules[0].declarations[0].customElement;
    assert.ok(checkElementManifest(noElement).some((problem) => /customElement/.test(problem)));
  });

  test('the built module: host-provided bare specifiers only pass', () => {
    const source =
      'import{css as e,html as t}from"lit";import{WebNubsElement as n}from"@webnubs/widget-base/lit";' +
      'import{parseInline as r}from"@webnubs/markdown";export{n as WidgetClass};';
    assert.deepEqual(checkBuiltModule(source), []);
    assert.ok(HOST_PROVIDED.includes('lit'));
  });

  test('the built module: a relative, a URL, an unlisted or a lit subpath specifier fails', () => {
    for (const specifier of [
      './chunk.js',
      'https://cdn.example/lit.js',
      'lodash',
      'lit/directives/class-map.js',
    ]) {
      const problems = checkBuiltModule(`import{a as b}from"${specifier}";export{b};`);
      assert.equal(problems.length, 1, `${specifier}: ${problems.join('\n')}`);
      assert.ok(problems[0].includes(specifier));
    }
    assert.equal(checkBuiltModule('import("./lazy.js");import"lit";').length, 1);
    assert.equal(checkBuiltModule('const m=await import(e);import"lit";').length, 1);
  });

  test("the built module: text that only reads like an import in a string isn't one", () => {
    // From the MCQ's and the ordering widget's own messages: prose that says "from" or "import"
    // before a quote is a string, not a module specifier.
    const source =
      'import{html as t}from"lit";' +
      'const m={a:"Choose from \\"one\\" list",b:`the built module imports "x", and from "y"`};' +
      'const s="), a = String(s(s(e, \\"";export{t as WidgetClass,m,s};';
    assert.deepEqual(checkBuiltModule(source), []);
  });

  test('the built module: HOST_PROVIDED is lit, every widget-base export, @webnubs/markdown and Solid, derived (L4)', () => {
    // Derived here independently, from the manifest read by relative path, so the kit's own
    // derivation is checked against a second reading rather than against itself.
    const manifest = JSON.parse(
      readFileSync(resolve(KIT, '..', 'widget-base', 'package.json'), 'utf8'),
    );
    const widgetBase = Object.keys(manifest.exports)
      .filter((key) => key !== './package.json')
      .map((key) =>
        key === '.' ? '@webnubs/widget-base' : `@webnubs/widget-base/${key.slice(2)}`,
      );
    // Anti-vacuity: the subpaths built so far are in the derived set.
    assert.ok(widgetBase.includes('@webnubs/widget-base/lit'));
    assert.ok(widgetBase.includes('@webnubs/widget-base/state'));
    assert.deepEqual(
      [...HOST_PROVIDED],
      [
        'lit',
        ...widgetBase,
        '@webnubs/markdown',
        // The second substrate, host-provided for Lit's reason. `solid-imports.test.mjs` is the
        // test of what each is for.
        'solid-js',
        'solid-js/web',
        'solid-js/store',
        'solid-js/html',
      ],
    );
    assert.ok(Object.isFrozen(HOST_PROVIDED));

    const problems = checkBuiltModule(
      'import{readStateBounded as a}from"@webnubs/widget-base/src/state.js";export{a};',
    );
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.ok(problems[0].includes('@webnubs/widget-base/src/state.js'));
  });

  test('the built module: a queried preference fails (A11Y-012)', () => {
    for (const body of [
      'window.matchMedia("(min-width: 1px)")',
      'const q="(prefers-reduced-motion: reduce)"',
      '@media (prefers-contrast: more){}',
    ]) {
      const problems = checkBuiltModule(`import"lit";${body}`);
      assert.equal(problems.length, 1, `${body}: ${problems.join('\n')}`);
      assert.match(problems[0], /A11Y-012/);
    }
  });

  test('the demo config: validates against the form schema, and an empty statement does not', () => {
    const schema = templateJson('form-schema.json');
    assert.deepEqual(checkDemoConfig({ statement: 'Read the notes.' }, schema), []);
    assert.ok(checkDemoConfig({ statement: '' }, schema).length > 0);
    assert.ok(checkDemoConfig({ statement: 'x', extra: 1 }, schema).length > 0);
  });

  test('runWidgetTier: a usage exit is an error that carries the suite stderr, not a verdict', async () => {
    const dir = scratchDir('tier');
    await assert.rejects(
      runWidgetTier({
        module: join(dir, 'missing.js'),
        engine: 'chromium',
        mode: 'plain',
        resultsDir: dir,
      }),
      (error) => {
        assert.match(error.message, /exit 2/);
        assert.match(error.message, /missing\.js/);
        return true;
      },
    );
  });
});

for (const framework of FRAMEWORKS)
  describe(`a ${framework} nub generated from nothing`, () => {
    const probe = scratchDir(`probe-${framework}`);
    const nub = join(probe, 'acme-kit-probe');
    const entry = ENTRY[framework];

    test('generates', () => {
      const result = generate(['acme-kit-probe', '--framework', framework, '--into', probe]);
      assert.equal(result.status, 0, `generator failed: ${result.stderr}`);
      assert.ok(statSync(nub).isDirectory());
      // Only the nub itself: the temp sibling is renamed into place, never left beside it.
      assert.deepEqual(readdirSync(probe), ['acme-kit-probe']);
    });

    test('carries no template token and no .tmpl file', () => {
      const files = walk(nub);
      assert.ok(files.includes('vite.config.js'), 'no vite.config.js');
      assert.ok(files.includes(entry), `no ${entry}`);
      assert.deepEqual(
        files.filter((file) => file.endsWith('.tmpl')),
        [],
      );
      const leftovers = files.filter((file) =>
        readFileSync(join(nub, file), 'utf8').includes('__NUB_'),
      );
      assert.deepEqual(leftovers, [], 'a template token survived generation');
    });

    test('is renamed throughout', () => {
      const source = readFileSync(join(nub, entry), 'utf8');
      assert.match(source, /export const suggestedTagName = 'acme-kit-probe';/);
      assert.match(
        source,
        {
          lit: /class AcmeKitProbe extends WebNubsElement/,
          solid: /const AcmeKitProbe = defineSolidWidget\(/,
          rozie: /const AcmeKitProbe = defineRozieWidget\(/,
        }[framework],
      );
      assert.match(source, /export \{ AcmeKitProbe as WidgetClass \}/);

      const manifest = JSON.parse(readFileSync(join(nub, 'package.json'), 'utf8'));
      assert.equal(manifest.name, 'acme-kit-probe');

      for (const catalog of ['authoring/en.json', 'src/messages/en.json']) {
        const keys = Object.keys(JSON.parse(readFileSync(join(nub, catalog), 'utf8')));
        assert.ok(keys.length > 0, `${catalog} is empty`);
        for (const key of keys) {
          assert.ok(key.startsWith('acme-kit-probe.'), `${catalog}: ${key} is not prefixed`);
        }
      }
    });

    test('carries no protocol plumbing of its own: it imports it from @webnubs/widget-base', async () => {
      // DERIVED FROM THE RUNTIME, NEVER A LIST. Every function the two plumbing subpaths export
      // is a name the probe must not define for itself, so a function added to the runtime is
      // covered here without this test changing.
      const source = readFileSync(join(nub, entry), 'utf8');
      const base = `@webnubs/widget-base/${framework}`;
      assert.match(source, new RegExp(`from '${base.replaceAll('/', '\\/')}';`));
      const names = [];
      for (const specifier of ['@webnubs/widget-base/state', '@webnubs/widget-base/text']) {
        const module = await import(specifier);
        const functions = Object.keys(module).filter((key) => typeof module[key] === 'function');
        assert.ok(functions.length > 0, `${specifier} exports no function, so this proves nothing`);
        names.push(...functions);
      }
      for (const name of names) {
        const own = [
          new RegExp(`\\bfunction\\s+${name}\\s*\\(`),
          new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*=`),
          // A class method of the same name is a copy too.
          new RegExp(`^[ \\t]+(?:async\\s+)?${name}\\s*\\([^)\\n]*\\)\\s*\\{`, 'm'),
        ];
        for (const pattern of own) {
          assert.doesNotMatch(source, pattern, `the probe defines ${name} itself`);
        }
      }
      // The settings were checked by the host when it accepted the content (FORM-055): the
      // skeleton carries no validator, and the config gate that is left (its own rules) is the
      // core's, so it neither asks a validator nor keeps a verdict.
      assert.doesNotMatch(source, /content-validate/, 'the probe carries a validator');
      assert.doesNotMatch(source, /\bvalidate\s*[,;:(=]/, 'the probe declares or calls a validator');
      assert.doesNotMatch(source, /isValidConfig|validatedConfig/, 'the probe gates config itself');
    });

    test('builds, importing only host-provided externals', () => {
      // What `pnpm install` gives a real nub, and what plan 02's checks resolve through.
      const scope = join(nub, 'node_modules', '@webnubs');
      mkdirSync(scope, { recursive: true });
      symlinkSync(KIT, join(scope, 'nub-kit'), 'dir');

      const build = runScript(nub, 'build');
      assert.equal(build.status, 0, `build failed:\n${tail(build.output)}`);

      for (const file of ['acme-kit-probe.js', 'acme-kit-probe.js.map', 'custom-elements.json']) {
        assert.ok(existsSync(join(nub, 'dist', file)), `dist/${file} was not emitted`);
      }

      // The kit's own check, which rejects `lit/*` too: grout-host maps top-level specifiers
      // only, so a subpath that builds here would fail to resolve there.
      const built = readFileSync(join(nub, 'dist', 'acme-kit-probe.js'), 'utf8');
      assert.match(
        built,
        framework === 'lit' ? /from\s*["']lit["']/ : /from\s*["']solid-js\/web["']/,
        `the built module does not import its ${framework} substrate, so the scan is broken`,
      );
      assert.deepEqual(checkBuiltModule(built), []);
    });

    test('opens in the workbench, and starts with a default example', () => {
      const manifest = JSON.parse(readFileSync(join(nub, 'package.json'), 'utf8'));
      assert.equal(manifest.scripts.workbench, 'webnubs-workbench .');
      assert.equal(manifest.devDependencies['@webnubs/workbench'], 'workspace:*');
      const example = JSON.parse(readFileSync(join(nub, 'examples', 'default.json'), 'utf8'));
      assert.equal(example.label, 'Default');
    });

    test('passes every static distribution check', () => {
      const failing = staticChecks({ dir: nub })
        .map(({ name, run }) => ({ name, problems: run() }))
        .filter(({ problems }) => problems.length > 0);
      assert.deepEqual(failing, []);
    });

    test('passes its own test script: the build, the inherited browser tests, the distribution checks and conformance', () => {
      const run = runScript(nub, 'test');
      // The whole output is kept for a person to read; the assertions below quote only its tail.
      writeFileSync(join(RESULTS, `probe-test-${framework}.log`), run.output);
      assert.equal(run.status, 0, `the probe's own tests failed:\n${tail(run.output, 80)}`);

      // Vitest's summary line. Zero tests collected would also exit 0 under some
      // configurations, and a nub whose tests never ran has proven nothing.
      // eslint-disable-next-line no-control-regex
      const plain = run.output.replace(/\u001b\[[0-9;]*m/g, '');
      const passed = /Tests\s+(\d+) passed/.exec(plain);
      assert.ok(passed !== null, `no Vitest summary in the output:\n${tail(plain)}`);
      assert.ok(Number(passed[1]) > 0, 'the probe ran no browser tests');
      assert.doesNotMatch(plain, /Tests\s+.*\d+ failed/);

      // node:test's summary, from `test/distribution.test.mjs`, in either reporter's spelling.
      const nodePass = /^(?:#|ℹ) pass (\d+)$/m.exec(plain);
      const nodeFail = /^(?:#|ℹ) fail (\d+)$/m.exec(plain);
      assert.ok(nodePass !== null && nodeFail !== null, `no node:test summary:\n${tail(plain)}`);
      assert.ok(Number(nodePass[1]) > 0, 'the distribution suite ran nothing');
      assert.equal(Number(nodeFail[1]), 0);

      // One summary line per engine and mode, and one configured grade per engine. Matching the
      // lines themselves, not just a zero exit, is what shows the engines actually ran.
      const engines = (process.env.NUB_ENGINES ?? 'chromium,firefox,webkit')
        .split(',')
        .map((engine) => engine.trim())
        .filter(Boolean);
      for (const engine of engines) {
        for (const mode of ['plain', 'hostile-isolated']) {
          assert.match(
            plain,
            new RegExp(`^widget tier ${engine} ${mode}: pass \\d+, fail 0, cantTell \\d+`, 'm'),
            `no clean ${engine} ${mode} run`,
          );
        }
        assert.match(plain, new RegExp(`^configured A11Y-020 ${engine}: pass`, 'm'));
      }
    });
  });
