// Boundary rules for the WebNubs monorepo.
//
// Every rule is `severity: 'error'`, which is what makes them gates rather than
// advice: dependency-cruiser exits non-zero on an error-severity violation, so
// `pnpm gate:boundary-depcruise` fails CI instead of printing a warning nobody reads.
//
// A forbidden rule that matches nothing reports success forever, which is
// indistinguishable from a rule that is working. `scripts/gate-boundary-selftest.mjs`
// is the negative proof, and it manufactures a violation for eight of the nine
// rules below in turn — the ninth is `spec-dir-has-no-code-deps`, and its header
// records why it has none. A rule added here without a probe added there is a rule
// nobody has evidence about, and the diff is where that omission is visible.
//
// THE ARITHMETIC IS RESTATED WHENEVER A RULE LANDS: five-of-six, then six-of-seven on
// 2026-08-22 with `conformance-suite-must-not-import-markdown`, and eight-of-nine on
// 2026-09-15 with `conformance-suite-must-not-import-migrate`. A count left stale is
// the same defect the paragraph above describes, wearing a sentence that reads as
// though somebody checked — AND IT WAS STALE WHEN THIS RULE LANDED. The line said
// six-of-seven while the file held eight rules and the roster held eleven probes
// covering seven of them; `viewer-must-not-import-migrate` had landed with its probe
// and without its sentence. Restating on a landing is therefore not enough on its
// own, because the landing that skips it leaves nothing behind to notice. The
// counts above are the two this file can be read against, so a reader who counts
// `forbidden` and counts distinct `ruleName`s in the roster can settle it in a
// minute rather than trusting this paragraph.
//
// MEASURED 2026-08-16, BECAUSE THE ANSWER DECIDES WHETHER EVERY RULE HERE HAS A
// HOLE THE SHAPE OF A COMPONENT: dependency-cruiser 18.2.0 DOES resolve `.vue`
// files and DOES parse their script blocks. A clean cruise of `packages spec`
// reports 20 `.vue` modules, and `packages/studio-editor/src/CustomFieldSlot.vue`
// carries four dependencies — three workspace-relative and one to `vue` itself.
// So an import written inside a single-file component is subject to every rule
// below exactly as one written in a plain module. This was worth measuring rather
// than assuming: an earlier change moved a dynamic import into that same component's
// setup and twelve of thirteen cases in ITS OWN source walk stayed green, because
// that walker reads source text and does not know what a `<script>` block is.
// The probe for the last rule below is deliberately a `.vue` file, so this
// property is proven on every run instead of recorded in a comment that ages.
module.exports = {
  forbidden: [
    {
      name: 'conformance-must-not-import-implementation',
      comment:
        'CONF-01: the conformance suite depends only on protocol-types and ' +
        'requirements.json. An import path to the viewer means the suite is ' +
        'testing the reference implementation, not the spec. ' +
        'The suite must never import the studio for the same reason it must never ' +
        'import the viewer — the studio is a reference implementation of the ' +
        'authoring tier, and a suite that imported it could not fail it — and the ' +
        'studio’s demonstration application is SERVED over the network rather than ' +
        'imported, which is precisely what keeps the policy and accessibility gates ' +
        'possible without the import edge this rule forbids. ' +
        'Note that scripts/gate-boundary-why.mjs derives its forbidden-package list ' +
        'from this `to.path`, so a name added to the alternation is also a name the ' +
        'conformance manifest may not declare. That coupling is deliberate: the two ' +
        'checks cover the source graph and the resolved tree, and they must not drift. ' +
        'THE TELEMETRY BRANCH ADMITS DIGITS, AND IT DID NOT UNTIL 2026-08-17. The class ' +
        'was `[a-z]+`, which matches `telemetry-scorm` and does NOT match ' +
        '`telemetry-scorm12` — so the first adapter named for the specification version ' +
        'it targets would have been outside the most important boundary in this ' +
        'repository, and the rule would have gone on reporting success. The defect was ' +
        'found by EXECUTING the pattern against the intended directory name, not by ' +
        'reading it; reading it is what had already been done. Anyone widening this ' +
        'alternation again should execute it too, and should add the probe in ' +
        'scripts/gate-boundary-selftest.mjs that would have caught this one — the ' +
        'absence of that probe is why the hole survived being written down.',
      severity: 'error',
      from: { path: '^packages/conformance/' },
      to: { path: '^packages/(viewer|studio-editor|studio-host|channel|telemetry-[a-z0-9]+)/' },
    },
    {
      name: 'conformance-suite-must-not-import-widget-base',
      comment:
        'CONF-01, the half the rule above cannot express: the suite may serve ' +
        'the widget substrate and may not import it. The suite’s hosts write the ' +
        'capability attenuation of CHANNEL-010 from the published specification ' +
        'text rather than by importing the reference client, because a suite that ' +
        'imported the reference client could not fail a reference client that was ' +
        'wrong — which is the whole of CONF-01. Two copies of forty lines is the ' +
        'cheaper price, and register.js set that precedent in Phase 1. ' +
        'Deliberately NOT added to the rule above: a widget under test legitimately ' +
        'imports @webnubs/widget-base and the harness must resolve and serve it, so ' +
        'forbidding it across the whole package would break the very fixture that ' +
        'proves the substrate is optional. ' +
        'THE SCOPE USED TO BE THE TWO DIRECTORIES HOLDING THE SUITE’S OWN ' +
        'IMPLEMENTATION, AND THAT ARGUMENT STOPPED BEING TRUE — so it is revised ' +
        'here rather than left for the next reader to defend. There are THREE such ' +
        'directories now: Phase 05.6 wrote the whole of the host tier into ' +
        'src/host-tier/, and the old `(host|assertions)` alternation matched ' +
        'NEITHER of its branches there, because `host-tier` does not match `host/`. ' +
        'The gap was ' +
        'MEASURED rather than inferred: a planted `import "@webnubs/markdown"` in ' +
        'packages/conformance/src/host-tier/render.js passed `depcruise --validate` ' +
        'across 675 modules with no violations, and passed eslint silently. ' +
        '`from` is therefore now the whole of src/, and src/server.js being INSIDE ' +
        'it costs nothing: that file holds @webnubs/widget-base and ' +
        '@webnubs/markdown as STRING data it resolves and serves over HTTP, never ' +
        'as import statements, and the count of real imports of either package ' +
        'anywhere under packages/conformance/src/ measured ZERO before this ' +
        'widening. Neither dependency-cruiser nor no-restricted-imports reads a ' +
        'string literal as an edge, so what distinguishes a module the suite serves ' +
        'from one it imports is the FORM the specifier takes, not the directory it ' +
        'sits in. ' +
        'fixtures/ remains OUTSIDE the scope, which is what keeps the Lit twin able ' +
        'to import @webnubs/widget-base/lit and keeps the Markdown-using twin able ' +
        'to exist at all beside the Markdown-free one it is graded against; that ' +
        'negative case is ASSERTED in ' +
        'packages/conformance/test/suite-must-not-import-what-it-serves.test.js ' +
        'rather than argued for here, which is what makes the scope demonstrably ' +
        'right rather than merely strict. ' +
        'Its probe is in scripts/gate-boundary-selftest.mjs, sits under ' +
        'src/host-tier/, and was watched to fire against the narrowed pattern ' +
        'before this widening was believed.',
      severity: 'error',
      from: { path: '^packages/conformance/src/' },
      to: { path: '^packages/widget-base/' },
    },
    {
      name: 'conformance-suite-must-not-import-installer',
      comment:
        'CONF-01 applied to the HOST tier, and the reason the tier is worth running. ' +
        'The host tier GRADES the reference installer and must never import it: a ' +
        'suite that imported the installer could not fail an installer that was ' +
        'wrong, and every test would stay green while the guarantee had quietly ' +
        'stopped existing. It is reached as a SUBPROCESS over the adapter protocol, ' +
        'exactly as an installer written in PHP would be \u2014 which is also what ' +
        'proves the tier does not require its subject to be JavaScript. INTEGRITY-001, ' +
        '-002 and -003 are language-neutral obligations and a tier that could only ' +
        'grade a Node installer would falsify the thesis it exists to defend. ' +
        'Scoped to the whole package rather than to src/: nothing in the suite has ' +
        'any business importing the installer, including its own tests, because a ' +
        'test that imported it would be asserting against the same code the adapter ' +
        'runs and the subprocess boundary would stop being the thing under test.',
      severity: 'error',
      from: { path: '^packages/conformance/' },
      to: { path: '^packages/installer/' },
    },
    {
      name: 'conformance-suite-must-not-import-migrate',
      comment:
        'CONF-05 applied to the migration runner, and the rule above’s argument made ' +
        'about a second subject rather than paraphrased. The host tier GRADES ' +
        '@webnubs/migrate over the adapter protocol as a SUBPROCESS, exactly as it would ' +
        'grade a runner written in PHP — which is also what proves the tier does not ' +
        'require its subject to be JavaScript. An import would make the tier unable to ' +
        'fail a runner that was wrong, and every test would stay green while the ' +
        'guarantee had quietly stopped existing. MIGRATE-015 through -032 are ' +
        'language-neutral obligations about what a runner must do with a chain of ' +
        'records, and a tier that could only grade a Node runner would falsify the ' +
        'thesis it exists to defend. ' +
        'Scoped to the whole package rather than to src/, deliberately and on the ' +
        'installer rule’s precedent: a test that imported the runner would be ' +
        'asserting against the same code the adapter runs, and the subprocess boundary ' +
        'would stop being the thing under test. ' +
        'THE SUBJECT A READER WILL LOOK FOR HERE AND NOT FIND IS packages/studio-editor/, ' +
        'AND ITS ABSENCE IS NOT AN OVERSIGHT. Phase 05.6 adds two subjects the host tier ' +
        'grades over the adapter protocol and only one of them needs a rule: ' +
        'studio-editor is ALREADY forbidden from packages/conformance/ by ' +
        'conformance-must-not-import-implementation’s `to.path` alternation at the ' +
        'top of this file. A reader who counts the subjects, counts the rules, and finds ' +
        'one fewer than expected should find the answer in this comment rather than ' +
        're-deriving it from the alternation. ' +
        'WHY A SEPARATE RULE RATHER THAN A NAME ADDED TO THAT ALTERNATION. ' +
        'scripts/gate-boundary-why.mjs derives its forbidden-PACKAGE list from that one ' +
        '`to.path`, so a name added there is also a name the conformance MANIFEST may ' +
        'not declare — a second, different consequence nobody asked for, and one ' +
        'that would land on a package the suite may legitimately need to declare in ' +
        'order to spawn. @webnubs/installer is a separate rule for exactly that reason ' +
        'and this follows it. ' +
        'Its probe is in scripts/gate-boundary-selftest.mjs and was watched to fire ' +
        'before this rule was believed — see that file’s header, and this ' +
        'file’s.',
      severity: 'error',
      from: { path: '^packages/conformance/' },
      to: { path: '^packages/migrate/' },
    },
    {
      name: 'conformance-suite-must-not-import-markdown',
      comment:
        'CONF-01 and D-14, which is the rule above generalised rather than ' +
        'paraphrased: the suite may serve the Markdown parser and may not import it. ' +
        'The suite is a host, and a host supplies host-provided modules \u2014 so ' +
        '`src/server.js` resolves the installed @webnubs/markdown, hashes every ' +
        'reachable file, and emits the specifier into every generated page\u2019s ' +
        'import map. What it must never do is IMPORT it. An assertion that reached ' +
        'for the reference parser to decide what a conformant parse looks like could ' +
        'not fail a reference parser that was wrong, because it would be comparing ' +
        'that parser against itself; assertion code writes from the published ' +
        'specification text instead, which is the whole of CONF-01 said about a ' +
        'second module. ' +
        'Deliberately NOT widened to the whole package, for the reason the rule above ' +
        'gives and one more: a widget under test legitimately imports the parser, so ' +
        'forbidding it across `packages/conformance/` would break the very fixture ' +
        'that proves the parser is optional \u2014 the Markdown-free twin and its ' +
        'Markdown-using counterpart are graded against each other, and only one of ' +
        'them can exist under a package-wide ban. ' +
        'THE SCOPE USED TO BE THE TWO DIRECTORIES HOLDING THE SUITE\u2019S OWN ' +
        'IMPLEMENTATION, AND THAT ARGUMENT STOPPED BEING TRUE \u2014 so it is revised ' +
        'here rather than left for the next reader to defend. There are THREE such ' +
        'directories now: Phase 05.6 wrote the whole of the host tier into ' +
        '`src/host-tier/`, and the old `(host|assertions)` alternation matched ' +
        'NEITHER of its branches there, because `host-tier` does not match `host/`. ' +
        'The gap was ' +
        'MEASURED rather than inferred: a planted `import "@webnubs/markdown"` in ' +
        '`packages/conformance/src/host-tier/render.js` passed `depcruise --validate` ' +
        'across 675 modules with no violations, and passed eslint silently. That is ' +
        'the directory the whole of this tranche\u2019s implementation lives in, so the ' +
        'hole was proportional to the phase rather than incidental to it. ' +
        '`from` is therefore now the whole of `src/`, and `src/server.js` being ' +
        'INSIDE it costs nothing: that file holds @webnubs/markdown and ' +
        '@webnubs/widget-base as STRING data it resolves and serves over HTTP, never ' +
        'as import statements, and the count of real imports of either package ' +
        'anywhere under `packages/conformance/src/` measured ZERO before this ' +
        'widening. Neither dependency-cruiser nor no-restricted-imports reads a ' +
        'string literal as an edge, so what distinguishes a module the suite serves ' +
        'from one it imports is the FORM the specifier takes, not the directory it ' +
        'sits in. ' +
        '`fixtures/` remains OUTSIDE the scope, which is what keeps the ' +
        'Markdown-using twin able to exist at all beside the Markdown-free one it is ' +
        'graded against, and the Lit twin able to import @webnubs/widget-base/lit; ' +
        'that negative case is ASSERTED in ' +
        '`packages/conformance/test/suite-must-not-import-what-it-serves.test.js` ' +
        'rather than argued for here, which is what makes the scope demonstrably ' +
        'right rather than merely strict. ' +
        'Its probe is in scripts/gate-boundary-selftest.mjs, sits under ' +
        '`src/host-tier/`, and was watched to fire against the narrowed pattern ' +
        'before this widening was believed \u2014 see the header of that file, and ' +
        'this one.',
      severity: 'error',
      from: { path: '^packages/conformance/src/' },
      to: { path: '^packages/markdown/' },
    },
    {
      name: 'spec-tools-may-read-only-the-conformance-registry',
      comment:
        'CONF-03: the coverage gate must know which requirement identifiers an ' +
        'assertion can actually RETURN, and that set lives in one module — ' +
        '`EMITTABLE_REQUIREMENTS` in packages/conformance/src/index.js. The spec ' +
        'tooling reading it is a real import edge across the boundary the two rules ' +
        'above police, so it is DECIDED HERE rather than discovered later: exactly ' +
        'that one module is readable and every other module in the package is not. ' +
        'THE DIRECTION IS WHAT MAKES IT SAFE, and the rule is written so the direction ' +
        'cannot quietly reverse. The tooling reads the suite’s registry; the suite ' +
        'reads nothing of the tooling’s, so the suite’s published dependency graph is ' +
        'unchanged and `gate:boundary-tarball` sees the same tarball it saw before. ' +
        'The opposite edge — the suite importing spec-tools — is not covered by this ' +
        'rule and does not need to be: spec-tools is not an implementation package, ' +
        'and a suite that imported it would be caught by `gate:boundary-why` the ' +
        'moment the manifest declared it. ' +
        'WHY A SINGLE-MODULE EXCEPTION RATHER THAN NO RULE AT ALL. Nothing forbade ' +
        'this edge before, which means "spec-tools imports the whole conformance ' +
        'package" was already permitted and nothing would have reported it. Each ' +
        'registry is a short list of identifiers; the rest of that package is a web ' +
        'server, three browser hosts and every assertion. A tooling package that ' +
        'reached into those would be running the suite rather than reading it, and the ' +
        '`pathNot` is what keeps those two verbs apart — the same distinction the ' +
        'widget-base rule above makes between serving a module and importing one. ' +
        'TWO REGISTRIES AS OF PHASE 05.5, AND THE EXCEPTION NAMES BOTH. The suite now ' +
        'grades two subjects: `src/index.js` carries what an assertion can report about ' +
        'a WIDGET and `src/host-tier/index.js` what one can report about a HOST. The ' +
        'coverage gate has to join BOTH, because an identifier the host tier emits but ' +
        'the gate cannot see resolves to "neither an assertion nor a register entry" — ' +
        'and the cheapest way to make that gate green is a register entry claiming the ' +
        'requirement is covered by review, which would be the register lying in the one ' +
        'direction it exists to prevent. The alternation is deliberately an alternation ' +
        'of two named files rather than `src/*/index.js`: a third registry should have ' +
        'to be added here on purpose. ' +
        'THE EXCEPTION IS WRITTEN AGAINST A RESOLVED PATH AND THE IMPORT MUST STAY ' +
        'RELATIVE, WHICH WAS MEASURED. dependency-cruiser 18.2.0, 2026-08-20: ' +
        '`import "../../conformance/src/index.js"` from packages/spec-tools/src ' +
        'resolves to `packages/conformance/src/index.js`, which is the string below. ' +
        'A bare `@webnubs/conformance` does NOT resolve — spec-tools does not declare ' +
        'it, so the cruise reports the raw specifier with `couldNotResolve: true` — ' +
        'and an exception written against that string would exempt every other ' +
        'unresolved subpath of the same package. Declaring the dependency to make it ' +
        'resolve would put Playwright and axe-core into the build tooling’s install ' +
        'graph, which is the manifest-level leak gate:boundary-why exists to catch in ' +
        'the other direction. If anyone rewrites the import as a bare specifier, this ' +
        'rule fires on the legitimate read and the fix is to restore the relative path, ' +
        'not to widen the exception. ' +
        'The probe in scripts/gate-boundary-selftest.mjs manufactures a spec-tools ' +
        'import of src/server.js, which is the nearest module the exception does not ' +
        'cover.',
      severity: 'error',
      from: { path: '^packages/spec-tools/' },
      to: {
        path: '^packages/conformance/',
        pathNot: '^packages/conformance/src/(index|host-tier/index)\\.js$',
      },
    },
    {
      name: 'spec-dir-has-no-code-deps',
      comment: 'D-13: spec/ must stay self-contained so the v1 repo split is mechanical.',
      severity: 'error',
      from: { path: '^spec/' },
      to: { path: '^(packages|apps|widgets)/' },
    },
    {
      name: 'viewer-must-not-import-migrate',
      comment:
        'MIGRATE-011 and MIGRATE-034: a host’s render path must not resolve the ' +
        'records entry point and must not run the chain. The pair is what makes ' +
        'migration code ABSENT from a learner’s browser rather than merely fast in ' +
        'it, and the distinction is the whole reason there are two requirements. ' +
        '"Migration is quick enough to run at render time" is a claim about every ' +
        'record any vendor will ever ship, made in advance, on behalf of code this ' +
        'project does not control — and it is false the first time someone writes a ' +
        'step that walks a large repeatable group. "Migration does not run here" is ' +
        'a claim about one module graph, and it holds whatever any record does. ' +
        'That is why this is a boundary rule and not a benchmark: a benchmark would ' +
        'have to be re-run against content nobody has authored yet. ' +
        '`from` is the whole viewer package rather than a subdirectory of it, which ' +
        'is the opposite of the widget-base rule’s scoping and is right for the ' +
        'opposite reason: the viewer has no legitimate reason to serve the runner ' +
        'either, so there is no verb here to keep apart from importing.',
      severity: 'error',
      from: { path: '^packages/viewer/' },
      to: { path: '^packages/migrate/' },
    },
    {
      name: 'browser-tier-must-not-import-code-generating-validator',
      comment:
        'SCHEMA-03: the same validator runs at author time and at render time ' +
        'WITHOUT `unsafe-eval`. Two validators exist in this repository on purpose. ' +
        'Ajv compiles a schema by building a function from a string, which is safe ' +
        'at install time in Node — a deliberate, auditable admin action — and is ' +
        'untenable in a browser, because an LMS embedding is exactly where ' +
        '`script-src` does not carry `unsafe-eval`. `@cfworker/json-schema` is the ' +
        'render-time answer and evaluates nothing. So an import edge from a package ' +
        'that ships to a browser to the code-generating validator is not a style ' +
        'question: it is the moment the product’s privilege-separation claim stops ' +
        'being true, and it would be discovered by a customer whose policy blocks ' +
        'the page rather than by anyone here. ' +
        '`from` names every tier whose output reaches a browser, and it is TWO ' +
        'patterns rather than one because the widget tier does not live under ' +
        '`packages/`. `^widgets/` covers it, and a widget is precisely the artifact ' +
        'this rule is for: a widget is the thing loaded into a CSP-constrained LMS ' +
        'iframe, so a widget acquiring an Ajv edge is the failure in its purest form, ' +
        'and until 2026-08-17 it was the one tier the rule could not see. ' +
        '`markdown-lit` joins the packages alternation for the same reason `markdown` ' +
        'is already in it — it renders into a widget’s shadow root; `markdown-dom` ' +
        'joins for the same reason. ' +
        'A `from` naming a directory the validator is not pointed at cannot fire, so ' +
        'the root `gate:boundary-depcruise` script scans `widgets` as well as ' +
        '`packages` and `spec`; the two must be changed together. ' +
        '`packages/protocol-types` is DELIBERATELY ABSENT and is not an oversight: ' +
        'its Node tests validate the fixed protocol schemas with Ajv, which is the ' +
        'install-time tier doing exactly what it is for. ' +
        'THE `to` PATTERN MATCHES A RAW SPECIFIER AS WELL AS A RESOLVED PATH, AND ' +
        'THE FIRST ALTERNATIVE IS THE ONE THAT DOES THE WORK. Measured 2026-08-16: ' +
        'under the strict pnpm layout none of these four packages declares Ajv, so ' +
        '`import "ajv"` from any of them does not resolve at all — dependency-cruiser ' +
        'reports a module whose `source` is the string `ajv` with `couldNotResolve`, ' +
        'and a pattern written only against `node_modules/…` would match nothing and ' +
        'report success forever. The second alternative covers the day one of them ' +
        'declares the dependency, when the same import resolves to ' +
        '`node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js` instead. ' +
        'Both forms were observed before this pattern was written, and the probe in ' +
        'scripts/gate-boundary-selftest.mjs exercises the first one on every run.',
      severity: 'error',
      from: {
        path: [
          '^packages/(studio-editor|content-validate|viewer|markdown|markdown-lit|markdown-dom)/',
          '^widgets/',
        ],
      },
      to: { path: '(^ajv(-formats)?(/|$))|((^|/)node_modules/(\\.pnpm/)?ajv(-formats)?[@/])' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.base.json' },
  },
};
