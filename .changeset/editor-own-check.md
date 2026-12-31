---
'@webnubs/editor': patch
---

`check()` runs each widget's own check on stored content again. Content names a widget by its hash in base64, the viewer looked it up in hex, and the check was skipped without a word.

A list field no longer breaks the form when the locale is not a language tag, such as `pt_BR`.
