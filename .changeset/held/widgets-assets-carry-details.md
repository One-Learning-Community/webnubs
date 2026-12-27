---
'@webnubs/widget-audio': minor
'@webnubs/widget-flashcard': minor
'@webnubs/widget-image-hotspots': minor
---

**Breaking, no migration.** Media settings are assets (FORM-064). Audio: `audio` is
`{src, transcript}` and the separate `transcript` setting is gone. Flashcard: a card's `image` is
`{src, alt}` with the description required inside it, `frontAudio` and `backAudio` are `{src}`,
and the card's separate `alt` is gone. Image hotspots: `image` is `{src, alt}` and the separate
`alt` is gone. Content written before this is refused by the settings check.
