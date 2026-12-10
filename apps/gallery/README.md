# `@webnubs/gallery` (private)

The public gallery of the WebNubs widgets. Every widget appears in more than one state (fresh,
part-way, answered), one example at a time, chosen from a sidebar. A theme switch restyles the
page and the widgets together, which makes the gallery the bench for theming work as well.

It is a real host, not a mock-up:

- **The real install path.** `scripts/prepare-artifacts.mjs` builds the shared runtime into
  `public/vendor/`, copies the nine built widget modules into `public/widgets/`, and writes the
  install record of their digests (the steps are `@webnubs/demo-host`'s). The reference viewer
  fetches each module, checks its bytes against that record, and only then loads it.
- **Real saved state.** An answered example is a widget that read its saved work back through
  the viewer's state service (`src/seeded-adapter.js`), exactly as it would on a learning
  platform. Nothing is faked with screenshots or poked properties.
- **One viewer at a time**, so the page has one screen-reader live region, as a host must.
  Choosing an example tears the viewer down and boots a fresh one; choosing it again starts it
  over.
- **A content security policy** as a `<meta>` tag (GitHub Pages cannot send headers): no inline
  script and no `eval`. See "What doesn't reach yet" for why styles are looser.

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
- **Images** come only from the gallery's own `media/`, through the image field's picker, with
  their credits from `MEDIA_CREDITS`.

The editor's logic is in plain modules under `src/editor/` (selection, drafts, status,
document), tested under Node; `Editor.vue` wires them to the form root. Its content policy is
stricter than the gallery's: it bundles the widgets it previews instead of importing verified
bytes, so it needs no `blob:` and no import map. `test/page.test.js` holds it to that, and
reads the built gallery page's source maps to check Vue never reaches it.

## Running it

```sh
pnpm --filter @webnubs/gallery dev        # install step, then the Vite dev server
pnpm --filter @webnubs/gallery build      # install step, then dist/
pnpm --filter @webnubs/gallery test:e2e   # Playwright over dist/, served under /webnubs/
node apps/gallery/e2e/serve-subpath.mjs   # serve dist/ under /webnubs/ to look at it
```

`pnpm build` at the root builds the widgets first. `test:e2e` needs a built `dist/` and the
Playwright Chromium the repository pins (`pnpm exec playwright install chromium`).

The browser tests serve over **https**, with a self-signed certificate made for each run in
`test-results/tls/` by `e2e/certificate.mjs` (it needs `openssl`). Image addresses in content
must be https, and the editor builds a picked image's address from its own page address, so
over http a picked image could never be valid. The validator is not loosened for tests.
`node e2e/serve-subpath.mjs` on its own still serves plain http for looking at the site.

## Examples and saved state

Each widget's examples are in `src/examples/<widget>.js`; `src/catalog.js` puts them in sidebar
order. An example is a config, optionally a `seed` (the saved state the widget restores), and
an `expect` block: what the end-to-end suite checks the example shows once mounted.

A seed is the value the widget itself writes. Two tests keep it honest:
`test/catalog.test.js` decodes every seed with the widget's own `decodeState`, and the
end-to-end suite checks the example renders the state its label claims. To see what a widget
writes, run the dev server and watch the console: in development the page logs every
`[gallery] writeState`.

Images are written as `media/…` paths and resolved against the page's address when an example
boots. Every image needs a credit in `MEDIA_CREDITS` (`src/media.js`), because the content
must carry an attribution record for it.

## The import map and the policy

The page's import map is inline, and the policy admits it by the hash of its exact text. If the
map changes (even whitespace), `test/page.test.js` fails and prints the policy to paste in.

## Deploying

`.github/workflows/gallery.yml` builds the gallery, runs the end-to-end suite, and publishes
`dist/` to GitHub Pages. It runs only when started by hand (Actions → Gallery → Run workflow).
Before the first run, enable Pages in the repository settings with the source "GitHub Actions".

## Theming: what doesn't reach yet

A theme is a set of `--wn-*` values on the document root (`src/themes.css`). The widgets read
them through their shadow roots with their own defaults as fallback, so most of a theme works
with no widget changes. The **Dark** option is a rough probe, made to find where that stops
being true. It does not try to be a finished theme. What it found:

1. **Raised contrast overrides the theme, half-way.** When the visitor asks for more contrast,
   each widget writes `--wn-fg: #000000` and `--wn-surface: #ffffff` into its own `style`
   attribute (for example `widgets/mcq/src/index.js` around line 951; the same block is in every
   widget). The other colour tokens still come from the theme, so under a dark theme the muted
   text (`--wn-fg-muted-strong`) and verdict text land on forced white at 1.3–1.8:1. axe flags
   it in mcq, ordering, flashcard and container. Fixing it means the raised-contrast values
   become a set the theme can supply (or override as a whole), not two hard-coded colours.
2. **Inline styles block a strict style policy.** That same preference block is bound as a
   `style` attribute, and the viewer inserts its chrome stylesheet as a `<style>` element
   (`packages/viewer/src/chrome/chrome.css.js`, `attachChromeStyles`). Under
   `style-src 'self'` both are refused, so the gallery allows `'unsafe-inline'` for styles
   (scripts stay strict). Constructable stylesheets for the chrome and custom properties set
   through `element.style` for preferences would remove the need.
3. **The defaults disagree between widgets.** The fallback for `--wn-motion-duration` is 120ms
   in some widgets and 150ms in others; `--wn-surface` falls back to `#ffffff`, `Canvas` or
   `transparent`, and `--wn-fg` to `#16191d`, `CanvasText` or `inherit`, depending on the widget
   and the element. With no theme set, the widgets don't quite agree with each other.
4. **The design contract's token list is incomplete.** `docs/design/04-UI-SPEC.md` leaves out
   the type tokens, `--wn-radius`, `--wn-motion-duration-flip` and the viewer's
   `--wn-mount-skeleton-block-size`. The real list is what the code reads; `test/themes.test.js`
   scans for it, so a theme can't silently miss a token.
5. **Colour scheme is the page's job.** Native controls inside widgets (inputs, selects) follow
   the page's `color-scheme`, which the theme sets. Without that the controls stay light on a
   dark theme.
