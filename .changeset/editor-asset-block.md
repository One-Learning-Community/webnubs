---
'@webnubs/editor': minor
---

**Breaking.** An `asset-ref` field's value is now an object, not an address (spec FORM-024,
FORM-064): `src`, plus whichever of `alt`, `transcript`, `poster` and `tracks` the widget
declares. The editor draws it as one block: the address with "Choose an asset", then each
declared detail in its own control, so what came with a file can be changed.

Your `pickAsset` now answers `{outcome: 'chosen', asset, attribution}` in place of
`{outcome: 'chosen', source, asset}`. `asset` is what goes in the field: `{src}` and whatever your
library holds of the other members. `attribution` is what to record about the file; the editor
writes it into `metadata.assets` with `source` set to `asset.src`. Choosing a file replaces the
whole block, and a detail the new file did not bring is emptied. An optional asset that is emptied
is removed from the settings.
