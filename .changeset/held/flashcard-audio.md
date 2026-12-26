---
'@webnubs/widget-flashcard': minor
'@webnubs/widget-base': minor
---

A flashcard may carry a short recording on its front, its back or both (`frontAudio`,
`backAudio`, optional, config revision unchanged). A side that has one shows a single button that
plays it and, while it plays, stops it. Nothing plays by itself; flipping or moving on stops the
sound. The widget now lists `@webnubs/widget-base/media` as an external and needs a host runtime
that supplies it.

`@webnubs/widget-base/media` gains `clipButton`, that one button, for any widget with a short
clip.
