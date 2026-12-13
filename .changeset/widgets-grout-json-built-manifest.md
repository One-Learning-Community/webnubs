---
'@webnubs/widget-container': patch
'@webnubs/widget-fill-blanks': patch
'@webnubs/widget-flashcard': patch
'@webnubs/widget-matching': patch
'@webnubs/widget-mcq': patch
'@webnubs/widget-ordering': patch
'@webnubs/widget-rating': patch
'@webnubs/widget-short-answer': patch
'@webnubs/widget-true-false': patch
'@webnubs/widget-true-false-solid': patch
'@webnubs/nub-kit': patch
---

The descriptor's `elementManifest` now names `dist/custom-elements.json`, the build's copy, which carries the theming tokens. The source copy has none, so a host that installed from the old descriptor recorded no tokens.
