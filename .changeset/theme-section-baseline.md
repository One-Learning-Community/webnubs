---
'@webnubs/studio-editor': minor
---

`ThemeSection` takes an `idPrefix`, so several sections on one page keep their input ids apart, a `heading` and `headingLevel` in place of its "Theme" `h2`, and a `baseline`: the host's values, shown as the starting point ("Host value: …"), measured for contrast and returned to on reset. It emits `invalid` with the names of tokens whose input holds a value it did not accept. `FormRoot` passes its new `tokenBaseline` prop through, and re-emits `invalid` as `themeInvalid`.
