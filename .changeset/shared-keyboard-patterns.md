---
'@webnubs/host-runtime': minor
---

The runtime supplies two more modules, `@webnubs/widget-base/keys-multiple` and
`@webnubs/widget-base/keys-reorder`: the multiple-answer and reorder keyboard patterns, moved out
of the MCQ and the ordering widget so any widget can use them. `runtime.json` lists both. The MCQ
and ordering widgets built from this release import them from the host, so they need this runtime
or a later one.
