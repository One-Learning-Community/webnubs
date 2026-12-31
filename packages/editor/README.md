# @webnubs/editor

The WebNubs editor, prebuilt: a Vue component that edits a whole content asset, every widget in
it, nested to any depth. A container places its children with slot fields, and the editor makes
each child in place: choose a widget, set it up right there, or open a container a level down.
It brings older settings up to the installed version, shows a live preview of the whole asset
through the same viewer learners get, and runs the checks a save needs. Your app keeps saving,
drafts, versions and permissions; it stores the one JSON document the editor hands back.

It is not a widget registry. Installing, listing and removing widgets is your host's install step
(see `@webnubs/installer` and the spec). The editor only reads the files of a widget that is
already installed.

## Install

The package is built with everything it uses inside it. Its only peer is Vue 3.5.

```sh
npm install @webnubs/editor vue
```

Before it is published, pack it from this repository and install the tarball:

```sh
pnpm --filter @webnubs/editor build
cd packages/editor && pnpm pack          # writes webnubs-editor-<version>.tgz
cd /your/app && npm install /path/to/webnubs-editor-<version>.tgz
```

## Use it

```vue
<script setup>
import { ref } from 'vue';
import WebNubsEditor from '@webnubs/editor';
import '@webnubs/editor/style.css';

const props = defineProps(['asset']); // whatever your page hands it
const editor = ref(null);
const problems = ref(null);

async function save() {
  const verdict = await editor.value.check();
  if (!verdict.ok) return; // the editor is already showing why, focused
  const answer = await yourSaveRequest(verdict.content); // {widgets, metadata}
  if (answer.ok) {
    problems.value = null;
    editor.value.announce('Saved.');
  } else {
    problems.value = { message: 'Your server refused this. Nothing was saved.', problems: answer.problems };
  }
}
</script>

<template>
  <WebNubsEditor
    ref="editor"
    :key="asset.id"
    :content="asset.content"
    :widget-types="asset.widgetTypes"
    :load-widget="loadWidget"
    :locale="asset.locale"
    :preview="asset.preview"
    :problems="problems"
  >
    <template #actions>
      <button type="button" @click="save">Save</button>
    </template>
  </WebNubsEditor>
</template>
```

### Props

| Prop | What it is |
| --- | --- |
| `content` | The asset's envelope body: `{widgets, metadata?}`, as you stored it. A single-widget asset is a list of one. `{widgets: []}` starts new content: the editor offers the widgets in `widgetTypes` to choose from. Read once, when the editor opens; it owns the document after that. Give the component a new `key` to open another asset in the same place. |
| `widgetTypes` | The installed widgets an author may add: `[{module, name, package, container}]`. `module` is the key you load a type by (its module URL, the same `url` your entries' `module` carries); `name` is its display name; `package` is its descriptor `name`, which a slot field's `accept` lists; `container` says whether it holds other widgets. |
| `loadWidget` | `(module) => Promise<{module: {path, configVersion, customFieldTags, reference, name?}, files: {formSchema, catalog, migrations, authoring?}, tokens}>`. `files.authoring` is the address of the widget's installed authoring module, where it has one: the editor imports it (same origin only) and registers the classes of `customFieldTags` from its `customFields` export. Called once for each type in `content` and each type an author adds. `reference` is the `{url, integrity}` a new entry's `module` gets. `name` is the widget's display name, used for an entry pinned to a version `widgetTypes` does not list. `files` must be on your page's own origin: upgrade steps are loaded as code. `tokens` (or `null`) turns on that widget's Theme section. A rejected promise shows on that widget's slot; the rest stays editable. |
| `locale` | The language to label the forms in. |
| `preview` | What the viewer needs to render the asset: `{origins, manifest, tokens?, contentInstanceId?}`. The manifest must cover every type an author may add. |
| `pickAsset` | Optional. Your media library's picker: called with `{accept, kind, pointer}`, returning a promise of `{outcome: 'chosen', asset, attribution}` or `{outcome: 'cancelled'}`. `asset` is what goes in the field: `{src}` (an https address) plus whatever your library holds of `alt`, `transcript`, `poster` and `tracks` (`[{src, lang, label?, kind?}]`, WebVTT files). The field keeps the members its widget declares, and the author can change them. `attribution` is what to record about the file (`{title, creator, license, …}`); the editor writes it into `metadata.assets` with `source` set to `asset.src`, replacing an entry with the same `source`. |
| `problems` | Optional. Your server's last refusal: `{message, problems: [{pointer, message}]}`, with pointers into the whole document (`/widgets/3/config/title`). Activating one opens that widget and focuses the field. |

### What it gives back

- **`content`**, an event, once when the asset opens and after every edit: the whole
  `{widgets, metadata}` document.
- **`check()`**, through a template ref. Call it before you save. Content with no widgets is refused (`empty`). For every widget, in document
  order: its type loaded, its settings upgraded, its fields valid, and its own check; then each
  container has its Scoring and Skipped choices; then the structure (`ENVELOPE-042`) and each
  container's settings agreeing with its slots (`ENVELOPE-048`). It resolves to
  `{ok: true, content}` or `{ok: false, reason, widgetId, pointer, problems}`. On a refusal the
  editor opens that widget, shows why and moves focus there. It never saves anything.
- **`announce(text)`**: says `text` through the editor's polite live region.
- **The `actions` slot**, after the forms and before the preview, for your Save button.

## What your page needs

The preview renders real widgets, so the page needs what a learner page needs:

- **The shared runtime's import map** (`@webnubs/host-runtime`), with its integrity hashes. The
  editor loads `@webnubs/viewer` through it at run time, and widgets load Lit and the rest the
  same way. Your bundler never sees the viewer: the editor builds the name at run time so no
  bundler resolves it.
- **A CSP that admits it.** No `unsafe-eval` and no `unsafe-inline` are needed.
- **The runtime and the widget modules may be on a CDN.** List it in your CSP and serve CORS
  headers from it. The integrity hashes still apply, so the CDN cannot swap a file. Only the
  authoring files in `files` must be on your own origin.

### Width

The editor fills its container, so your layout decides how wide the form is. To cap it, set
`--wn-form-max-inline-size` on the editor's `.wn-studio` elements; the form centres within the cap:

```css
.my-editor-panel .wn-studio { --wn-form-max-inline-size: 720px; }
```

Set it on `.wn-studio` itself: the editor declares the token there, so a value on a parent
element is overridden. The preview moves beside the form once the editor is 1152px wide.

## The other entries

- **`@webnubs/editor/open`**, with no Vue: `loadInputs`, `resolveBundle`, `openEntry`,
  `openContent` (every entry of a whole asset) and `recordsFrom`, the editor's own path for opening
  settings. A host that also upgrades
  settings on a Node server can import `dist/open.js` with read access to `dist/` and nothing
  else, so the server and the editor can never upgrade differently.
- **`@webnubs/editor/seam`**: `createSeam(formSchema, resolveLabel, metadata)`, which names a
  field's problem in the form's words.
- **`@webnubs/editor/style.css`**: the editor's one stylesheet, the form's tokens included.
