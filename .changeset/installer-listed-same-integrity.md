---
'@webnubs/installer': patch
'@webnubs/grout-spec': patch
---

A path listed more than once in one listed-manifest entry must carry the same integrity value every time (`INTEGRITY-013`); `checkListedManifest` now reports `bad-integrity` at the later occurrence, as a host does. `INTEGRITY-012` names the tar format: POSIX ustar, with a PAX extended header's `path` and `size` honoured and metadata-only PAX keys ignorable.
