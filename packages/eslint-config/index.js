// @webnubs/eslint-config — the HTML-string and dynamic-evaluation ban, as an
// installable artifact.
//
// This package is published rather than private on purpose (C-14). The project's
// locked rich-text constraint is "Markdown only, AST rendered to Lit templates,
// never unsafeHTML". A constraint enforced by a paragraph in a document is a
// convention; a constraint enforced by a rule a third party can install is a
// property. Publishing is what turns the first into the second.
//
// The ban list below is deliberately a data structure rather than an inline rules
// object. `test/ban-rules.test.js` imports it and asserts that every entry actually
// reports against a violating fixture — because a config that reports nothing is
// indistinguishable from a config doing its job unless something proves it fires.
// Adding an entry here without adding a fixture case fails that test.

import js from '@eslint/js';
import globals from 'globals';
import litPlugin from 'eslint-plugin-lit';
import litA11yPlugin from 'eslint-plugin-lit-a11y';
import vuePlugin from 'eslint-plugin-vue';
import solidPlugin from 'eslint-plugin-solid';
import jsxA11yPlugin from 'eslint-plugin-jsx-a11y-x';
import tseslint from 'typescript-eslint';

// Re-exported so a consumer composing this config can add environment globals for
// their own build scripts or tests without a second install of the same package —
// and, more importantly, without a version of it that disagrees with ours.
export { default as globals } from 'globals';

const AST_TO_LIT =
  'Render the Markdown AST to a Lit template, or pass a real DOM Node into a Lit child expression.';

/**
 * The enumerated ban — the early warning, and deliberately not described as the
 * enforcement.
 *
 * WHAT THIS LIST CAN SEE. A call or a property access written under the banned
 * name. Every selector below matches on `callee.name`, `property.name`, or
 * `property.value`, which means it reads identifiers in the source text.
 *
 * WHAT IT CANNOT SEE, and this is a property of name matching rather than a gap
 * waiting to be patched: the same capability reached indirectly.
 * `globalThis['Function']` is a computed member access whose property is a string
 * literal, and `Reflect.construct(Function, [...])` never puts the constructor in
 * callee position at all. Neither is matched by anything here, and extending the
 * selectors to chase them is not the answer — a pattern list racing every indirect
 * route to the same capability is the denylist-you-patch-forever model this project
 * rejects for sanitisers, and it loses that race for exactly the same reason.
 *
 * WHAT DOES HOLD, in increasing order of what it actually establishes:
 *
 *   1. This list. It names the direct forms and fails a build that writes one.
 *      Fast, local, and the layer that catches what people actually type.
 *   2. `no-eval`, `no-implied-eval` and `no-new-func`, enabled below. These cover
 *      dynamic-evaluation shapes a name selector misses — `setTimeout('code')`,
 *      `javascript:` URLs, and the Function constructor reached through an alias.
 *   3. `packages/conformance/tests/studio-csp.spec.js`. The served policy carries
 *      no `'unsafe-eval'`, and the gate asserts the violation list is empty across
 *      three engines. This is the only layer that establishes no string was
 *      evaluated on the page, because it observes what the engine refused rather
 *      than what the source text spells — so it does not care how the capability
 *      was named, or whether anyone thought to ban that name.
 *
 * Cite layer 3 when the claim is that a form is ABSENT. Cite this list when the
 * claim is that a form is caught at build time. They are different claims, and the
 * distance between them is the reason this comment is long.
 *
 * Adding an entry is a change to what the protocol guarantees and needs the same
 * review as a spec change, plus a matching case in `test/fixtures/violations.js`.
 * `test/ban-rules.test.js` asserts every declared entry reports against that
 * fixture, so an entry added without a case fails the suite rather than sitting
 * inert and looking like coverage.
 *
 * @type {ReadonlyArray<{id: string, selector: string, message: string}>}
 */
