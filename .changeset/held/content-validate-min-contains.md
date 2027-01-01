---
'@webnubs/content-validate': patch
---

A list rule with `maxContains` and no `minContains` needs one match, as JSON Schema 2020-12 says. A list with no match was accepted here and refused by a PHP host.

A failed `contains` is reported at its list, and no longer at every item tried.
