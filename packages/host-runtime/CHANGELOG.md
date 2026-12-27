# @webnubs/host-runtime

## 0.7.0

### Minor Changes

- e2c2eca: `@webnubs/widget-base` gains `assetOf(value)`, which reads an asset from a widget's settings:
  `null` when there is no loadable `src`, otherwise `{src, alt, transcript, poster, tracks}` with
  every address checked and every member present. The audio, flashcard and image hotspots widgets
  built after this release need this runtime.

## 0.6.0

### Minor Changes

- 8998441: A widget can ship its own editor control. When `loadWidget` answers with `files.authoring`, the
  address of the widget's installed authoring module, the editor imports it (same origin only) and
  registers the classes its `customFields` export holds for the widget's `customFieldTags`. A custom
  field's element is also given the widget's whole config (`config`) and its own JSON Pointer in it
  (`path`), so a control inside a repeated item can see the rest of the form.

  The host runtime announces protocol revision `0.10.0-draft`.

- 02f765c: A widget on the runtime's base whose record is a running count can set `restoreAfterAction` on
  its state. A record that arrives after the learner acted is then handed to it to add to its own,
  and a save made before the first read of the record has answered is held and sent once when it
  does. The audio and video widgets do this for time spent, so a returning learner who presses play
  at once no longer writes over what they had. Other widgets are unchanged.
- 2db75ab: The runtime supplies two more modules, `@webnubs/widget-base/keys-multiple` and
  `@webnubs/widget-base/keys-reorder`: the multiple-answer and reorder keyboard patterns, moved out
  of the MCQ and the ordering widget so any widget can use them. `runtime.json` lists both. The MCQ
  and ordering widgets built from this release import them from the host, so they need this runtime
  or a later one.
- 204645e: The runtime supplies `@webnubs/widget-base/media`: the control bar for a recording (play or pause,
  a position slider that speaks its time, the time, and optional speed and captions controls), its
  stylesheet, and a player over an `<audio>` or `<video>` element. The video widget draws its
  controls from it and gains a playback speed control; the new audio widget is its second user.
  Both list it as an external, so they need this runtime or a later one. It also has a play meter,
  which counts the seconds a recording has been playing and the seconds of it that have gone by,
  and widgets on the runtime's base can now send a telemetry event's `extensions` envelope.

  Widgets on the runtime's base now send one state write at a time. A save made while a write is in
  flight waits for its answer, and saves made during that wait are sent as one write carrying the
  newest state, so two saves in quick succession can no longer land in the wrong order. It has a one-button control for a short clip, which the flashcard uses
  for a recording on a side of a card. A save still waiting when the widget
  leaves the page is sent then, where before it was dropped.

- 8d94eb3: The runtime's `@webnubs/widget-base` has `assetAddress`, the one rule for an address a widget
  loads an image or a recording from: `https`, or plain `http` on this machine only. The audio,
  flashcard and image hotspots widgets use it in place of their own copies, which also allowed
  plain `http` from anywhere, so they need this runtime or a later one.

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
