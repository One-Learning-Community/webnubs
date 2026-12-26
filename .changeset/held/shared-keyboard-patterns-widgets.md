---
'@webnubs/widget-base': minor
'@webnubs/widget-mcq': minor
'@webnubs/widget-ordering': minor
---

`@webnubs/widget-base` gains two subpaths, `./keys-multiple` and `./keys-reorder`: the
multiple-answer and reorder keyboard patterns, moved out of the MCQ and the ordering widget with
their code unchanged.

The MCQ now imports `@webnubs/widget-base/keys-multiple` and the ordering widget
`@webnubs/widget-base/keys-reorder` from the host, and both list them as externals. They need a
host runtime that supplies those modules: the `@webnubs/host-runtime` release that carries this
change, or a later one. An install against an older runtime is refused by the externals check.
