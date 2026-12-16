# @webnubs/editor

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
