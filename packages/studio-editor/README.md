# @webnubs/studio-editor

Schema in, form out. The layout adapter, the i18n resolver, the custom-field adapter,
and the studio's own chrome. It never validates — validation is
`@webnubs/content-validate` — and it never resolves a URL to find a field.

## Two entry points, and the line between them

- **`@webnubs/studio-editor`** is three pure functions and the constants that describe
  what they emit. Every module reachable from it is testable under Node, imports no
  view framework, and holds no state beyond the layout adapter's cache. That is not a
  tidiness claim: it is what lets this package's security properties be asserted
  against a fixture in milliseconds rather than against a screenshot.
- **`@webnubs/studio-editor/components`** is the rendering half — the form root, the
  field wrapper, and the built-in controls. Importing it brings Vue and the schema
  renderer with it.
- **`@webnubs/studio-editor/tokens.css`** is the token layer. The form root imports it
  itself, so an embedder gets a themed editor without doing anything; the subpath is
  published for an embedder who wants to load it eagerly or override it.

Import from the root for the transformations. Import from `/components` to render them.

## Custom fields: the absence of a path, not a blocked one

A `custom` field names an element tag in `x-grout.element` and nothing else. The studio
looks that string up in a set fixed when the widget was installed, and renders an element
with it. There is no fetch in that sequence, no dynamic `import()`, and no URL anywhere,
because no value in it is a URL and none of them is concatenated into one — which is what
lets a reviewer establish the property by reading the code path end to end rather than by
tracing what a value could become.

Three plain modules carry it, on the ROOT barrel rather than the component one, because an
absence is only checkable if the thing being checked is small enough to read:

- `custom-field/registry.js` — the frozen install-time tag set. The membership store lives
  in a closure and is never handed out, because `Object.freeze` on a `Set` does not prevent
  `add` and a frozen one would be a guarantee that reads correctly and is not one.
- `custom-field/mount.js` — the membership test, the three outcomes, and the bounded wait.
- `custom-field/bindings.js` — the property bag, every key of which forces a DOM property
  assignment. Read its header before touching it: an unforced binding is a load-order race
  that works after a hot reload and fails on a cold load.

`test/no-remote-fields.test.js` walks that graph from source and asserts over what it
collects, with the anti-vacuity assertions in front. It also asserts that
`src/CustomFieldSlot.vue` holds no logic, because the walker cannot read a single-file
component's script block and that is the one place a future change could hide.

## The authoring channel

`authoring/services.js` holds the closed set of services a custom field may call. It has
one member, `pickAsset`, and adding a second is a specification minor rather than an edit
to that file. `authoring/host.js` grants it, reusing `@webnubs/widget-base`'s channel,
transport and failure codes unchanged; the picker itself is a construction argument, so an
embedder supplies their own media library and this package never grows one.

The same picker can serve the built-in `asset-ref` field. Pass it to the form root as
`pickAsset`: a function returning a promise of `{outcome: 'chosen', asset}` or
`{outcome: 'cancelled'}` (`PICK_OUTCOME`). `asset` is `{src}`, an https address, plus whatever
the library holds of `alt`, `transcript`, `poster` and `tracks` (FORM-064). It is called with one object,
`{accept, kind, pointer}`: the media types the field declares in `x-grout.accept` (`[]` if none),
the kind they name (`image`, `audio`, `video`, `document` or `null`), and the field's pointer.
Use them to filter your picker; they are a hint, not a check. With it, the field's "Choose an asset" button is
enabled and a chosen asset is written into the field whole, cut down to the members the
field declares, and validated as if the author had left it. An `asset-ref` field is drawn as a
block: the address with that button, then each declared member in its own control, so what
came with the file can be changed. Without it, the button stays disabled and says asset picking is unavailable. A
picker that rejects writes nothing; the text control is still there.

## What the form root tells an embedder, and how it lays itself out

- `change` fires for each edit, with `{pointer, value}`.
- `fillDefaults(value, formSchema, pointer?)`, from the package's main entry, writes in the
  default of every required field that is absent (FORM-068). Run it on the settings before you
  pass them as `config`: a validator refuses a missing required field whatever its default.
  The form does the same for a new list item and for a group given its first value.
- `content` fires after each edit with the whole config, every edit so far folded in: the
  same fold publish uses. Listen to it to show or store the document being edited rather
  than keeping a second copy of that fold.
- `checkConfig`, optional, is the widget's own verdict on a config (LIFECYCLE-031 in the
  element contract): pass `(config) => WidgetClass.checkConfig(config, {locale})`. Publish
  asks it last, after the needs-attention and validation gates, with the materialised config.
  Each problem is listed in the refusal against the field its pointer reaches
  (`describeWidgetProblems`), and activating it moves focus there. A throw or an answer in
  any other shape refuses too; `refused` then carries `widget`, the problems.
- `check()` and `announce(text)` are exposed for an embedder that owns its own save and passes
  `publish: null`, so there is no Publish bar. Reach them through a template ref. `check()` runs
  the same gates a Publish attempt runs, in the same order (fields that need a value, invalid
  values, the widget's own check), renders the same refusal, and resolves to
  `{ok: true, config}` or `{ok: false, reason}`, where `reason` is `'needs-attention'`,
  `'invalid'` or `'widget'`. It saves nothing. `announce` speaks through the form's one live
  region, so the embedder can say "saved" in the same place the form speaks.
- `layout` is `'stacked'` (the default) or `'side-by-side'`. Stacked puts the preview
  beside the form only when the editor's own container is at least 1152px wide, so the form
  keeps its full measure. Side by side does it from 60rem, for a page whose point is
  watching the preview change. Both are container queries, so a narrow pane on a wide
  screen still stacks. The form comes first in document order either way.
