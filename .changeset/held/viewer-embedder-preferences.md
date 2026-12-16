---
'@webnubs/viewer': minor
---

`createViewer` takes an optional `preferences` object (`contentLanguage`, `reducedMotion`,
`contrast`). Each member given replaces what the viewer reads from the page; each member left out
is still read, at boot and after a media change. A host with its own setting, such as an in-app
reduced-motion switch or a preview toolbar, can now honour it.
