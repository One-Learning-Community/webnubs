# @webnubs/host-runtime

## 0.5.0

### Minor Changes

- 3dc7ffa: The runtime's viewer reports each placement's result through `createViewer({onResult})`, and
  keeps its record of what it observed through the adapter's optional `readHostRecord` and
  `writeHostRecord`, so a container's running score and open gates survive a reload.

## 0.4.0

### Minor Changes

- 38bc834: The runtime follows specification `0.9.0-draft`. A container places its children with slot fields
  in its own settings, and a host checks that those settings and the entry's slots name the same
  slots in the same order (ENVELOPE-048). A slot no longer carries a time: the viewer no longer
  passes `at` to a container, and a video keeps its intermission times in its own config.

## 0.3.0

### Minor Changes

- 122fe3c: The viewer's notice for a widget that fails to mount now has two versions.

  - Learners (the default) see "This activity couldn't be loaded. It isn't anything you did. Let
    your instructor know." There is no file address and no technical cause.
  - A page where an author reads the notice passes the new `VIEWER_AUTHOR_EN` catalog as
    `strings`. Its notice names the file, says it could not be loaded, and adds one sentence for
    what went wrong: a hash that does not match, a file that would not download, a file that
    arrived but could not run (often because something it imports was served with the wrong
    content type), and so on.

  Before this, every failure said the file's hash did not match, even when the hash was fine.

- 4b93148: The viewer now renders a container inside a container, to any depth: a stepper whose step is a
  video with intermissions, say. A nested container's score counts in its parent, and a gate can
  wait for a whole nested container to be finished. Containers that hold one another in a ring are
  refused.

  The runtime now announces protocol revision `0.8.0-draft`. Widgets built against `0.7.0-draft`
  still connect, because a host is compatible with any widget whose minor is at or below its own.

## 0.2.0

### Minor Changes

- e0580bc: **Breaking:** `@webnubs/widget-base/state` no longer exports `createConfigGate`. A widget that
  imports it fails to load on a page served by this release. Nothing in the reference widgets used
  it; it existed so a plain-element widget could run its own settings validator, and widgets no
  longer validate settings (below).

  - Widgets no longer check their settings against their own form schema. The host checks them
    when it accepts content (the protocol's FORM-055), as the Laravel package and the reference
    hosts do. A widget's `checkConfig` now reports only the widget's own rules, not form-schema
    problems; a host that relied on it for those must check settings itself. A widget handed
    settings that skipped the host's check shows its error notice instead of breaking.
  - The page's viewer and widget-base speak protocol `0.7.0-draft`. A widget built on the new
    widget-base is refused by a page still on host-runtime 0.1.0, so upgrade the host first.
  - Timed slots: a container's slots can carry a time, which the viewer passes to the container
    (for widgets such as the video that pause at each slot). The viewer refuses a timed container
    whose gate waits on a later slot (ENVELOPE-046).
  - Every page is given `@webnubs/widget-base/rozie` (with `defineRozieWidget`), as it is given
    `./solid`, so a widget written as a Rozie view runs with nothing more to install.
  - Plainer wording in the viewer's messages, and fully minified files (source maps unchanged)
    that keep the licence comments of the libraries they carry, such as Lit's.

## 0.1.0

### Minor Changes

- d63bac2: First public release.
