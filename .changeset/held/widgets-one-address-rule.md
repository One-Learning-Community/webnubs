---
'@webnubs/widget-audio': minor
'@webnubs/widget-flashcard': minor
'@webnubs/widget-image-hotspots': minor
'@webnubs/widget-ordering': minor
'@webnubs/widget-rating': minor
'@webnubs/widget-short-answer': minor
'@webnubs/widget-mcq': patch
'@webnubs/widget-matching': patch
'@webnubs/widget-fill-blanks': patch
---

Every widget now takes its address rules from the shared libraries instead of its own copy. A
link or an image in authored text is drawn only for an `https` address (`httpsOnly` from
`@webnubs/markdown-dom`); ordering, rating, short-answer, flashcard, audio and image hotspots
used to draw one for plain `http` too. An image or a recording is loaded only from `https`, or
from plain `http` on this machine (`assetAddress` from `@webnubs/widget-base`); flashcard, audio
and image hotspots used to load one from plain `http` anywhere.
