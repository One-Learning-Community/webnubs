# @webnubs/player

## 0.2.1

### Patch Changes

- 404ce37: The status line ("mounted 1 of 1 widget(s)") is hidden once every widget in the placement has mounted. It still shows while loading and whenever something failed, and its text stays in the page.

## 0.2.0

### Minor Changes

- c14a2c2: The player keeps the viewer's record of what it observed and reports each placement's result,
  inline and in frame mode. `createGroutHostAdapter` takes `hostRecordUrl` and `resultUrl`, and
  offers `readHostRecord`, `writeHostRecord` and `recordResult` when they are given. The frame
  offers the record across the port when its block says `frame.hostRecord`, and
  `measureRecordFraming(ids, {hostRecord})` counts the record as one more entry keyed `host`.

## 0.1.1

### Patch Changes

- c232f60: The player's files are fully minified, which halves what a page downloads for them; the source
  map beside each file keeps stack traces readable. The integrity values in `player.json` change
  with the files. Licence comments of bundled code are kept. The player's behaviour is unchanged.

## 0.1.0

### Minor Changes

- d63bac2: First public release.
