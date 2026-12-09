// This package's own version, as a literal, because a browser cannot read a
// `package.json`.
//
// The version has to reach the built bytes. `dist/parse.js` announces itself
// into a page global so a conformance assertion can count how many copies of the
// parser a page loaded, and a count is only useful if each entry says WHICH
// build it came from — two copies of one version and one copy each of two
// versions are different failures with different fixes, and a boolean or a
// counter cannot tell them apart.
//
// WHY A COMMITTED LITERAL RATHER THAN A `define` CONSTANT. The obvious shape is
// a Vite `define` replacing a magic identifier at build time. It does not work
// here, and the reason is the whole point of this package's `exports` map: the
// `browser` condition resolves `dist/`, the `default` condition resolves `src/`,
// and `packages/content-validate` and `packages/studio-editor` take the second
// one in Node. A module whose only content is an identifier that exists solely
// after a bundler has substituted it is a module that throws `ReferenceError` on
// the source path. Guarding it with `typeof` adds a branch whose two arms a
// bundler resolves by rules nobody reading this file knows, in the one module
// where being wrong is silent — the push still runs, it just announces
// `undefined`.
//
// WHY THE DUPLICATION IS SAFE. It is duplication, and duplication drifts. It
// drifts when nothing checks it, which is why `test/version-literal-mirror.test.js`
// asserts this string equals the `version` field of `package.json`. That is the
// same instrument this repository already uses everywhere one string has to
// appear in two files — `browser-include-mirror.test.js` in four packages does
// nothing else — and it is strictly better than a generator here, because a
// generator's output is a file that can be stale at the moment the build reads
// it and the build would not know.
//
// @type {string}
export const MARKDOWN_VERSION = '0.0.0';
