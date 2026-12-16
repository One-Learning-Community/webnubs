---
'@webnubs/content-validate': patch
---

The Markdown field check no longer refuses a link reference definition whose label an earlier
definition already carries. The first definition is the one that renders, so a later duplicate
is an address no learner can reach, and a host whose parser keeps only the first definition
could not see it to agree. Every other definition, used or not, is still checked.
