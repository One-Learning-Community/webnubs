// The repository lints under exactly the rules it publishes.
//
// This spreads `@webnubs/eslint-config` — the shareable config in
// packages/eslint-config — rather than restating any of it. If the published ban
// ever stops firing, this repo's own `pnpm lint` stops enforcing it too, so the
// failure is visible here and not only in a third party's project.
//
// The import is by relative path rather than by the `@webnubs/eslint-config`
// specifier because resolving the bare specifier would require adding the package
// to the root package.json dependencies, and root package.json is owned by plan
// An earlier change specifically so that same-wave plans cannot collide on it. The module is
// identical either way.
import webnubs, { globals } from './packages/eslint-config/index.js';

// The bare-specifier half of `conformance-suite-must-not-import-markdown`.
//
// dependency-cruiser CANNOT enforce that rule against the form anyone would actually
// write. It matches `to: { path: ... }` against a RESOLVED module, and it reports
// `couldNotResolve: true` for `import '@webnubs/markdown'` — so the bare form cruises
// clean while the relative form, which crosses three directory levels and which nobody
// writes, is the only one that fires. Reproduced both ways before this block was added.
//
// The self-test used to justify its relative-only probes by saying `packages/conformance`
// had no `package.json`. It has one now, and it declares both `@webnubs/markdown` and
// `@webnubs/widget-base` as `workspace:*` with live symlinks under its own
// `node_modules/@webnubs/` — so the bare form is precisely the form that RESOLVES at
// runtime. The depcruise rule stays: it covers the relative form, and it is the rule the
// published spec cites. This covers the form depcruise structurally cannot see.
//
// Scoped to the same two directories as the depcruise rule and for the same reason: a
// widget FIXTURE under test legitimately imports the parser, and `src/server.js`
// legitimately serves it. Only the suite's own host and assertion code is forbidden to
// import what the suite grades — an assertion that reached for the reference parser to
// decide what a conformant parse looks like could not fail a reference parser that was
// wrong, because it would be comparing that parser against itself.
const CONFORMANCE_SERVES_NOT_IMPORTS =
  'The conformance suite SERVES this module and must never import it (CONF-01, D-14). ' +
  'An assertion that imported the reference implementation would grade a third-party ' +
  'implementation against it rather than against the published specification text. ' +
  'Write the assertion from spec/protocol/ instead. Fixtures are outside this scope ' +
  'on purpose, so a widget twin may import what it needs. src/server.js is INSIDE it ' +
  'and still serves both packages, because it holds their specifiers as string data ' +
  'rather than importing them — serving a module is not importing it.';

// Derive, never restate. A later flat-config block REPLACES a rule entry wholesale, so
// listing only the two new specifiers here would silently drop the unsafeHTML, unsafeSVG
// and katex bans inside these two directories — the exact class of quiet weakening these
// boundary rules exist to prevent. Fails closed if the published shape ever moves.
const publishedRestrictedImports = webnubs
  .map((block) => block?.rules?.['no-restricted-imports'])
  .filter(Boolean)
  .at(-1);

if (!publishedRestrictedImports) {
  throw new Error(
    'eslint.config.js: could not find `no-restricted-imports` in @webnubs/eslint-config. ' +
      'The conformance import ban below extends that rule and must not replace it. ' +
      'Refusing to lint with a silently narrowed ban.',
  );
}

const [, publishedRestrictedOptions = {}] = publishedRestrictedImports;

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-a/**',
      '**/dist-b/**',
      '**/.turbo/**',
      // VitePress's development cache: bundled copies of its dependencies.
      'docs/.vitepress/cache/**',
      // Generated artifacts an application PUBLISHES rather than authors. `dist` above
      // covers build output; this covers `apps/viewer-harness/public/`, where a build step
      // puts a copy of the built widget module and the substrate the page supplies through
      // its import map. Linting them lints third-party emitted bytes, which produces
      // hundreds of findings nobody can act on and which no author of this repository
      // wrote — the same reason `dist` is here.
      'apps/*/public/**',
      // Composer's dependency tree for the Laravel host: third-party code, the PHP
      // counterpart of `node_modules`, that no author of this repository wrote. Only
      // `vendor/` — the app's authored `scripts/build-studio.mjs` stays under the
      // published rules.
      'apps/php-host/vendor/**',
      // What the Laravel host has installed locally: widget and authoring files copied from a
      // distribution's `dist`, and the host's own builds. Gitignored, and built bytes, so
      // linting them is linting `dist` by another path. It first bit when a widget shipped a
      // minified authoring module.
      'apps/php-host/storage/**',
      // The same for the Laravel package's own `composer install` (php/laravel holds no JS).
      'php/laravel/vendor/**',
      // Every line in here is a deliberate violation; ban-rules.test.js lints it
      // through the ESLint Node API, which does not consult this list.
      'packages/eslint-config/test/fixtures/**',
      // A cold implementer's widget, copied in unchanged and graded by `gate:cold-proof`. It
      // was written outside this repository under nobody's lint rules, and it is never edited
      // here: linting it would ask for changes to evidence.
      'proofs/**',
    ],
  },

  ...webnubs,

  {
    name: 'webnubs/repo-node-sources',
    files: ['scripts/**', '*.config.{js,ts,mjs}', '**/*.mjs', '**/*.cjs', '**/test/**'],
    languageOptions: {
      globals: { ...globals.nodeBuiltin },
    },
  },
  {
    // The wrong-host adapter subjects are Node scripts by construction: the tier
    // spawns each one with `process.execPath` and speaks the adapter protocol to it
    // over stdin/stdout. They are plain `.js` under `fixtures/`, so none of the
    // patterns above reaches them and `process` reads as undefined — 23 `no-undef`
    // errors across the first two adapters, which is what this block clears. The
    // alternative, a `/* global process */` line in each file, has to be remembered
    // by every adapter ever added; this states the fact once, where it is true.
    name: 'webnubs/wrong-host-adapter-subjects',
    files: ['packages/conformance/fixtures/wrong-host/*-adapter.js'],
    languageOptions: {
      globals: { ...globals.nodeBuiltin },
    },
  },
  {
    // The rule can't see a template, so it reports a constant only the template reads. The
    // docs' components have several.
    name: 'webnubs/docs-components',
    files: ['docs/**/*.vue'],
    rules: { 'no-useless-assignment': 'off' },
  },
  {
    name: 'webnubs/repo-commonjs-sources',
    files: ['**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
  },
  {
    name: 'webnubs/conformance-suite-must-not-import-what-it-serves',
    files: ['packages/conformance/src/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          ...publishedRestrictedOptions,
          paths: [
            ...(publishedRestrictedOptions.paths ?? []),
            { name: '@webnubs/markdown', message: CONFORMANCE_SERVES_NOT_IMPORTS },
            { name: '@webnubs/widget-base', message: CONFORMANCE_SERVES_NOT_IMPORTS },
          ],
          // Sub-path exports are the same import wearing a different name:
          // `@webnubs/markdown/tiers` and `@webnubs/markdown/math` are real export keys,
          // and `@webnubs/widget-base/lit` is the substrate's. A `paths` entry matches an
          // exact specifier only, so without these patterns the ban is one character from
          // being bypassed.
          patterns: [
            ...(publishedRestrictedOptions.patterns ?? []),
            {
              group: ['@webnubs/markdown/*', '@webnubs/widget-base/*'],
              message: CONFORMANCE_SERVES_NOT_IMPORTS,
            },
          ],
        },
      ],
    },
  },
];
