# @webnubs/editor

## 0.2.1

### Patch Changes

- e5b7a33: The editor's form fills its container instead of stopping at 720px. A host that wants a narrower
  form sets `--wn-form-max-inline-size` on `.wn-studio`, for example `720px`. The preview still moves
  beside the form once the editor is 1152px wide.
- 6e603ca: When a widget fails to load in the preview, the notice names the file and says what went wrong,
  using the runtime's author catalog. With a runtime older than this one, the preview shows the
  runtime's default notice.
- ebed857: Visual fixes from an audit of the editor:

  - The Theme section starts closed, with its heading as the toggle, so a host's Save button follows
    the form. Colours and fonts show first; sizes, numbers and times sit under "More settings". A
    group holding a value marked not valid stays open. Its inputs and Reset buttons now look like the
    form's. Pass `open` to `ThemeSection` to start it open.
  - The Publish button keeps its accent fill. The neutral button rule used to win in the built
    stylesheet.
  - Inline Markdown fields start one line tall and use the form's own font. Block Markdown keeps four
    lines and the code font.
  - Number fields and choices keep a natural width instead of stretching across the form.

## 0.2.0

### Minor Changes

- e0580bc: Repeated fields are shorter and easier to keep track of.

  - A repeat whose items are big (a Markdown field, an asset, a nested repeat, or more than three
    fields) shows a numbered list of its items, titled from one of their fields, and one item's
    form at a time, headed "Cards: 4 of 8". A row whose item has a problem says "Needs attention",
    and choosing a problem in the "Not saved" list (the editor's own, or one from the host's
    `problems` prop) or in a publish refusal opens the item it names.
  - Every other repeat shows one line per item: a grip, the item's number, its fields, and a red
    remove cross at the far right.
  - Move up and Move down are replaced by the grip: drag it, or focus it and press Space, the arrow
    keys and Space again. Each step is announced, and a screen reader's click on the grip picks the
    item up. Unsaved edits and any error messages move with the item.
  - A checkbox sits beside its label at its own size.
  - Wording throughout the form is plainer, and the built files are fully minified (source maps
    unchanged). The licence comments of the libraries bundled into the editor (SortableJS's MIT
    notice among them) are kept in the files.

  The editor still needs no `unsafe-inline` or `unsafe-eval`: every rule is in `editor.css`.

## 0.1.1

### Patch Changes

- ffc9d8e: Vue is a peer dependency of `^3.5.0`, not the one release the editor was built against, so a host on a newer Vue 3.5 no longer gets a peer warning.

## 0.1.0

### Minor Changes

- d63bac2: First public release.
- a28536d: A new package: the WebNubs editor, prebuilt. `WebNubsEditor` is a Vue component that configures
  one widget instance: it loads the widget's authoring files, brings older settings up to the
  installed version, renders the settings form and a live preview through the page's own viewer,
  and runs the publish checks when the host calls `check()`. It has no Save button; the host saves.
  Two Vue-free entries come with it: `@webnubs/editor/open`, the opening path a Node server can run
  too, and `@webnubs/editor/seam`, the validation seam. Everything is built in, so the package needs
  nothing but the host's Vue.