export const BANNED_FORMS = Object.freeze([
  {
    id: 'unsafeHTML',
    selector:
      "CallExpression[callee.name='unsafeHTML'], ImportSpecifier[imported.name='unsafeHTML']",
    message:
      'unsafeHTML is banned. It is the one Lit directive that takes markup from a ' +
      `string, which is the exact injection surface the Markdown-only design closes. ${AST_TO_LIT}`,
  },
  {
    id: 'innerHTML',
    selector:
      "MemberExpression[property.name='innerHTML'], MemberExpression[property.value='innerHTML']",
    message:
      'innerHTML is banned. Build DOM, never markup — a sanitiser on the way in is ' +
      `the denylist-you-patch-forever model this project rejects. ${AST_TO_LIT}`,
  },
  {
    id: 'litPropertyBinding',
    // Lit's `.innerHTML=${x}` is a property binding written inside the template text, not a
    // member expression, so the two selectors above cannot see it. Matches the text that
    // precedes the expression: a `.innerHTML=` or `.outerHTML=` with nothing after the `=`.
    selector:
      'TaggedTemplateExpression[tag.name=/^(html|svg)$/] > TemplateLiteral > TemplateElement[value.raw=/\\.(inner|outer)HTML\\s*=\\s*["\']?$/]',
    message: `A Lit .innerHTML or .outerHTML property binding is banned, for the same reason as the member form. ${AST_TO_LIT}`,
  },
  {
    id: 'outerHTML',
    selector:
      "MemberExpression[property.name='outerHTML'], MemberExpression[property.value='outerHTML']",
    message: `outerHTML is banned, for the same reason as its sibling sink. ${AST_TO_LIT}`,
  },
  {
    id: 'insertAdjacentHTML',
    selector:
      "MemberExpression[property.name='insertAdjacentHTML'], MemberExpression[property.value='insertAdjacentHTML']",
    message:
      'insertAdjacentHTML is banned. Use insertAdjacentElement with a real DOM Node. ' + AST_TO_LIT,
  },
  {
    id: 'setHTMLUnsafe',
    selector:
      "MemberExpression[property.name='setHTMLUnsafe'], MemberExpression[property.value='setHTMLUnsafe']",
    message:
      'setHTMLUnsafe is banned; its name is accurate, it parses a string as markup. ' +
      `The sanitising sibling setHTML is not a substitute either. ${AST_TO_LIT}`,
  },
  {
    id: 'document.write',
    // Spelled out rather than written as `[property.name=/^writeln?$/]`: esquery
    // accepts a regex attribute selector without complaint and then matches
    // nothing, which is the silent-no-op failure this whole file guards against.
    // Caught by ban-rules.test.js; do not "simplify" it back into a regex.
    selector:
      "MemberExpression[object.name='document'][property.name='write'], " +
      "MemberExpression[object.name='document'][property.name='writeln'], " +
      "MemberExpression[object.name='document'][property.value='write'], " +
      "MemberExpression[object.name='document'][property.value='writeln']",
    message:
      'document.write is banned. It parses a string as markup straight into the live ' +
      `document. ${AST_TO_LIT}`,
  },
  {
    id: 'parseFromString',
    selector:
      "MemberExpression[property.name='parseFromString'], MemberExpression[property.value='parseFromString']",
    message:
      'DOMParser.parseFromString is banned. It is a complete second HTML parser reached ' +
      'under a different name, and the fact that its output is a detached document — ' +
      'never touching the live one — is what makes it read as the safe option. It is a ' +
      'full parse of a markup string either way, and whatever is pulled out of that ' +
      `document arrives already parsed. ${AST_TO_LIT}`,
  },
  {
    id: 'createContextualFragment',
    selector:
      "MemberExpression[property.name='createContextualFragment'], MemberExpression[property.value='createContextualFragment']",
    message:
      'Range.createContextualFragment is banned. It parses a markup string in the ' +
      'context of the range’s node, which is innerHTML’s parsing behaviour reached ' +
      'through the Range API instead of through a property assignment — same parser, ' +
      `same surface, a name the property-based selectors would not otherwise catch. ${AST_TO_LIT}`,
  },
  {
    id: 'srcdoc',
    // An attribute rather than a call, so both spellings are named: the property
    // assignment and the setAttribute form that reaches the same attribute past a
    // selector matching only on property names.
    selector:
      "MemberExpression[property.name='srcdoc'], MemberExpression[property.value='srcdoc'], " +
      "CallExpression[callee.property.name='setAttribute'][arguments.0.value='srcdoc']",
    message:
      'srcdoc is banned. A frame document built from a string is a second parse of ' +
      'author-adjacent content in a realm outside every constraint this project places ' +
      'on the first: the tokenizer configuration that makes raw HTML unrepresentable, ' +
      'the closed-set AST-to-Lit renderer, and the content-security policy the gate ' +
      'asserts all stop at the frame boundary. Compose the frame’s content as DOM in ' +
      'this document, or give the frame a real URL whose response carries its own policy.',
  },
  {
    id: 'litSrcdocBinding',
    // Lit's `srcdoc=${x}` is an attribute binding written inside the template text, so the
    // member and setAttribute forms above cannot see it. Same reading as litPropertyBinding:
    // the text before the expression ends in `srcdoc=`, optionally opening a quote.
    selector:
      'TaggedTemplateExpression[tag.name=/^(html|svg)$/] > TemplateLiteral > TemplateElement[value.raw=/\\bsrcdoc\\s*=\\s*["\']?$/]',
    message: `A Lit srcdoc attribute binding is banned, for the same reason as the member form. Give the frame a real URL, or compose its content as DOM. ${AST_TO_LIT}`,
  },
  {
    id: 'parseHTMLUnsafe',
    selector:
      "MemberExpression[property.name='parseHTMLUnsafe'], MemberExpression[property.value='parseHTMLUnsafe']",
    message:
      'Document.parseHTMLUnsafe is banned. It is setHTMLUnsafe as a static factory: it ' +
      `parses a string as markup into a new document. ${AST_TO_LIT}`,
  },
  {
    id: 'eval',
    selector: "CallExpression[callee.name='eval'], MemberExpression[property.name='eval']",
    message:
      'eval is banned. Code and content are separate privileges in this project: ' +
      'content is inert JSON and must never become executable. It also requires ' +
      "script-src 'unsafe-eval', which CSP-constrained LMS embeddings do not grant.",
  },
  {
    id: 'newFunction',
    selector: "NewExpression[callee.name='Function'], CallExpression[callee.name='Function']",
    message:
      'new Function is banned. It compiles a string into executable code, which is ' +
      'why browser-side schema validation uses @cfworker/json-schema or Ajv standalone ' +
      'precompilation rather than Ajv runtime codegen. Precompile at build time.',
  },
  {
    id: 'katexRenderToString',
    selector:
      "MemberExpression[property.name='renderToString'], ImportSpecifier[imported.name='renderToString']",
    message:
      'katex.renderToString is banned — the first of the two non-obvious entries in ' +
      'this list. Math needs no exemption from the HTML-string ban: call ' +
      'katex.__renderToDomTree(tex, options).toNode(), which returns a real DOM Node ' +
      'and forms no markup string at any point, then pass that Node into a Lit child ' +
      'expression.',
  },
  {
    id: 'toMarkup',
    selector:
      "MemberExpression[property.name='toMarkup'], MemberExpression[property.value='toMarkup']",
    message:
      'toMarkup is banned — the second non-obvious entry. It is the string-producing ' +
      "sibling of the KaTeX build tree's toNode(). Call " +
      '__renderToDomTree(tex, options).toNode() instead.',
  },
]);

