---
'@webnubs/form-schema': minor
'@webnubs/content-validate': minor
'@webnubs/studio-editor': minor
'@webnubs/widget-base': minor
---

An `asset-ref` field's value is an object (FORM-024, FORM-064): `src`, plus whichever of `alt`,
`transcript`, `poster` and `tracks` the widget declares, each an ordinary field in a fixed form.
The install check refuses an asset subschema in any other form. The settings check joins
`metadata.assets` on `src` and reports a missing attribution at `…/src`; a bad address is
reported once, by the `url` check on `src`. The studio editor draws an asset as a block and its
picker answers `{outcome: 'chosen', asset}`. `@webnubs/widget-base` gains `assetOf`.
