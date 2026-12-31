# `@webnubs/gallery` (private)

The public gallery of the WebNubs widgets. Every widget appears in more than one state (fresh,
part-way, answered), one example at a time, chosen from a sidebar. A theme switch restyles the
page and the widgets together, which makes the gallery the bench for theming work as well.

It is a real host, not a mock-up:

- **The real install path.** `scripts/prepare-artifacts.mjs` builds the shared runtime into
  `public/vendor/`, copies the ten built widget modules into `public/widgets/`, and writes the
  install record of their digests (the steps are `@webnubs/demo-host`'s). The reference viewer
  fetches each module, checks its bytes against that record, and only then loads it.
- **Real saved state.** An answered example is a widget that read its saved work back through
  the viewer's state service (`@webnubs/demo-host/seeded-adapter`), exactly as it would on a learning
  platform. Nothing is faked with screenshots or poked properties.
- **One viewer at a time**, so the page has one screen-reader live region, as a host must.
  Choosing an example tears the viewer down and boots a fresh one; choosing it again starts it
  over.
- **A content security policy** as a `<meta>` tag (GitHub Pages cannot send headers): no inline
  script and no `eval`. See "What doesn't reach yet" for why styles are looser.

## The embed view

`?example=<id>&embed=1` shows the example and nothing else. The docs' widget pages frame it.

## The editor

`editor.html`, beside the gallery in the same build and the same deploy, is where you change
what a widget says and watch it change. Pick one of eight widgets (not the container: editing
one means assembling child widgets, which is later work) and a starting point, Blank or one of
that widget's examples. Each example in the gallery has an "Edit this" link that opens it here.

- **The form is the widget's own.** It is `@webnubs/studio-editor`'s form root, driven by the
  widget's `form-schema.json`. Nothing in the editor is built per widget.
- **The preview is the real widget**, rendered by the studio's preview panel beside the form.
  It updates when you leave a field, not on every keystroke.
- **The content document is always shown and always checked**: the envelope the gallery would
  boot for this widget, with a status line above it listing what is missing and what is not
  valid. Each entry takes you to its field. That area is where a publish button will go.
- **Nothing leaves the browser.** The page loads only its own files. Drafts are kept in this
  browser's local storage, one per widget, saved as you edit. Opening a different example
  over a draft asks before replacing it. A saved draft that no longer fits its widget (its
  schema changed, or it was edited by hand) is set aside with a note. "Start over" discards
  the draft. If the browser won't store anything, editing still works and nothing is kept.
- **No publishing yet**, and no copy or download. Leaving the editor is the publish question,
  deliberately left for later.
- **Images** come only from the widgets' example media, through the image field's picker, with
  their credits from the example files (`MEDIA_CREDITS`).

The editor's logic is in plain modules under `src/editor/` (selection, drafts, status,
document), tested under Node; `Editor.vue` wires them to the form root. Its content policy is
stricter than the gallery's: it bundles the widgets it previews instead of importing verified
bytes, so it needs no `blob:` and no import map. `test/page.test.js` holds it to that, and
reads the built gallery page's source maps to check Vue never reaches it.

## Running it

```sh
pnpm --filter @webnubs/gallery dev        # install step, then the Vite dev server
pnpm --filter @webnubs/gallery build      # install step, then dist/
pnpm --filter @webnubs/gallery test:e2e   # Playwright over dist/, served under /webnubs/gallery/
node apps/gallery/e2e/serve-subpath.mjs   # serve dist/ to look at it
```

`pnpm build` at the root builds the widgets first. `test:e2e` needs a built `dist/` and the
Playwright Chromium the repository pins (`pnpm exec playwright install chromium`).

The browser tests serve over **https**, with a self-signed certificate made for each run in
`test-results/tls/` by `e2e/certificate.mjs` (it needs `openssl`). Image addresses in content
must be https, and the editor builds a picked image's address from its own page address, so
over http a picked image could never be valid. The validator is not loosened for tests.
`node e2e/serve-subpath.mjs` on its own still serves plain http for looking at the site.

## Examples and saved state