/** The ban expressed as a `no-restricted-syntax` option array. */
const restrictedSyntax = BANNED_FORMS.map(({ selector, message }) => ({ selector, message }));

// eslint-plugin-vue's flat base config ships as an array of two blocks: one that
// registers the plugin everywhere, and one scoped to `.vue` that carries the three
// things a single-file component actually needs — vue-eslint-parser, the `vue/vue`
// processor, and the comment-directive rules that make `eslint-disable` work inside a
// template.
//
// The base set, deliberately, and not `flat/recommended` or
// `flat/strongly-recommended`. Those carry dozens of stylistic opinions — attribute
// ordering, self-closing style, multi-word component names — that this repository has
// never opted into. Adopting them here would smuggle a formatting policy into the
// repository under cover of a security change, and the first contributor to hit
// `vue/multi-word-component-names` would reasonably read the whole block as noise.
//
// The block is located by the property that identifies it rather than by array index,
// and its absence throws. Without the parser, a `.vue` file is not parsed at all, every
// selector in BANNED_FORMS silently skips it, and the result is indistinguishable from
// a clean report — the exact silent-no-op failure this file exists to prevent.
const vueSetup = vuePlugin.configs['flat/base'].find((block) => block?.processor !== undefined);

if (!vueSetup) {
  throw new Error(
    "eslint-plugin-vue's flat base config no longer contains a block carrying the " +
      'vue processor. Single-file components would go unparsed and the enumerated ban ' +
      'would report nothing against them while still exiting 0. Re-derive this block ' +
      'against the installed version of eslint-plugin-vue before shipping the config.',
  );
}

