# @webnubs/editor

## 0.5.0

### Minor Changes

- e2c2eca: **Breaking.** An `asset-ref` field's value is now an object, not an address (spec FORM-024,
  FORM-064): `src`, plus whichever of `alt`, `transcript`, `poster` and `tracks` the widget
  declares. The editor draws it as one block: the address with "Choose an asset", then each
  declared detail in its own control, so what came with a file can be changed.

  Your `pickAsset` now answers `{outcome: 'chosen', asset, attribution}` in place of
  `{outcome: 'chosen', source, asset}`. `asset` is what goes in the field: `{src}` and whatever your
  library holds of the other members. `attribution` is what to record about the file; the editor
  writes it into `metadata.assets` with `source` set to `asset.src`. Choosing a file replaces the
  whole block, and a detail the new file did not bring is emptied. An optional asset that is emptied
  is removed from the settings.

## 0.4.0

### Minor Changes

- 8998441: A widget can ship its own editor control. When `loadWidget` answers with `files.authoring`, the
  address of the widget's installed authoring module, the editor imports it (same origin only) and
  registers the classes its `customFields` export holds for the widget's `customFieldTags`. A custom
  field's element is also given the widget's whole config (`config`) and its own JSON Pointer in it
  (`path`), so a control inside a repeated item can see the rest of the form.

  The host runtime announces protocol revision `0.10.0-draft`.

- 6e06c6f: A widget can mark an optional field as recommended (`x-grout.recommended: true`, spec FORM-061 to
  FORM-063). While such a field is empty the editor shows "Recommended. You can still save and
  publish without it." under it, read with the field and never as an error. Nothing is refused
  because of it. The fields that hold one value show it: string, text, both Markdown tiers, url,
  asset-ref, number and enum. A boolean, group, repeat, slot or custom field does not. The string is `studio.field.recommended` in the chrome catalog.

### Patch Changes

- aca9582: A custom field whose value is an object or a list now shows "<label> is not valid." when the
  value fails its schema, in place of the validator's sentence about a JSON property the author
  never saw.

## 0.3.0

### Minor Changes

- 38bc834: The editor now edits a whole asset in one place: every widget in it, children and grandchildren
  included. This replaces the one-widget props, so a host page needs changing.

  - **New props:** `content` (`{widgets, metadata?}`, read once; give the component a new `key` to
    open another asset), `widgetTypes` (`[{module, name, package, container}]`), `loadWidget(module)`
    (the module facts, the authoring file URLs and the theme inputs for one widget type), `preview`
    (`{origins, manifest, tokens?, contentInstanceId?}`, covering every type an author may add),
    `problems` (pointers are whole-document, `/widgets/3/config/title`).
  - **Removed props:** `widget`, `module`, `files`, `tokens`.
  - **Events:** `content` hands back the whole document after each edit.
  - **`check()`** checks every widget, the structure and each container's agreement with its slots,
    and answers `{ok: true, content}` or a refusal naming the widget and the field, which it opens
    and focuses. Each refused field is listed once, by its label.
  - A container's children are made in place under its slot fields; a child that is itself a
    container opens a level down, with a breadcrumb. A container's Children settings set its
    Scoring, Skipped and "Require answers to continue".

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
