# @webnubs/editor

The WebNubs editor, prebuilt: a Vue component that configures one widget instance. It loads the
widget's settings form, brings older settings up to the installed version, shows a live preview
through the same viewer learners get, and runs the checks a save needs. Your app keeps saving,
drafts, versions and permissions.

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
  const answer = await yourSaveRequest(verdict.config, verdict.configVersion, verdict.tokens);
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
    :widget="asset.widget"
    :module="asset.module"
    :files="asset.files"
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
| `widget` | The instance being edited: `{widgetId, module, config, configVersion}`, as you stored it. |
| `module` | The installed widget: `{path, configVersion, customFieldTags}`, from its install record. `customFieldTags` is the set of custom-field element names fixed at install; an empty list allows none. |
| `files` | URLs of the installed widget's authoring files: `{formSchema, catalog, migrations}`. `catalog` (the field labels for `locale`) and `migrations` (its upgrade steps) may be `null`. **These must be on your page's own origin.** The upgrade steps are loaded as code, and the editor refuses them from anywhere else. |
| `locale` | The language to label the form in. |
| `preview` | What the preview hands the viewer: `{origins, manifest, tokens?, content}`, the same inputs a learner page's viewer gets, with `content` holding this one instance. |
| `tokens` | Optional. Turns on the Theme section: `{declarations, values, host, authorTheming, group}`. Leave it out and there is no Theme section and no tokens are handed back. |
| `pickAsset` | Optional. Your media library's picker, so authors can choose images and files. It is called with one object, `{accept, kind, pointer}`, and returns a promise of `{outcome: 'chosen', source}` or `{outcome: 'cancelled'}`. `accept` is the media types the field declares in `x-grout.accept` (`['image/*', 'application/pdf']`, or `[]` when it declares none); `kind` is `image`, `audio` or `video` when every type shares that major type, `document` when every type is `application/*` or `text/*`, and `null` otherwise; `pointer` is the field's place in the config. Filter your picker by them. They are a hint: the editor doesn't check a picked file's type. A picker that ignores its argument works as before. Without it, the "Choose an asset" button stays disabled. |
| `metadata` | Optional. The content's `metadata` block, `{assets: [...]}`. A picked image is valid only when `metadata.assets` has an entry whose `source` equals its URL, and the editor checks that in the field, in the preview and in `check()`. Without this prop it sees no entries and refuses every image. Add the entry before your `pickAsset` promise resolves, so the editor's next check sees it. The editor reads the prop live and never reopens the form when it changes. |
| `problems` | Optional. Your server's last refusal: `{message, problems: [{pointer, message}]}`. `message` is your own sentence. The editor lists each problem under a "Not saved" heading, named the way the form names that field, and activating one moves focus to it. The next `check()` hides it, since it was about the attempt before; set a new value to show a new refusal. |

The editor opens what these props describe. If you point it at different inputs (another asset,
say, in a single-page app), it opens them afresh: it compares them by value, so writing them as
inline objects in your template is fine. `problems` is the one prop it reads live.

### What it gives back

- **`content`**, an event, once when the settings open and after every edit after that:
  `{config, configVersion}`, the whole document. With theming on it also carries `tokens` and
  `themeInvalid`. If the settings could not be updated to the installed version (one of the
  widget's upgrade steps failed), the editor shows that it could not open them, and sends no
  `content` at all: those settings are at no version the widget describes.
- **`check()`**, through a template ref. Call it before you save. It runs, in order:
  1. the settings are open, and every upgrade step applied (a step that failed leaves settings
     no version of the widget describes, so they are never handed back as valid);
  2. no theme value is marked not valid;
  3. no required field is empty;
  4. no field holds an invalid value;
  5. the widget's own check of its settings.

  It resolves to `{ok: true, config, configVersion, tokens?}` or `{ok: false, reason}`. On a
  refusal the editor shows why and moves focus there. It never saves anything.
- **`announce(text)`**, through the same ref: says `text` through the editor's one live region,
  for "saved" and the like.
- **The `actions` slot**, after the form and before the preview, for your Save button.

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

- **`@webnubs/editor/open`**, with no Vue: `loadInputs`, `resolveBundle`, `openEntry` and
  `recordsFrom`, the editor's own path for opening a widget's settings. A host that also upgrades
  settings on a Node server can import `dist/open.js` with read access to `dist/` and nothing
  else, so the server and the editor can never upgrade differently.
- **`@webnubs/editor/seam`**: `createSeam(formSchema, resolveLabel, metadata)`, which names a
  field's problem in the form's words.
- **`@webnubs/editor/style.css`**: the editor's one stylesheet, the form's tokens included.