Each example is a file in its widget, `widgets/<name>/examples/<id>.json`, the same files the
kit's checks, grout-host's demos and the workbench use: a `label`, a `config`, optionally a
`savedState` (the saved state the widget restores; the gallery calls it a seed), an `expect`
block (what the end-to-end suite checks the example shows once mounted) and `credits` for its
images. `src/example-files.js` gathers the files; `src/examples/<widget>.js` says what the
gallery shows about a widget and which of its examples, in what order; `src/catalog.js` puts
the widgets in sidebar order. The container is the exception: its examples assemble other
widgets' configs and stay in `src/examples/container.js`.

A seed is the value the widget itself writes. Two tests keep it honest:
`test/catalog.test.js` decodes every seed with the widget's own `decodeState`, and the
end-to-end suite checks the example renders the state its label claims. To see what a widget
writes, run the dev server and watch the console: in development the page logs every
`[gallery] writeState`.

Images live beside the examples that use them, in `widgets/<name>/examples/media/`, and are
written as `media/…` paths. `scripts/prepare-artifacts.mjs` copies them into the page's
`media/`, and they are resolved against the page's address when an example boots. Every image
needs a credit in the `credits` of the example file that uses it, because the content must
carry an attribution record for it.

## The import map and the policy

The page's import map is inline, and the policy admits it by the hash of its exact text. If the
map changes (even whitespace), `test/page.test.js` fails and prints the policy to paste in.

## Deploying

`.github/workflows/site.yml` builds the gallery and the docs, runs both end-to-end suites, and
publishes them together to GitHub Pages: the docs at `/webnubs/`, the gallery at
`/webnubs/gallery/`. It runs only when started by hand (Actions → Site → Run workflow).
Before the first run, enable Pages in the repository settings with the source "GitHub Actions".

## Theming: what doesn't reach yet

A theme is a set of `--wn-*` values on the document root (`@webnubs/demo-host/themes.css`, which `src/themes.css` imports). The widgets read
them through their shadow roots with their own defaults as fallback, so most of a theme works
with no widget changes. The **Dark** option is a rough draft, made to find where that stops
being true. It does not try to be a finished theme. What it found:

1. **Fixed: raised contrast now keeps the theme.** It used to force `--wn-fg: #000000` and
   `--wn-surface: #ffffff` while every other colour came from the theme, which put dark-theme
   muted and verdict text on white at 1.3–1.8:1. Now widget-base's shared preferences
   stylesheet keeps the theme's text and surface, makes muted text and borders full-strength,
   and lets a theme tune the result with `--wn-contrast-more-fg`, `-surface`, `-accent` and
   `-danger`; the Dark probe sets all four. The browser tests run axe on every example in both
   themes with raised contrast on.
2. **Fixed: both pages run a strict style policy.** The viewer used to insert its chrome
   stylesheet as a `<style>` element, so the pages allowed `'unsafe-inline'` for styles. Now
   the viewer renders everything inside its own shadow root and adopts its stylesheet there,
   and widget-base's host-absent notice does the same, so both pages carry `style-src 'self'`
   and the browser tests fail on any policy violation. Only the Vite dev server, which injects
   CSS as `<style>` elements, serves a relaxed copy.
3. **Fixed: each widget declares its defaults.** Every widget's `tokens.json` lists the tokens
   its stylesheet reads, with the value it falls back to, and the kit's checks fail a fallback
   that disagrees with it. Widgets may still differ from each other (`--wn-motion-duration` is
   120ms in some, 150ms in others; `--wn-surface` is `transparent` in the kit-made widgets and
   white in the older ones): each declares its own, and a host or an author can set either.
   Where a widget's default defers to the page (`transparent`, `inherit`), an element that needs
   an opaque stand-in, like a drag ghost, falls back to a system colour such as `Canvas`.
4. **Fixed: the token list is the declarations.** The real list is what each widget's
   `tokens.json` declares, and `test/themes.test.js` reads those, so a theme can't silently
   miss a token. `docs/design/04-UI-SPEC.md` is still incomplete and is not the source.
5. **Colour scheme is the page's job.** Native controls inside widgets (inputs, selects) follow
   the page's `color-scheme`, which the theme sets. Without that the controls stay light on a
   dark theme.
