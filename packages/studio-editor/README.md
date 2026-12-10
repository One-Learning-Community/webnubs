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