export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  litPlugin.configs['flat/recommended'],
  litA11yPlugin.configs.recommended,
  {
    name: '@webnubs/eslint-config/language',
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      // Widgets are browser code. Consumers with Node sources add globals.nodeBuiltin
      // in their own config block; flat config merges rather than replaces.
      globals: { ...globals.browser },
    },
  },
  {
    name: '@webnubs/eslint-config/ban-html-strings-and-dynamic-eval',
    rules: {
      'no-restricted-syntax': ['error', ...restrictedSyntax],

      // Defense in depth. These core rules overlap the selectors above and are kept
      // because they catch shapes a selector list does not: setTimeout('code'),
      // `javascript:` URLs, and the Function constructor reached indirectly.
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',

      // Reaching for the directive's module is the same violation one step earlier,
      // and this catches a re-export under a different local name.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lit/directives/unsafe-html.js',
              message: `The unsafeHTML directive is banned. ${AST_TO_LIT}`,
            },
            {
              name: 'lit-html/directives/unsafe-html.js',
              message: `The unsafeHTML directive is banned. ${AST_TO_LIT}`,
            },
            {
              name: 'lit/directives/unsafe-svg.js',
              message: `The unsafeSVG directive is banned for the same reason as unsafeHTML. ${AST_TO_LIT}`,
            },
            {
              name: 'lit-html/directives/unsafe-svg.js',
              message: `The unsafeSVG directive is banned for the same reason as unsafeHTML. ${AST_TO_LIT}`,
            },
            {
              name: 'katex',
              importNames: ['renderToString'],
              message:
                'katex.renderToString is banned. Use __renderToDomTree(tex, options).toNode().',
            },
            {
              // The absence is the design. `FormKitSchema` is deliberately not on this
              // list: the studio uses the schema renderer and nothing else, and an
              // importNames list is the only form that can say "this one, not those" in
              // a way a linter enforces. Four names, failing for two different reasons.
              //
              // `plugin` and `defaultConfig` are the installation pair. Calling
              // `app.use(plugin, defaultConfig())` wires the library's input, theme,
              // rule and validation packages into the render path. D-16 requires the
              // library to render and never validate, and the reason the studio
              // satisfies that today is that this call never runs — the library's
              // validation is ABSENT, not switched off. Two validation engines with two
              // opinions is exactly the author-time versus render-time divergence
              // SCHEMA-03 exists to prevent: an author would be told their content is
              // valid by one engine and a learner would be shown a failure by the
              // other, and the author cannot reproduce it. A config flag a future
              // contributor can flip is not a structural guarantee; an import that does
              // not resolve past lint is.
              //
              // `FormKit` and `FormKitIcon` fail for the other reason. `FormKitIcon`
              // renders by assigning a markup string into the DOM — the exact sink the
              // enumerated ban above exists to close — so importing it would open that
              // hole inside the package that advertises it shut. `FormKit` is the
              // wrapper component, and reaching for it means reaching for the plugin
              // that makes it work.
              //
              // The alternative, named because a message that only forbids gets worked
              // around: the studio's icons are hand-authored inline vector markup in
              // this repository, 16 by 16, drawn in `currentColor` and hidden from
              // assistive technology with `aria-hidden`, per the UI contract.
              name: '@formkit/vue',
              importNames: ['plugin', 'defaultConfig', 'FormKit', 'FormKitIcon'],
              message:
                'Only FormKitSchema may be imported from @formkit/vue. plugin and ' +
                'defaultConfig install the library’s validation, rule, input and theme ' +
                'packages into the render path; D-16 requires that engine to be absent ' +
                'rather than disabled, because two validators with two opinions give the ' +
                'author a verdict the learner never reproduces (SCHEMA-03). FormKitIcon ' +
                'assigns a markup string into the DOM, which is the sink this package ' +
                'exists to ban, and FormKit is the wrapper that needs the plugin. Use ' +
                'FormKitSchema for layout, @webnubs/content-validate for validation, and ' +
                'the repository’s hand-authored 16x16 currentColor aria-hidden inline SVG ' +
                'for icons.',
            },
          ],
        },
      ],
    },
  },
  {
    // Single-file components, and the reason this block exists at all.
    //
    // Every selector in BANNED_FORMS is enforced by a block with no `files` key, which
    // in flat config means it applies to every linted file — including `.vue`. That is
    // necessary and not sufficient: a file ESLint cannot parse produces no AST, and a
    // selector with no AST to run against reports nothing and exits 0. Before this
    // block, `innerHTML = markup` inside a `<script setup>` was invisible to a ban list
    // that names it explicitly. The parser wiring is what turns "the ban covers .vue"
    // from a property of the config's shape into a property anything can observe;
    // `test/ban-rules.test.js` observes it against `test/fixtures/violations.vue`.
    //
    // Placed last so it wins the parser. typescript-eslint's base config sets
    // `languageOptions.parser` with no `files` key of its own, and in flat config the
    // last matching block decides.
    name: '@webnubs/eslint-config/single-file-components',
    files: ['**/*.vue'],
    plugins: vueSetup.plugins,
    processor: vueSetup.processor,
    languageOptions: {
      ...vueSetup.languageOptions,
      parserOptions: {
        ...vueSetup.languageOptions?.parserOptions,
        // vue-eslint-parser parses the template and then hands each `<script>` block to
        // this parser. Naming the one typescript-eslint already uses means a
        // `<script lang="ts">` block and a `.ts` file are read by the same parser rather
        // than by two that can disagree about what the source says.
        parser: tseslint.parser,
      },
    },
    rules: {
      ...vueSetup.rules,

      // The template half of the same ban. `v-html` takes a markup string and parses it
      // into the live document; it is `innerHTML` wearing a directive's clothes, and the
      // enumerated selectors above cannot see it because it is an attribute, not a
      // member expression.
      //
      // The studio renders the Markdown tree to component nodes through a closed-set
      // renderer, exactly as the viewer renders it to Lit templates (UI-SPEC A-14). One
      // pipeline, one closed set of node kinds, one exhaustiveness test that fails loudly
      // when a kind is unhandled. A directive that takes markup from a string is the one
      // door left open in a package whose entire purpose is advertising that the door is
      // shut. Build DOM, never markup.
      'vue/no-v-html': 'error',
    },
  },
  {
    // JSX, for Solid widgets. Parsing is the first half: a file ESLint cannot parse reports
    // nothing, so without this every ban above would skip a `.jsx` file and exit 0. The second
    // half is the sink JSX adds: `innerHTML` written as a prop (or Solid's `prop:innerHTML`) is
    // the member assignment the ban list already names, in attribute form. `no-restricted-syntax`
    // is restated in full because flat config replaces a rule's options rather than merging them.
    //
    // `.tsx` is parsed by typescript-eslint's parser, the one the `.ts` files already use, with
    // no `project`, so no type-aware rule runs and no tsconfig is needed.
    //
    // Accessibility: `eslint-plugin-jsx-a11y-x` stands where `eslint-plugin-lit-a11y` stands for
    // Lit templates. It is the ESLint-community fork of `eslint-plugin-jsx-a11y`, used because
    // upstream 6.10.2 peers ESLint <=9 and this config is on ESLint 10. When upstream supports
    // ESLint 10, swap back: change the import and the `jsx-a11y-x/` rule prefix to `jsx-a11y/`.
    // Gaps stated, not hidden: `solid-js/html` tagged templates are linted by neither this
    // plugin nor `eslint-plugin-solid`. Lit's `.innerHTML=${}` binding is caught by the
    // `BANNED_FORMS` selectors on the template's text, not here.
    name: '@webnubs/eslint-config/jsx',
    files: ['**/*.{jsx,tsx}'],
    plugins: { solid: solidPlugin, 'jsx-a11y-x': jsxA11yPlugin },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      ...jsxA11yPlugin.configs.recommended.rules,
      'no-restricted-syntax': [
        'error',
        ...restrictedSyntax,
        {
          selector:
            "JSXAttribute[name.name='innerHTML'], JSXAttribute[name.namespace.name='prop'][name.name.name='innerHTML']",
          message: `innerHTML is banned, as a prop too. Build DOM, never markup. ${AST_TO_LIT}`,
        },
        {
          selector:
            "JSXAttribute[name.name='srcdoc'], JSXAttribute[name.namespace.name='prop'][name.name.name='srcdoc'], JSXAttribute[name.namespace.name='attr'][name.name.name='srcdoc']",
          message:
            'srcdoc is banned, as a prop too. A frame document built from a string is a ' +
            'second parse outside every constraint this project places on the first. Give ' +
            'the frame a real URL, or compose its content as DOM.',
        },
      ],
      'solid/no-innerhtml': ['error', { allowStatic: false }],
      'solid/jsx-no-script-url': 'error',
    },
  },
];
