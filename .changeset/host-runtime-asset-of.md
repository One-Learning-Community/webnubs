---
'@webnubs/host-runtime': minor
---

`@webnubs/widget-base` gains `assetOf(value)`, which reads an asset from a widget's settings:
`null` when there is no loadable `src`, otherwise `{src, alt, transcript, poster, tracks}` with
every address checked and every member present. The audio, flashcard and image hotspots widgets
built after this release need this runtime.
